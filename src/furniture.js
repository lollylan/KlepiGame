// Aussehen der Möbel, jeweils um die Feldmitte mit Unterkante bei y = 0 und Vorderseite nach +z.
// Größe und Kollision stehen in block-types.js. Farbregel: Wo eine blaue Fläche obenauf liegt, kann man
// stehen (dazu Holztisch und Papierstapel). Hindernisse sind oben spitz, rund oder schmal und nie blau.
import * as THREE from 'three';
import { COLORS, boltGeometry } from './shapes.js';
import { drawRack } from './lab-view.js';
import { drawSocket } from './server-view.js';
import { drawBinder } from './desk-view.js';
import { drawDiagnosis } from './office-view.js';
import { drawShiftDay } from './roster-view.js';
import { drawArchiveShelf } from './archive-view.js';
import { drawVaccineFridge } from './cold-view.js';
import { drawStation } from './steri-view.js';
import { drawRepair } from './boss-view.js';

const BOOKS = ['#e2574c', '#f2f0e6', '#2f6fc4', '#ffc531', '#3f9a58'];
const TOYS = ['#e2574c', '#ffc531', '#3f9a58', '#f2f0e6'];
const WATER = '#8fd3e8';
const HALF = Math.PI / 2;

/** Blaue Trittfläche, Oberkante genau bei top. */
const pad = (b, top) => b.soft(1, 0.1, 1, COLORS.chair, 0, top - 0.05, 0, null, 0.04);
const cylinder = (b, r1, r2, h, color, x, y, z, sides = 10, rotation = null) => b.add(new THREE.CylinderGeometry(r1, r2, h, sides), color, x, y, z, rotation);
/** Korpus, vorn offen: Rückwand, Seiten, Sockel. */
function cabinet(b, height, color, back) {
  b.box(0.94, height - 0.1, 0.06, back, 0, (height - 0.1) / 2, -0.44);
  for (const x of [-0.45, 0.45]) b.box(0.08, height - 0.1, 0.94, color, x, (height - 0.1) / 2, 0);
  b.box(0.82, 0.1, 0.9, color, 0, 0.05, 0);
}
/** Unterkanten und Höhe gleich hoher Fächer. */
function compartments(height, wish) {
  const count = Math.max(1, Math.round((height - 0.2) / wish));
  const size = (height - 0.2) / count;
  return Array.from({ length: count }, (_, i) => ({ y: 0.1 + i * size, size }));
}

/** Serverschrank ohne Deckel: Einschübe mit Lämpchen. */
function server(b, height, seed) {
  b.box(0.94, height, 0.9, '#38495c', 0, height / 2, -0.02);
  const rows = Math.floor((height - 0.2) / 0.24);
  for (let i = 0; i < rows; i++) {
    const y = 0.22 + i * 0.24;
    b.box(0.8, 0.19, 0.03, COLORS.screen, 0, y, 0.44);
    b.box(0.34, 0.03, 0.02, COLORS.robotDark, -0.16, y, 0.46);
    for (let k = 0; k < 3; k++) b.box(0.05, 0.05, 0.02, (seed * 3 + i * 5 + k) % 4 ? '#5fd38a' : COLORS.metal, 0.14 + k * 0.1, y, 0.46);
  }
}

/** Kloschüssel mit Spülkasten. */
function bowl(b) {
  cylinder(b, 0.24, 0.3, 0.24, COLORS.robot, 0, 0.12, 0.04, 14);
  cylinder(b, 0.4, 0.24, 0.2, COLORS.robot, 0, 0.32, 0.08, 18);
  b.soft(0.84, 0.62, 0.24, COLORS.robot, 0, 0.74, -0.37, null, 0.05).soft(0.2, 0.05, 0.1, COLORS.metal, 0, 1.06, -0.37, null, 0.02);
}

/** Ware in einem Regalfach: je nach Fach Kartons oder Rollen, von beiden Seiten zu sehen. */
function stock(b, y, room, seed, width) {
  const count = 2 + (seed % 2);
  const w = width / count;
  for (let i = 0; i < count; i++) {
    const x = -width / 2 + w * (i + 0.5);
    const n = (seed * 3 + i * 5) % 7;
    if (n === 0) { cylinder(b, w * 0.42, w * 0.42, Math.min(room, 0.3), COLORS.paper, x, y + Math.min(room, 0.3) / 2, 0.16, 12); continue; }
    const h = Math.min(room, 0.26 + (n % 3) * 0.08);
    b.box(w - 0.04, h, 0.78, n % 3 ? '#c79a63' : '#e0c79b', x, y + h / 2, 0);
    b.box((w - 0.04) * 0.55, h * 0.4, 0.8, ['#3f9a58', '#fffdf4', '#d8433b', '#7a55c7'][n % 4], x, y + h * 0.5, 0);
  }
}

