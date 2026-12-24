// Zeichnet das Impfzimmer: Fläschchen, Kühlakkus, Heizlüfter mit ihrer warmen Luft und den Kühlschrank.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { createSheetViews } from './desk-view.js';
import { sign } from './lab-view.js';
import { createBoard } from './office-view.js';
import { signColor } from './tube-kinds.js';
import { vaccineKinds } from './room-kinds.js';
import { HEAT_RANGE } from './cold-chain.js';

const HALF = Math.PI / 2;
const ICE = '#8fd3e8';

/** Kühlschrank mit Glastür, dahinter Fächer für die Fläschchen. Das Schild mit der Schneeflocke zeichnet createColdViews. */
export function drawVaccineFridge(b) {
  b.box(0.96, 1.3, 0.06, COLORS.robot, 0, 0.65, -0.37);
  for (const x of [-0.45, 0.45]) b.box(0.06, 1.3, 0.8, COLORS.robot, x, 0.65, 0);
  for (const y of [0.05, 1.27]) b.box(0.96, 0.1, 0.8, COLORS.robot, 0, y, 0);
  for (const y of [0.45, 0.85]) b.box(0.84, 0.03, 0.7, ICE, 0, y, 0);
  b.box(0.84, 1.1, 0.02, '#cdeaf2', 0, 0.66, -0.33).box(0.05, 0.5, 0.06, COLORS.metal, 0.38, 0.7, 0.42);
  for (const x of [-0.36, 0.36]) b.box(0.05, 0.3, 0.05, COLORS.metal, x, 1.35, -0.17);
  b.soft(1.98, 0.84, 0.07, COLORS.ink, 0, 1.72, -0.13, null, 0.03);
}

function vialMesh(kindId, material) {
  const { farbe, zeichen } = vaccineKinds.get(kindId);
  const b = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.19, 0.19, 0.42, 18), '#dcecf0', 0, -0.06, 0)
    .add(new THREE.CylinderGeometry(0.196, 0.196, 0.26, 18), COLORS.paper, 0, -0.08, 0)
    .add(new THREE.CylinderGeometry(0.1, 0.17, 0.08, 18), '#dcecf0', 0, 0.19, 0)
    .add(new THREE.CylinderGeometry(0.14, 0.14, 0.13, 18), farbe, 0, 0.28, 0);
  for (const s of [1, -1]) {
    sign(b, zeichen, 0.11, farbe, 0, -0.08, s * 0.2, true);
    sign(b, zeichen, 0.05, signColor(farbe), 0, -0.08, s * 0.212, true);
  }
  return b.mesh(material);
}

export function createColdViews(level, group, material) {
  const cs = level.cellSize;
  const updates = [];
  for (const block of level.blocks) if (block.type === 'vaccineFridge') createBoard(block, group, { name: 'Impf\u00adstoffe', farbe: '#2f6f8f', bild: 'flocke' });
  updates.push(createSheetViews(level, group, {
    type: 'vaccine', mesh: (kind) => vialMesh(kind, material), carried: 1.62,
    upright: true,
    park: (rack, slot, turn, goal, pose) => {
      const x = ((slot % 3) - 1) * 0.26;
      goal.set(rack.x + Math.cos(turn) * x + Math.sin(turn) * 0.05, rack.y0 + (slot < 3 ? 0.68 : 1.08), rack.z - Math.sin(turn) * x + Math.cos(turn) * 0.05);
      pose.set(0, turn, 0);
    },
  }));

  for (const block of level.blocks.filter((b) => b.type === 'coolPack')) {
    const root = new THREE.Group();
    root.userData.moves = true;
    const b = new ShapeBuilder().soft(0.5, 0.36, 0.16, ICE, 0, 0, 0, null, 0.07);
    for (const s of [1, -1]) for (const a of [0, Math.PI / 3, -Math.PI / 3]) b.box(0.035, 0.26, 0.012, COLORS.paper, 0, 0, s * 0.083, [0, 0, a]);
    root.add(b.mesh(material));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: '#4bb8dc', transparent: true, opacity: 0.95, depthWrite: false }));
    ring.position.set(block.x, block.y0 + 0.03, block.z);
    group.add(root, ring);
    updates.push((dt, { time, cold }) => {
      const away = cold?.packs.find((p) => p.block === block)?.away ?? 0;
      const size = away > 0.5 ? 0 : 1 - away * 2;
      root.visible = ring.visible = size > 0;
      root.scale.setScalar(Math.max(0.01, size));
      root.position.set(block.x, block.y0 + 0.5 + Math.sin(time * 2.2 + block.col) * 0.06, block.z);
      root.rotation.y = Math.sin(time * 1.2 + block.row) * 0.6;
    });
  }

  const heaters = level.blocks.filter((b) => b.type === 'heater');
  if (heaters.length) {
    const WISPS = 9;
    const heat = new THREE.InstancedMesh(new THREE.TorusGeometry(0.16, 0.035, 5, 12, Math.PI * 1.2), new THREE.MeshBasicMaterial({ color: '#ff8a5c', transparent: true, opacity: 0.55, depthWrite: false }), heaters.length * WISPS);
    heat.frustumCulled = false;
    group.add(heat);
    for (const h of heaters) {
      group.add(place(new ShapeBuilder()
        .soft(0.6, 0.72, 0.42, COLORS.robotDark, 0, 0.44, 0, null, 0.08).box(0.46, 0.46, 0.03, '#ff7a4a', 0, 0.48, 0.21)
        .box(0.5, 0.05, 0.05, COLORS.virusDark, 0, 0.36, 0.23).box(0.5, 0.05, 0.05, COLORS.virusDark, 0, 0.48, 0.23).box(0.5, 0.05, 0.05, COLORS.virusDark, 0, 0.6, 0.23)
        .add(new THREE.TorusGeometry(0.14, 0.03, 6, 16, Math.PI), COLORS.ink, 0, 0.8, 0).mesh(material), h));
      const zone = new THREE.Mesh(new THREE.CircleGeometry(HEAT_RANGE * cs, 40).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: '#ff7a4a', transparent: true, opacity: 0.2, depthWrite: false }));
      zone.position.set(h.x, h.y0 + 0.02, h.z);
      group.add(zone);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    updates.push((dt, { time }) => {
      heaters.forEach((h, i) => {
        for (let k = 0; k < WISPS; k++) {
          const t = (time * 0.45 + k * 0.618) % 1;
          const a = k * 2.4;
          const far = 0.4 + ((k * 37) % 10) * 0.17;
          pos.set(h.x + Math.cos(a) * far, h.y0 + 0.25 + t * 1.3, h.z + Math.sin(a) * far);
          heat.setMatrixAt(i * WISPS + k, m.compose(pos, q.setFromEuler(e.set(0, time + k, HALF)), scale.setScalar(Math.sin(t * Math.PI))));
        }
      });
      heat.instanceMatrix.needsUpdate = true;
    });
  }
  return (dt, state) => { for (const update of updates) update(dt, state); };
}
const place = (mesh, block) => {
  mesh.position.set(block.x, block.y0, block.z);
  mesh.rotation.y = block.facing * HALF;
  return mesh;
};
