// Level-Lader: macht aus einem Level-JSON geprüfte Spieldaten.
// Reine Datenverarbeitung ohne Grafik. Spiel und Editor nutzen dieselbe Prüfung.
import { DAYS } from './roster.js';
import { CORNERS, BLOCKS, BUTTON_ACTIONS, FACINGS, KIND_FILES, THEMES, TURNS } from './block-types.js';
import { stationKinds } from './room-kinds.js';
import { WAVES } from './heart.js';
import { stepProblems } from './tutorial.js';

export class LevelError extends Error {
  constructor(name, problems) {
    super(`Level „${name}“ hat ${problems.length} Fehler:\n` + problems.map((p) => `• ${p}`).join('\n'));
    this.name = 'LevelError';
    this.levelName = name;
    this.problems = problems;
  }
}

export async function loadLevel(file) {
  const url = new URL(`../levels/${file}`, import.meta.url);
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new LevelError(file, [`Datei levels/${file} nicht gefunden (HTTP ${response.status}).`]);
  let json;
  try {
    json = JSON.parse(await response.text());
  } catch (error) {
    throw new LevelError(file, [`Kein gültiges JSON. Oft fehlt ein Komma oder ein Anführungszeichen. Meldung: ${error.message}`]);
  }
  return parseLevel(json, file);
}

/** Fürs Spiel: liefert nur fehlerfreie Level und wirft sonst einen LevelError. */
export function parseLevel(json, file = 'unbenannt') {
  const { level, problems } = inspectLevel(json, file);
  if (problems.length) throw new LevelError(json?.name || file, problems);
  return level;
}

/**
 * Für den Editor: liefert { level, problems }. Ist nur der Raum unfertig (etwa ohne Start), gibt es
 * trotzdem ein level zum Anzeigen. Ist die Datei selbst fehlerhaft, ist level null.
 */
