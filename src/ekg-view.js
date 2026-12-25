// Zeichnet den EKG-Raum: Übungspuppe mit Rippen zum Abzählen, Elektroden, Platten im Herztakt und den Bildschirm mit der Kurve.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { createSheetViews } from './desk-view.js';
import { signColor } from './tube-kinds.js';
import { leadKinds } from './room-kinds.js';
import { LEADS, WAVES, ecg } from './heart.js';

const HALF = Math.PI / 2;
const BODY = { width: 17, depth: 19, up: 8 }; // Bildausschnitt in Feldern, up: so weit reicht er über das Brustbein hinaus
const PX = 90; // Bildpunkte je Feld

function drawBody(ctx) {
  const skin = '#ecc9a5';
  const shade = '#d6a97f';
  const line = '#a87449';
  ctx.setTransform(PX, 0, 0, PX, (BODY.width / 2) * PX, BODY.up * PX);
  ctx.lineCap = ctx.lineJoin = 'round';
  // Matte
  ctx.fillStyle = '#4f7186';
  ctx.beginPath();
  ctx.roundRect(-8.3, -7.7, 16.6, 18.4, 1.2);
  ctx.fill();
  ctx.strokeStyle = '#7e9caf';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.roundRect(-7.95, -7.35, 15.9, 17.7, 1);
  ctx.stroke();
  const limb = (from, to, width) => {
    ctx.strokeStyle = skin;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
  };
  for (const s of [-1, 1]) {
    limb([s * 4.2, -2.1], [s * 7, 3.5], 1.35); // Arme
    limb([s * 7, 3.5], [s * 7.2, 4.3], 1.5);   // Hände
    limb([s * 1.9, 5.4], [s * 1.8, 8.9], 2);   // Beine
    limb([s * 1.8, 9.2], [s * 2.3, 9.7], 1.5); // Füße
  }
  limb([0, -4.4], [0, -2.6], 1.9); // Hals
  ctx.fillStyle = skin;
  ctx.beginPath(); // Rumpf
  ctx.moveTo(-3.2, -2.9);
  ctx.bezierCurveTo(-5.2, -2.8, -5.4, -1.2, -5.1, 0.6);
  ctx.bezierCurveTo(-4.9, 2.6, -4, 3.4, -3.7, 5.8);
  ctx.lineTo(3.7, 5.8);
  ctx.bezierCurveTo(4, 3.4, 5.1, 2.6, 5.2, 0.6);
  ctx.bezierCurveTo(5.4, -1.2, 5.2, -2.8, 3.2, -2.9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f9a58'; // Turnhose
  ctx.beginPath();
  ctx.moveTo(-3.75, 4.7);
  ctx.lineTo(3.75, 4.7);
  ctx.lineTo(3.1, 7);
  ctx.lineTo(0.55, 7);
  ctx.lineTo(0, 6.2);
  ctx.lineTo(-0.55, 7);
  ctx.lineTo(-3.1, 7);
  ctx.closePath();
  ctx.fill();
  // Herz, leicht links
  ctx.fillStyle = 'rgba(207, 72, 72, .34)';
  ctx.beginPath();
  ctx.ellipse(1.15, 0.45, 1.75, 1.3, 0.6, 0, Math.PI * 2);
  ctx.fill();
  // Rippen 2 bis 7, der 4. Zwischenrippenraum liegt genau auf Höhe 0
  ctx.font = "700 .42px 'Baloo 2', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let n = 2; n <= 7; n++) {
    const y = -0.45 + (n - 4) * 0.9;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 0.45, y);
      ctx.quadraticCurveTo(s * 2.8, y + 1.05, s * (n < 4 ? 4.3 : 4.75), y + 0.35);
      ctx.strokeStyle = shade;
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }
  }
  ctx.fillStyle = shade; // Brustbein
  ctx.beginPath();
  ctx.roundRect(-0.42, -2.55, 0.84, 5.2, 0.3);
  ctx.fill();
  ctx.fillStyle = '#6b4122';
  for (let n = 2; n <= 7; n++) ctx.fillText(String(n), 0, -0.45 + (n - 4) * 0.9);
  // Schlüsselbeine, dazu drei Hilfslinien links: Mitte des Schlüsselbeins, vordere und mittlere Achsellinie
  for (const s of [-1, 1]) limbLine(ctx, [[s * 0.5, -2.45], [s * 2.6, -2.75], [s * 4.5, -2.3]], line, 0.26);
  ctx.setLineDash([0.16, 0.2]);
  for (const x of [LEADS.v4[0], LEADS.v5[0], LEADS.v6[0]]) limbLine(ctx, [[x, x < 3 ? -2.5 : -1.5], [x, 3]], '#5d3b22', 0.06);
  ctx.setLineDash([]);
  // Kopf
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(0, -5.5, 1.55, 1.75, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4d28';
  ctx.beginPath();
  ctx.ellipse(0, -6.35, 1.62, 1.05, 0, Math.PI, 0);
  ctx.quadraticCurveTo(0.6, -5.9, -0.2, -6.4);
  ctx.quadraticCurveTo(-1, -5.9, -1.62, -6.1);
  ctx.fill();
  ctx.fillStyle = COLORS.ink;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 0.55, -5.4, 0.15, 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  limbLine(ctx, [[-0.5, -4.75], [0, -4.4], [0.5, -4.75]], '#9c3b32', 0.12);
}
function limbLine(ctx, [a, b, c], color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...a);
  if (c) ctx.quadraticCurveTo(...b, ...c);
  else ctx.lineTo(...b);
  ctx.stroke();
}

