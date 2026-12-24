// Zeichnet einen geladenen Raum: Boden, Wände, Möbel, Fenster, Knopf, Dateiteil.
import * as THREE from 'three';
import { ShapeBuilder, COLORS, worldMaterial } from './shapes.js';
import { mergeCells } from './level-loader.js';

const TURN = Math.PI / 2;
const BOOKS = ['#e2574c', '#f2f0e6', '#2f6fc4', '#ffc531', '#3f9a58'];

// Aussehen der Möbel, jeweils um die Feldmitte mit Unterkante bei y = 0.
const FURNITURE = {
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
};

export function createLevelView(level) {
  const cs = level.cellSize;
  const group = new THREE.Group();
  const material = worldMaterial();
  const b = new ShapeBuilder();
  const clocks = [];

  for (const block of level.blocks) {
    const { type, x, z, y0, y1, facing, params, row, col } = block;
    if (type === 'floor' || type === 'virusFloor') {
      const tile = (row + col) % 2 ? COLORS.floorA : COLORS.floorB;
      // Vom untersten Boden sieht man nur die Oberseite, Seitenflächen gäben sichtbare Fugen
      if (block.layer) b.place(x, 0, z).box(cs, y1 - y0, cs, tile, 0, (y0 + y1) / 2, 0);
      else b.place(x, y1, z).add(new THREE.PlaneGeometry(cs, cs).rotateX(-TURN), tile);
    } else if (type === 'wall') {
      if (params.decor === 'poster') addPoster(b.place(x, y0, z, facing * TURN), cs);
      if (params.decor === 'clock') clocks.push(createClock(group, block, cs));
    } else if (FURNITURE[type]) {
      b.place(x, y0, z, facing * TURN);
      FURNITURE[type](b, params, row * 5 + col);
    }
  }
  // Wände als durchgehende Stücke, damit keine Fugen zu sehen sind
  const walls = new Map();
  for (const w of level.blocks.filter((o) => o.type === 'wall')) {
    const h = w.def.visibleHeight(w.params) * cs;
    const key = `${w.y0}|${h}`;
    if (!walls.has(key)) walls.set(key, { h, y0: w.y0, cells: [] });
    walls.get(key).cells.push(w);
  }
  for (const { h, y0, cells } of walls.values()) {
    for (const r of mergeCells(cells, cs, () => [y0, y0 + h])) {
      const w = r.hx * 2;
      const d = r.hz * 2;
      b.place(r.x, y0, r.z).box(w, h, d, COLORS.wall, 0, h / 2, 0);
      b.box(w + 0.01, 0.08, d + 0.01, COLORS.wallTop, 0, h, 0).box(w + 0.03, 0.16, d + 0.03, COLORS.skirting, 0, 0.08, 0);
    }
  }
  const room = b.mesh(material);
  group.add(room, createContactShadows(level)); // weiche Schatten, damit Möbel nicht zu schweben scheinen

  const windows = level.windows.map((w) => ({ id: w.id, view: createWindow(w, cs, group, material) }));
  const buttons = new Map(level.buttons.map((btn) => [btn, createButton(btn, group, material)]));
  const file = level.goal && createFilePart(level.goal, group);
  for (const child of group.children) child.matrixAutoUpdate = child.userData.moves === true;
  group.children.forEach((c) => c.updateMatrix());

  return {
    group,
    /** state: { time, minutes, tasks } */
    update(dt, state) {
      for (const { id, view } of windows) view.update(dt, state.tasks.isOpen(id));
      for (const t of state.tasks.buttons) buttons.get(t.block)?.update(dt, t.pressed, state.tasks.isOpen(t.target), state.time);
      for (const c of clocks) c(state.minutes);
      file?.update(dt, state.time, state.tasks.done);
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    },
  };
}

function addPoster(b, cs) {
  // „Bitte Platz nehmen“ als Bild: Papier mit Herz und Pflaster
  const z = cs / 2;
  b.soft(0.86, 1.15, 0.05, COLORS.ink, 0, 1.75, z, null, 0.02);
  b.box(0.76, 1.05, 0.03, COLORS.paper, 0, 1.75, z + 0.025);
  const red = '#e2574c';
  b.box(0.28, 0.28, 0.02, red, 0, 1.84, z + 0.045, [0, 0, Math.PI / 4]);
  for (const x of [-0.1, 0.1]) b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 12), red, x, 1.94, z + 0.045, [Math.PI / 2, 0, 0]);
  b.soft(0.4, 0.12, 0.02, '#f0c39a', 0, 1.86, z + 0.065, [0, 0, -0.5], 0.01);
  for (const y of [1.5, 1.42]) b.box(0.5, 0.035, 0.01, COLORS.robotDark, 0, y, z + 0.045);
}

