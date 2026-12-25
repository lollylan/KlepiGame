// Prüft alle Räume aller Schwierigkeitsstufen ohne Browser: node tools/pruefe-level.mjs [stufe] [raum]
//
// 1. Dieselbe Prüfung wie Spiel und Editor (level-loader.js).
// 2. Erreichbarkeit: Kommt Klepi mit Laufen und Springen an alles heran, was er braucht? Gerechnet wird vorsichtig,
//    mit Sprungweite und Sprunghöhe aus content/spielgefuehl.json. Viren, Wasser, Strom, Tore, Lüftungszeiten,
//    Zentrifugen, Fische und Herzplatten zählen mit. „Sprung“ in der Ausgabe ist der schwerste nötige Sprung
//    als Anteil der größten Sprungweite (0 = nur Laufen und Stufen, 1 = gerade noch zu schaffen).
// 3. Lager: Jeder Karton wird Feld für Feld an seinen Platz geschoben, nach denselben Regeln wie in crates.js.
// 4. Impfzimmer: Reicht die Zeit vom Fläschchen zum Kühlschrank, bevor es zu warm wird?
// 5. Dienstplan: Jede Woche jeder Stufe muss aufgehen.
// Faxgeräte, Aktenvernichter und Fehlerteufel bewegen sich und werden hier nicht gerechnet, die prüft nur das Probespiel.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inspectLevel } from '../src/level-loader.js';
import { setRoster, solutions, allWeeks } from '../src/roster.js';
import { leadKinds, recordKinds, stationKinds, repairKinds, vaccineKinds } from '../src/room-kinds.js';
import { LEADS } from '../src/heart.js';
import { fishPath, centrifugeSize } from '../src/machines.js';
import { setDifficulties, setDifficulty, difficulties, difficulty } from '../src/difficulty.js';
import { adviseLevel } from '../src/editor/document.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8'));
const feel = json('content/spielgefuehl.json');
const stufen = json('content/stufen.json');
setDifficulties(stufen);
setRoster(json('content/dienstplan.json'));
leadKinds.set(json('content/elektroden.json'));
recordKinds.set(json('content/akten.json'));
stationKinds.set(json('content/aufbereitung.json'));
repairKinds.set(json('content/korrekturen.json'));
const vaccines = json('content/impfstoffe.json');
vaccineKinds.set(vaccines);
const cold = { start: 5, min: 2, max: 8, jeSekunde: 0.4, heizung: 1.3, kuehlakku: 2.5, ...vaccines.temperatur };
const index = json('levels/index.json');

// So schwer darf der schwerste nötige Sprung je Stufe sein. Über 0.9 gilt nichts mehr als machbar.
const JUMP_LIMIT = { 'sehr-leicht': 0.3, leicht: 0.5, mittel: 0.85, schwer: 0.85, 'sehr-schwer': 0.9 };
const TRIES = [0, 0.15, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9];
const CLIMB = 1.05;
const SPEED = feel.tempo;
const PACE = 1.35;        // gerechnet wird mit Wegen, die ein gutes Drittel länger dauern als im Idealfall
const AIR_SHARE = 0.85;   // so viel der Lüftungszeit darf ein Weg über Virenboden höchstens brauchen
const HEAT_RANGE = 2.3;

/** Sekunden in der Luft, bis Klepi nach einem vollen Sprung wieder auf Höhe dh ist. */
function airTime(dh) {
  const up = Math.sqrt((2 * feel.sprunghoehe) / feel.schwerkraft);
  const fall = feel.sprunghoehe - dh;
  return fall < 0 ? 0 : up + Math.sqrt((2 * fall) / (feel.schwerkraft * 1.35));
}

