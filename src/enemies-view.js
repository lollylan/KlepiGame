// Zeichnet die Gegner. Bisher: Virenrasen mit grimmigen kleinen Viren.
import * as THREE from 'three';
import { ShapeBuilder, COLORS, worldMaterial } from './shapes.js';
import { WARN_TIME } from './enemies.js';

export function createVirusView(level, virusField) {
  const group = new THREE.Group();
  const cs = level.cellSize;

  const carpet = new ShapeBuilder();
  for (const c of virusField.cells) carpet.place(c.x, c.y1 + 0.008, c.z).add(new THREE.PlaneGeometry(cs, cs).rotateX(-Math.PI / 2), COLORS.slime);
  const carpetMaterial = worldMaterial({ transparent: true, depthWrite: false });
  const carpetMesh = carpet.mesh(carpetMaterial);
  carpetMesh.renderOrder = -1;
  group.add(carpetMesh);

  // Zwei Viren pro freiem Feld, unter Möbeln keine
  const spots = [];
  for (const c of virusField.cells) {
    if (!level.isTop(c)) continue;
    for (let i = 0; i < 2; i++) {
      const n = Math.abs(Math.sin(c.row * 91.7 + c.col * 47.3 + i * 13.1));
      const n2 = (n * 97) % 1;
      spots.push({
        x: c.x + (i ? 0.23 : -0.23) * cs + (n - 0.5) * 0.16, y: c.y1, z: c.z + (i ? 0.2 : -0.2) * cs + (n2 - 0.5) * 0.2,
        size: 0.13 + n2 * 0.08, phase: n * 6.28, delay: n2 * 0.45,
      });
    }
  }
  const body = new ShapeBuilder().add(new THREE.IcosahedronGeometry(1, 1), COLORS.virus);
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const euler = new THREE.Euler();
  const spikes = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const seen = new Set();
  for (let i = 0; i < spikes.count; i++) {
    dir.fromBufferAttribute(spikes, i).normalize();
    const id = dir.toArray().map((v) => v.toFixed(2)).join();
    if (seen.has(id)) continue;
    seen.add(id);
    euler.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    body.add(new THREE.CylinderGeometry(0.2, 0.09, 0.5, 5), COLORS.virusDark, dir.x * 1.18, dir.y * 1.18, dir.z * 1.18, euler.toArray().slice(0, 3));
  }
  for (const s of [-1, 1]) {
    body.add(new THREE.IcosahedronGeometry(0.3, 1), COLORS.paper, s * 0.36, 0.2, 0.84);
    body.add(new THREE.IcosahedronGeometry(0.15, 0), COLORS.ink, s * 0.33, 0.18, 1.08);
    body.box(0.52, 0.12, 0.14, COLORS.virusDark, s * 0.36, 0.52, 0.96, [0, 0, s * 0.45]);
  }
  const viruses = new THREE.InstancedMesh(body.build(), worldMaterial(), Math.max(1, spots.length));
  viruses.count = spots.length;
  viruses.frustumCulled = false;
  group.add(viruses);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let hidden = false;

  return {
    group,
    /** second: zu zweit der andere Klepi. Jedes Virus schaut den an, der ihm näher ist. */
    update(time, robot, second = null) {
      const { strength, airing } = virusField;
      const warn = airing > 0 && airing < WARN_TIME ? 0.5 + 0.5 * Math.sin(time * 14) : 0;
      carpetMaterial.opacity = 0.85 * strength + 0.4 * warn * (1 - strength);
      carpetMesh.visible = carpetMaterial.opacity > 0.01;
      if (strength === 0 && !warn && hidden) return;
      hidden = strength === 0 && !warn;
      viruses.visible = !hidden;
      if (hidden) return;
      spots.forEach((s, i) => {
        const grow = Math.min(1, Math.max(0, strength * 1.45 - s.delay));
        const size = s.size * Math.max(grow, warn * 0.35);
        const hop = Math.abs(Math.sin(time * 2.4 + s.phase)) * 0.07;
        pos.set(s.x, s.y + s.size * 1.05 + hop + (1 - grow) * (warn ? 0 : 0.7), s.z);
        const near = second && Math.hypot(second.x - s.x, second.z - s.z) < Math.hypot(robot.x - s.x, robot.z - s.z) ? second : robot;
        q.setFromAxisAngle(up, Math.atan2(near.x - s.x, near.z - s.z));
        scale.setScalar(Math.max(0.0001, size));
        viruses.setMatrixAt(i, m.compose(pos, q, scale));
      });
      viruses.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    },
  };
}
