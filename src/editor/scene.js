// Die Zeichenfläche des Editors: zeigt den Raum mit derselben Grafik wie das Spiel und rechnet
// Mausposition in Felder um. Gezeichnet wird nur bei Änderungen, das schont Laptops.
import * as THREE from 'three';
import { createLevelView } from '../level-view.js';
import { createVirusView } from '../enemies-view.js';
import { createVirusField } from '../enemies.js';
import { inspectLevel } from '../level-loader.js';
import { cableKind } from '../cable-kinds.js';
import { crateKind } from '../crate-kinds.js';
import { diagnosisKind } from '../diagnosis-kinds.js';
import { formKind } from '../form-kinds.js';
import { staffKind } from '../roster.js';
import { leadKinds, recordKinds, repairKinds, stationKinds, vaccineKinds } from '../room-kinds.js';
import { SHAPES, signColor, signTurn, tubeKind } from '../tube-kinds.js';
import { fishPath, fishSettings } from '../machines.js';
import { isClimbable } from '../block-types.js';
import { robotShadow, COLORS, LOOKS, ShapeBuilder } from '../shapes.js';

const PITCH = { plan: 89.9, schraeg: 52 };
const CURSOR_COLORS = { set: COLORS.action, erase: COLORS.virus, select: COLORS.paper, selected: COLORS.action };
const MARGIN = { top: 64, side: 24, bottom: 56 }; // Bildpunkte, die Werkzeuge und Hinweis verdecken
const rad = THREE.MathUtils.degToRad;

/** Ausschnitt eines Raums, der sich wie ein eigener Raum zeichnen lässt. */
function slice(level, keep) {
  const cells = new Set(level.blocks.filter(keep));
  const has = (type) => [...cells].some((b) => b.type === type);
  return {
    ...level, blocks: [...cells], tubes: level.tubes.filter((b) => cells.has(b)), racks: level.racks.filter((b) => cells.has(b)),
    cables: level.cables.filter((b) => cells.has(b)), sockets: level.sockets.filter((b) => cells.has(b)),
    hazards: level.hazards.filter((b) => cells.has(b)),
    buttons: level.buttons.filter((b) => cells.has(b)),
    windows: level.windows.filter((w) => cells.has(w.cells[0])),
    goal: has('goal') ? level.goal : null,
  };
}

function buildViews(level, ghost) {
  const room = createLevelView(level);
  const field = createVirusField(level);
  const viruses = createVirusView(level, field);
  const buttons = level.buttons.map((block) => ({ block, target: block.params.target, pressed: false }));
  room.update(0, { time: 0.4, minutes: 1080, tasks: { buttons, done: false, isOpen: () => false, isBusy: () => false } });
  viruses.update(0.4, { x: 0, z: 1000 });
  const group = new THREE.Group().add(room.group, viruses.group);
  if (ghost) {
    const seen = new Set();
    group.traverse((o) => {
      if (!o.material || seen.has(o.material)) return;
      seen.add(o.material);
      o.material.transparent = true;
      o.material.depthWrite = false;
      o.material.opacity *= 0.28;
    });
  }
  return { group, dispose() { room.dispose(); viruses.dispose(); } };
}