function buildGraph(level) {
  const { width, depth } = level;
  const columns = new Map();
  for (const b of level.blocks) {
    if (b.def.marker) continue;
    const key = `${b.row},${b.col}`;
    if (!columns.has(key)) columns.set(key, []);
    columns.get(key).push(b);
  }
  const nodes = [];
  const grid = new Map();
  const bulk = new Map(); // Höhe dessen, was in einem Feld steht, zum Darüberspringen
  for (const [key, list] of columns) {
    const top = list.reduce((a, b) => (b.y1 > a.y1 ? b : a));
    const gate = list.find((b) => b.def.gate);
    const solid = list.some((b) => (b.def.blocked && !b.def.gate) || b.def.visibleHeight);
    bulk.set(key, solid || gate ? 9 : top.y1);
    if (solid) continue;
    let hazard = null;
    if (top.def.hazard) hazard = 'virus';
    else if (top.def.wet) hazard = 'water';
    else if (top.def.live) hazard = top.params.kind ? `power:${top.params.kind}` : top.params.pulse ? 'pulse' : 'live';
    const node = { id: nodes.length, row: top.row, col: top.col, h: gate ? list.filter((b) => !b.def.gate).reduce((a, b) => Math.max(a, b.y1), 0) : top.y1, hazard, gate: gate?.params.id ?? null,
      pulse: top.params.pulse ?? 0, points: [[top.col, top.row]], r: 0.5, grid: true, slick: list.some((b) => b.def.slick), floor: (gate ? list.filter((b) => !b.def.gate) : list).every((b) => b.def.fillsCell), top };
    nodes.push(node);
    grid.set(key, node);
  }
  // Bewegte Plattformen: Zentrifugenbecher auf ihrer Kreisbahn, Fische auf ihrer Strecke, Herzplatten
  for (const b of level.blocks) {
    if (b.type === 'centrifuge') {
      const { radius, height } = centrifugeSize(b.params);
      const points = Array.from({ length: 24 }, (_, i) => [b.col + Math.cos((i / 24) * 2 * Math.PI) * radius, b.row + Math.sin((i / 24) * 2 * Math.PI) * radius]);
      nodes.push({ id: nodes.length, row: b.row, col: b.col, h: b.y0 + height, hazard: null, points, r: 0.5, moving: 'Zentrifuge' });
    }
    if (b.type === 'fish') {
      const points = fishPath(b, 1).cells.map((c) => [c.col, c.row]);
      nodes.push({ id: nodes.length, row: b.row, col: b.col, h: b.y0 + 0.45, hazard: null, points, r: 0.5, moving: 'Fisch' });
    }
    if (b.type === 'heartPad') {
      nodes.push({ id: nodes.length, row: b.row, col: b.col, h: b.y0 + 0.3, hazard: null, points: [[b.col, b.row]], r: 0.55, moving: 'Herzplatte', fling: b.params.wave === 'r' });
    }
  }
  const bulkAt = (col, row) => bulk.get(`${Math.round(row)},${Math.round(col)}`) ?? 9;
  /** Liegt zwischen zwei Feldern etwas, über das er nicht hinwegspringt? */
  function blockedLine(u, v) {
    const steps = Math.ceil(Math.hypot(v.col - u.col, v.row - u.row) * 4);
    for (let i = 1; i < steps; i++) {
      const col = u.col + ((v.col - u.col) * i) / steps;
      const row = u.row + ((v.row - u.row) * i) / steps;
      const [r, c] = [Math.round(row), Math.round(col)];
      if ((r === u.row && c === u.col) || (r === v.row && c === v.col)) continue;
      if (bulkAt(col, row) > u.h + 0.8) return true;
    }
    return false;
  }
  const stool = level.blocks.find((b) => b.type === 'rollStool');
  for (const u of nodes) u.edges = [];
  for (const u of nodes) {
    for (const v of nodes) {
      if (u === v) continue;
      const dh = v.h - u.h;
      let gap;
      let dist;
      if (u.grid && v.grid) {
        const [dr, dc] = [Math.abs(u.row - v.row), Math.abs(u.col - v.col)];
        if (dr > 4 || dc > 4) continue;
        gap = Math.hypot(Math.max(0, dr - 1), Math.max(0, dc - 1));
        dist = Math.hypot(dr, dc);
        if (dr === 1 && dc === 1 && Math.max(bulkAt(u.col, v.row), bulkAt(v.col, u.row)) > Math.max(u.h, v.h) + 0.8 && Math.min(bulkAt(u.col, v.row), bulkAt(v.col, u.row)) > Math.max(u.h, v.h) + 0.01) continue; // um die Ecke geht es nicht
        if (gap > 0 && blockedLine(u, v)) continue;
      } else {
        dist = Infinity;
        for (const p of u.points) for (const q of v.points) dist = Math.min(dist, Math.hypot(p[0] - q[0], p[1] - q[1]));
        if (dist > 5) continue;
        gap = Math.max(0, dist - u.r - v.r);
      }
      let need;
      if (u.fling && v.h <= u.h - 0.3 + 2.3 && gap <= 2) need = 0.5; // die R-Zacke schleudert ihn hinauf
      else if (stool && u.floor && Math.abs(u.h - stool.y0) < 0.01 && !u.hazard && dh > 0.6 && dh <= CLIMB + 0.5 && gap <= 0) need = 0.3; // der Rollhocker als Stufe
      else if (dh > CLIMB) continue;
      else {
        const reach = airTime(Math.max(dh, 0)) * SPEED;
        need = gap <= 0 ? 0 : gap / reach;
        if (dh > 0.61 && gap <= 0 && need < 0.15) need = 0.15; // hohe Stufe: ein voller Sprung
      }
      if (need > 0.9) continue;
      u.edges.push({ to: v, need, time: (Math.max(dist, 0.5) / SPEED) * PACE + (gap > 0 || dh > 0.11 ? 0.25 : 0) + (u.moving || v.moving ? 2.5 : 0) });
    }
  }
  return { nodes, grid, width, depth };
}