/** Beschriftete Fläche. draw(ctx) malt neu, sobald die Schrift geladen ist. */
export function canvasPlane(width, height, pxWidth, pxHeight, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = pxWidth;
  canvas.height = pxHeight;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const paint = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pxWidth, pxHeight);
    draw(ctx);
    texture.needsUpdate = true;
  };
  paint();
  document.fonts?.load("700 40px 'Baloo 2'").then(paint, () => {});
  const Material = options.bright ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new Material({ map: texture, transparent: !!options.transparent }));
  mesh.userData.paint = paint;
  return mesh;
}

/** Klebeelektrode mit Druckknopf, blickt nach vorn. V1 bis V6 tragen ihren Namen. */
function electrodeMesh(kind, material) {
  const { farbe, kurz } = leadKinds.get(kind);
  const b = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 28).rotateX(HALF), COLORS.paper)
    .add(new THREE.CylinderGeometry(0.32, 0.34, 0.1, 28).rotateX(HALF), farbe, 0, 0, 0.02);
  if (!kurz) b.add(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 16).rotateX(HALF), COLORS.metal, 0, 0, 0.08);
  const mesh = b.mesh(material);
  if (kurz) {
    const label = canvasPlane(0.5, 0.36, 128, 92, (ctx) => {
      ctx.fillStyle = signColor(farbe);
      ctx.font = "800 84px 'Baloo 2', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kurz, 64, 52);
    }, { transparent: true });
    label.position.z = 0.075;
    mesh.add(label);
  }
  return mesh;
}