export function inspectLevel(json, file = 'unbenannt') {
  const problems = [];
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { level: null, problems: ['Das Level muss ein JSON-Objekt sein.'] };
  if (typeof json.name !== 'string' || !json.name) problems.push('„name“ fehlt.');
  const cellSize = json.cellSize ?? 1;
  if (!(typeof cellSize === 'number' && cellSize > 0)) problems.push('„cellSize“ muss eine Zahl größer als 0 sein.');

  if (json.theme !== undefined && !Object.hasOwn(THEMES, json.theme)) problems.push(`„theme“ muss eines davon sein: ${Object.keys(THEMES).join(', ')}.`);

  for (const key of ['hinweis', 'auftrag']) if (json[key] !== undefined && typeof json[key] !== 'string') problems.push(`„${key}“ muss ein Text sein.`);
  const legend = readLegend(json.legend, problems);
  if (json.steps !== undefined) problems.push(...stepProblems(json.steps, legend));
  const layers = json.layers;
  if (!Array.isArray(layers) || !layers.length || !layers.every((l) => Array.isArray(l) && l.length && l.every((r) => typeof r === 'string'))) {
    problems.push('„layers“ muss eine Liste von Ebenen sein, jede Ebene eine Liste von Textzeilen.');
    return { level: null, problems };
  }

  const depth = layers[0].length;
  const width = layers[0][0].length;
  const blocks = [];
  layers.forEach((rows, layer) => {
    if (rows.length !== depth) problems.push(`Ebene ${layer + 1} hat ${rows.length} Zeilen, Ebene 1 hat ${depth}. Alle Ebenen müssen gleich groß sein.`);
    rows.forEach((text, row) => {
      if (text.length !== width) problems.push(`Ebene ${layer + 1}, Zeile ${row + 1} ist ${text.length} Zeichen lang, erwartet sind ${width}: "${text}"`);
      [...text].forEach((char, col) => {
        if (char === ' ') return;
        const entry = legend.get(char);
        if (entry === undefined) problems.push(`Ebene ${layer + 1}, Zeile ${row + 1}, Spalte ${col + 1}: Zeichen „${char}“ steht nicht in der Legende.`);
        else if (entry) blocks.push({ ...entry, char, layer, row, col });
      });
    });
  });

  const broken = problems.length > 0;
  for (const [type, label] of [['robotStart', 'Startplatz'], ['goal', 'Aufgabenliste']]) {
    const count = blocks.filter((b) => b.type === type).length;
    if (!count) problems.push(`Es fehlt noch: ${label} („${type}“).`);
    if (count > 1) problems.push(`${label} („${type}“) darf es nur einmal geben, gefunden: ${count}.`);
  }
  const windowIds = new Set(blocks.filter((b) => b.type === 'window').map((b) => b.params.id));
  const gateIds = new Set(blocks.filter((b) => b.type === 'gate').map((b) => b.params.id));
  for (const b of blocks) {
    if (b.type !== 'button') continue;
    if (b.params.action === 'slow') {
      if (!blocks.some((o) => o.type === 'centrifuge')) problems.push(`Knopf „${b.params.id}“ soll Zentrifugen bremsen, aber im Raum steht keine.`);
    } else if (b.params.action === 'recall') {
      if (!blocks.some((o) => BLOCKS[o.type].push)) problems.push(`Knopf „${b.params.id}“ soll Kartons zurückholen, aber im Raum steht keiner.`);
    } else if (b.params.action === 'belt') {
      if (!blocks.some((o) => o.type === 'belt' && (!b.params.target || o.params.id === b.params.target))) problems.push(`Knopf „${b.params.id}“ soll Förderbänder umdrehen, aber im Raum ist kein passendes.`);
    } else if (b.params.action === 'light' || b.params.action === 'send') {
      // brauchen kein Ziel
    } else if (b.params.action === 'open') {
      if (b.params.target && !gateIds.has(b.params.target)) problems.push(`Knopf „${b.params.id}“ (Zeichen „${b.char}“) zeigt auf „${b.params.target}“, aber so eine Schleusentür gibt es im Raum nicht.`);
    } else if (b.params.target && !windowIds.has(b.params.target)) {
      problems.push(`Knopf „${b.params.id}“ (Zeichen „${b.char}“) zeigt auf „${b.params.target}“, aber so ein Fenster gibt es im Raum nicht.`);
    }
  }
  for (const [type, target, label, place] of [['tube', 'rack', 'Röhrchen', 'ein Ständer'], ['cable', 'socket', 'Kabel', 'eine Buchse'], ['form', 'binder', 'Formulare', 'ein Ordner'], ['letter', 'diagnosis', 'Arztbriefe', 'ein Karteischrank'], ['crate', 'stockSpot', 'Kartons', 'ein Platz am Boden'], ['claim', 'repair', 'Fehlermeldungen', 'eine Korrektur']]) {
    const targets = new Set(blocks.filter((b) => b.type === target).map((b) => b.params.kind));
    for (const b of blocks) {
      if (b.type === type && b.params.kind && !targets.has(b.params.kind)) problems.push(`Für ${label} der Sorte „${b.params.kind}“ fehlt ${place}.`);
    }
  }
  if (blocks.some((b) => b.type === 'looseMagazine') && !blocks.some((b) => b.type === 'magazineShelf')) problems.push('Für die losen Zeitschriften fehlt ein Lesezirkel-Regal, in das Klepi sie legen kann.');
  if (blocks.some((b) => b.type === 'powerCell') && !blocks.some((b) => b.type === 'chargeDock')) problems.push('Für den Akku fehlt eine Ladestation.');
  for (const [type, target, text] of [['electrode', 'dummy', 'Für die Elektroden fehlt die Übungspuppe.'], ['vaccine', 'vaccineFridge', 'Für die Impfstoffe fehlt der Kühlschrank.'],
    ['record', 'archiveShelf', 'Für die Akten fehlt ein Archivregal.'], ['record', 'shredder', 'Für die Akten fehlt der Aktenvernichter.'], ['boss', 'claim', 'Dem Fehlerteufel fehlen Fehlermeldungen, ohne sie ist er nicht zu besiegen.']]) {
    if (blocks.some((b) => b.type === type) && !blocks.some((b) => b.type === target)) problems.push(text);
  }
  if (blocks.filter((b) => b.type === 'boss').length > 1) problems.push('Es darf nur einen Fehlerteufel geben.');
  const leads = blocks.filter((b) => b.type === 'electrode').map((b) => b.params.kind);
  if (new Set(leads).size < leads.length) problems.push('Eine Elektrode kommt doppelt vor. Jeder Platz auf der Puppe ist nur einmal da.');
  if (blocks.some((b) => b.type === 'instrument')) {
    const stations = new Set(blocks.filter((b) => b.type === 'station').map((b) => b.params.kind));
    const missing = stationKinds.ids().filter((id) => !stations.has(id)).map((id) => stationKinds.get(id).name.replace(/\u00ad/g, ''));
    if (missing.length) problems.push(`Für die Instrumente fehlen Stationen: ${missing.join(', ')}.`);
  }
  // Dienstplan: fünf Personen, fünf Tage, jeder genau einmal, sonst geht er nie auf
  const cards = blocks.filter((b) => b.type === 'shiftCard').map((b) => b.params.kind);
  const days = blocks.filter((b) => b.type === 'shiftDay').map((b) => b.params.day);
  if (cards.length || days.length) {
    const count = Object.keys(DAYS).length;
    const missing = Object.keys(DAYS).filter((d) => !days.includes(d)).map((d) => DAYS[d]);
    if (missing.length) problems.push(`Auf der Dienstplan-Tafel fehlt noch: ${missing.join(', ')}.`);
    if (new Set(days).size < days.length) problems.push('Ein Wochentag kommt auf der Dienstplan-Tafel doppelt vor.');
    if (cards.length !== count || new Set(cards).size !== count) problems.push(`Der Dienstplan braucht ${count} Namensschilder von ${count} verschiedenen Personen, gefunden: ${cards.length} von ${new Set(cards).size}.`);
  }
  const perKind = (type, kind) => blocks.filter((b) => b.type === type && b.params.kind === kind).length;
  for (const kind of new Set(blocks.filter((b) => b.type === 'crate').map((b) => b.params.kind))) {
    const [crates, spots] = [perKind('crate', kind), perKind('stockSpot', kind)];
    if (spots && crates > spots) problems.push(`Kartons der Sorte „${kind}“: ${crates}, Plätze dafür: ${spots}. Jeder Karton braucht einen eigenen.`);
  }
  const plungers = blocks.filter((b) => b.type === 'plunger').length;
  const clogged = blocks.filter((b) => b.type === 'cloggedToilet').length;
  if (plungers !== clogged) problems.push(`Pömpel: ${plungers}, verstopfte Klos: ${clogged}. Es müssen gleich viele sein, jedes Klo braucht einen.`);
  return { level: broken ? null : buildLevel(json, file, cellSize, width, depth, blocks), problems: [...new Set(problems)] };
}