/** Flache Zeichen für die Ansicht von oben: Dort sähen Fenster, Uhr, Plakat und Ziel sonst nach nichts aus. */
function planSymbols(level, layer) {
  const b = new ShapeBuilder();
  const cs = level.cellSize;
  const turn = Math.PI / 2;
  for (const o of level.blocks) {
    if (o.layer > layer) continue;
    const { type, params, x, z, y0, facing } = o;
    if (type === 'goal') {
      b.place(x, y0 + 2.7, z).box(0.6, 0.02, 0.76, COLORS.ink, 0, 0, 0).box(0.52, 0.02, 0.68, COLORS.paper, 0, 0.02, 0).box(0.26, 0.02, 0.1, COLORS.action, 0, 0.04, -0.34);
      for (const dz of [-0.16, 0.02, 0.2]) b.box(0.1, 0.02, 0.1, COLORS.leaf, -0.16, 0.04, dz).box(0.24, 0.02, 0.04, COLORS.robotDark, 0.07, 0.04, dz);
    }
    if (type === 'chair' && params.back !== false) b.place(x, y0 + 1.2, z, facing * turn).box(0.94, 0.02, 0.2, COLORS.chairDark, 0, 0, -0.38);
    if (type === 'cable' || type === 'form' || type === 'crate') {
      const kind = { form: formKind, cable: cableKind, crate: crateKind }[type](params.kind);
      const shape = new THREE.CylinderGeometry(0.15, 0.15, 0.02, SHAPES[kind.zeichen]).rotateY(signTurn(kind.zeichen));
      b.place(x, y0 + 1.1, z).add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), kind.farbe, 0, 0, 0).add(shape, signColor(kind.farbe), 0, 0.02, 0);
    }
    // Diagnosen erkennt man von oben an der Farbe
    if (type === 'letter') b.place(x, y0 + 1.1, z).add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), diagnosisKind(params.kind).farbe, 0, 0, 0).box(0.24, 0.02, 0.32, COLORS.paper, 0, 0.02, 0);
    if (type === 'diagnosis') b.place(x, y0 + 2.4, z, facing * turn).box(0.8, 0.02, 0.6, diagnosisKind(params.kind).farbe, 0, 0, 0);
    if (type === 'shiftCard') b.place(x, y0 + 1.1, z).add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), staffKind(params.kind).farbe, 0, 0, 0).box(0.4, 0.02, 0.22, COLORS.paper, 0, 0.02, 0);
    // Neuere Räume: runde Marke für alles zum Mitnehmen, breites Schild für alles zum Abgeben
    const marked = { electrode: leadKinds, vaccine: vaccineKinds, record: recordKinds, claim: repairKinds }[type];
    if (marked) b.place(x, y0 + 1.1, z).add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), marked.get(params.kind).farbe, 0, 0, 0).box(0.16, 0.02, 0.16, COLORS.paper, 0, 0.02, 0);
    const signed = { station: stationKinds, repair: repairKinds }[type];
    if (signed) b.place(x, y0 + 2.4, z, facing * turn).box(0.8, 0.02, 0.6, signed.get(params.kind).farbe, 0, 0, 0);
    const kindOf = { rack: tubeKind, socket: cableKind, binder: formKind }[type];
    if (kindOf) {
      const kind = kindOf(params.kind);
      const round = new THREE.CylinderGeometry(0.2, 0.2, 0.02, SHAPES[kind.zeichen]).rotateY(signTurn(kind.zeichen));
      b.place(x, y0 + 2.1, z).box(0.8, 0.02, 0.6, kind.farbe, 0, 0, 0).add(round, signColor(kind.farbe), 0, 0.02, 0);
    } else if (o.layer && o.def.blocked && type !== 'diagnosis' && !signed) {
      // Kreuz: Hier kommt niemand hinauf
      b.place(x, y0 + 2.1, z);
      for (const a of [1, -1]) b.box(0.5, 0.02, 0.13, COLORS.ink, 0, 0, 0, [0, (a * turn) / 2, 0]).box(0.46, 0.02, 0.07, COLORS.paper, 0, 0.02, 0, [0, (a * turn) / 2, 0]);
    }
    if (o.layer && isClimbable(o.def) && o.y1 >= cs) {
      // Punkte: ab wann man eine oder zwei Stufen davor braucht
      const dots = o.y1 >= 1.6 * cs ? 3 : 2;
      for (let i = 0; i < dots; i++) b.place(x + (i - (dots - 1) / 2) * 0.25, o.y1 + 0.02, z).box(0.17, 0.02, 0.17, COLORS.ink, 0, 0, 0).box(0.11, 0.02, 0.11, COLORS.paper, 0, 0.02, 0);
    }
    if (type === 'fish') {
      // Schwimmstrecke
      const y = y0 + fishSettings(params).top + 0.1;
      const { points } = fishPath(o, cs);
      points.slice(1).forEach((p, i) => {
        const q = points[i];
        b.place((p.x + q.x) / 2, y, (p.z + q.z) / 2, Math.atan2(p.x - q.x, p.z - q.z)).box(0.08, 0.02, p.d - q.d + 0.04, COLORS.paper, 0, 0, 0);
      });
      b.place(points.at(-1).x, y, points.at(-1).z).add(new THREE.RingGeometry(0.34, 0.44, 24).rotateX(-turn), COLORS.paper, 0, 0, 0);
    }
    if (type === 'fax') {
      // Pfeil in Schussrichtung, ein Ring heißt: zielt auf Klepi
      b.place(x, o.y1 + 0.3, z, facing * turn);
      if (params.aim) b.add(new THREE.TorusGeometry(0.3, 0.05, 4, 24).rotateX(turn), COLORS.virus);
      else b.box(0.12, 0.02, 0.5, COLORS.virus, 0, 0, 0.3).add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 3), COLORS.virus, 0, 0, 0.6);
    }
    if (type === 'window') b.place(x, y0 + 3.1, z, facing * turn).box(cs, 0.02, 0.4, COLORS.paper, 0, 0, 0.1).box(cs, 0.02, 0.24, '#8fd3e8', 0, 0.02, 0.1);
    if (type !== 'wall') continue;
    const top = y0 + o.def.visibleHeight(params) * cs + 0.1;
    b.place(x, top, z, facing * turn);
    if (o.def.visibleHeight(params) < 2) b.box(cs, 0.02, cs, (LOOKS[level.theme] ?? LOOKS.wartezimmer).wallLow, 0, 0, 0);
    if (params.decor === 'clock') {
      b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 24), COLORS.ink, 0, 0.02, 0.1).add(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 24), COLORS.paper, 0, 0.04, 0.1);
      b.box(0.05, 0.02, 0.2, COLORS.ink, 0, 0.06, 0.02).box(0.16, 0.02, 0.05, COLORS.virus, 0.06, 0.06, 0.1);
    }
    if (params.decor === 'door') b.box(1.7, 0.02, 0.26, COLORS.ink, 0, 0.02, 0.3).box(0.74, 0.02, 0.14, '#8fd3e8', -0.4, 0.04, 0.3).box(0.74, 0.02, 0.14, '#8fd3e8', 0.4, 0.04, 0.3);
    if (params.decor === 'poster') b.box(0.74, 0.02, 0.3, COLORS.ink, 0, 0.02, 0.3).box(0.64, 0.02, 0.2, COLORS.paper, 0, 0.04, 0.3).box(0.2, 0.02, 0.12, '#e2574c', 0, 0.06, 0.3);
  }
  return b.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
}

