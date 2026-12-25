// Licht, Schatten, Hintergrund und die Grafikstufen „hoch“ und „sparsam“.
// „auto“ beginnt mit hoch und nimmt nach und nach etwas weg, wenn der Rechner nicht hinterherkommt.
import * as THREE from 'three';
import { LOOKS, rendering } from './shapes.js';
import { VOID } from './digital-view.js';

const SHADOW_SIZE = 2048;
const SLOW = 0.021;   // Sekunden je Bild, ab denen gespart wird (unter etwa 48 Bildern je Sekunde)
const MOODS = {
  normal: { background: ['#3f6f8d', '#16293d'], sky: '#fff3e0', ground: '#7f97ad', lamp: '#ffe9c4', rim: '#9cc4ff' },
  digital: { background: null, sky: '#f1fffc', ground: '#2c6b78', lamp: '#fff1d8', rim: '#6ff0e0' },
  dark: { background: ['#141c26', '#05080c'], sky: '#fff3e0', ground: '#7f97ad', lamp: '#ffe9c4', rim: '#5f86c8' },
  abrechnung: { background: ['#4a4a7d', '#14152b'], sky: '#f3e9ff', ground: '#6f6f9c', lamp: '#ffd9c4', rim: '#ff7f9a' },
  serverraum: { background: ['#3d5f8c', '#101f38'], sky: '#eef4ff', ground: '#7388a8', lamp: '#fff0dc', rim: '#7fb0ff' },
  toilette: { background: ['#47808a', '#142f3a'], sky: '#fffbe9', ground: '#7fa8a8', lamp: '#fff0cf', rim: '#9ff0ff' },
};

/** Weicher Verlauf als Hintergrund, in der Mitte heller. */
function backdrop([inner, outer]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 118, 10, 128, 128, 185);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Kleine Studioumgebung, die sich in Klepis Gehäuse und Brille spiegelt. */
function studio(renderer) {
  const scene = new THREE.Scene();
  const panel = (color, strength, w, h, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const { position } = room.geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const low = new THREE.Color('#5d6f80');
  const high = new THREE.Color('#dfe6ea');
  const mixed = new THREE.Color();
  for (let i = 0; i < position.count; i++) mixed.lerpColors(low, high, THREE.MathUtils.smoothstep(position.getY(i), -12, 16)).toArray(colors, i * 3);
  room.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(room);
  panel('#fff0d6', 9, 7, 5, -7, 10, 6);
  panel('#cfe2ff', 4, 4, 8, 12, 5, 2);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.03);
  generator.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return texture;
}