function readLegend(source, problems) {
  const legend = new Map();
  if (!source || typeof source !== 'object') {
    problems.push('„legend“ fehlt.');
    return legend;
  }
  for (const [char, value] of Object.entries(source)) {
    const { type, ...params } = typeof value === 'string' ? { type: value } : value ?? {};
    const def = Object.hasOwn(BLOCKS, type) ? BLOCKS[type] : null;
    const at = `Legende „${char}“`;
    legend.set(char, def ? { type, params } : null);
    if ([...char].length !== 1 || char.length !== 1) problems.push(`${at}: Es muss genau ein Zeichen sein.`);
    if (char === ' ') problems.push('Legende: Das Leerzeichen ist fest für „leer“ reserviert.');
    if (!def) {
      problems.push(`${at}: Unbekannter Baustein „${type}“. Erlaubt sind: ${Object.keys(BLOCKS).join(', ')}.`);
      continue;
    }
    if (params.facing !== undefined && !Object.hasOwn(FACINGS, params.facing)) problems.push(`${at}: „facing“ muss north, east, south oder west sein.`);
    if (def.day && !Object.hasOwn(DAYS, params.day)) problems.push(`${at}: „day“ muss eines davon sein: ${Object.keys(DAYS).join(', ')}.`);
    if (def.needsId && !params.id) problems.push(`${at}: „${type}“ braucht eine „id“.`);
    if (type === 'button' && params.action !== undefined && !Object.hasOwn(BUTTON_ACTIONS, params.action)) problems.push(`${at}: „action“ muss eines davon sein: ${Object.keys(BUTTON_ACTIONS).join(', ')}.`);
    if (type === 'centrifuge' && params.turn !== undefined && !Object.hasOwn(TURNS, params.turn)) problems.push(`${at}: „turn“ muss left oder right sein.`);
    if (type === 'heartPad' && params.wave !== undefined && !Object.hasOwn(WAVES, params.wave)) problems.push(`${at}: „wave“ muss eines davon sein: ${Object.keys(WAVES).join(', ')}.`);
    if (type === 'fish' && params.corners !== undefined && !CORNERS.test(params.corners)) problems.push(`${at}: „corners“ muss aussehen wie "right 3, left 2".`);
    if (def.needsTarget && !['slow', 'recall', 'light', 'belt', 'send'].includes(params.action) && !params.target) problems.push(`${at}: „${type}“ braucht ein „target“ (die id des Fensters oder der Schleusentür).`);
    if (def.kinds && !(def.kindOptional && params.kind === undefined) && !(typeof params.kind === 'string' && params.kind)) problems.push(`${at}: „${type}“ braucht eine Sorte, z. B. "kind": "a" (siehe content/${KIND_FILES[def.kinds]}).`);
    for (const key of def.numbers ?? []) {
      if (params[key] !== undefined && !(typeof params[key] === 'number' && params[key] > 0)) problems.push(`${at}: „${key}“ muss eine Zahl größer als 0 sein.`);
    }
  }
  return legend;
}

