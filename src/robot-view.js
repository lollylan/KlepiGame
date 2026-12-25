// Hauptfigur: lädt assets/robot.glb und bewegt sie. Fehlt die Datei, springt der Platzhalter ein.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPlaceholderRobot } from './robot-placeholder.js';

const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const CLIPS = { idle: /idle|stand|steh/i, walk: /walk|run|lauf|geh/i, jump: /jump|spring|h(ü|ue)pf/i };

/** tint: Farbe für das weiße Gehäuse, so erkennt man den zweiten Klepi. */
export async function createRobotView(config, tint = null) {
  let model;
  let clips = [];
  try {
    const gltf = await new GLTFLoader().loadAsync(new URL(`../assets/${config.datei}`, import.meta.url).href);
    model = gltf.scene;
    clips = gltf.animations;
  } catch (error) {
    console.info(`assets/${config.datei} fehlt oder ist nicht lesbar, Platzhalter wird verwendet.`, error.message);
    model = createPlaceholderRobot();
  }

  if (tint) {
    const seen = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
      const paint = (m) => {
        if (!seen.has(m)) {
          const copy = m.clone();
          const { r, g, b } = copy.color ?? {};
          if (Math.min(r, g, b) > 0.6) copy.color.set(tint); // nur das helle Gehäuse, Augen und Gelenke bleiben
          seen.set(m, copy);
        }
        return seen.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
    });
  }

  // Beliebig große Modelle auf Spielgröße bringen: Füße auf 0, Mitte auf der Achse
  const fit = new THREE.Group();
  fit.add(model);
  fit.rotation.y = THREE.MathUtils.degToRad(config.drehungGrad ?? 0);
  fit.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fit, true);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const factor = size.y > 0 ? config.hoehe / size.y : 1;
  fit.scale.setScalar(factor);
  fit.position.set(-center.x * factor, -box.min.y * factor, -center.z * factor);

  const lean = new THREE.Group(); // Neigen und Stauchen
  lean.add(fit);
  const root = new THREE.Group(); // Position und Blickrichtung
  root.add(lean);

  const mixer = clips.length ? new THREE.AnimationMixer(model) : null;
  const actions = {};
  for (const [name, pattern] of Object.entries(CLIPS)) {
    const clip = clips.find((c) => pattern.test(c.name));
    if (clip) actions[name] = mixer.clipAction(clip);
  }
  let current = null;
  function play(name) {
    const next = actions[name] ?? actions.idle;
    if (!next || next === current) return;
    next.reset().fadeIn(0.15).play();
    current?.fadeOut(0.15);
    current = next;
  }

  // Bewegliche Einzelteile, am Namen erkannt. Fehlen sie im Modell, passiert hier einfach nichts.
  const head = model.getObjectByName('kopf');
  const antennas = ['fuehler_L', 'fuehler_R'].map((name) => model.getObjectByName(name)).filter(Boolean);
  const swing = { x: 0, z: 0, vx: 0, vz: 0 }; // Feder: die Fühler hinken der Bewegung hinterher
  let lastSpeed = 0;
  let lastFall = 0;
  let idleTime = 0;
  let awake = true;
  let droop = 0; // 1 = ausgeschaltet: Kopf und Fühler hängen

  let stretch = 0; // > 0 gestreckt, < 0 gestaucht
  let stretchSpeed = 0;
  let walk = 0;
  let pitch = 0;
  let roll = 0;

  return {
    root,
    jumped() { stretchSpeed = 4.2; },
    landed(speed) { stretchSpeed = -Math.min(5, speed * 0.42); },
    /** Ausgeschaltet lässt er Kopf und Fühler hängen. now: ohne Übergang. */
    setAwake(on, now = false) { awake = on; if (now) droop = on ? 0 : 1; },
    reset() { stretch = -0.35; stretchSpeed = 0; },
    update(dt, position, player, tempo) {
      root.position.copy(position);
      const before = root.rotation.y;
      root.rotation.y = lerpAngle(before, player.heading, 1 - Math.exp(-dt * 14));
      const speed = Math.hypot(player.vel.x, player.vel.z);
      const ratio = Math.min(1, speed / tempo);

      // Gedämpfte Feder für Stauchen und Strecken
      for (let left = dt; left > 0; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        stretchSpeed += (-190 * stretch - 19 * stretchSpeed) * h;
        stretch += stretchSpeed * h;
      }
      const s = THREE.MathUtils.clamp(stretch, -0.4, 0.4);
      lean.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);

      const turnRate = Math.atan2(Math.sin(root.rotation.y - before), Math.cos(root.rotation.y - before)) / Math.max(dt, 0.001);
      const ease = 1 - Math.exp(-dt * 10);
      pitch += ((player.grounded ? 0.16 * ratio : -0.1) - pitch) * ease;
      roll += (THREE.MathUtils.clamp(-turnRate * 0.03, -0.18, 0.18) - roll) * ease;

      if (!mixer) {
        droop += ((awake ? 0 : 1) - droop) * (1 - Math.exp(-dt * 5));
        idleTime += dt;
        const still = (1 - ratio) * (1 - droop);
        const push = THREE.MathUtils.clamp((speed - lastSpeed) * 0.5 + (player.vel.y - lastFall) * 0.22, -3, 3);
        lastSpeed = speed;
        lastFall = player.vel.y;
        swing.vx -= push;
        swing.vz -= THREE.MathUtils.clamp(turnRate, -8, 8) * 0.04;
        for (let left = dt; left > 0; left -= 1 / 120) {
          const h = Math.min(left, 1 / 120);
          swing.vx += (-150 * swing.x - 7 * swing.vx) * h;
          swing.vz += (-150 * swing.z - 7 * swing.vz) * h;
          swing.x = THREE.MathUtils.clamp(swing.x + swing.vx * h, -0.8, 0.8);
          swing.z = THREE.MathUtils.clamp(swing.z + swing.vz * h, -0.8, 0.8);
        }
        antennas.forEach((a, i) => a.rotation.set(swing.x + droop * 0.9, 0, swing.z + (i ? 1 : -1) * (0.1 + droop * 0.5 + Math.sin(idleTime * 1.7 + i) * 0.05 * (1 - droop))));
        head?.rotation.set(droop * 0.3 - swing.x * 0.15, Math.sin(idleTime * 0.7) * 0.25 * still, Math.sin(idleTime * 0.45) * 0.06 * still);
      }

      if (mixer) {
        play(!player.grounded ? 'jump' : speed > 0.4 ? 'walk' : 'idle');
        mixer.update(dt);
      }
      if (actions.walk) {
        lean.rotation.set(0, 0, roll);
      } else {
        walk += speed * dt * 5.2;
        const amount = player.grounded ? ratio : 0;
        lean.rotation.set(pitch, 0, roll + Math.sin(walk) * 0.09 * amount);
        lean.position.y = Math.abs(Math.sin(walk)) * 0.05 * amount;
      }
    },
  };
}