export function createEditorScene(canvas, robot) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const background = new THREE.Color('#1f3d57');
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e6', '#8fa9bd', 2.1));
  const lamp = new THREE.DirectionalLight('#fff1d8', 1.7);
  lamp.position.set(-4, 9, 6);
  scene.add(lamp, robot.root);
  robot.root.rotation.y = Math.PI;

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const target = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  let mode = 'plan';
  let yaw = 0;
  let span = 16; // sichtbare Höhe in Feldern
  let level = null;
  let layer = 0;
  let views = [];
  let symbols = null;
  let queued = false;

  const flat = (color, opacity) => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false }));
  const cursor = flat(COLORS.action, 1);
  const selection = flat(COLORS.action, 1);
  cursor.renderOrder = selection.renderOrder = 10;
  const grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.22, depthWrite: false }));
  scene.add(cursor, selection, grid);

  const invalidate = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  };
  function draw() {
    scene.background = background;
    renderer.render(scene, camera);
  }

  function placeCamera() {
    const pitch = rad(PITCH[mode]);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.right = (span * aspect) / 2;
    camera.left = -camera.right;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(120).add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    invalidate();
  }

  const planeY = () => (layer <= 1 ? 0 : (layer - 1) * level.cellSize);
  const toX = (col) => (col - (level.width - 1) / 2) * level.cellSize;
  const toZ = (row) => (row - (level.depth - 1) / 2) * level.cellSize;

  function frameCells(mesh, area) {
    mesh.visible = !!area;
    if (!area) return;
    const cs = level.cellSize;
    const [x0, x1] = [Math.min(area.col, area.col2 ?? area.col), Math.max(area.col, area.col2 ?? area.col)].map(toX);
    const [z0, z1] = [Math.min(area.row, area.row2 ?? area.row), Math.max(area.row, area.row2 ?? area.row)].map(toZ);
    const w = (x1 - x0 + cs) / 2;
    const d = (z1 - z0 + cs) / 2;
    const rect = (Path, a, b) => new Path().moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).closePath();
    const shape = rect(THREE.Shape, w, d);
    shape.holes.push(rect(THREE.Path, w - 0.09, d - 0.09));
    mesh.geometry.dispose();
    mesh.geometry = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
    mesh.position.set((x0 + x1) / 2, planeY() + 0.03, (z0 + z1) / 2);
    mesh.material.color.set(CURSOR_COLORS[area.mode ?? 'set']);
  }

  function aim(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    return raycaster.ray;
  }

  function pick(clientX, clientY, onBlocks) {
    if (!level) return null;
    const ray = aim(clientX, clientY);
    const cs = level.cellSize;
    if (onBlocks && mode === 'schraeg' && layer > 0) {
      // Schräg von oben zählt, worauf man sieht, nicht das Feld dahinter
      let best = null;
      const hit = new THREE.Vector3();
      for (const b of level.blocks) {
        if (b.layer !== layer) continue;
        const height = b.def.visibleHeight?.(b.params) * cs || (b.def.marker ? 1.2 : b.def.shown ?? b.y1 - b.y0);
        const box = new THREE.Box3(new THREE.Vector3(b.x - cs / 2, b.y0, b.z - cs / 2), new THREE.Vector3(b.x + cs / 2, b.y0 + height, b.z + cs / 2));
        if (!ray.intersectBox(box, hit)) continue;
        const distance = hit.distanceTo(ray.origin);
        if (!best || distance < best.distance) best = { distance, row: b.row, col: b.col };
      }
      if (best) return { row: best.row, col: best.col };
    }
    const point = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY()), new THREE.Vector3());
    if (!point) return null;
    const col = Math.round(point.x / cs + (level.width - 1) / 2);
    const row = Math.round(point.z / cs + (level.depth - 1) / 2);
    return row < 0 || col < 0 || row >= level.depth || col >= level.width ? null : { row, col };
  }

  const api = {
    get mode() { return mode; },
    pick,
    setLevel(next, activeLayer) {
      level = next;
      layer = activeLayer;
      for (const v of views) { scene.remove(v.group); v.dispose(); }
      const upper = level.blocks.some((b) => b.layer > layer && !b.def.marker) || level.blocks.some((b) => b.layer > layer && b.type === 'goal');
      views = [buildViews(slice(level, (b) => b.layer <= layer), false)];
      if (upper) views.push(buildViews(slice(level, (b) => b.layer > layer), true));
      scene.add(...views.map((v) => v.group));
      if (symbols) { scene.remove(symbols); symbols.geometry.dispose(); symbols.material.dispose(); }
      symbols = planSymbols(level, layer);
      symbols.visible = mode === 'plan';
      scene.add(symbols);

      robot.root.visible = !!level.start;
      if (level.start) robot.root.position.copy(level.start);
      robotShadow.value.set(level.start?.x ?? 0, level.start?.y ?? 0, level.start?.z ?? 0, level.start ? 0.36 : -1);

      const cs = level.cellSize;
      const points = [];
      for (let c = 0; c <= level.width; c++) points.push(toX(c) - cs / 2, 0, toZ(0) - cs / 2, toX(c) - cs / 2, 0, toZ(level.depth - 1) + cs / 2);
      for (let r = 0; r <= level.depth; r++) points.push(toX(0) - cs / 2, 0, toZ(r) - cs / 2, toX(level.width - 1) + cs / 2, 0, toZ(r) - cs / 2);
      grid.geometry.dispose();
      grid.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      grid.position.y = planeY() + 0.02;
      invalidate();
    },
    /** area: { row, col, row2, col2, mode } oder null */
    setCursor(area) { frameCells(cursor, area); invalidate(); },
    setSelection(area) { frameCells(selection, area && { ...area, mode: 'selected' }); invalidate(); },

    setMode(next) {
      mode = next;
      if (mode === 'plan') yaw = 0;
      if (symbols) symbols.visible = mode === 'plan';
      api.fit();
    },
    turn(steps) { yaw += (steps * Math.PI) / 2; api.fit(); },
    fit() {
      if (!level) return;
      target.set(0, 0, 0);
      placeCamera();
      const box = new THREE.Box2();
      const v = new THREE.Vector3();
      const top = mode === 'plan' ? 0 : 3;
      for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, top]) {
        v.set((x * level.width * level.cellSize) / 2, y, (z * level.depth * level.cellSize) / 2).applyMatrix4(camera.matrixWorldInverse);
        box.expandByPoint(new THREE.Vector2(v.x, v.y));
      }
      const size = box.getSize(new THREE.Vector2());
      const middle = box.getCenter(new THREE.Vector2());
      const { clientWidth: w, clientHeight: h } = canvas;
      const freeW = Math.max(120, w - 2 * MARGIN.side);
      const freeH = Math.max(120, h - MARGIN.top - MARGIN.bottom);
      const scale = Math.max(size.y / freeH, size.x / freeW); // Felder pro Bildpunkt
      span = scale * h;
      shift(middle.x, middle.y + ((MARGIN.top - MARGIN.bottom) / 2) * scale);
      placeCamera();
    },
    /** Verschiebt den Ausschnitt um Bildpunkte. */
    pan(dx, dy) {
      const scale = span / Math.max(1, canvas.clientHeight);
      shift(-dx * scale, dy * scale);
      placeCamera();
    },
    zoom(factor, clientX, clientY) {
      const before = aim(clientX, clientY).origin.clone();
      span = THREE.MathUtils.clamp(span * factor, 4, 90);
      placeCamera();
      target.add(before.sub(aim(clientX, clientY).origin));
      placeCamera();
    },
    resize() {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      placeCamera();
      draw(); // sofort, sonst flackert die Fläche beim Ändern der Fenstergröße
    },
    /** Kleine Bilder der Bausteine für die Leiste. Vor dem ersten Raum aufrufen. */
    thumbnails(specs, size = 112) {
      const small = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
      renderer.setPixelRatio(1);
      renderer.setSize(size, size, false);
      renderer.setClearColor(0x000000, 0);
      scene.background = null;
      cursor.visible = selection.visible = grid.visible = false;
      robotShadow.value.w = -1;
      const images = specs.map((spec) => {
        const isFloor = ['floor', 'virusFloor', 'waterFloor'].includes(spec.type);
        const { level: tiny } = inspectLevel({ name: 'Bild', legend: { x: { type: spec.type, ...spec.params } }, layers: isFloor ? [['xx', 'xx']] : [[' '], ['x']] });
        const view = buildViews(tiny, false);
        const isRobot = spec.type === 'robotStart';
        robot.root.visible = isRobot;
        robot.root.position.set(0, 0, 0);
        robot.root.rotation.y = 0.3;
        if (spec.type === 'goal') view.group.traverse((o) => { if (o.geometry?.parameters?.openEnded) o.visible = false; }); // Lichtsäule überstrahlt das Blatt
        scene.add(view.group);
        const block = tiny.blocks[0];
        const height = isFloor ? 0 : isRobot ? 1.3 : spec.type === 'goal' ? 1.7 : block.def.visibleHeight?.(block.params) ?? block.def.shown ?? block.y1;
        const half = isFloor ? 1.35 : spec.type === 'goal' ? 0.72 : block.def.wide?.(block.params) ?? Math.max(0.8, height * 0.4 + 0.45);
        Object.assign(small, { left: -half, right: half, top: half, bottom: -half });
        small.position.set(3, 4 + height / 2, 6.5);
        small.lookAt(0, height / 2, 0);
        small.updateProjectionMatrix();
        renderer.render(scene, small);
        const image = canvas.toDataURL();
        scene.remove(view.group);
        view.dispose();
        return image;
      });
      robot.root.rotation.y = Math.PI;
      grid.visible = true;
      return images;
    },
  };
  function shift(x, y) {
    target.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), x);
    target.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), y);
  }
  return api;
}
