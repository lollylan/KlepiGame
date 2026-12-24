// Verfolgerkamera: fester Blick in den Raum, drehbar, weicht Wänden aus.
import * as THREE from 'three';

const PIVOT_HEIGHT = 0.55; // Blickpunkt über der Robotermitte
const LOOK_AHEAD = 0.17;   // Anteil des Abstands, um den die Kamera nach vorn schaut: mehr Raum, weniger Rückwand
const STEEPER = [0, 0.2, 0.4, 0.6, 0.8]; // Bogenmaß, um das die Kamera notfalls steiler schaut
const MAX_PITCH = 1.35;
const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));

export function createFollowCamera(clearance) {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 80);
  const pivot = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const focus = new THREE.Vector3();
  let yaw = 0;
  let yawGoal = 0;
  let pitchOffset = 0;
  let pitch = 0.6;
  let distance = 7;
  let groundY = 0;

  const direction = (p) => dir.set(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p));

  /** Dreht auf dem kürzesten Weg zurück in den normalen Blick. */
  function center() {
    yawGoal = Math.round(yawGoal / (Math.PI * 2)) * Math.PI * 2;
    pitchOffset = 0;
  }

  function update(dt, position, player, input, tuning) {
    if (input.camReset) center();
    yawGoal += input.dragYaw - input.camX * 2.4 * dt;
    pitchOffset = THREE.MathUtils.clamp(pitchOffset + input.camY * 1.2 * dt + input.dragPitch, -0.45, 0.6);
    yaw = damp(yaw, yawGoal, 14, dt);

    // Höhe folgt vor allem der Standfläche, damit das Bild bei jedem Hüpfer ruhig bleibt
    if (player.grounded || position.y < groundY) groundY = position.y;
    const targetY = groundY + PIVOT_HEIGHT + Math.max(0, position.y - groundY) * 0.35;
    // Nach dem Zurücksetzen kann eine Wand zwischen altem und neuem Punkt liegen: dann umschneiden statt hindurchgleiten
    dir.set(position.x - pivot.x, 0, position.z - pivot.z);
    const gap = dir.length();
    if (gap > 0.5 && clearance(pivot, dir.divideScalar(gap), gap) < gap - 0.01) {
      pivot.x = position.x;
      pivot.z = position.z;
      distance = tuning.kameraabstand; // wird unten sofort auf die freie Strecke gekürzt
    }
    pivot.x = damp(pivot.x, position.x, 11, dt);
    pivot.z = damp(pivot.z, position.z, 11, dt);
    pivot.y = damp(pivot.y, targetY, 6, dt);

    // Ist eine Wand im Weg, erst steiler von oben schauen und nur im Notfall näher heran
    const wanted = tuning.kameraabstand;
    const base = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(tuning.kamerawinkel) + pitchOffset, 0.12, MAX_PITCH);
    let bestPitch = base;
    let bestFree = -1;
    for (const extra of STEEPER) {
      const p = Math.min(MAX_PITCH, base + extra);
      const free = clearance(pivot, direction(p), wanted);
      if (free > bestFree + 0.05) { bestFree = free; bestPitch = p; }
      if (free >= wanted - 0.01) break;
    }
    pitch = damp(pitch, bestPitch, 5, dt);
    const free = clearance(pivot, direction(pitch), wanted);
    // Heran sofort (sonst sähe man durch die Wand), zurück langsam (sonst ruckelt es)
    distance = free < distance ? free : damp(distance, free, 4, dt);

    camera.position.copy(pivot).addScaledVector(direction(pitch), distance);
    const ahead = distance * LOOK_AHEAD;
    camera.lookAt(focus.set(pivot.x - Math.sin(yaw) * ahead, pivot.y, pivot.z - Math.cos(yaw) * ahead));
  }

  return {
    camera, update, center,
    get yaw() { return yaw; },
    get distance() { return distance; },
    snap(position, player, tuning) {
      yaw = yawGoal = pitchOffset = 0;
      groundY = position.y;
      pivot.set(position.x, position.y + PIVOT_HEIGHT, position.z);
      pitch = THREE.MathUtils.degToRad(tuning.kamerawinkel);
      distance = tuning.kameraabstand;
      update(0, position, player, { camX: 0, camY: 0, dragYaw: 0, dragPitch: 0 }, tuning);
    },
    resize(aspect) {
      camera.aspect = aspect;
      camera.fov = aspect < 1.2 ? 62 : 50;
      camera.updateProjectionMatrix();
    },
  };
}
