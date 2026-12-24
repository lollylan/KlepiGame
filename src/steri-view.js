// Zeichnet den Aufbereitungsraum: Instrumente, Stationen und die laufenden Pfeile auf den Förderbändern.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { createSheetViews } from './desk-view.js';
import { createBoard, drawCounter } from './office-view.js';
import { stationKinds } from './room-kinds.js';
import { beltSpeed } from './belts.js';

const HALF = Math.PI / 2;

/** Arbeitsschrank, obendrauf ein Becken. Das Schild zeichnet createSteriViews. */
export function drawStation(b, params) {
  drawCounter(b, stationKinds.get(params.kind).farbe);
  b.soft(0.98, 0.08, 0.76, COLORS.metal, 0, 1.1, 0, null, 0.03).soft(0.66, 0.04, 0.4, COLORS.robotDark, 0, 1.135, 0.12, null, 0.02);
}

/** look: 1 Schere, 2 Pinzette, 3 Nadelhalter. Aufrecht, von beiden Seiten gleich. */
function instrumentMesh(look, material) {
  const b = new ShapeBuilder();
  const steel = '#aebcc8';
  if (look === 2) {
    for (const s of [-1, 1]) b.box(0.07, 0.78, 0.07, steel, s * 0.07, 0, 0, [0, 0, s * 0.13]);
    b.soft(0.12, 0.14, 0.09, COLORS.metal, 0, -0.38, 0, null, 0.03);
  } else {
    const jaw = look === 3 ? 0.26 : 0.42;
    for (const s of [-1, 1]) {
      b.box(look === 3 ? 0.09 : 0.075, jaw, 0.05, steel, s * 0.05, 0.05 + jaw / 2, s * 0.02, [0, 0, -s * 0.16]);
      b.box(0.06, 0.34, 0.05, steel, s * 0.075, -0.12, s * 0.02, [0, 0, s * 0.34]);
      b.add(new THREE.TorusGeometry(0.11, 0.032, 8, 20), look === 3 ? COLORS.action : steel, s * 0.17, -0.36, 0);
    }
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12).rotateX(HALF), COLORS.metal, 0, 0.04, 0);
  }
  return b.mesh(material);
}

export function createSteriViews(level, group, material) {
  const cs = level.cellSize;
  for (const block of level.blocks) if (block.type === 'station') createBoard(block, group, stationKinds.get(block.params.kind));
  const sheets = createSheetViews(level, group, {
    type: 'instrument', mesh: (kind, block) => instrumentMesh(block.params.look ?? 1, material), carried: 1.4,
    park: (rack, slot, turn, goal, pose) => {
      const x = ((slot % 3) - 1) * 0.28;
      goal.set(rack.x + Math.cos(turn) * x, rack.y0 + 1.24, rack.z - Math.sin(turn) * x);
      pose.set(-HALF, 0, turn);
    },
  });
  const belts = level.blocks.filter((b) => b.type === 'belt');
  if (!belts.length) return sheets;
  // Drei Pfeile je Feld, sie wandern mit dem Tempo des Bands
  const COUNT = 2;
  const chevron = new ShapeBuilder();
  for (const s of [-1, 1]) chevron.box(0.3, 0.012, 0.09, COLORS.paper, s * 0.1, 0, -0.06, [0, s * 0.75, 0]);
  const arrows = new THREE.InstancedMesh(chevron.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), belts.length * COUNT);
  arrows.frustumCulled = false;
  group.add(arrows);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const shift = new Map(belts.map((b) => [b, 0]));
  return (dt, state) => {
    sheets(dt, state);
    belts.forEach((block, i) => {
      const back = state.belts?.turned.has(block.params.id);
      const turn = block.facing * HALF + (back ? Math.PI : 0);
      const moved = (shift.get(block) + dt * beltSpeed(block.params)) % 1;
      shift.set(block, moved);
      q.setFromAxisAngle(up, turn);
      for (let k = 0; k < COUNT; k++) {
        const along = ((moved + k / COUNT) % 1) - 0.5;
        pos.set(block.x + Math.sin(turn) * along * cs, block.y1 + 0.008, block.z + Math.cos(turn) * along * cs);
        arrows.setMatrixAt(i * COUNT + k, m.compose(pos, q, scale.setScalar(cs * 0.95)));
      }
    });
    arrows.instanceMatrix.needsUpdate = true;
  };
}
