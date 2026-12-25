// Zeichnet einen geladenen Raum: Boden, Wände, Möbel, Fenster, Knopf, Aufgabenliste.
import * as THREE from 'three';
import { ShapeBuilder, COLORS, LOOKS, worldMaterial } from './shapes.js';
import { mergeCells } from './level-loader.js';
import { FURNITURE } from './furniture.js';
import { createCentrifugeView, createTubeViews } from './lab-view.js';
import { createFishViews, createMagazineViews, createPlungerViews, createWaterView } from './bath-view.js';
import { createColleagueViews, createDoorViews, createGateViews, createPowerCellViews } from './front-view.js';
import { createFormViews } from './desk-view.js';
import { createLetterViews } from './office-view.js';
import { createRosterViews } from './roster-view.js';
import { createStoreViews } from './store-view.js';
import { createEcgViews } from './ekg-view.js';
import { createColdViews } from './cold-view.js';
import { createArchiveViews } from './archive-view.js';
import { createSteriViews } from './steri-view.js';
import { createBossViews } from './boss-view.js';
import { createDigitalRoom } from './digital-view.js';
import { createCableViews, createFaxViews, createPowerView, drawPowerFloor } from './server-view.js';

const TURN = Math.PI / 2;

export function createLevelView(level) {
  const cs = level.cellSize;
  const look = LOOKS[level.theme] ?? LOOKS.wartezimmer;
  const shell = new THREE.Group();
  const group = new THREE.Group(); // alles außer der leuchtenden Hülle im Trainingsprogramm
  shell.add(group);
  const digital = look.digital ? createDigitalRoom(level, shell) : null;
  const material = worldMaterial();
  const b = new ShapeBuilder();
  const clocks = [];
  const corner = digital ? null : cornerShade(level);

  for (const block of level.blocks) {
    const { type, x, z, y0, y1, facing, params, row, col } = block;
    if (digital?.draws(block)) continue;
    if (type === 'floor' || type === 'virusFloor' || type === 'waterFloor') {
      const tile = (row + col) % 2 ? look.floorA : look.floorB;
      // Vom untersten Boden sieht man nur die Oberseite, Seitenflächen gäben sichtbare Fugen
      if (block.layer) b.place(x, 0, z).box(cs, y1 - y0, cs, tile, 0, (y0 + y1) / 2, 0);
      else {
        b.place(x, y1, z).add(new THREE.PlaneGeometry(cs, cs).rotateX(-TURN), tile);
        if (corner) shadeCorners(b.parts.at(-1), corner, row, col, x, z);
      }
    } else if (type === 'slickFloor') {
      // Frisch gewischt: kühler Ton mit Glanzstreifen
      b.place(x, y1, z).add(new THREE.PlaneGeometry(cs, cs).rotateX(-TURN), (row + col) % 2 ? '#c9e3e8' : '#b9d8df');
      const shift = ((row * 7 + col * 3) % 5) * 0.09 - 0.18;
      for (const [w, at] of [[0.05, -0.12], [0.12, 0.06]]) b.add(new THREE.PlaneGeometry(w * cs, 0.62 * cs).rotateX(-TURN), '#eef9fa', (shift + at) * cs, 0.004, 0, [0, -0.7, 0]);
    } else if (type === 'powerFloor') {
      drawPowerFloor(b.place(x, y1, z), cs, params);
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
  for (const w of level.blocks.filter((o) => o.type === 'wall' && !digital)) {
    const h = w.def.visibleHeight(w.params) * cs;
    const key = `${w.y0}|${h}`;
    if (!walls.has(key)) walls.set(key, { h, y0: w.y0, cells: [] });
    walls.get(key).cells.push(w);
  }
  for (const { h, y0, cells } of walls.values()) {
    for (const r of mergeCells(cells, cs, () => [y0, y0 + h])) {
      const w = r.hx * 2;
      const d = r.hz * 2;
      b.place(r.x, y0, r.z).box(w, h, d, look.wall, 0, h / 2, 0);
      b.box(w + 0.01, 0.08, d + 0.01, look.wallTop, 0, h, 0).box(w + 0.03, 0.16, d + 0.03, COLORS.skirting, 0, 0.08, 0);
    }
  }
  const room = b.mesh(material);
  group.add(room);
  if (!digital) group.add(createContactShadows(level)); // weiche Schatten, damit Möbel nicht zu schweben scheinen

  const windows = level.windows.map((w) => ({ id: w.id, view: createWindow(w, cs, group, material, look) }));
  const buttons = new Map(level.buttons.map((btn) => [btn, createButton(btn, group, material)]));
  const list = level.goal && createChecklist(level.goal, group);
  const updates = [createCableViews(level, group, material), createPowerView(level, group), createFaxViews(level, group, material),
    createWaterView(level, group, material), createFishViews(level, group, material), createPlungerViews(level, group, material), createMagazineViews(level, group, material),
    createDoorViews(level, group, material), createColleagueViews(level, group, material), digital ? () => {} : createGateViews(level, group, material), createPowerCellViews(level, group, material), createFormViews(level, group, material), createLetterViews(level, group, material), createRosterViews(level, group), createStoreViews(level, group, material),
    ...[createEcgViews, createColdViews, createArchiveViews, createSteriViews, createBossViews].map((create) => create(level, group, material))];
  const tubes = createTubeViews(level, group, material);
  const centrifuges = level.blocks.filter((o) => o.type === 'centrifuge').map((o) => createCentrifugeView(o, cs, group, material));
  for (const child of [...group.children, ...shell.children]) {
    child.matrixAutoUpdate = child.userData.moves === true;
    child.updateMatrix();
  }

  return {
    group: shell,
    /** state: { time, minutes, tasks, machines, power, faxes, water, crates, robot, groundY, intro, reveal, center }. Im Editor gibt es nur time, minutes und tasks. */
    update(dt, given) {
      // Zu zweit trägt jeder seine eigenen Dinge: robotOf(item) ist der Klepi, der es hält
      const state = { robotOf: (item) => given.robots?.[item?.by ?? 0] ?? given.robot, groundOf: (item) => given.grounds?.[item?.by ?? 0] ?? given.groundY, ...given };
      digital?.update(dt, state);
      group.visible = (state.reveal ?? 1000) > 6;
      for (const { id, view } of windows) view.update(dt, state.tasks.isOpen(id));
      for (const t of state.tasks.buttons) buttons.get(t.block)?.update(dt, t.pressed, state.tasks.isBusy(t), state.time);
      for (const c of clocks) c(state.minutes);
      list?.update(dt, state.time, state.tasks.done, state.tasks.goalOpen);
      tubes.update(dt, state);
      for (const c of centrifuges) c(state.machines);
      for (const update of updates) update(dt, state);
    },
    dispose() {
      digital?.dispose();
      shell.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    },
  };
}

/** Wie dunkel ist der Boden an einer Fliesenecke? In Raumecken und dicht an Möbeln kommt weniger Licht an. */
function cornerShade(level) {
  const taken = new Map();
  for (const { type, layer, row, col } of level.blocks) {
    if (layer !== 1) continue;
    const weight = type === 'wall' || type === 'window' ? 0.13 : FURNITURE[type] ? 0.05 : 0;
    if (weight) taken.set(`${row},${col}`, weight);
  }
  const at = (row, col) => taken.get(`${row},${col}`) ?? 0;
  return (row, col) => 1 - Math.min(0.34, at(row, col) + at(row - 1, col) + at(row, col - 1) + at(row - 1, col - 1));
}
function shadeCorners(geometry, corner, row, col, x, z) {
  const { position, color } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const shade = corner(row + (position.getZ(i) > z ? 1 : 0), col + (position.getX(i) > x ? 1 : 0));
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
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

function createWindow(win, cs, group, material, look) {
  const width = win.cells.length * cs;
  const root = new THREE.Group();
  root.position.set(win.x, win.y0, win.z);
  root.rotation.y = win.facing * TURN;
  group.add(root);

  const low = 0.95;
  const high = 2.6;
  const frame = new ShapeBuilder()
    .box(width, low, cs, look.wall, 0, low / 2, 0)
    .box(width, 3 - high, cs, look.wall, 0, (3 + high) / 2, 0)
    .box(width, 0.08, cs * 1.004, look.wallTop, 0, 3, 0)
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
  const symbol = new ShapeBuilder()
    .add(new THREE.CylinderGeometry(0.36, 0.38, 0.16, 20), COLORS.action, 0, 0, 0)
    .add(new THREE.CylinderGeometry(0.31, 0.36, 0.05, 20), COLORS.action, 0, 0.1, 0)
    .add(new THREE.CylinderGeometry(0.21, 0.21, 0.012, 20), COLORS.actionDark, 0, 0.128, 0);
  if (block.params.action === 'slow') {
    // Zentrifuge von oben
    for (const turn of [0, TURN]) symbol.box(0.3, 0.012, 0.04, COLORS.paper, 0, 0.134, 0, [0, turn, 0]);
    for (const [x, z] of [[0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) symbol.add(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 10), COLORS.paper, x, 0.136, z);
  } else if (block.params.action === 'recall') {
    // Pfeil im Kreis: zurück an den Anfang
    symbol.add(new THREE.TorusGeometry(0.13, 0.03, 4, 20, 4.6).rotateX(-TURN), COLORS.paper, 0, 0.134, 0)
      .add(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 3), COLORS.paper, 0.13, 0.142, 0.02, [0, Math.PI, 0]);
  } else if (block.params.action === 'light') {
    // Glühbirne
    symbol.add(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 18), COLORS.paper, 0, 0.134, -0.04).box(0.12, 0.014, 0.1, COLORS.ink, 0, 0.137, 0.11);
  } else if (block.params.action === 'belt') {
    // zwei Pfeile, gegenläufig
    for (const s of [1, -1]) symbol.box(0.05, 0.012, 0.22, COLORS.paper, s * 0.08, 0.134, 0).add(new THREE.CylinderGeometry(0.07, 0.07, 0.014, 3), COLORS.paper, s * 0.08, 0.137, s * 0.1, [0, s > 0 ? 0 : Math.PI, 0]);
  } else if (block.params.action === 'send') {
    // Briefumschlag
    symbol.box(0.32, 0.012, 0.22, COLORS.paper, 0, 0.134, 0);
    for (const s of [1, -1]) symbol.box(0.19, 0.014, 0.025, COLORS.ink, s * 0.075, 0.137, -0.05, [0, s * 0.6, 0]);
  } else if (block.params.action === 'open') {
    // Tür mit Klinke
    symbol.box(0.2, 0.012, 0.3, COLORS.paper, 0, 0.134, 0).box(0.05, 0.014, 0.05, COLORS.ink, 0.055, 0.137, 0);
  } else {
    // Fenster
    symbol.box(0.3, 0.012, 0.3, COLORS.actionDark, 0, 0.13, 0)
      .box(0.11, 0.012, 0.23, COLORS.paper, -0.07, 0.136, 0).box(0.11, 0.012, 0.23, COLORS.paper, 0.07, 0.136, 0);
  }
  const cap = symbol.mesh(material);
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

/** Klemmbrett mit der Aufgabenliste. Erst wenn alles erledigt ist, leuchtet es und lässt sich abhaken. */
function createChecklist(goal, group) {
  const root = new THREE.Group();
  root.position.set(goal.x, goal.y, goal.z);
  group.add(root);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#554a30' });
  const board = new ShapeBuilder()
    .soft(0.66, 0.88, 0.05, COLORS.table, 0, 0, -0.03, null, 0.03)
    .box(0.56, 0.74, 0.03, COLORS.paper, 0, -0.03, 0)
    .soft(0.26, 0.1, 0.09, COLORS.robotDark, 0, 0.42, 0, null, 0.03);
  for (const y of [0.22, 0.06, -0.1, -0.26]) board.box(0.1, 0.1, 0.012, COLORS.ink, -0.18, y, 0.016).box(0.07, 0.07, 0.014, COLORS.paper, -0.18, y, 0.018).box(0.26, 0.035, 0.012, COLORS.robotDark, 0.07, y, 0.016);
  const sheet = board.mesh(material);
  const tick = new ShapeBuilder().box(0.05, 0.13, 0.03, COLORS.leaf, -0.21, 0.2, 0.04, [0, 0, 0.7]).box(0.05, 0.27, 0.03, COLORS.leaf, -0.1, 0.27, 0.04, [0, 0, -0.6]).mesh(material);
  sheet.add(tick);
  root.add(sheet);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.5, 2.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = 1.3;
  root.add(beam);
  let glow = 0;
  let gone = 0;
  return {
    update(dt, time, done, open) {
      glow += ((open ? 1 : 0) - glow) * (1 - Math.exp(-dt * 4));
      gone = done ? Math.min(1, gone + dt * 1.4) : 0;
      const out = 1 - (1 - gone) ** 3;
      root.visible = gone < 1;
      tick.visible = done;
      sheet.position.y = 0.85 + Math.sin(time * 2) * 0.08 * glow + out * 0.9;
      sheet.rotation.y = done ? 0 : Math.sin(time * 0.9) * 0.4 * glow;
      sheet.scale.setScalar(1 + Math.sin(gone * Math.PI) * 0.35);
      beam.visible = glow > 0.02;
      beam.material.opacity = 0.24 * glow * (1 - out);
    },
  };
}