/** Alles, was unter diesen Bedingungen erreichbar ist. flags: { dead: Set, gates: Set, dry: bool } */
function spread(graph, sources, limit, flags) {
  const usable = (n) => {
    if (n.gate && !flags.gates.has(n.gate)) return false;
    if (!n.hazard || n.hazard === 'pulse') return true;
    if (n.hazard === 'water') return flags.dry;
    if (n.hazard.startsWith('power:')) return flags.dead.has(n.hazard.slice(6));
    return false;
  };
  // Stromplatten im Takt: höchstens so viele hintereinander, wie er in der stromlosen Zeit schafft
  const best = new Map();
  const open = [];
  for (const s of sources) { best.set(s.id, 0); open.push([s, 0]); }
  while (open.length) {
    const [u, run] = open.pop();
    for (const e of u.edges) {
      const v = e.to;
      if (e.need > limit || !usable(v)) continue;
      const next = v.hazard === 'pulse' ? run + 1 : 0;
      if (v.hazard === 'pulse' && next > Math.floor(v.pulse * SPEED * 0.7)) continue;
      if (best.has(v.id) && best.get(v.id) <= next) continue;
      best.set(v.id, next);
      open.push([v, next]);
    }
  }
  return new Set(graph.nodes.filter((n) => best.has(n.id)));
}

/** Kürzeste Zeiten von den Quellen aus. allow(node) sagt, wo er stehen darf. back: Kanten rückwärts. */
function times(graph, sources, limit, allow, back = false) {
  const time = new Map(sources.map((s) => [s.id, 0]));
  const done = new Set();
  const incoming = back ? graph.nodes.map(() => []) : null;
  if (back) for (const u of graph.nodes) for (const e of u.edges) incoming[e.to.id].push({ to: u, need: e.need, time: e.time });
  for (;;) {
    let u = null;
    for (const [id, t] of time) if (!done.has(id) && (u === null || t < time.get(u))) u = id;
    if (u === null) break;
    done.add(u);
    for (const e of back ? incoming[u] : graph.nodes[u].edges) {
      if (e.need > limit || !allow(e.to)) continue;
      const t = time.get(u) + e.time;
      if (t < (time.get(e.to.id) ?? Infinity)) time.set(e.to.id, t);
    }
  }
  return time;
}