function createClock(group, block, cs) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const face = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 24), COLORS.ink, 0, 0, 0, [TURN, 0, 0])
    .add(new THREE.CylinderGeometry(0.39, 0.39, 0.02, 24), COLORS.paper, 0, 0, 0.045, [TURN, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    face.box(0.03, i % 3 ? 0.05 : 0.09, 0.01, COLORS.ink, Math.sin(a) * 0.32, Math.cos(a) * 0.32, 0.058, [0, 0, -a]);
  }
  const clock = face.mesh(mat);
  const hand = (w, l, color, z) => {
    const m = new ShapeBuilder().box(w, l, 0.012, color, 0, l / 2 - 0.03, z).mesh(mat);
    clock.add(m);
    return m;
  };
  const hour = hand(0.05, 0.23, COLORS.ink, 0.07);
  const minute = hand(0.035, 0.33, COLORS.virus, 0.085);
  const turn = block.facing * TURN;
  clock.position.set(block.x + Math.sin(turn) * (cs / 2 + 0.04), block.y0 + 1.95, block.z + Math.cos(turn) * (cs / 2 + 0.04));
  clock.rotation.y = turn;
  group.add(clock);
  return (minutes) => {
    hour.rotation.z = -(minutes / 720) * Math.PI * 2;
    minute.rotation.z = -(minutes / 60) * Math.PI * 2;
  };
}

function createContactShadows(level) {
  const items = level.blocks.filter((o) => FURNITURE[o.type] && o.layer === 1);
  const geo = new THREE.PlaneGeometry(1.35, 1.35).rotateX(-TURN);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 8, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(22,50,79,0.42)');
  gradient.addColorStop(1, 'rgba(22,50,79,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((o, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(o.x, o.y0 + 0.015, o.z)));
  mesh.frustumCulled = false;
  return mesh;
}

function createWindow(win, cs, group, material) {
  const width = win.cells.length * cs;
  const root = new THREE.Group();
  root.position.set(win.x, win.y0, win.z);
  root.rotation.y = win.facing * TURN;
  group.add(root);

  const low = 0.95;
  const high = 2.6;
  const frame = new ShapeBuilder()
    .box(width, low, cs, COLORS.wall, 0, low / 2, 0)
    .box(width, 3 - high, cs, COLORS.wall, 0, (3 + high) / 2, 0)
    .box(width, 0.08, cs * 1.004, COLORS.wallTop, 0, 3, 0)
    .box(width, 0.16, cs * 1.03, COLORS.skirting, 0, 0.08, 0)
    .soft(width + 0.1, 0.1, 0.3, COLORS.skirting, 0, low, cs / 2, null, 0.03)
    .box(width, 0.1, 0.14, COLORS.skirting, 0, high - 0.05, cs / 2 - 0.05)
    .box(0.1, high - low, 0.14, COLORS.skirting, -width / 2 + 0.05, (low + high) / 2, cs / 2 - 0.05)
    .box(0.1, high - low, 0.14, COLORS.skirting, width / 2 - 0.05, (low + high) / 2, cs / 2 - 0.05);
  root.add(frame.mesh(material));

  // Abendhimmel mit ein paar Häusern
  const sky = new ShapeBuilder().box(width, 0.9, 0.02, '#3d5a8c', 0, 2.2, 0).box(width, 0.45, 0.02, '#e58f6b', 0, 1.55, 0).box(width, 0.4, 0.02, '#ffc98a', 0, 1.15, 0);
  for (let i = 0; i < width * 2; i++) {
    const h = 0.3 + ((i * 37) % 5) * 0.09;
    sky.box(0.46, h, 0.02, '#1d2f4c', -width / 2 + 0.25 + i * 0.5, low + h / 2, 0.02);
    if (i % 2) sky.box(0.08, 0.08, 0.01, COLORS.action, -width / 2 + 0.2 + i * 0.5, low + h * 0.6, 0.035);
  }
  const skyMesh = sky.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
  skyMesh.position.z = -cs / 2 + 0.05;
  root.add(skyMesh);

  const glass = new THREE.MeshLambertMaterial({ color: '#bfe6ee', transparent: true, opacity: 0.28, depthWrite: false });
  const half = width / 2 - 0.1;
  const sashes = [-1, 1].map((side) => {
    const sash = new THREE.Group();
    sash.position.set(side * half, (low + high) / 2, cs / 2 - 0.02);
    const h = high - low - 0.16;
    const w = half - 0.01;
    const c = (-side * w) / 2;
    sash.add(new ShapeBuilder()
      .box(w, 0.09, 0.08, COLORS.paper, c, h / 2, 0).box(w, 0.09, 0.08, COLORS.paper, c, -h / 2, 0)
      .box(0.09, h, 0.08, COLORS.paper, -side * 0.045, 0, 0).box(0.09, h, 0.08, COLORS.paper, -side * (w - 0.045), 0, 0)
      .box(0.05, 0.22, 0.12, COLORS.action, -side * (w - 0.05), 0, 0.06)
      .mesh(material));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass);
    pane.position.x = c;
    sash.add(pane);
    root.add(sash);
    return { sash, side };
  });

  // Luftzug: helle Streifen, die vom Fenster in den Raum ziehen
  const COUNT = 26;
  const wind = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.035, 0.035, 1.1),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }), COUNT,
  );
  wind.frustumCulled = false;
  root.add(wind);
  const seeds = Array.from({ length: COUNT }, (_, i) => ({ x: Math.sin(i * 12.99), y: Math.sin(i * 4.1) * 0.5 + 0.5, t: (i * 0.618) % 1, s: 0.7 + (i % 5) * 0.12 }));
  const m = new THREE.Matrix4();
  let open = 0;

  return {
    update(dt, isOpen) {
      open += ((isOpen ? 1 : 0) - open) * (1 - Math.exp(-dt * 7));
      for (const { sash, side } of sashes) sash.rotation.y = side * open * 1.75;
      wind.visible = open > 0.05;
      if (!wind.visible) return;
      seeds.forEach((s, i) => {
        s.t = (s.t + dt * s.s * 0.75) % 1;
        const size = Math.sin(s.t * Math.PI) * open;
        m.makeScale(1, 1, size + 0.001);
        m.setPosition(s.x * (width / 2 + s.t * 4), 2.2 - s.t * 1.7 + s.y * 0.5, cs / 2 + s.t * 10);
        wind.setMatrixAt(i, m);
      });
      wind.instanceMatrix.needsUpdate = true;
    },
  };
}

