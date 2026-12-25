// Zeichnet, was beim Praxismanager zu planen ist: Namensschilder und die Wandtafel mit einem Feld je Wochentag.
import * as THREE from 'three';
import { COLORS } from './shapes.js';
import { DAYS, staffKind } from './roster.js';

const HALF = Math.PI / 2;
const BOARD = { width: 2.94, height: 1.36, y: 1.76, z: -0.44 };
const CARD = { width: 1.34, height: 0.7 };
const SLOT_Y = -0.2; // Mitte des Feldes fürs Namensschild, von der Tafelmitte aus
const GOOD = '#2c7443';

/** Canvas als Bild auf einer Fläche. draw(ctx) läuft noch einmal, sobald die Schrift geladen ist. */
function picture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const redraw = () => {
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
    map.needsUpdate = true;
  };
  redraw();
  document.fonts?.load("700 100px 'Baloo 2'").then(redraw, () => {});
  return { map, redraw };
}
/** Text, der höchstens width breit wird. */
function label(ctx, text, x, y, size, width, color, align = 'center') {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${size}px 'Baloo 2', sans-serif`;
  const fit = Math.min(size, (size * width) / ctx.measureText(text).width);
  ctx.font = `700 ${fit}px 'Baloo 2', sans-serif`;
  ctx.fillText(text, x, y + fit * 0.08);
}

/** Namensschild: Gesicht in der Farbe der Person, daneben der Name. mood: calm, happy oder angry. */
function drawCard(ctx, { name, farbe }, mood) {
  const angry = mood === 'angry';
  ctx.fillStyle = angry ? COLORS.virus : mood === 'happy' ? GOOD : COLORS.ink;
  ctx.fillRect(0, 0, 670, 350);
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(16, 16, 638, 318);
  ctx.fillStyle = farbe;
  ctx.fillRect(16, 16, 268, 318);
  ctx.beginPath();
  ctx.arc(150, 175, 104, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.paper;
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = COLORS.ink;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(150 + side * 38, 158, 12, 0, Math.PI * 2);
    ctx.fill();
    if (!angry) continue;
    ctx.beginPath();
    ctx.moveTo(150 + side * 62, 112);
    ctx.lineTo(150 + side * 22, 130);
    ctx.stroke();
  }
  ctx.beginPath();
  if (angry) ctx.arc(150, 254, 42, Math.PI * 1.2, Math.PI * 1.8);
  else if (mood === 'happy') ctx.arc(150, 188, 48, Math.PI * 0.12, Math.PI * 0.88);
  else { ctx.moveTo(120, 220); ctx.lineTo(180, 220); }
  ctx.stroke();
  const parts = name.split(' ');
  ctx.font = "700 100px 'Baloo 2', sans-serif";
  const size = Math.min(118, ...parts.map((part) => (100 * 330) / ctx.measureText(part).width)); // beide Zeilen gleich groß
  parts.forEach((part, i) => label(ctx, part, 469, 175 + (i - (parts.length - 1) / 2) * 104, size, 340, COLORS.ink));
}

/** Tafelfeld eines Wochentags: Kopf mit dem Tag, darunter der gestrichelte Platz fürs Schild. */
function createDay(block, group) {
  const { map } = picture(1176, 544, (ctx) => {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, 1176, 544);
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(0, 0, 1176, 138);
    ctx.fillRect(0, 0, 6, 544);
    ctx.fillRect(1170, 0, 6, 544);
    label(ctx, DAYS[block.params.day] ?? '?', 588, 70, 124, 1000, COLORS.paper);
    ctx.strokeStyle = COLORS.robotDark;
    ctx.lineWidth = 6;
    ctx.setLineDash([26, 20]);
    ctx.strokeRect(588 - 280, 352 - 150, 560, 300);
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.width, BOARD.height), new THREE.MeshLambertMaterial({ map }));
  const turn = block.facing * HALF;
  board.position.set(block.x + Math.sin(turn) * (BOARD.z + 0.01), block.y0 + BOARD.y, block.z + Math.cos(turn) * (BOARD.z + 0.01));
  board.rotation.y = turn;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 4).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: COLORS.action, emissive: '#7a5200' }));
  arrow.position.set(block.x, 1.35, block.z);
  arrow.userData.moves = true;
  arrow.visible = false;
  group.add(board, arrow);
  return { block, arrow };
}

/** Überschrift über der Tafel und der Stempel, sobald alle zufrieden sind. */
function createTitle(days, group) {
  const middle = days.reduce((sum, d) => sum.add(new THREE.Vector3(d.block.x, d.block.y0, d.block.z)), new THREE.Vector3()).divideScalar(days.length);
  const turn = days[0].block.facing * HALF;
  const add = (width, height, y, out, side, image, props = {}) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshLambertMaterial({ map: image.map, ...props }));
    mesh.position.set(middle.x + Math.sin(turn) * out + Math.cos(turn) * side, middle.y + y, middle.z + Math.cos(turn) * out - Math.sin(turn) * side);
    mesh.rotation.y = turn;
    group.add(mesh);
    return mesh;
  };
  add(5.4, 0.46, 2.71, BOARD.z, 0, picture(1350, 115, (ctx) => {
    ctx.fillStyle = COLORS.action;
    ctx.fillRect(0, 0, 1350, 115);
    label(ctx, 'Spätdienst nächste Woche', 675, 58, 92, 1280, COLORS.ink);
  }));
  const stamp = add(2.1, 0.62, 2.62, BOARD.z + 0.12, 3.7, picture(630, 186, (ctx) => {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, 630, 186);
    ctx.strokeStyle = GOOD;
    ctx.lineWidth = 16;
    ctx.strokeRect(16, 16, 598, 154);
    label(ctx, 'Genehmigt', 315, 93, 120, 540, GOOD);
  }));
  stamp.rotation.z = 0.09;
  stamp.userData.moves = true;
  stamp.visible = false;
  return stamp;
}

/** Gestell unter der Tafel: Ablage mit Stiften und Schwamm, dazu der Rahmen des Feldes. */
export function drawShiftDay(b) {
  b.box(BOARD.width + 0.06, BOARD.height + 0.08, 0.05, COLORS.metal, 0, BOARD.y, BOARD.z - 0.025);
  b.soft(0.9, 0.86, 0.46, COLORS.robot, 0, 0.43, -0.2, null, 0.04).box(0.78, 0.66, 0.02, '#dfe5e8', 0, 0.42, 0.035);
  b.soft(0.98, 0.07, 0.54, COLORS.table, 0, 0.89, -0.18, null, 0.02);
  for (const [x, color] of [[-0.3, '#d9673f'], [-0.18, COLORS.leaf], [-0.06, COLORS.ink]]) b.box(0.05, 0.05, 0.26, color, x, 0.95, -0.14, [0, 0.2, 0]);
  b.soft(0.24, 0.09, 0.15, '#f2e06a', 0.28, 0.965, -0.14, null, 0.02);
}

export function createRosterViews(level, group) {
  const days = level.blocks.filter((b) => b.type === 'shiftDay').map((block) => createDay(block, group));
  const stamp = days.length ? createTitle(days, group) : null;
  const views = level.blocks.filter((b) => b.type === 'shiftCard').map((block) => {
    const view = { block, mood: 'calm', phase: (block.row * 3 + block.col) % 6, flight: 1, last: 'lying', rack: null, from: new THREE.Vector3() };
    const front = picture(670, 350, (ctx) => drawCard(ctx, staffKind(block.params.kind), view.mood));
    view.redraw = front.redraw;
    view.mesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD.width, CARD.height), new THREE.MeshLambertMaterial({ map: front.map, side: THREE.DoubleSide }));
    view.mesh.userData.moves = true;
    view.mesh.position.set(block.x, block.y0 + 0.65, block.z);
    view.mesh.scale.setScalar(0.72);
    view.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.9, depthWrite: false }));
    view.ring.position.set(block.x, block.y0 + 0.03, block.z);
    group.add(view.mesh, view.ring);
    return view;
  });
  const goal = new THREE.Vector3();
  const pose = new THREE.Euler();
  const turned = new THREE.Quaternion();
  let stamped = 0;
  return (dt, { time, tasks, robot, robotOf }) => {
    if (!views.length) return;
    const cards = views.map((v) => (robot && tasks.items?.find((t) => t.block === v.block)) || { state: 'lying', rack: null });
    const angry = robot ? tasks.unhappy : [];
    views.forEach((v, i) => {
      const { state, rack, kind } = cards[i];
      const hangs = !!rack;
      if (state !== v.last || rack !== v.rack) {
        // Vom Hängen zum Genehmigen bleibt das Schild, wo es ist
        if (rack !== v.rack || !hangs) { v.from.copy(v.mesh.position); v.flight = 0; }
        v.last = state;
        v.rack = rack;
      }
      const mood = state === 'sorted' ? 'happy' : angry.includes(kind) ? 'angry' : 'calm';
      if (mood !== v.mood) { v.mood = mood; v.redraw(); }
      v.flight = Math.min(1, v.flight + dt * 2.8);
      v.ring.visible = state === 'lying';
      let size = 0.72;
      if (hangs) {
        const turn = rack.facing * HALF;
        const out = BOARD.z + 0.05;
        goal.set(rack.x + Math.sin(turn) * out, rack.y0 + BOARD.y + SLOT_Y, rack.z + Math.cos(turn) * out);
        pose.set(0, turn, mood === 'angry' ? Math.sin(time * 9 + v.phase) * 0.06 : 0);
        size = 1;
      } else if (state === 'carried') {
        const robot = robotOf(cards[i]);
        goal.set(robot.x, robot.y + 1.72, robot.z);
        pose.set(-0.35, 0, Math.sin(time * 3) * 0.04);
      } else {
        goal.set(v.block.x, v.block.y0 + 0.65 + Math.sin(time * 2.4 + v.phase) * 0.05, v.block.z);
        pose.set(-0.25, Math.sin(time * 1.1 + v.phase) * 0.35, 0);
      }
      v.mesh.position.lerpVectors(v.from, goal, 1 - (1 - v.flight) ** 3);
      if (v.flight < 1) v.mesh.position.y += Math.sin(v.flight * Math.PI) * 0.6;
      const ease = 1 - Math.exp(-dt * 12);
      v.mesh.quaternion.slerp(turned.setFromEuler(pose), ease);
      v.mesh.scale.setScalar(v.mesh.scale.x + (size - v.mesh.scale.x) * ease);
    });
    const carrying = cards.some((c) => c.state === 'carried');
    for (const { block, arrow } of days) {
      arrow.visible = carrying && !cards.some((c) => c.rack === block);
      arrow.position.y = block.y0 + 1.35 + Math.sin(time * 3.2) * 0.08;
      arrow.rotation.y = time * 1.4;
    }
    if (!stamp) return;
    const done = cards.every((c) => c.state === 'sorted');
    stamped = done ? Math.min(1, stamped + dt * 2.6) : 0;
    stamp.visible = done;
    stamp.scale.setScalar(1 + 1.4 * (1 - stamped) ** 3); // saust auf die Tafel herab
  };
}