function analyse(level, limit) {
  const graph = buildGraph(level);
  const problems = [];
  const notes = [];
  const at = (b) => graph.grid.get(`${b.row},${b.col}`);
  const start = level.blocks.find((b) => b.type === 'robotStart');
  const startNode = at(start);
  if (!startNode || startNode.hazard) return { problems: ['Der Startplatz ist nicht begehbar.'], notes };
  const flags = { dead: new Set(), gates: new Set(), dry: false };
  const buttons = level.blocks.filter((b) => b.type === 'button');
  const airing = buttons.filter((b) => (b.params.action ?? 'ventilate') === 'ventilate');
  const cables = level.blocks.filter((b) => b.type === 'cable');
  const sockets = level.blocks.filter((b) => b.type === 'socket');
  let reached = new Set([startNode]);
  const timed = new Set(); // Virenfelder, auf denen er während der Lüftung rechtzeitig steht und wieder wegkommt
  const besideOf = (b) => [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dr, dc]) => graph.grid.get(`${b.row + dr},${b.col + dc}`)).filter((n) => n && n.h > b.y0 - 0.3 && n.h < b.y0 + 1.4);
  const onTop = (b) => { const n = at(b); return n && Math.abs(n.h - (b.def.marker ? b.y0 : b.y1)) < 0.16 ? n : null; };
  const stands = (n) => !!n && (reached.has(n) || timed.has(n));
  const noVirus = (n) => (n.gate ? flags.gates.has(n.gate) : true) && (!n.hazard || n.hazard === 'virus' || n.hazard === 'pulse' || (n.hazard === 'water' && flags.dry) || (n.hazard.startsWith('power:') && flags.dead.has(n.hazard.slice(6))));
  for (let round = 0; round < 40; round++) {
    const before = reached.size + timed.size + flags.dead.size + flags.gates.size;
    reached = spread(graph, reached, limit, flags);
    for (const b of buttons) if (b.params.action === 'open' && stands(onTop(b))) flags.gates.add(b.params.target);
    for (const kind of new Set(cables.map((c) => c.params.kind))) {
      if (cables.filter((c) => c.params.kind === kind).every((c) => stands(onTop(c))) && sockets.some((s) => s.params.kind === kind && besideOf(s).some(stands))) flags.dead.add(kind);
    }
    // Lüften: Vom Knopf aus über den Virenboden, solange das Fenster offen ist
    const escape = times(graph, graph.nodes.filter((n) => !n.hazard && !n.gate), limit, noVirus, true);
    for (const b of airing) {
      const from = onTop(b);
      if (!stands(from)) continue;
      const budget = (b.params.duration ?? 12) * AIR_SHARE;
      const t = times(graph, [from], limit, noVirus);
      for (const n of graph.nodes) {
        if (!t.has(n.id)) continue;
        if (n.hazard === 'virus') { if (t.get(n.id) + (escape.get(n.id) ?? Infinity) <= budget) timed.add(n); } else if (t.get(n.id) <= budget && !n.hazard) reached.add(n);
      }
    }
    if (reached.size + timed.size + flags.dead.size + flags.gates.size === before) break;
  }

  const need = (ok, text) => { if (!ok) problems.push(text); };
  const where = (b) => `Zeile ${b.row + 1}, Spalte ${b.col + 1}`;
  const ITEMS = { tube: 'Röhrchen', cable: 'Kabel', looseMagazine: 'Zeitschrift', plunger: 'Pömpel', form: 'Formular', letter: 'Arztbrief', shiftCard: 'Namensschild', electrode: 'Elektrode', vaccine: 'Impfstoff', record: 'Akte', instrument: 'Instrument', claim: 'Fehlermeldung', powerCell: 'Akku', coolPack: null };
  for (const b of level.blocks) if (ITEMS[b.type]) need(stands(onTop(b)), `${ITEMS[b.type]} (${where(b)}) ist nicht zu erreichen.`);
  const kindsOf = (type) => new Set(level.blocks.filter((b) => b.type === type).map((b) => b.params.kind));
  const TARGETS = [['rack', 'Ständer', kindsOf('tube')], ['socket', 'Buchse', kindsOf('cable')], ['binder', 'Ordner', kindsOf('form')], ['diagnosis', 'Karteischrank', kindsOf('letter')], ['repair', 'Korrektur', kindsOf('claim')],
    ['cloggedToilet', 'Verstopftes Klo', null], ['shiftDay', 'Wochentag', null], ['station', 'Station', null], ['button', 'Knopf', null]];
  for (const [type, label, kinds] of TARGETS) {
    for (const b of level.blocks.filter((o) => o.type === type && (!kinds || kinds.has(o.params.kind)))) {
      need(type === 'button' ? stands(onTop(b)) : besideOf(b).some(stands), `${label} (${where(b)}) ist nicht zu erreichen.`);
    }
  }
  for (const [type, label, item] of [['magazineShelf', 'Lesezirkel-Regal', 'looseMagazine'], ['vaccineFridge', 'Kühlschrank', 'vaccine'], ['archiveShelf', 'Archivregal', 'record'], ['chargeDock', 'Ladestation', 'powerCell']]) {
    if (level.blocks.some((b) => b.type === item)) need(level.blocks.some((b) => b.type === type && besideOf(b).some(stands)), `${label} ist nicht zu erreichen.`);
  }
  const dummy = level.blocks.find((b) => b.type === 'dummy');
  for (const b of level.blocks.filter((o) => o.type === 'electrode')) {
    const [dx, dz] = LEADS[b.params.kind] ?? [0, 0];
    const n = dummy && graph.grid.get(`${Math.round(dummy.row + dz)},${Math.round(dummy.col + dx)}`);
    need(n && Math.abs(n.h - dummy.y0) < 0.16 && stands(n), `Der Platz der Elektrode ${b.params.kind} auf der Puppe ist verstellt oder nicht zu erreichen.`);
  }
  // Das Ziel zuletzt: Dann ist das Wasser abgelaufen
  const goal = level.blocks.find((b) => b.type === 'goal');
  if (level.blocks.some((b) => b.type === 'plunger') && !problems.length) { flags.dry = true; reached = spread(graph, reached, limit, flags); }
  need(stands(onTop(goal)), 'Die Aufgabenliste ist nicht zu erreichen.');

  if (!problems.length) {
    problems.push(...checkCold(level, graph, reached, limit, notes));
    problems.push(...checkCrates(level, graph, reached, flags, notes));
  }
  const used = [...reached].filter((n) => n.moving).map((n) => n.moving);
  if (used.length) notes.push(`mit ${[...new Set(used)].join(', ')}`);
  return { problems, notes };
}