function createButton(block, group, material) {
  const root = new THREE.Group();
  root.position.set(block.x, block.y0, block.z);
  group.add(root);
  root.add(new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.47, 0.5, 0.12, 20), COLORS.ink, 0, 0.06, 0)
    .mesh(material));
  const cap = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.36, 0.38, 0.16, 20), COLORS.action, 0, 0, 0)
    .add(new THREE.CylinderGeometry(0.31, 0.36, 0.05, 20), COLORS.action, 0, 0.1, 0)
    // Fenstersymbol auf dem Knopf
    .box(0.3, 0.012, 0.3, COLORS.actionDark, 0, 0.128, 0)
    .box(0.11, 0.012, 0.23, COLORS.paper, -0.07, 0.134, 0).box(0.11, 0.012, 0.23, COLORS.paper, 0.07, 0.134, 0)
    .mesh(material);
  root.add(cap);
  // Pfeil über dem Knopf, solange er gedrückt werden will
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 4), new THREE.MeshLambertMaterial({ color: COLORS.action, emissive: '#7a5200' }));
  arrow.rotation.x = Math.PI;
  root.add(arrow);
  let y = 0.2;
  return {
    update(dt, pressed, busy, time) {
      const target = pressed ? 0.07 : busy ? 0.12 : 0.2;
      y += (target - y) * (1 - Math.exp(-dt * 22));
      cap.position.y = y;
      arrow.visible = !busy;
      arrow.position.y = 1.5 + Math.sin(time * 3.2) * 0.12;
      arrow.rotation.y = time * 1.4;
    },
  };
}

function createFilePart(goal, group) {
  const root = new THREE.Group();
  root.position.set(goal.x, goal.y, goal.z);
  group.add(root);
  const paper = new ShapeBuilder()
    .soft(0.56, 0.74, 0.05, COLORS.paper, 0, 0, 0, null, 0.02)
    .box(0.4, 0.09, 0.06, COLORS.action, 0, 0.24, 0);
  for (const [y, w] of [[0.1, 0.4], [0, 0.34], [-0.1, 0.4], [-0.2, 0.22]]) paper.box(w, 0.035, 0.06, COLORS.robotDark, (w - 0.4) / 2, y, 0);
  const sheet = paper.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#554a30' }));
  root.add(sheet);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.5, 2.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = 1.3;
  root.add(beam);
  let gone = 0;
  return {
    update(dt, time, done) {
      gone = done ? Math.min(1, gone + dt * 2.5) : 0;
      const out = 1 - (1 - gone) ** 3;
      root.visible = gone < 1;
      sheet.position.y = 0.85 + Math.sin(time * 2) * 0.08 + out * 1.4;
      sheet.rotation.y = Math.sin(time * 0.9) * 0.6 + out * 8;
      sheet.scale.setScalar(1 - out * 0.9);
      beam.material.opacity = 0.2 * (1 - out);
    },
  };
}