export function createLighting(renderer, scene, settings) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const sky = new THREE.HemisphereLight('#fff6e6', '#8fa9bd', 2);
  const lamp = new THREE.DirectionalLight('#fff1d8', 2);
  const rim = new THREE.DirectionalLight('#9cc4ff', 0.7);
  lamp.position.set(-5, 11, 7);
  rim.position.set(7, 5, -9);
  lamp.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.radius = 3.5;
  // Im Aktenkeller leuchtet nur Klepi: ein Schein um ihn herum und ein Lichtkegel nach vorn
  const glow = new THREE.PointLight('#bff4ff', 0, 6, 1.2);
  const beam = new THREE.SpotLight('#fff3cf', 0, 13, 0.62, 0.7, 1);
  // Zu zweit leuchtet auch der zweite Klepi
  const glow2 = new THREE.PointLight('#ffe9b0', 0, 6, 1.2);
  const beam2 = new THREE.SpotLight('#fff3cf', 0, 13, 0.62, 0.7, 1);
  glow.visible = beam.visible = glow2.visible = beam2.visible = false;
  scene.add(sky, lamp, lamp.target, rim, glow, beam, beam.target, glow2, beam2, beam2.target);
  scene.environment = studio(renderer);
  const pictures = new Map();

  let theme = null;
  let dark = false;
  let brightness = 1; // 0 finster, 1 das Licht brennt
  let ratio = 1;
  let saved = 0;      // wie viele Sparschritte „auto“ schon gemacht hat
  let sum = 0;
  let count = 0;
  const fine = () => settings.values.grafik !== 'sparsam' && saved < 3;
  const shadows = () => settings.values.grafik !== 'sparsam' && saved < 2 && theme !== 'digital';

  const base = () => ({ sky: fine() ? 1.15 : 1.7, lamp: fine() ? 2.25 : 1.75, rim: 0.75 });
  function applyQuality() {
    const best = Math.min(devicePixelRatio, settings.values.grafik === 'sparsam' ? 1 : 1.5);
    ratio = Math.max(0.6, best * [1, 0.85, 0.85, 0.75, 0.62][Math.min(4, saved)]);
    renderer.setPixelRatio(ratio);
    rendering.fine = fine(); // gilt für den nächsten Raum
    const cast = shadows();
    if (lamp.castShadow !== cast) {
      lamp.castShadow = renderer.shadowMap.enabled = cast;
      scene.traverse((o) => { if (o.material) for (const m of [o.material].flat()) m.needsUpdate = true; });
    }
    scene.environmentIntensity = fine() ? 0.42 : 0;
    const b = base();
    Object.assign(sky, { intensity: b.sky });
    Object.assign(lamp, { intensity: b.lamp });
    Object.assign(rim, { intensity: b.rim });
  }
  settings.onChange((key) => {
    if (key !== 'grafik') return;
    saved = 0;
    applyQuality();
  });
  applyQuality();

  return {
    get dark() { return dark; },
    get info() { return { ratio, saved, fine: fine(), shadows: lamp.castShadow }; },
    /** Neuer Raum: Farben, Schattenbereich und wer Schatten wirft. */
    enter(level, group) {
      theme = level.theme;
      dark = !!LOOKS[theme]?.dark;
      brightness = dark ? 0 : 1;
      const mood = MOODS[theme] ?? (dark ? MOODS.dark : MOODS.normal);
      const key = MOODS[theme] ? theme : dark ? 'dark' : 'normal';
      if (mood.background && !pictures.has(key)) pictures.set(key, backdrop(mood.background));
      scene.background = mood.background ? pictures.get(key) : new THREE.Color(VOID);
      sky.color.set(mood.sky);
      sky.groundColor.set(mood.ground);
      lamp.color.set(mood.lamp);
      rim.color.set(mood.rim);
      glow.visible = beam.visible = dark;
      glow2.visible = beam2.visible = false;
      applyQuality();
      // Der Schatten deckt genau den Raum ab, so bleibt er scharf
      const xs = level.blocks.map((b) => b.x);
      const zs = level.blocks.map((b) => b.z);
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      const reach = Math.hypot(x1 - x0, z1 - z0) / 2 + 1.5;
      const middle = lamp.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
      lamp.position.set(middle.x - 7, 16, middle.z + 9);
      Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 45 });
      lamp.shadow.camera.updateProjectionMatrix();
      this.shade(group);
    },
    /** Alles Feste wirft und empfängt Schatten, Leuchtendes und Durchsichtiges nicht. */
    shade(group, cast = true) {
      group.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const solid = !o.material.transparent && !o.material.isMeshBasicMaterial;
        o.castShadow = solid && cast;
        o.receiveShadow = solid;
      });
    },
    /** Licht im Keller: Die Zeitschaltuhr läuft ab, zuletzt flackert die Lampe. */
    update(dt, { left }, heading, shown, inMenu, second = null) {
      if (!dark) return;
      glow2.visible = beam2.visible = !!second;
      const flicker = left < 1.6 && Math.sin(left * 23) > 0.3 ? 0.35 : 1;
      const goal = inMenu ? 0.55 : left > 0 ? flicker : 0;
      brightness += (goal - brightness) * (1 - Math.exp(-dt * 14));
      const b = base();
      sky.intensity = 0.14 + brightness * b.sky * 0.9;
      lamp.intensity = 0.05 + brightness * b.lamp * 0.8;
      rim.intensity = 0.12 + brightness * 0.6;
      scene.environmentIntensity = fine() ? 0.05 + brightness * 0.3 : 0;
      glow.intensity = 5 * (1 - brightness * 0.8);
      beam.intensity = 30 * (1 - brightness * 0.8);
      glow.position.set(shown.x, shown.y + 1.7, shown.z + 0.5);
      beam.position.set(shown.x, shown.y + 1.15, shown.z);
      beam.target.position.set(shown.x + Math.sin(heading) * 4, shown.y + 0.1, shown.z + Math.cos(heading) * 4);
      if (!second) return;
      glow2.intensity = glow.intensity;
      beam2.intensity = beam.intensity;
      glow2.position.set(second.shown.x, second.shown.y + 1.7, second.shown.z + 0.5);
      beam2.position.set(second.shown.x, second.shown.y + 1.15, second.shown.z);
      beam2.target.position.set(second.shown.x + Math.sin(second.heading) * 4, second.shown.y + 0.1, second.shown.z + Math.cos(second.heading) * 4);
    },
    /** Misst die Bildzeit. Ist „auto“ gewählt und der Rechner zu langsam, wird eine Stufe gespart. */
    measure(dt) {
      if (dt >= 0.1) return;
      sum += dt;
      if (++count < 75) return;
      const slow = sum / count > SLOW;
      sum = count = 0;
      if (!slow || settings.values.grafik === 'hoch' || saved >= 4) return;
      saved++;
      applyQuality();
    },
  };
}