function buildLevel(json, file, cs, width, depth, blocks) {
  const toX = (col) => (col - (width - 1) / 2) * cs;
  const toZ = (row) => (row - (depth - 1) / 2) * cs;
  const at = new Map();
  const key = (layer, row, col) => `${layer},${row},${col}`;
  const solids = [];
  const mergeable = new Map();

  // Die Ebenen kommen von unten nach oben, darum ist der Baustein darunter immer schon fertig.
  for (const b of blocks) {
    const def = BLOCKS[b.type];
    b.x = toX(b.col);
    b.z = toZ(b.row);
    b.facing = FACINGS[b.params.facing ?? 'south'];
    // Liegt direkt darunter etwas Niedriges (Tisch), steht der Baustein darauf statt in der Luft.
    const below = at.get(key(b.layer - 1, b.row, b.col));
    b.y0 = below && !below.def.marker ? below.y1 : (b.layer - 1) * cs;
    b.y1 = def.marker ? b.y0 : b.y0 + def.height(b.params) * cs;
    b.def = def;
    at.set(key(b.layer, b.row, b.col), b);
    if (def.marker) continue;
    if (def.merge) {
      const group = `${b.y0}|${b.y1}`;
      if (!mergeable.has(group)) mergeable.set(group, []);
      mergeable.get(group).push(b);
    } else {
      for (const box of def.boxes(b.params)) solids.push({ ...turnBox(box, b, cs), gate: def.gate ? b.params.id : undefined });
    }
  }
  // Benachbarte gleich hohe Felder zu großen Kästen verschmelzen: An Fugen könnte der Roboter hängen bleiben.
  for (const group of mergeable.values()) solids.push(...mergeCells(group, cs, (b) => [b.y0, b.y1]));
  const walls = blocks.filter((b) => b.def.visibleHeight);
  const cameraWalls = [];
  for (const h of new Set(walls.map((b) => b.def.visibleHeight(b.params) * cs))) {
    if (h < 1.5 * cs) continue; // über niedrige Wände schaut die Kamera hinweg
    cameraWalls.push(...mergeCells(walls.filter((b) => b.def.visibleHeight(b.params) * cs === h), cs, (b) => [b.y0, b.y0 + h]));
  }

  const start = blocks.find((b) => b.type === 'robotStart');
  const goal = blocks.find((b) => b.type === 'goal');
  const columns = new Map();
  for (const b of blocks) {
    if (b.def.marker) continue;
    const c = `${b.row},${b.col}`;
    if (!columns.has(c)) columns.set(c, []);
    columns.get(c).push(b);
  }

  return {
    id: file.replace(/\.json$/, ''), name: json.name, theme: json.theme ?? 'wartezimmer', cellSize: cs, width, depth, blocks, solids, steps: json.steps ?? null, cameraWalls,
    texts: { ...(json.hinweis ? { hinweis: json.hinweis } : {}), ...(json.auftrag ? { auftrag: json.auftrag } : {}) }, // was nur für diesen Raum dieser Stufe gilt
    start: start ? { x: start.x, y: start.y0, z: start.z } : null, // null nur im Editor
    goal: goal ? { x: goal.x, y: goal.y0, z: goal.z } : null,
    hazards: blocks.filter((b) => b.def.hazard),
    buttons: blocks.filter((b) => b.type === 'button'),
    tubes: blocks.filter((b) => b.type === 'tube'),
    racks: blocks.filter((b) => b.type === 'rack'),
    cables: blocks.filter((b) => b.type === 'cable'),
    sockets: blocks.filter((b) => b.type === 'socket'),
    windows: groupWindows(blocks.filter((b) => b.type === 'window')),
    /** Baustein, auf dessen Oberkante die Füße an dieser Stelle stehen, sonst null. */
    blockUnder(x, feetY, z) {
      const col = Math.round(x / cs + (width - 1) / 2);
      const row = Math.round(z / cs + (depth - 1) / 2);
      return columns.get(`${row},${col}`)?.find((b) => Math.abs(b.y1 - feetY) < 0.12) ?? null;
    },
    /** Steckt dieser Punkt in einem Baustein oder außerhalb des Raums? */
    isSolidAt(x, y, z) {
      const column = columns.get(`${Math.round(z / cs + (depth - 1) / 2)},${Math.round(x / cs + (width - 1) / 2)}`);
      return !column || column.some((b) => b.y0 < y && b.y1 > y);
    },
    /** true, wenn über dem Baustein nichts weiter steht. */
    isTop: (b) => columns.get(`${b.row},${b.col}`).every((o) => o.y1 <= b.y1),
  };
}