/** Impfstoff: wärmster Punkt auf dem besten Weg zum Kühlschrank, Kühlakkus eingerechnet. */
function checkCold(level, graph, reached, limit, notes) {
  const items = level.blocks.filter((b) => b.type === 'vaccine');
  if (!items.length) return [];
  const heaters = level.blocks.filter((b) => b.type === 'heater');
  const packs = level.blocks.filter((b) => b.type === 'coolPack').slice(0, 6);
  const fridges = level.blocks.filter((b) => b.type === 'vaccineFridge');
  const rate = (n) => (cold.jeSekunde + (heaters.some((h) => Math.hypot(h.col - n.col, h.row - n.row) < HEAT_RANGE) ? cold.heizung : 0)) * difficulty.waerme;
  const packAt = (n) => packs.findIndex((p) => Math.hypot(p.col - n.col, p.row - n.row) < 0.75 + 0.3);
  const problems = [];
  let worst = 0;
  let bare = 0; // dasselbe ohne Kühlakkus
  for (const item of items) {
    const from = graph.grid.get(`${item.row},${item.col}`);
    const best = new Map(); // Feld und benutzte Akkus -> niedrigste Temperatur
    const open = [[from, 0, cold.start]];
    let coolest = Infinity;
    let plain = Infinity;
    while (open.length) {
      const [u, mask, temp] = open.pop();
      if (fridges.some((f) => Math.hypot(f.col - u.col, f.row - u.row) < 1.3 && u.h > f.y0 - 0.3 && u.h < f.y0 + 1.4)) { coolest = Math.min(coolest, temp); if (!mask) plain = Math.min(plain, temp); continue; }
      for (const e of u.edges) {
        const v = e.to;
        if (e.need > limit || !reached.has(v)) continue;
        let t = temp + e.time * (rate(u) + rate(v)) / 2;
        let m = mask;
        if (t > cold.max - 0.3) continue;
        const p = packAt(v);
        if (p >= 0 && !(mask & (1 << p))) { t -= cold.kuehlakku; m |= 1 << p; if (t < cold.min + 0.2) continue; }
        const key = `${v.id},${m}`;
        if ((best.get(key) ?? Infinity) <= t + 0.01) continue;
        best.set(key, t);
        open.push([v, m, t]);
      }
    }
    if (coolest === Infinity) problems.push(`Impfstoff (Zeile ${item.row + 1}, Spalte ${item.col + 1}) wird auf jedem Weg zum Kühlschrank zu warm.`);
    else { worst = Math.max(worst, coolest); bare = Math.max(bare, plain); }
  }
  if (!problems.length) notes.push(`wärmster Impfstoff bei Ankunft ${worst.toFixed(1)} °C, ${bare === Infinity ? 'ohne Kühlakku zu warm' : `ohne Kühlakku ${bare.toFixed(1)} °C`}`);
  return problems;
}

