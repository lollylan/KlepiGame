// Zeichnet den Aktenkeller: Akten, Archivregal und den hungrigen Aktenvernichter. Das Licht selbst steuert main.js.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { createSheetViews } from './desk-view.js';
import { createBoard } from './office-view.js';
import { recordKinds } from './room-kinds.js';

const HALF = Math.PI / 2;
const FOLDERS = ['#c98d54', '#d8433b', '#3f9a58', '#e8833a', '#7a55c7', '#f2e06a'];

/** Archivregal voller Mappen, das Schild zeichnet createArchiveViews. */
export function drawArchiveShelf(b, params, seed = 0) {
  b.box(0.96, 1.3, 0.05, COLORS.tableDark, 0, 0.65, -0.37);
  for (const x of [-0.45, 0.45]) b.box(0.06, 1.3, 0.8, COLORS.table, x, 0.65, 0);
  for (const y of [0.05, 0.66, 1.27]) b.box(0.96, 0.07, 0.8, COLORS.table, 0, y, 0);
  for (let i = 0; i < 9; i++) {
    const h = 0.42 + ((seed + i * 3) % 4) * 0.03;
    b.box(0.07, h, 0.56, FOLDERS[(seed + i) % FOLDERS.length], -0.36 + i * 0.09, 0.09 + h / 2, 0);
    if (i < 4) b.box(0.07, h, 0.56, FOLDERS[(seed + i * 2 + 1) % FOLDERS.length], -0.36 + i * 0.09, 0.7 + h / 2, 0);
  }
  for (const x of [-0.36, 0.36]) b.box(0.05, 0.3, 0.05, COLORS.metal, x, 1.35, -0.17);
  b.soft(1.98, 0.84, 0.07, COLORS.ink, 0, 1.72, -0.13, null, 0.03);
}

/** Aktenmappe mit Reiter, beide Seiten gleich. */
function folderMesh(kindId, material) {
  const { farbe } = recordKinds.get(kindId);
  const b = new ShapeBuilder().box(0.66, 0.5, 0.05, farbe, 0, -0.02, 0).box(0.24, 0.1, 0.04, farbe, -0.18, 0.27, 0).box(0.6, 0.5, 0.03, COLORS.paper, 0.01, 0.02, 0);
  for (const s of [1, -1]) {
    b.box(0.36, 0.18, 0.01, COLORS.paper, 0, 0.03, s * 0.028);
    for (const y of [0.07, 0]) b.box(0.26, 0.025, 0.01, COLORS.ink, 0, y, s * 0.034);
  }
  return b.mesh(material);
}

function shredderBody(material) {
  const root = new THREE.Group();
  const b = new ShapeBuilder();
  for (const x of [-0.34, 0.34]) for (const z of [-0.26, 0.26]) b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12).rotateZ(HALF), COLORS.ink, x, 0.09, z);
  b.soft(0.86, 0.5, 0.7, '#4a5563', 0, 0.4, 0, null, 0.07).box(0.66, 0.34, 0.02, '#a9c0cc', 0, 0.36, 0.35);
  // Papierschnipsel hinter dem Sichtfenster
  for (let i = 0; i < 12; i++) b.box(0.04, 0.14 + (i % 3) * 0.05, 0.015, i % 4 ? COLORS.paper : '#f2a3b3', -0.28 + i * 0.05, 0.27 + (i % 2) * 0.03, 0.362, [0, 0, (i % 5) * 0.16 - 0.3]);
  root.add(b.mesh(material));
  // Oberteil klappt beim Beißen auf und zu
  const jaw = new THREE.Group();
  jaw.position.set(0, 0.66, -0.3);
  const top = new ShapeBuilder().soft(0.94, 0.34, 0.78, COLORS.virusDark, 0, 0.2, 0.3, null, 0.08).box(0.7, 0.04, 0.08, COLORS.ink, 0, 0.38, 0.3);
  for (let i = 0; i < 7; i++) top.add(new THREE.ConeGeometry(0.055, 0.14, 4), COLORS.paper, -0.36 + i * 0.12, 0, 0.62, [Math.PI, 0, 0]);
  for (const s of [-1, 1]) top.box(0.26, 0.06, 0.05, COLORS.ink, s * 0.2, 0.36, 0.7, [0, 0, s * 0.35]);
  jaw.add(top.mesh(material));
  const eyes = new THREE.MeshBasicMaterial({ color: COLORS.action });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), eyes);
    eye.position.set(s * 0.2, 0.24, 0.68);
    jaw.add(eye);
  }
  root.add(jaw);
  return { root, jaw, eyes };
}

export function createArchiveViews(level, group, material) {
  for (const block of level.blocks) if (block.type === 'archiveShelf') createBoard(block, group, { name: 'Archiv', farbe: '#7a4d28', bild: 'ordner' });
  const sheets = createSheetViews(level, group, {
    type: 'record', mesh: (kind) => folderMesh(kind, material), carried: 1.4,
    park: (rack, slot, turn, goal, pose) => {
      const x = 0.05 + (slot % 5) * 0.08;
      goal.set(rack.x + Math.cos(turn) * x, rack.y0 + 0.95, rack.z - Math.sin(turn) * x);
      pose.set(0, turn + HALF, 0);
    },
  });
  const shredders = level.blocks.filter((b) => b.type === 'shredder').map((block) => {
    const view = shredderBody(material);
    view.root.userData.moves = true;
    view.root.position.set(block.x, block.y0, block.z);
    group.add(view.root);
    return { block, ...view };
  });
  return (dt, state) => {
    sheets(dt, state);
    for (const v of shredders) {
      const s = state.shredders?.list.find((o) => o.block === v.block);
      if (!s) continue;
      const { time } = state;
      const shake = s.munching ? Math.sin(time * 60) * 0.02 : 0;
      v.root.position.set(s.x + shake, s.y0, s.z);
      const turn = Math.atan2(Math.sin(s.turn - v.root.rotation.y), Math.cos(s.turn - v.root.rotation.y));
      v.root.rotation.y += turn * (1 - Math.exp(-dt * 10));
      v.jaw.rotation.x = s.munching ? -0.2 - Math.sin(time * 22) * 0.2 : s.hunting ? -0.28 - Math.sin(time * 9) * 0.12 : s.pause ? 0 : -0.04;
      v.eyes.color.set(s.hunting ? '#ff3d95' : COLORS.action);
    }
  };
}
