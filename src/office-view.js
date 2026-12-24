// Zeichnet, was im Arztzimmer zu lesen ist: Arztbriefe und die Karteischränke mit den Diagnosen.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { signColor } from './tube-kinds.js';
import { diagnosisKind } from './diagnosis-kinds.js';
import { createSheetViews } from './desk-view.js';

const HALF = Math.PI / 2;
const BOARD = { width: 1.9, height: 0.76, y: 1.72, z: -0.12 };

// Bilder im Feld 100 mal 100. fill: Fläche in der Zeichenfarbe, cut: Linie in der Schildfarbe darüber, line: Linie in der Zeichenfarbe.
const PICTURE_PATHS = {
  herz: { fill: 'M50 86C20 62 12 48 12 34a19 19 0 0 1 38-6 19 19 0 0 1 38 6c0 14-8 28-38 52z', cut: 'M12 50h22l8-15 13 29 8-14h25' },
  knochen: { fill: 'M30 70 70 30a11 11 0 1 1 14-14 11 11 0 1 1-6 22L38 78a11 11 0 1 1-14 14 11 11 0 1 1 6-22z', cut: 'M38 38l9 9-3 8 11 0-1 9 10 6' },
  blume: { fill: 'M50 42a14 14 0 1 1 13-20 14 14 0 1 1 8 25 14 14 0 1 1-21 12 14 14 0 1 1-21-12 14 14 0 1 1 8-25 14 14 0 0 1 13 20z', line: 'M50 56v36M50 82c8-12 18-12 24-12M50 88c-8-10-16-10-22-10', dot: [50, 38, 9] },
  kopf: { fill: 'M30 92V72C18 64 14 52 16 40 19 20 35 10 52 10c20 0 32 14 32 30l8 16-9 3v11c0 6-4 8-9 8H64v14z', cut: 'M56 20 40 44h16L44 66' },
  fuss: { fill: 'M34 90c-12 0-15-10-11-22 4-11 2-20 4-30 3-12 32-12 37 2 4 12-6 20-8 32-2 11-10 18-22 18zM36 22a11 12 0 1 1-22 0 11 12 0 1 1 22 0zM52 19a6 7 0 1 1-12 0 6 7 0 1 1 12 0zM66 23a5.500 6 0 1 1-11 0 5.500 6 0 1 1 11 0zM78 31a5 5.500 0 1 1-10 0 5 5.500 0 1 1 10 0z', line: 'M4 10l6 6M2 26h8M22 2v5' },
  tropfen: { fill: 'M50 8c16 22 27 36 27 53a27 27 0 0 1-54 0C23 44 34 30 50 8z', cut: 'M37 62a14 14 0 0 0 13 14' },
  schild: { fill: 'M50 8 86 20v26c0 24-16 38-36 46C30 84 14 70 14 46V20z', cut: 'M32 48l13 14 24-28' },
  lupe: { fill: 'M42 10a30 30 0 1 1 0 60 30 30 0 1 1 0-60z', cut: 'M28 41l10 11 18-23', line: 'M64 63 88 88' },
  paket: { fill: 'M12 30h76v56H12zM18 14h64l6 12H12z', cut: 'M50 14v30M36 60h28M36 72h18' },
  dampf: { fill: 'M14 60h72v28H14z', cut: 'M26 74h48', line: 'M30 48c-8-10 8-16 0-30M50 48c-8-10 8-16 0-30M70 48c-8-10 8-16 0-30' },
  karte: { fill: 'M8 22h84v58H8z', cut: 'M20 40h18v14H20zM20 68h38M66 68h14' },
  befund: { fill: 'M20 8h44l18 18v66H20z', cut: 'M50 30v28M36 44h28M34 72h34' },
  doppelt: { fill: 'M12 10h50v62H12zM70 28h18v62H38V80h32z', cut: 'M24 28l26 26M50 28 24 54' },
  kalender: { fill: 'M10 20h80v70H10z', cut: 'M10 40h80M30 56h8M48 56h8M66 56h8M30 73h8M48 73h8', line: 'M30 8v14M70 8v14' },
  flocke: { fill: 'M50 44a6 6 0 1 1 0 12 6 6 0 1 1 0-12z', line: 'M50 8v84M14 29l72 42M86 29 14 71M38 14l12 12 12-12M38 86l12-12 12 12' },
  ordner: { fill: 'M8 22h32l8 10h44v54H8z', cut: 'M24 58h52' },
  thermometer: { fill: 'M40 56V20a10 10 0 0 1 20 0v36a19 19 0 1 1-20 0z', cut: 'M50 30v42', line: 'M70 22h12M70 36h8M70 50h12' },
};