/** Lager: schiebt jeden Karton nach den Regeln aus crates.js an seinen Platz. Andere lose Kartons gelten als Hindernis, das ist strenger als das Spiel. */
function checkCrates(level, graph, reached, flags, notes) {
  const crates = level.blocks.filter((b) => b.type === 'crate').map((b) => ({ kind: b.params.kind, row: b.row, col: b.col, y0: b.y0, done: false }));
  if (!crates.length) return [];
  const loose = level.blocks.filter((b) => b.type === 'rollStool').map((b) => ({ row: b.row, col: b.col }));
  const cell = (row, col) => graph.grid.get(`${row},${col}`);
  const ground = (row, col, y0) => { const n = cell(row, col); return !!n && n.floor && Math.abs(n.h - y0) < 0.01 && (!n.gate || flags.gates.has(n.gate)); };
  const PASSABLE = new Set(['stockSpot', 'robotStart', 'crate', 'rollStool', 'colleague']);
  const marked = new Set(level.blocks.filter((b) => b.def.marker && !PASSABLE.has(b.type)).map((b) => `${b.row},${b.col}`));
  const room = (row, col, y0) => ground(row, col, y0) && !marked.has(`${row},${col}`);
  const spots = level.blocks.filter((b) => b.type === 'stockSpot');
  const spotOf = (kind, row, col) => spots.some((s) => s.params.kind === kind && s.row === row && s.col === col);
  const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  const startCell = level.blocks.find((b) => b.type === 'robotStart');

  /** Schiebt einen Karton an seinen Platz. Liefert die Zahl der Schübe und wo Klepi danach steht, oder null. */
  function solve(c, others, player) {
    const taken = (row, col) => others.some((o) => o.row === row && o.col === col);
    const walk = (from, row0, col0) => { // Felder, die Klepi zu Fuß erreicht, wenn der Karton auf row0,col0 steht
      const seen = new Set([`${from[0]},${from[1]}`]);
      const open = [from];
      while (open.length) {
        const [r, k] = open.pop();
        for (const [dr, dc] of DIRS) {
          const key = `${r + dr},${k + dc}`;
          const n = cell(r + dr, k + dc);
          if (seen.has(key) || !n || !reached.has(n) || !ground(r + dr, k + dc, c.y0) || taken(r + dr, k + dc) || (r + dr === row0 && k + dc === col0)) continue;
          seen.add(key);
          open.push([r + dr, k + dc]);
        }
      }
      return seen;
    };
    const seen = new Set();
    let edge = [{ row: c.row, col: c.col, player, pushes: 0 }];
    while (edge.length) {
      const next = [];
      for (const s of edge) {
        if (spotOf(c.kind, s.row, s.col)) return { pushes: s.pushes, player: s.player, row: s.row, col: s.col };
        const feet = walk(s.player, s.row, s.col);
        for (const [dr, dc] of DIRS) {
          if (!feet.has(`${s.row - dr},${s.col - dc}`)) continue;
          let [r, k] = [s.row + dr, s.col + dc];
          if (!room(r, k, c.y0) || taken(r, k)) continue;
          while (!spotOf(c.kind, r, k) && cell(r, k).slick && room(r + dr, k + dc, c.y0) && !taken(r + dr, k + dc)) { r += dr; k += dc; }
          const key = `${r},${k},${r - dr},${k - dc}`;
          if (seen.has(key)) continue;
          seen.add(key);
          next.push({ row: r, col: k, player: [r - dr, k - dc], pushes: s.pushes + 1 });
        }
      }
      edge = next;
    }
    return null;
  }
  /** Probiert die Reihenfolgen durch. */
  function order(left, placed, player, pushes) {
    if (!left.length) return pushes;
    for (const c of left) {
      const rest = left.filter((o) => o !== c);
      const found = solve(c, [...rest, ...placed, ...loose], player);
      if (!found) continue;
      const total = order(rest, [...placed, { row: found.row, col: found.col }], found.player, pushes + found.pushes);
      if (total !== null) return total;
    }
    return null;
  }
  if (process.env.DEBUG) for (const c of crates) console.log('    Karton', c.kind, c.row, c.col, JSON.stringify(solve(c, [...crates.filter((o) => o !== c), ...loose], [startCell.row, startCell.col])), 'allein:', JSON.stringify(solve(c, [], [startCell.row, startCell.col])));
  const total = order(crates, [], [startCell.row, startCell.col], 0);
  if (total === null) return ['Die Kartons lassen sich nicht alle an ihren Platz schieben (jeder für sich gerechnet, die anderen bleiben stehen).'];
  notes.push(`${crates.length} Kartons, ${total} Schübe`);
  return [];
}

