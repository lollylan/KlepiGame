// Zeichnet, was sich im Labor bewegt: Röhrchen, Schilder der Ständer und die Zentrifuge.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { SHAPES, signColor, tubeKind } from './tube-kinds.js';
import { CUPS, CUP_RADIUS, centrifugeSize } from './machines.js';

const HALF = Math.PI / 2;
const TUBE = 0.62; // Länge eines Röhrchens
const SLOTS = 4;   // Plätze je Ständer
const TURN_FOR = { 3: 0, 4: Math.PI / 4 };

/** Flaches Zeichen der Sorte, zusätzlich zur Farbe: hilft bei Farbschwäche. Liegt waagerecht, upright stellt es auf. */
export function sign(b, shape, size, color, x, y, z, upright = false) {
  const sides = SHAPES[shape];
  const geo = new THREE.CylinderGeometry(size, size, 0.02, sides).rotateY((TURN_FOR[sides] ?? 0) + (sides === 3 ? Math.PI : 0));
  if (upright) geo.rotateX(HALF);
  return b.add(geo, color, x, y, z);
}

function tubeMesh(kindId, material) {
  const kind = tubeKind(kindId);
  const b = new ShapeBuilder();
  b.add(new THREE.CylinderGeometry(0.1, 0.1, TUBE - 0.2, 12), '#dcecf0', 0, TUBE / 2, 0);
  b.add(new THREE.SphereGeometry(0.1, 12, 5, 0, Math.PI * 2, HALF, HALF), '#dcecf0', 0, 0.1, 0);
  b.add(new THREE.CylinderGeometry(0.104, 0.104, 0.2, 12), COLORS.paper, 0, 0.32, 0);
  b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.17, 14), kind.farbe, 0, TUBE - 0.06, 0);
  sign(b, kind.zeichen, 0.1, signColor(kind.farbe), 0, TUBE + 0.03, 0);
  return b.mesh(material);
}

/** tasks ist im Editor und auf den kleinen Bildern leer, dann liegen alle Röhrchen an ihrem Platz. */
export function createTubeViews(level, group, material) {
  const byBlock = new Map();
  for (const block of level.blocks.filter((o) => o.type === 'tube')) {
    const root = new THREE.Group();
    root.userData.moves = true;
    const mesh = tubeMesh(block.params.kind, material);
    // Heller Ring am Boden: Hier liegt etwas zum Mitnehmen
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.38, 28).rotateX(-HALF),
      new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    ring.position.y = 0.03;
    root.add(mesh, ring);
    root.position.set(block.x, block.y0, block.z);
    group.add(root);
    byBlock.set(block, { root, mesh, ring, phase: (block.row * 3 + block.col) % 6, flight: 1, last: 'lying', from: new THREE.Vector3() });
  }
  const goal = new THREE.Vector3();
  return {
    update(dt, { time, tasks, robot }) {
      for (const [block, v] of byBlock) {
        const tube = tasks.tubes?.find((t) => t.block === block);
        const state = tube?.state ?? 'lying';
        if (state !== v.last) { v.from.copy(v.root.position); v.flight = 0; v.last = state; }
        v.flight = Math.min(1, v.flight + dt * 3.2);
        const ease = 1 - (1 - v.flight) ** 3;
        v.ring.visible = state === 'lying';
        v.mesh.rotation.set(0, 0, 0);
        v.mesh.position.y = 0;
        if (state === 'lying') {
          goal.set(block.x, block.y0, block.z);
          v.mesh.position.y = 0.14 + Math.sin(time * 2.4 + v.phase) * 0.05;
          v.mesh.rotation.set(0.32, time * 0.9 + v.phase, 0);
        } else if (state === 'carried' && robot) {
          goal.set(robot.x, robot.y + 1.42 + Math.sin(time * 5) * 0.025, robot.z);
        } else if (state === 'sorted') {
          const turn = tube.rack.facing * HALF;
          const x = (tube.slot % SLOTS - (SLOTS - 1) / 2) * 0.2;
          goal.set(tube.rack.x + Math.cos(turn) * x + Math.sin(turn) * 0.14, tube.rack.y0 + 0.36, tube.rack.z - Math.sin(turn) * x + Math.cos(turn) * 0.14);
        }
        v.root.position.lerpVectors(v.from, goal, ease);
        if (v.flight < 1) v.root.position.y += Math.sin(v.flight * Math.PI) * 0.5;
      }
    },
  };
}