/** Schild über dem Karteischrank: Bild und Name. Die Schrift kommt eventuell erst nach dem ersten Bild an. */
export function createBoard(block, group, { name, farbe, bild }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const lines = name.split('\u00ad').map((part, i, all) => (i < all.length - 1 ? `${part}-` : part));
  const picture = PICTURE_PATHS[bild];
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, 1000, 400);
    ctx.fillStyle = farbe;
    ctx.fillRect(0, 0, 340, 400);
    if (picture) {
      const color = signColor(farbe);
      ctx.setTransform(2.6, 0, 0, 2.6, 40, 70);
      ctx.lineWidth = 6;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.fill(new Path2D(picture.fill));
      if (picture.line) ctx.stroke(new Path2D(picture.line));
      ctx.fillStyle = ctx.strokeStyle = farbe;
      if (picture.cut) ctx.stroke(new Path2D(picture.cut));
      if (picture.dot) {
        ctx.beginPath();
        ctx.arc(...picture.dot, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "700 100px 'Baloo 2', sans-serif";
    const size = Math.min(170, 330 / lines.length, ...lines.map((line) => (100 * 600) / ctx.measureText(line).width));
    ctx.font = `700 ${size}px 'Baloo 2', sans-serif`;
    lines.forEach((line, i) => ctx.fillText(line, 670, 200 + size * 0.08 + (i - (lines.length - 1) / 2) * size * 0.86));
    texture.needsUpdate = true;
  };
  draw();
  document.fonts?.load("700 100px 'Baloo 2'").then(draw, () => {});
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.width, BOARD.height), new THREE.MeshLambertMaterial({ map: texture }));
  const turn = block.facing * HALF;
  const out = BOARD.z + 0.036;
  board.position.set(block.x + Math.sin(turn) * out, block.y0 + BOARD.y, block.z + Math.cos(turn) * out);
  board.rotation.y = turn;
  group.add(board);
}

/** Karteischrank einer Diagnose: Schubladen in ihrer Farbe, oben eine offene Hängekartei. Das Schild zeichnet createLetterViews. */
export const drawDiagnosis = (b, params) => drawCounter(b, diagnosisKind(params.kind).farbe, true);
/** Schrank mit Schildrahmen, auch für die Stationen anderer Räume. filing: oben steckt eine Hängekartei. */
export function drawCounter(b, farbe, filing = false) {
  b.soft(0.94, 1.08, 0.7, COLORS.robot, 0, 0.54, 0, null, 0.04);
  for (const y of [0.3, 0.76]) {
    b.soft(0.82, 0.4, 0.04, farbe, 0, y, 0.35, null, 0.015);
    b.box(0.34, 0.12, 0.02, COLORS.paper, 0, y + 0.07, 0.372).box(0.26, 0.04, 0.05, COLORS.robotDark, 0, y - 0.08, 0.38);
  }
  if (filing) for (let i = 0; i < 4; i++) b.box(0.74, 0.12, 0.02, i % 2 ? COLORS.paper : farbe, 0, 1.12, -0.02 - i * 0.06);
  for (const x of [-0.36, 0.36]) b.box(0.05, 0.5, 0.05, COLORS.metal, x, 1.25, BOARD.z - 0.05);
  b.soft(BOARD.width + 0.08, BOARD.height + 0.08, 0.07, COLORS.ink, 0, BOARD.y, BOARD.z - 0.01, null, 0.03);
}

/** Blatt mit Briefkopf und Schreiblinien, für alle Sorten gleich: Wohin es gehört, steht nur im Text. */
function letterMesh(material) {
  const b = new ShapeBuilder().box(0.56, 0.76, 0.03, COLORS.paper, 0, 0, 0);
  for (const side of [1, -1]) {
    b.box(0.56, 0.05, 0.01, COLORS.robotDark, 0, 0.355, side * 0.013);
    b.box(0.13, 0.045, 0.01, '#d8433b', side * 0.17, 0.25, side * 0.015).box(0.045, 0.13, 0.01, '#d8433b', side * 0.17, 0.25, side * 0.015);
    for (const [y, w] of [[0.27, 0.2], [0.21, 0.14], [0.08, 0.42], [0, 0.42], [-0.08, 0.42], [-0.16, 0.28]]) b.box(w, 0.025, 0.01, COLORS.robotDark, side * (w / 2 - 0.21), y, side * 0.015);
    b.box(0.42, 0.07, 0.01, COLORS.action, 0, -0.28, side * 0.015); // hier fehlt die Diagnose
  }
  return b.mesh(material);
}

export function createLetterViews(level, group, material) {
  for (const block of level.blocks) if (block.type === 'diagnosis') createBoard(block, group, diagnosisKind(block.params.kind));
  return createSheetViews(level, group, {
    type: 'letter', mesh: () => letterMesh(material), carried: 1.4,
    // Einsortierte Briefe stecken vorn in der Hängekartei
    park: (rack, slot, turn, goal, pose) => {
      const out = 0.12 + (slot % 3) * 0.06;
      goal.set(rack.x + Math.sin(turn) * out, rack.y0 + 1.02, rack.z + Math.cos(turn) * out);
      pose.set(0, turn, 0);
    },
  });
}
