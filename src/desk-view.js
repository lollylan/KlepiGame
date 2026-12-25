// Zeichnet, was an der Anmeldung zu sortieren ist: Formulare und die Ordner mit ihren Rückenschildern.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { signColor } from './tube-kinds.js';
import { formKind } from './form-kinds.js';
import { sign } from './lab-view.js';

const HALF = Math.PI / 2;
const SPINE = 0.35; // Vorderkante des Ordnerrückens

/** Blatt, hochkant um die Mitte, von beiden Seiten lesbar: farbiger Kopf, Zeichen, Schreiblinien. */
function sheetMesh(kindId, material) {
  const { farbe, zeichen } = formKind(kindId);
  const b = new ShapeBuilder().box(0.54, 0.72, 0.03, farbe, 0, 0, 0);
  for (const side of [1, -1]) {
    b.box(0.46, 0.34, 0.01, COLORS.paper, 0, -0.14, side * 0.016);
    sign(b, zeichen, 0.12, signColor(farbe), 0, 0.19, side * 0.013, true);
    for (const y of [-0.04, -0.13, -0.22]) b.box(y < -0.2 ? 0.2 : 0.36, 0.025, 0.01, COLORS.robotDark, y < -0.2 ? side * -0.08 : 0, y, side * 0.019);
  }
  return b.mesh(material);
}

/** Aktenordner, der Rücken zeigt nach vorn. Das Schild mit dem Namen zeichnet createFormViews. */
export function drawBinder(b, params) {
  const { farbe, zeichen } = formKind(params.kind);
  for (const x of [-0.41, 0.41]) b.soft(0.06, 1.6, 0.7, farbe, x, 0.8, 0, null, 0.02);
  b.box(0.8, 1.6, 0.05, farbe, 0, 0.8, SPINE - 0.025).box(0.74, 1.4, 0.6, COLORS.paper, 0, 0.72, -0.02);
  sign(b, zeichen, 0.2, signColor(farbe), 0, 0.72, SPINE, true);
  // Griffloch
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20), COLORS.ink, 0, 0.26, SPINE, [HALF, 0, 0]).add(new THREE.TorusGeometry(0.11, 0.022, 6, 24), COLORS.metal, 0, 0.26, SPINE + 0.01);
}

/** Rückenschild mit dem Namen der Sorte. Die Schrift kommt eventuell erst nach dem ersten Bild an. */
function createLabel(block, group) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // Lange Namen stehen zweizeilig, getrennt am weichen Trennstrich aus formulare.json
  const lines = formKind(block.params.kind).name.split('\u00ad').map((part, i, all) => (i < all.length - 1 ? `${part}-` : part));
  const draw = () => {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, 512, 340);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "700 100px 'Baloo 2', sans-serif";
    const size = Math.min(150, 290 / lines.length, ...lines.map((line) => (100 * 470) / ctx.measureText(line).width));
    ctx.font = `700 ${size}px 'Baloo 2', sans-serif`;
    lines.forEach((line, i) => ctx.fillText(line, 256, canvas.height / 2 + size * 0.08 + (i - (lines.length - 1) / 2) * size * 0.86));
    texture.needsUpdate = true;
  };
  draw();
  document.fonts?.load("700 100px 'Baloo 2'").then(draw, () => {});
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.505), new THREE.MeshLambertMaterial({ map: texture }));
  const turn = block.facing * HALF;
  label.position.set(block.x + Math.sin(turn) * (SPINE + 0.006), block.y0 + 1.25, block.z + Math.cos(turn) * (SPINE + 0.006));
  label.rotation.y = turn;
  group.add(label);
}

/** Formulare: Liegende schweben, getragene stapeln sich auf Klepis Kopf, abgeheftete stecken oben im Ordner. */
export function createFormViews(level, group, material) {
  for (const block of level.blocks) if (block.type === 'binder') createLabel(block, group);
  return createSheetViews(level, group, {
    type: 'form', mesh: (kind) => sheetMesh(kind, material), carried: 1.36,
    park(rack, slot, turn, goal, pose) {
      const x = ((slot % 5) - 2) * 0.13;
      goal.set(rack.x + Math.cos(turn) * x, rack.y0 + 1.3, rack.z - Math.sin(turn) * x);
      pose.set(0, turn + HALF, 0);
    },
  });
}

/** Blätter zum Mitnehmen. mesh(kind) zeichnet eins, carried ist die Höhe über Klepi, park(rack, slot, turn, goal, pose) legt den Platz am Ziel fest. */
export function createSheetViews(level, group, { type, mesh: draw, carried, park, upright = false }) {
  const views = level.blocks.filter((o) => o.type === type).map((block) => {
    const mesh = draw(block.params.kind, block);
    mesh.userData.moves = true;
    mesh.position.set(block.x, block.y0 + 0.55, block.z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.42, 28).rotateX(-HALF),
      new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    ring.position.set(block.x, block.y0 + 0.03, block.z);
    group.add(mesh, ring);
    return { block, mesh, ring, phase: (block.row * 3 + block.col) % 6, flight: 1, last: 'lying', from: new THREE.Vector3() };
  });
  const goal = new THREE.Vector3();
  const pose = new THREE.Euler();
  const turned = new THREE.Quaternion();
  return (dt, { time, tasks, robotOf }) => {
    for (const v of views) {
      const item = tasks.items?.find((t) => t.block === v.block);
      const robot = robotOf(item);
      const state = robot ? item?.state ?? 'lying' : 'lying';
      if (state !== v.last) { v.from.copy(v.mesh.position); v.flight = 0; v.last = state; }
      v.flight = Math.min(1, v.flight + dt * 2.8);
      v.ring.visible = state === 'lying';
      if (state === 'carried') {
        goal.set(robot.x, robot.y + carried + item.slot * 0.07, robot.z);
        pose.set(upright ? 0 : -HALF, 0, v.phase * 0.06 - 0.15); // upright: steht aufrecht auf dem Kopf
      } else if (state === 'sorted') {
        park(item.rack, item.slot, item.rack.facing * HALF, goal, pose);
      } else {
        goal.set(v.block.x, v.block.y0 + 0.55 + Math.sin(time * 2.4 + v.phase) * 0.05, v.block.z);
        pose.set(-0.25, Math.sin(time * 1.1 + v.phase) * 0.5, 0); // pendelt nur, damit das Zeichen lesbar bleibt
      }
      v.mesh.visible = !item?.shredded || v.flight < 0.9;
      v.mesh.position.lerpVectors(v.from, goal, 1 - (1 - v.flight) ** 3);
      if (v.flight < 1) v.mesh.position.y += Math.sin(v.flight * Math.PI) * 0.8;
      v.mesh.quaternion.slerp(turned.setFromEuler(pose), 1 - Math.exp(-dt * 12));
    }
  };
}