/** Ständer: weißes Gestell mit Löchern, dahinter ein großes Schild in der Kappenfarbe. */
export function drawRack(b, params) {
  const kind = tubeKind(params.kind);
  b.soft(0.94, 0.3, 0.7, COLORS.robot, 0, 0.15, 0.05, null, 0.04);
  b.box(0.88, 0.05, 0.3, kind.farbe, 0, 0.62, 0.14);
  for (const x of [-0.42, 0.42]) b.box(0.04, 0.36, 0.28, COLORS.metal, x, 0.46, 0.14);
  for (let i = 0; i < SLOTS; i++) b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 10), COLORS.ink, (i - (SLOTS - 1) / 2) * 0.2, 0.646, 0.14);
  b.box(0.07, 1.1, 0.05, COLORS.metal, 0, 0.75, -0.24);
  // Schild von beiden Seiten lesbar, falls die Kamera gedreht ist
  b.soft(0.86, 0.7, 0.07, kind.farbe, 0, 1.42, -0.24, null, 0.03);
  for (const z of [-0.2, -0.28]) sign(b, kind.zeichen, 0.24, signColor(kind.farbe), 0, 1.42, z, true);
}

export function createCentrifugeView(block, cs, group, material) {
  const { radius, height, turn } = centrifugeSize(block.params);
  const base = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.42, 0.5, Math.max(0.2, height - 0.1), 20), COLORS.robot, 0, Math.max(0.2, height - 0.1) / 2, 0)
    .add(new THREE.CylinderGeometry(0.43, 0.43, 0.06, 20), COLORS.robotDark, 0, 0.1, 0)
    .mesh(material);
  base.position.set(block.x, block.y0, block.z);
  const rotor = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.34, 0.4, 0.2, 20), COLORS.metal, 0, height, 0)
    .add(new THREE.SphereGeometry(0.24, 16, 6, 0, Math.PI * 2, 0, HALF), COLORS.robotDark, 0, height + 0.1, 0);
  for (let i = 0; i < CUPS; i++) {
    const a = (i / CUPS) * Math.PI * 2;
    rotor.box(radius, 0.07, 0.14, COLORS.metal, (Math.cos(a) * radius) / 2, height - 0.2, (-Math.sin(a) * radius) / 2, [0, a, 0]);
    const [x, z] = [Math.cos(a) * radius, -Math.sin(a) * radius];
    rotor.add(new THREE.CylinderGeometry(CUP_RADIUS, CUP_RADIUS, 0.1, 24), COLORS.chair, x, height - 0.05, z);
    rotor.add(new THREE.CylinderGeometry(CUP_RADIUS - 0.08, CUP_RADIUS - 0.2, 0.22, 20), COLORS.robotDark, x, height - 0.21, z);
    rotor.add(new THREE.TorusGeometry(CUP_RADIUS - 0.16, 0.02, 4, 24).rotateX(HALF), '#4b8ade', x, height, z);
    // Pfeil in Fahrtrichtung
    const ahead = a + turn * HALF;
    const [tipX, tipZ] = [x + Math.cos(ahead) * 0.2, z - Math.sin(ahead) * 0.2];
    for (const back of [ahead + 2.3, ahead - 2.3]) rotor.box(0.34, 0.012, 0.08, COLORS.paper, tipX + Math.cos(back) * 0.15, height + 0.006, tipZ - Math.sin(back) * 0.15, [0, back, 0]);
  }
  const spin = rotor.mesh(material);
  spin.userData.moves = true;
  spin.position.set(block.x, block.y0, block.z);
  for (const m of [base, spin]) m.scale.setScalar(cs);
  group.add(base, spin);
  return (machines) => { spin.rotation.y = machines?.centrifuges.find((c) => c.block === block)?.angle ?? 0; };
}

/** Glashaube über dem Dateiteil, solange noch Röhrchen fehlen. */
export function createDome() {
  const root = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 20, 10, 0, Math.PI * 2, 0, HALF),
    new THREE.MeshLambertMaterial({ color: '#bfe6ee', transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }),
  );
  glass.scale.y = 2.1;
  glass.position.y = 0.08;
  root.add(glass, new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.66, 0.7, 0.08, 24, 1, true), COLORS.ink, 0, 0.04, 0)
    .add(new THREE.SphereGeometry(0.09, 10, 8), COLORS.ink, 0, 1.44, 0)
    .mesh(new THREE.MeshLambertMaterial({ vertexColors: true })));
  return root;
}