export function createEcgViews(level, group, material) {
  const cs = level.cellSize;
  const updates = [];

  const dummy = level.blocks.find((b) => b.type === 'dummy');
  const rings = [];
  if (dummy) {
    const body = canvasPlane(BODY.width * cs, BODY.depth * cs, BODY.width * PX, BODY.depth * PX, drawBody, { transparent: true });
    body.geometry.rotateX(-HALF);
    body.position.set(dummy.x, dummy.y0 + 0.012, dummy.z + (BODY.depth / 2 - BODY.up) * cs);
    body.renderOrder = -1;
    group.add(body);
    for (const [kind, [x, z]] of Object.entries(LEADS)) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.43, 32).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.paper, transparent: true, depthWrite: false }));
      ring.position.set(dummy.x + x * cs, dummy.y0 + 0.03, dummy.z + z * cs);
      ring.userData.moves = true;
      group.add(ring);
      rings.push({ kind, ring });
    }
    updates.push((dt, { time, tasks, robotOf }) => {
      const held = tasks.items?.find((t) => t.family === 'electrode' && t.state === 'carried');
      const carrying = !!held;
      const robot = robotOf(held);
      for (const { kind, ring } of rings) {
        ring.visible = !tasks.items?.some((t) => t.family === 'electrode' && t.state === 'sorted' && t.kind === kind);
        const close = carrying && robot && Math.hypot(robot.x - ring.position.x, robot.z - ring.position.z) < 0.52;
        ring.material.color.set(carrying ? COLORS.action : COLORS.paper);
        ring.material.opacity = carrying ? 1 : 0.6;
        ring.scale.setScalar(close ? 1.25 : carrying ? 1 + Math.sin(time * 5) * 0.06 : 1);
      }
    });
  }
  updates.push(createSheetViews(level, group, {
    type: 'electrode', mesh: (kind) => electrodeMesh(kind, material), carried: 1.4,
    park: (rack, slot, turn, goal, pose) => {
      goal.set(rack.x, rack.y0 + 0.05, rack.z);
      pose.set(-HALF, 0, 0);
    },
  }));

  // Platten im Herztakt: Kolben mit blauer Trittfläche, die R-Zacke ist gelb gerändert
  for (const block of level.blocks.filter((b) => b.type === 'heartPad')) {
    const wave = WAVES[block.params.wave ?? 'p'];
    const root = new THREE.Group();
    root.userData.moves = true;
    const b = new ShapeBuilder()
      .add(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 32), wave.fling ? COLORS.action : COLORS.robot, 0, -0.07, 0)
      .add(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 32), COLORS.chair, 0, -0.05, 0)
      .add(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 14), COLORS.metal, 0, -0.75, 0);
    // Herz obendrauf
    for (const x of [-0.1, 0.1]) b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 18), COLORS.paper, x, 0.016, -0.07);
    b.box(0.27, 0.012, 0.27, COLORS.paper, 0, 0.016, 0.02, [0, Math.PI / 4, 0]);
    root.add(b.mesh(material));
    root.scale.setScalar(cs);
    root.position.set(block.x, block.y0 + 0.3, block.z);
    group.add(root);
    updates.push((dt, { heart }) => {
      const pad = heart?.pads.find((p) => p.block === block);
      if (pad) root.position.y = pad.top;
    });
  }

  // Bildschirm an der Wand: Die Kurve wird mit jeder Elektrode ruhiger
  for (const block of level.blocks.filter((b) => b.type === 'ecgScreen')) {
    const turn = block.facing * HALF;
    const root = new THREE.Group();
    root.position.set(block.x - Math.sin(turn) * 0.42 * cs, block.y0 + 1.9, block.z - Math.cos(turn) * 0.42 * cs);
    root.rotation.y = turn;
    root.add(new ShapeBuilder().soft(3.7, 1.55, 0.14, COLORS.ink, 0, 0, 0, null, 0.06).mesh(material));
    let state = null;
    const screen = canvasPlane(3.5, 1.35, 700, 270, (ctx) => {
      ctx.fillStyle = COLORS.screen;
      ctx.fillRect(0, 0, 700, 270);
      ctx.strokeStyle = '#21455f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= 700; x += 45) { ctx.moveTo(x, 0); ctx.lineTo(x, 270); }
      for (let y = 0; y <= 270; y += 45) { ctx.moveTo(0, y); ctx.lineTo(700, y); }
      ctx.stroke();
      const heart = state?.heart;
      const placed = state?.placed ?? 0;
      ctx.strokeStyle = COLORS.glow;
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const now = heart ? heart.phase * heart.seconds : 1;
      const seconds = heart?.seconds ?? 1.8;
      for (let x = 0; x <= 700; x += 4) {
        const phase = (((now - (700 - x) / 160) / seconds) % 1 + 1) % 1;
        const noise = (1 - placed) * (Math.sin(x * 0.9 + (state?.time ?? 0) * 31) * 16 + Math.sin(x * 0.23 + (state?.time ?? 0) * 17) * 12);
        const y = 180 - ecg(phase) * 130 + noise;
        if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }, { bright: true });
    screen.position.z = 0.075;
    root.add(screen);
    group.add(root);
    let wait = 0;
    updates.push((dt, { heart, tasks, time }) => {
      wait -= dt;
      if (!heart || wait > 0) return;
      wait = 1 / 30;
      const leads = tasks.items.filter((t) => t.family === 'electrode');
      state = { heart, time, placed: leads.length ? leads.filter((t) => t.state === 'sorted').length / leads.length : 1 };
      screen.userData.paint();
    });
  }
  return (dt, state) => { for (const update of updates) update(dt, state); };
}