const [wantLevel, wantRoom] = process.argv.slice(2);
let failed = 0;
const count = (level, ...types) => level.blocks.filter((b) => types.includes(b.type)).length;
for (const { id, name } of difficulties()) {
  if (wantLevel && wantLevel !== id && wantLevel !== 'alle') continue;
  setDifficulty(id);
  console.log(`\n${name} (levels/${id}/)`);
  for (const file of index.rooms) {
    if (wantRoom && file !== `${wantRoom}.json`) continue;
    const path = `levels/${id}/${file}`;
    if (!existsSync(root + path)) { failed++; console.log(`  FEHLT  ${file}`); continue; }
    let level;
    let problems;
    try {
      ({ level, problems } = inspectLevel(json(path), file));
    } catch (error) {
      problems = [`Kein gültiges JSON: ${error.message}`];
    }
    let result = null;
    let jump = null;
    if (level && !problems.length) {
      for (const limit of TRIES) {
        result = analyse(level, limit);
        if (!result.problems.length) { jump = limit; break; }
      }
      problems = result.problems;
      if (!problems.length) { const tips = adviseLevel(level); const real = tips.filter((t) => !t.includes('kommt Klepi nicht hinauf')); if (real.length) result.notes.push(`Hinweise des Editors: ${real.join(' ')}`); }
      if (jump !== null && jump > JUMP_LIMIT[id] + 0.001) problems = [`Der schwerste nötige Sprung (${jump}) ist für diese Stufe zu weit, erlaubt ist ${JUMP_LIMIT[id]}.`];
    }
    const things = level ? count(level, 'tube', 'cable', 'looseMagazine', 'plunger', 'form', 'letter', 'shiftCard', 'electrode', 'vaccine', 'record', 'instrument', 'claim', 'crate') : 0;
    const label = file.replace('.json', '').padEnd(13);
    if (problems.length) {
      failed++;
      console.log(`  FEHLER ${label} ${problems.length} Problem(e):`);
      for (const p of problems.slice(0, 8)) console.log(`           - ${p}`);
    } else {
      console.log(`  ok     ${label} ${String(level.width).padStart(2)}×${String(level.depth).padEnd(2)}  Dinge ${String(things).padStart(2)}  Sprung ${jump.toFixed(2)}  ${result.notes.join(', ')}`);
    }
  }
}
if (!wantRoom) {
  console.log('\nDienstplan');
  for (const [stufe, list] of Object.entries(allWeeks())) {
    console.log(`  ${stufe.padEnd(12)} ${list.map((week) => `${solutions(week).length} Lösung(en)`).join(', ')}`);
  }
}
console.log(failed ? `\n${failed} Raum/Räume mit Problemen.` : '\nAlle Räume sind lösbar.');
process.exit(failed ? 1 : 0);