export const FURNITURE = {
  chair(b, p) {
    for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) b.box(0.07, 0.4, 0.07, COLORS.metal, x, 0.2, z);
    b.soft(0.94, 0.14, 0.94, COLORS.chair, 0, 0.43, 0);
    if (p.back === false) return;
    b.soft(0.94, 0.56, 0.13, COLORS.chair, 0, 0.82, -0.42);
    b.box(0.07, 0.3, 0.05, COLORS.metal, -0.3, 0.45, -0.45).box(0.07, 0.3, 0.05, COLORS.metal, 0.3, 0.45, -0.45);
  },
  table(b) {
    for (const x of [-0.38, 0.38]) for (const z of [-0.38, 0.38]) b.box(0.09, 0.42, 0.09, COLORS.tableDark, x, 0.21, z);
    b.soft(1, 0.1, 1, COLORS.table, 0, 0.45, 0, null, 0.04);
  },
  magazines(b, p, seed) {
    const height = p.height ?? 0.35;
    const count = Math.max(2, Math.round(height / 0.07));
    const thick = height / count;
    for (let i = 0; i < count; i++) {
      const turn = Math.sin((seed + i) * 7.3) * 0.12;
      const color = BOOKS[(seed + i * 2) % BOOKS.length];
      b.box(0.82, thick * 0.92, 0.8, color, 0, thick * (i + 0.5), 0, [0, turn, 0]);
      if (i === count - 1) {
        b.box(0.5, 0.004, 0.14, COLORS.ink, 0, height, -0.22, [0, turn, 0]);
        b.box(0.5, 0.004, 0.3, COLORS.paper, 0, height, 0.08, [0, turn, 0]);
      }
    }
  },
  plant(b) {
    b.add(new THREE.CylinderGeometry(0.32, 0.24, 0.42, 8), COLORS.pot, 0, 0.21, 0);
    b.add(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 5), COLORS.tableDark, 0, 0.6, 0);
    b.add(new THREE.IcosahedronGeometry(0.42, 0), COLORS.leaf, 0, 1.05, 0);
    b.add(new THREE.IcosahedronGeometry(0.3, 0), COLORS.leafDark, 0.2, 1.42, 0.06, [0.4, 0.5, 0]);
    b.add(new THREE.IcosahedronGeometry(0.24, 0), COLORS.leaf, -0.2, 1.36, 0.08, [0.9, 0.2, 0]);
  },
  toyBox(b) {
    b.box(0.94, 0.36, 0.94, '#e2574c', 0, 0.2, 0);
    for (const x of [-0.3, 0, 0.3]) b.box(0.18, 0.18, 0.03, TOYS[Math.round((x + 0.3) / 0.3) + 1], x, 0.2, 0.475, [0, 0, x]);
    pad(b, 0.5);
  },
  brick(b, p) {
    // Riesiger Klemmbaustein: Die Noppen liegen flach in der Trittfläche, damit nichts übersteht
    const height = p.height ?? 0.6;
    b.soft(1, height - 0.04, 1, COLORS.chair, 0, (height - 0.04) / 2, 0, null, 0.04);
    for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) cylinder(b, 0.17, 0.17, 0.05, '#4b8ade', x, height - 0.025, z, 14);
  },
  aquarium(b, p, seed) {
    b.box(0.94, 0.5, 0.9, COLORS.tableDark, 0, 0.25, 0);
    b.box(0.03, 0.38, 0.02, COLORS.ink, 0, 0.25, 0.455);
    b.box(0.92, 0.6, 0.88, WATER, 0, 0.83, 0).box(0.94, 0.08, 0.9, '#e8cf9a', 0, 0.55, 0);
    for (const [x, h] of [[-0.34, 0.34], [-0.25, 0.22], [0.36, 0.28]]) b.box(0.05, h, 0.03, COLORS.leaf, x, 0.58 + h / 2, 0.45, [0, 0, x * 0.4]);
    for (let i = 0; i < 3; i++) {
      const x = -0.12 + i * 0.17;
      const y = 0.72 + ((seed + i * 2) % 4) * 0.09;
      const color = ['#e2574c', '#ffc531', '#f2f0e6'][(seed + i) % 3];
      b.add(new THREE.IcosahedronGeometry(0.07, 1), color, x, y, 0.45, null, [1.2, 0.8, 0.35]);
      b.add(new THREE.ConeGeometry(0.055, 0.08, 3), color, x - 0.1, y, 0.45, [0, 0, -HALF], [1, 1, 0.35]);
    }
    pad(b, 1.25);
  },
  counter(b) {
    b.box(1, 1.15, 0.8, COLORS.skirting, 0, 0.575, -0.05).box(1, 0.12, 0.84, COLORS.tableDark, 0, 0.06, -0.05);
    b.box(1, 0.5, 0.04, COLORS.table, 0, 0.68, 0.37);
    pad(b, 1.25);
  },
  shelf(b, p, seed) {
    const height = p.height ?? 1.25;
    cabinet(b, height, COLORS.table, COLORS.tableDark);
    for (const [row, { y, size }] of compartments(height, 0.45).entries()) {
      if (row) b.box(0.82, 0.05, 0.88, COLORS.table, 0, y, 0);
      let x = -0.38;
      for (let i = 0; x < 0.24; i++) {
        const n = (seed * 3 + row * 5 + i * 7) % 11;
        const w = 0.08 + (n % 4) * 0.016;
        const h = Math.min(size - 0.1, 0.22 + (n % 5) * 0.03);
        b.box(w - 0.012, h, 0.5, BOOKS[(n + i) % BOOKS.length], x + w / 2, y + 0.025 + h / 2, 0.12);
        x += w;
      }
    }
    pad(b, height);
  },
  showcase(b, p, seed) {
    // Vitrine mit Modellen aus Klemmbausteinen: Haus, Turm, Auto
    const height = p.height ?? 2;
    cabinet(b, height, COLORS.ink, '#cfe6ea');
    for (const [row, { y, size }] of compartments(height, 0.6).entries()) {
      if (row) b.box(0.82, 0.03, 0.86, WATER, 0, y, 0);
      const u = Math.min(1, (size - 0.08) / 0.44);
      const part = (w, h, d, color, x, at, z = 0.12) => b.box(w * u, h * u, d * u, color, x * u, y + 0.02 + at * u, z);
      const main = TOYS[(seed + row) % 3];
      const kind = (seed + row) % 3;
      if (kind === 0) {
        part(0.46, 0.2, 0.36, '#f2f0e6', 0, 0.1);
        part(0.54, 0.07, 0.44, main, 0, 0.235); part(0.38, 0.07, 0.32, main, 0, 0.305); part(0.2, 0.07, 0.2, main, 0, 0.375);
        part(0.1, 0.14, 0.02, COLORS.ink, 0, 0.07, 0.31);
      } else if (kind === 1) {
        for (let i = 0; i < 4; i++) part(0.32 - i * 0.05, 0.1, 0.32 - i * 0.05, TOYS[(seed + i) % 4], -0.12, 0.05 + i * 0.1);
        part(0.2, 0.1, 0.2, main, 0.22, 0.05); part(0.1, 0.1, 0.1, '#f2f0e6', 0.22, 0.15);
      } else {
        part(0.56, 0.12, 0.3, main, 0, 0.12); part(0.28, 0.12, 0.26, '#f2f0e6', -0.04, 0.24);
        for (const x of [-0.18, 0.18]) cylinder(b, 0.08 * u, 0.08 * u, 0.36 * u, COLORS.ink, x * u, y + 0.02 + 0.08 * u, 0.12, 10, [HALF, 0, 0]);
      }
    }
    b.box(0.03, 0.18, 0.04, COLORS.metal, 0.38, height * 0.5, 0.48);
    pad(b, height);
  },
  vending(b, p, seed) {
    b.box(0.96, 1.9, 0.9, COLORS.robotDark, 0, 0.95, 0);
    b.box(0.6, 1.3, 0.03, COLORS.screen, -0.12, 1.12, 0.45);
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 4; i++) b.box(0.1, 0.17, 0.03, BOOKS[(seed + row * 2 + i) % BOOKS.length], -0.34 + i * 0.147, 0.65 + row * 0.31, 0.47);
      b.box(0.58, 0.02, 0.04, COLORS.metal, -0.12, 0.55 + row * 0.31, 0.47);
    }
    b.box(0.6, 0.18, 0.03, COLORS.ink, -0.12, 0.28, 0.45);
    b.box(0.16, 0.22, 0.03, COLORS.glow, 0.34, 1.45, 0.45).box(0.04, 0.14, 0.03, COLORS.ink, 0.34, 1.18, 0.45);
    pad(b, 2);
  },
  waterDispenser(b) {
    b.soft(0.56, 1, 0.56, COLORS.robot, 0, 0.5, 0, null, 0.05);
    b.box(0.4, 0.3, 0.02, COLORS.robotDark, 0, 0.72, 0.28).box(0.36, 0.04, 0.12, COLORS.metal, 0, 0.56, 0.32);
    b.box(0.07, 0.09, 0.08, '#e2574c', -0.1, 0.8, 0.31).box(0.07, 0.09, 0.08, WATER, 0.1, 0.8, 0.31);
    cylinder(b, 0.23, 0.1, 0.12, WATER, 0, 1.06, 0, 12);
    cylinder(b, 0.23, 0.23, 0.34, WATER, 0, 1.29, 0, 12);
    b.add(new THREE.SphereGeometry(0.23, 12, 5, 0, Math.PI * 2, 0, HALF), '#c4ebf5', 0, 1.46, 0, null, [1, 0.6, 1]);
  },
  coatRack(b, p, seed) {
    for (const r of [0, HALF]) b.box(0.62, 0.06, 0.08, COLORS.tableDark, 0, 0.03, 0, [0, r + 0.4, 0]);
    cylinder(b, 0.035, 0.045, 1.7, COLORS.tableDark, 0, 0.85, 0, 8);
    b.add(new THREE.IcosahedronGeometry(0.07, 1), COLORS.table, 0, 1.74, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * HALF + 0.4;
      b.box(0.22, 0.035, 0.035, COLORS.table, Math.cos(a) * 0.11, 1.6, -Math.sin(a) * 0.11, [0, a, 0]);
    }
    const coat = ['#e2574c', '#3f9a58', '#d9673f'][seed % 3];
    b.add(new THREE.ConeGeometry(0.2, 0.75, 7), coat, 0.14, 1.2, 0.08, [0, 0, 0.06], [1, 1, 0.75]);
    b.add(new THREE.ConeGeometry(0.16, 0.55, 7), COLORS.paper, -0.14, 1.28, -0.05, [0, 0, -0.08], [1, 1, 0.75]);
  },
  floorLamp(b) {
    cylinder(b, 0.2, 0.24, 0.06, COLORS.ink, 0, 0.03, 0, 14);
    cylinder(b, 0.025, 0.025, 1.4, COLORS.metal, 0, 0.72, 0, 6);
    cylinder(b, 0.14, 0.3, 0.38, COLORS.paper, 0, 1.56, 0, 14);
    cylinder(b, 0.305, 0.305, 0.04, COLORS.pot, 0, 1.38, 0, 14);
  },
  brochures(b, p, seed) {
    b.box(0.5, 0.06, 0.5, COLORS.ink, 0, 0.03, 0).box(0.56, 1.45, 0.05, COLORS.metal, 0, 0.74, -0.12, [-0.16, 0, 0]);
    for (let row = 0; row < 3; row++) {
      const y = 0.42 + row * 0.38;
      const z = 0.0 - row * 0.062;
      for (const [i, x] of [-0.14, 0.14].entries()) {
        const color = BOOKS[(seed + row * 2 + i) % BOOKS.length];
        b.box(0.21, 0.28, 0.03, color, x, y + 0.06, z, [-0.16, 0, 0]).box(0.13, 0.03, 0.01, color === '#f2f0e6' ? COLORS.ink : COLORS.paper, x, y + 0.12, z + 0.012, [-0.16, 0, 0]);
      }
      b.box(0.54, 0.12, 0.05, COLORS.metal, 0, y - 0.07, z + 0.045, [-0.16, 0, 0]);
    }
  },
  // Drei Reihen zu drei Fächern, die Zeitschriften setzt bath-view.js hinein (SHELF_ROWS)
  magazineShelf(b) {
    b.box(0.94, 0.12, 0.56, COLORS.tableDark, 0, 0.06, 0).box(0.94, 1.36, 0.05, COLORS.table, 0, 0.78, -0.24);
    for (const x of [-0.45, 0.45]) b.box(0.05, 1.4, 0.56, COLORS.tableDark, x, 0.78, 0);
    for (const y of [0.12, 0.55, 0.98]) b.box(0.86, 0.04, 0.46, COLORS.table, 0, y + 0.02, 0).box(0.86, 0.09, 0.03, COLORS.tableDark, 0, y + 0.07, 0.23);
    b.soft(0.98, 0.22, 0.6, '#e2574c', 0, 1.56, 0, null, 0.04);
    for (const x of [-0.28, 0, 0.28]) b.box(0.17, 0.13, 0.02, COLORS.paper, x, 1.56, 0.305).box(0.012, 0.13, 0.024, COLORS.ink, x, 1.56, 0.306); // aufgeschlagene Hefte als Schild
  },
  divider(b) {
    // Stoffwand auf Füßen. Die Bögen oben zeigen: Hier steht man nicht.
    for (const x of [-0.42, 0.42]) b.box(0.06, 0.05, 0.36, COLORS.ink, x, 0.025, 0);
    b.box(0.98, 1.24, 0.08, COLORS.pot, 0, 0.72, 0);
    for (const x of [-0.245, 0.245]) {
      cylinder(b, 0.245, 0.245, 0.08, COLORS.pot, x, 1.34, 0, 16, [HALF, 0, 0]);
      b.box(0.36, 1.1, 0.1, '#f0c39a', x, 0.74, 0);
    }
  },

  transportBox(b) {
    b.box(0.92, 0.38, 0.92, COLORS.robot, 0, 0.19, 0).box(0.95, 0.05, 0.95, COLORS.robotDark, 0, 0.36, 0);
    b.box(0.3, 0.05, 0.05, COLORS.robotDark, 0, 0.23, 0.47);
    pad(b, 0.5);
  },
  labBench(b, p, seed) {
    b.box(0.94, 1.06, 0.84, COLORS.robot, 0, 0.63, -0.02).box(0.94, 0.12, 0.74, COLORS.ink, 0, 0.06, -0.02);
    const drawers = seed % 2 ? 3 : 1;
    for (let i = 0; i < drawers; i++) {
      const h = 0.96 / drawers;
      const y = 0.16 + h * (i + 0.5);
      b.box(0.82, h - 0.05, 0.03, '#d3dee3', 0, y, 0.405).box(0.26, 0.035, 0.04, COLORS.robotDark, 0, y + h / 2 - 0.1, 0.43);
    }
    pad(b, 1.25);
  },
  fridge(b) {
    b.box(0.94, 1.86, 0.88, COLORS.robot, 0, 0.97, -0.02).box(0.9, 0.08, 0.8, COLORS.ink, 0, 0.04, -0.02);
    b.box(0.76, 1.3, 0.03, WATER, 0, 1.05, 0.425);
    for (const [y, n] of [[0.5, 4], [0.9, 3], [1.3, 4]]) {
      b.box(0.7, 0.025, 0.02, COLORS.metal, 0, y, 0.45);
      for (let i = 0; i < n; i++) b.box(0.11, 0.17, 0.02, i % 2 ? COLORS.paper : COLORS.robotDark, -0.24 + i * 0.16, y + 0.1, 0.45);
    }
    b.box(0.05, 0.6, 0.06, COLORS.robotDark, 0.42, 1.05, 0.46).box(0.24, 0.1, 0.02, COLORS.screen, 0, 1.8, 0.43);
    pad(b, 2);
  },
  microscope(b) {
    b.box(0.36, 0.06, 0.46, COLORS.ink, 0, 0.03, 0).box(0.1, 0.5, 0.1, COLORS.robot, 0, 0.3, -0.16);
    b.box(0.26, 0.04, 0.26, COLORS.robotDark, 0, 0.24, 0.04).box(0.12, 0.1, 0.3, COLORS.robot, 0, 0.55, -0.04);
    cylinder(b, 0.05, 0.035, 0.22, COLORS.metal, 0, 0.42, 0.06);
    cylinder(b, 0.055, 0.055, 0.28, COLORS.ink, 0, 0.66, 0.02, 10, [-0.5, 0, 0]);
    cylinder(b, 0.07, 0.07, 0.12, COLORS.metal, 0, 0.24, -0.16, 10, [0, 0, HALF]);
  },
  wasteBin(b) {
    cylinder(b, 0.26, 0.2, 0.66, COLORS.robotDark, 0, 0.33, 0, 14);
    b.add(new THREE.SphereGeometry(0.28, 14, 5, 0, Math.PI * 2, 0, HALF), '#e2574c', 0, 0.66, 0, null, [1, 0.6, 1]);
    b.box(0.2, 0.05, 0.12, COLORS.ink, 0, 0.05, 0.24);
  },
  rack: (b, p) => drawRack(b, p),
  socket: (b, p) => drawSocket(b, p),
  binder: (b, p) => drawBinder(b, p),
  diagnosis: (b, p) => drawDiagnosis(b, p),
  shiftDay: (b) => drawShiftDay(b),
  // Tresor mit Drehrad: Darin wohnt die Kaffeekasse
  safe(b) {
    b.soft(0.92, 0.42, 0.88, COLORS.robotDark, 0, 0.21, 0, null, 0.04).soft(0.74, 0.32, 0.04, COLORS.metal, 0, 0.21, 0.44, null, 0.02);
    cylinder(b, 0.1, 0.1, 0.06, COLORS.ink, -0.12, 0.22, 0.48, 16, [HALF, 0, 0]);
    for (const turn of [0, HALF]) b.box(0.26, 0.03, 0.03, COLORS.robot, -0.12, 0.22, 0.52, [0, 0, turn + 0.4]);
    b.box(0.04, 0.16, 0.05, COLORS.ink, 0.24, 0.22, 0.48);
    pad(b, 0.5);
  },
  // Kaffeemaschine mit halb voller Kanne
  coffeeMachine(b) {
    b.soft(0.46, 0.06, 0.42, COLORS.ink, 0, 0.03, 0, null, 0.02).soft(0.46, 0.56, 0.14, COLORS.robotDark, 0, 0.3, -0.13, null, 0.03).soft(0.46, 0.16, 0.4, COLORS.robotDark, 0, 0.52, 0, null, 0.03);
    cylinder(b, 0.12, 0.14, 0.14, '#5a3520', 0, 0.13, 0.06, 14);
    cylinder(b, 0.11, 0.12, 0.12, '#cfe3e6', 0, 0.26, 0.06, 14);
    b.box(0.03, 0.18, 0.08, COLORS.ink, 0.17, 0.2, 0.06).box(0.06, 0.05, 0.01, '#d9673f', 0.13, 0.52, 0.203);
  },
  // Untersuchungsliege: mehrere Felder hintereinander ergeben eine lange, head ist das Kopfende mit Papierrolle
  examCouch(b, p) {
    for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) b.box(0.06, 0.34, 0.06, COLORS.metal, x, 0.17, z);
    b.box(0.86, 0.08, 1, COLORS.robot, 0, 0.36, 0).soft(1, 0.12, 1, COLORS.chair, 0, 0.44, 0, null, 0.03);
    b.box(0.5, 0.006, 1, COLORS.paper, 0, 0.502, 0);
    if (p.head) cylinder(b, 0.07, 0.07, 0.62, COLORS.paper, 0, 0.4, 0.55, 12, [0, 0, HALF]);
  },
  // Klapperdürres Skelett am Ständer, grüßt mit einer Hand
  skeleton(b) {
    const bone = '#f4ecd2';
    cylinder(b, 0.28, 0.32, 0.06, COLORS.robotDark, 0, 0.03, 0, 14);
    b.box(0.04, 1.75, 0.04, COLORS.metal, 0, 0.9, -0.14);
    b.add(new THREE.SphereGeometry(0.17, 14, 10), bone, 0, 1.76, 0.02, null, [1, 1.08, 1]).soft(0.2, 0.12, 0.17, bone, 0, 1.6, 0.06, null, 0.03);
    for (const x of [-0.065, 0.065]) b.add(new THREE.SphereGeometry(0.045, 8, 6), COLORS.ink, x, 1.76, 0.165);
    for (const x of [-0.05, 0, 0.05]) b.box(0.012, 0.05, 0.01, COLORS.ink, x, 1.59, 0.147);
    b.box(0.06, 0.72, 0.06, bone, 0, 1.2, 0).box(0.46, 0.05, 0.05, bone, 0, 1.46, 0.02);
    for (const [y, r] of [[1.36, 0.17], [1.26, 0.19], [1.16, 0.18], [1.07, 0.15]]) b.add(new THREE.TorusGeometry(r, 0.022, 5, 16).rotateX(HALF), bone, 0, y, 0.02, null, [1, 1, 0.65]);
    b.soft(0.34, 0.13, 0.15, bone, 0, 0.86, 0, null, 0.05);
    for (const x of [-0.11, 0.11]) {
      b.box(0.055, 0.34, 0.055, bone, x, 0.64, 0).box(0.045, 0.32, 0.045, bone, x, 0.29, 0).box(0.08, 0.05, 0.2, bone, x, 0.11, 0.06);
      b.add(new THREE.SphereGeometry(0.045, 8, 6), bone, x, 0.46, 0.01);
    }
    b.box(0.045, 0.32, 0.045, bone, -0.25, 1.3, 0.02, [0, 0, -0.15]).box(0.04, 0.3, 0.04, bone, -0.28, 1, 0.04).box(0.07, 0.1, 0.04, bone, -0.28, 0.82, 0.04);
    b.box(0.045, 0.32, 0.045, bone, 0.33, 1.36, 0.02, [0, 0, 0.8]).box(0.04, 0.3, 0.04, bone, 0.45, 1.6, 0.04, [0, 0, -0.1]);
    for (const x of [-0.04, 0, 0.04]) b.box(0.02, 0.12, 0.03, bone, 0.47 + x, 1.8, 0.04, [0, 0, -x * 5]);
  },
  // Karteischrank: Schubladen mit Beschriftung, in einer klemmt noch Papier
  fileCabinet(b, p, seed) {
    const height = p.height ?? 1.25;
    b.box(0.94, height - 0.1, 0.88, COLORS.metal, 0, (height - 0.1) / 2, -0.02);
    const drawers = compartments(height, 0.45);
    for (const [i, { y, size }] of drawers.entries()) {
      const at = y + size / 2 - 0.03;
      b.soft(0.84, size - 0.05, 0.04, '#b9c4cb', 0, at, 0.43, null, 0.015);
      b.box(0.3, 0.1, 0.02, COLORS.paper, 0, at + 0.07, 0.455).box(0.26, 0.035, 0.05, COLORS.robotDark, 0, at - 0.07, 0.465);
      if (i === seed % (drawers.length + 1)) b.box(0.24, 0.12, 0.015, COLORS.paper, 0.22, at + size / 2 - 0.02, 0.45, [0.2, 0, 0.12]);
    }
    pad(b, height);
  },
  monitor(b) {
    b.soft(0.3, 0.04, 0.24, COLORS.robotDark, 0, 0.02, 0, null, 0.02).box(0.06, 0.2, 0.05, COLORS.robotDark, 0, 0.12, -0.02);
    b.soft(0.72, 0.46, 0.05, COLORS.ink, 0, 0.42, 0, null, 0.02);
    for (const z of [-0.028, 0.028]) b.box(0.64, 0.38, 0.005, COLORS.screen, 0, 0.42, z);
    for (const [y, w] of [[0.53, 0.4], [0.46, 0.5], [0.39, 0.3]]) b.box(w, 0.025, 0.004, COLORS.glow, (w - 0.54) / 2, y, 0.032);
  },
  paperBox(b) {
    b.box(0.92, 0.4, 0.92, '#c79a63', 0, 0.2, 0).box(0.3, 0.41, 0.93, '#e0c79b', 0, 0.2, 0);
    b.box(0.34, 0.18, 0.02, COLORS.paper, 0.24, 0.2, 0.47);
    pad(b, 0.5);
  },
  switchCabinet(b, p, seed) {
    b.box(0.94, 1.14, 0.88, COLORS.robotDark, 0, 0.6, -0.02);
    for (let i = 0; i < 4; i++) {
      b.box(0.8, 0.2, 0.03, COLORS.screen, 0, 0.24 + i * 0.25, 0.43);
      for (let k = 0; k < 6; k++) b.box(0.07, 0.08, 0.02, (seed + i + k) % 3 ? COLORS.robot : COLORS.leaf, -0.3 + k * 0.12, 0.24 + i * 0.25, 0.45);
    }
    pad(b, 1.25);
  },
  serverRack(b, p, seed) {
    server(b, 1.9, seed);
    pad(b, 2);
  },
  // Schmaler Kopf mit Lüftern: hier kommt niemand hinauf, also keine blaue Fläche
  serverTower(b, p, seed) {
    server(b, 2.1, seed);
    for (const x of [-0.22, 0.22]) cylinder(b, 0.17, 0.2, 0.2, COLORS.metal, x, 2.18, 0, 12);
  },
  battery(b) {
    b.soft(0.9, 0.72, 0.8, '#6d7a70', 0, 0.36, 0, null, 0.06).box(0.6, 0.3, 0.03, COLORS.ink, 0, 0.44, 0.4);
    for (let i = 0; i < 4; i++) b.box(0.09, 0.2, 0.02, i < 3 ? COLORS.leaf : COLORS.robotDark, -0.19 + i * 0.13, 0.44, 0.42);
    for (const x of [-0.25, 0.25]) cylinder(b, 0.07, 0.09, 0.14, COLORS.metal, x, 0.78, 0);
  },
  acUnit(b) {
    b.soft(0.86, 1.4, 0.6, COLORS.robot, 0, 0.74, 0, null, 0.07);
    for (let i = 0; i < 5; i++) b.box(0.66, 0.05, 0.03, COLORS.metal, 0, 0.3 + i * 0.11, 0.3);
    cylinder(b, 0.2, 0.2, 0.04, COLORS.robotDark, 0, 1.1, 0.3, 16, [HALF, 0, 0]);
    b.box(0.3, 0.05, 0.02, COLORS.metal, 0, 1.1, 0.33).box(0.05, 0.3, 0.02, COLORS.metal, 0, 1.1, 0.33);
    cylinder(b, 0.08, 0.12, 0.2, COLORS.metal, 0, 1.52, 0);
  },
  // Lagerregal: Kartons und Rollen statt Bücher, oben eine Trittfläche
  storeShelf(b, p, seed) {
    const height = p.height ?? 1.25;
    cabinet(b, height, COLORS.metal, '#b9c4cb');
    for (const [row, { y, size }] of compartments(height, 0.5).entries()) {
      if (row) b.box(0.82, 0.05, 0.88, COLORS.metal, 0, y, 0);
      stock(b, y + 0.025, size - 0.1, seed + row, 0.82);
    }
    pad(b, height);
  },
  // Schwerlastregal bis oben voll. Rollen obendrauf: hier steht niemand
  palletRack(b, p, seed) {
    for (const x of [-0.45, 0.45]) for (const z of [-0.43, 0.43]) b.box(0.07, 1.86, 0.07, '#d9673f', x, 0.93, z);
    for (const y of [0.12, 0.72, 1.32]) {
      b.box(0.96, 0.07, 0.94, COLORS.metal, 0, y, 0);
      stock(b, y + 0.035, 0.46, seed + Math.round(y * 5), 0.8);
    }
    b.box(0.96, 0.05, 0.94, COLORS.metal, 0, 1.84, 0);
    for (const z of [-0.22, 0.2]) cylinder(b, 0.13, 0.13, 0.8, z > 0 ? COLORS.paper : '#cfe0d2', 0, 1.99, z, 12, [0, 0, HALF]);
  },
  station: drawStation,
  repair: drawRepair,
  archiveShelf: drawArchiveShelf,
  vaccineFridge: drawVaccineFridge,
  // Kühlbox der Lieferung: Styropor mit blauem Deckel
  coolBox(b) {
    b.soft(0.94, 0.4, 0.94, COLORS.robot, 0, 0.2, 0, null, 0.05).box(0.96, 0.06, 0.96, '#8fd3e8', 0, 0.2, 0);
    pad(b, 0.5);
  },
  // Förderband: Rollen und Rahmen, die laufenden Pfeile zeichnet steri-view.js
  belt(b) {
    for (const x of [-0.46, 0.46]) b.box(0.08, 0.44, 1, COLORS.robotDark, x, 0.24, 0);
    for (const z of [-0.33, 0, 0.33]) cylinder(b, 0.13, 0.13, 0.84, COLORS.metal, 0, 0.32, z, 10, [0, 0, HALF]);
    b.box(0.86, 0.08, 1, COLORS.chair, 0, 0.455, 0);
  },
  wetSign(b) {
    // Aufsteller „Vorsicht, rutschig“, von vorn und hinten lesbar
    for (const side of [1, -1]) {
      b.box(0.46, 0.92, 0.03, '#e8833a', 0, 0.46, side * 0.13, [side * -0.24, 0, 0]);
      b.box(0.32, 0.4, 0.01, COLORS.paper, 0, 0.55, side * 0.127, [side * -0.24, 0, 0]);
      b.box(0.06, 0.18, 0.01, COLORS.ink, 0, 0.6, side * 0.123, [side * -0.24, 0, 0]).box(0.06, 0.05, 0.01, COLORS.ink, 0, 0.43, side * 0.163, [side * -0.24, 0, 0]);
    }
  },
  // Deckel zu: Hier darf man stehen
  toilet(b) {
    bowl(b);
    b.soft(0.86, 0.09, 0.84, COLORS.chair, 0, 0.455, 0.08, null, 0.04);
  },
  cloggedToilet(b) {
    bowl(b);
    b.add(new THREE.TorusGeometry(0.31, 0.06, 6, 20).rotateX(HALF), COLORS.robot, 0, 0.45, 0.1);
    cylinder(b, 0.3, 0.3, 0.06, '#7f8a45', 0, 0.46, 0.1, 18);
    b.add(new THREE.IcosahedronGeometry(0.13, 0), COLORS.paper, 0.08, 0.52, 0.16).add(new THREE.IcosahedronGeometry(0.1, 0), COLORS.paper, -0.12, 0.5, 0.05);
    b.soft(0.5, 0.42, 0.05, COLORS.robot, 0, 0.86, -0.22, [-0.12, 0, 0], 0.04); // hochgeklappter Deckel
  },
  bucket(b) {
    cylinder(b, 0.42, 0.33, 0.42, '#d9673f', 0, 0.21, 0, 16);
    cylinder(b, 0.44, 0.44, 0.05, '#b04d29', 0, 0.38, 0, 16);
    cylinder(b, 0.5, 0.5, 0.08, COLORS.chair, 0, 0.46, 0, 20); // umgedrehter Deckel als Trittfläche
  },
  paperRolls(b, p) {
    const height = p.height ?? 0.6;
    const rows = Math.max(1, Math.round((height - 0.1) / 0.3));
    const size = (height - 0.1) / rows;
    for (let r = 0; r < rows; r++) for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) {
      cylinder(b, 0.235, 0.235, size * 0.94, r % 2 ? '#f1e4da' : COLORS.paper, x, size * (r + 0.5), z, 14);
    }
    for (const x of [-0.25, 0.25]) b.box(0.3, size * 0.4, 0.01, '#e9b7a4', x, size * 0.5, 0.488);
    pad(b, height);
  },
  sink(b) {
    b.box(0.86, 0.72, 0.7, '#c9b79a', 0, 0.38, -0.1).box(0.02, 0.6, 0.02, COLORS.tableDark, 0, 0.4, 0.26);
    for (const x of [-0.08, 0.08]) b.box(0.03, 0.14, 0.03, COLORS.metal, x, 0.5, 0.27);
    b.soft(0.98, 0.42, 0.94, COLORS.robot, 0, 0.95, 0, null, 0.08);
    pad(b, 1.25);
    b.soft(0.8, 0.95, 0.03, COLORS.robotDark, 0, 1.95, -0.47, null, 0.015).box(0.7, 0.85, 0.02, '#d7ecef', 0, 1.95, -0.45); // Spiegel
  },
  towelRack(b, p) {
    const height = p.height ?? 1.25;
    for (const x of [-0.44, 0.44]) for (const z of [-0.4, 0.4]) b.box(0.06, height - 0.06, 0.06, COLORS.metal, x, (height - 0.06) / 2, z);
    for (const [x, color, long] of [[-0.23, '#e2574c', 0.62], [0.21, COLORS.paper, 0.5]]) {
      const drop = Math.min(long, height - 0.2);
      b.soft(0.38, drop, 0.05, color, x, height - 0.1 - drop / 2, 0.44, null, 0.02).box(0.38, 0.05, 0.055, COLORS.robotDark, x, height - drop, 0.442);
    }
    pad(b, height);
  },
  hygieneCabinet(b) {
    b.box(0.94, 1.9, 0.88, COLORS.robot, 0, 0.95, -0.02).box(0.02, 1.7, 0.02, COLORS.metal, 0, 0.98, 0.43);
    for (const x of [-0.07, 0.07]) b.box(0.03, 0.24, 0.04, COLORS.metal, x, 1, 0.44);
    b.box(0.3, 0.3, 0.02, '#a9c3a0', -0.24, 1.5, 0.43).add(new THREE.SphereGeometry(0.09, 10, 8), COLORS.paper, -0.24, 1.48, 0.44, null, [1, 1, 0.2]).add(new THREE.ConeGeometry(0.06, 0.12, 10), COLORS.paper, -0.24, 1.57, 0.44, null, [1, 1, 0.2]);
    pad(b, 2);
  },
  // Säule mit Mulde für den Akku und großem Blitz, Leuchtband und Pfeil zeichnet front-view.js
  chargeDock(b) {
    b.soft(0.86, 0.3, 0.5, COLORS.ink, 0, 0.15, 0, null, 0.04).soft(0.78, 1.36, 0.2, COLORS.robot, 0, 0.98, -0.1, null, 0.06);
    for (const x of [-0.27, 0.27]) b.soft(0.08, 0.34, 0.34, COLORS.robotDark, x, 0.42, 0.08, null, 0.03);
    b.box(0.5, 0.46, 0.02, COLORS.screen, 0, 1.34, 0.005);
    b.add(boltGeometry(), COLORS.action, 0, 1.34, 0.01, null, [0.4, 0.4, 0.4]);
  },
  stallWall(b) {
    b.box(1.02, 1.6, 0.08, '#d9a679', 0, 1.02, 0).box(1.02, 0.06, 0.11, COLORS.metal, 0, 1.84, 0);
    for (const x of [-0.42, 0.42]) b.box(0.05, 0.24, 0.05, COLORS.metal, x, 0.12, 0);
  },
};