function turnBox([x, y, z, w, h, d], b, cs) {
  const angle = (b.facing * Math.PI) / 2;
  const cos = Math.round(Math.cos(angle));
  const sin = Math.round(Math.sin(angle));
  if (b.facing % 2) [w, d] = [d, w];
  return {
    x: b.x + (x * cos + z * sin) * cs, y: b.y0 + (y + h / 2) * cs, z: b.z + (-x * sin + z * cos) * cs,
    hx: (w * cs) / 2, hy: (h * cs) / 2, hz: (d * cs) / 2,
  };
}

/** Fasst Felder zu möglichst großen Rechtecken zusammen. */
export function mergeCells(cells, cs, heights) {
  const open = new Map(cells.map((c) => [`${c.row},${c.col}`, c]));
  const boxes = [];
  for (const c of [...cells].sort((a, b) => a.row - b.row || a.col - b.col)) {
    if (!open.has(`${c.row},${c.col}`)) continue;
    let w = 1;
    let d = 1;
    while (open.has(`${c.row},${c.col + w}`)) w++;
    const rowFree = (row) => Array.from({ length: w }, (_, i) => open.has(`${row},${c.col + i}`)).every(Boolean);
    while (rowFree(c.row + d)) d++;
    for (let r = 0; r < d; r++) for (let i = 0; i < w; i++) open.delete(`${c.row + r},${c.col + i}`);
    const [y0, y1] = heights(c);
    boxes.push({
      x: c.x + ((w - 1) * cs) / 2, y: (y0 + y1) / 2, z: c.z + ((d - 1) * cs) / 2,
      hx: (w * cs) / 2, hy: (y1 - y0) / 2, hz: (d * cs) / 2,
    });
  }
  return boxes;
}

/** Lückenlos nebeneinanderliegende Felder mit gleicher id und Richtung ergeben ein Fenster. */
function groupWindows(cells) {
  const groups = [];
  for (const c of cells) {
    const [dr, dc] = c.facing % 2 ? [1, 0] : [0, 1];
    const group = groups.find((g) => {
      const last = g.at(-1);
      return last.params.id === c.params.id && last.facing === c.facing && last.layer === c.layer
        && last.row + dr === c.row && last.col + dc === c.col;
    });
    if (group) group.push(c);
    else groups.push([c]);
  }
  return groups.map((list) => ({
    id: list[0].params.id, cells: list, facing: list[0].facing, y0: list[0].y0,
    x: list.reduce((s, c) => s + c.x, 0) / list.length,
    z: list.reduce((s, c) => s + c.z, 0) / list.length,
  }));
}
