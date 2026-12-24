// Level-Lader: macht aus einem Level-JSON geprüfte Spieldaten.
// Reine Datenverarbeitung ohne Grafik, damit der spätere Editor dieselbe Prüfung nutzen kann.
import { BLOCKS, FACINGS } from './block-types.js';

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

export function parseLevel(json, file = 'unbenannt') {
  const problems = [];
  const label = (json && json.name) || file;
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new LevelError(label, ['Das Level muss ein JSON-Objekt sein.']);
  if (typeof json.name !== 'string' || !json.name) problems.push('„name“ fehlt.');
  const cellSize = json.cellSize ?? 1;
  if (!(typeof cellSize === 'number' && cellSize > 0)) problems.push('„cellSize“ muss eine Zahl größer als 0 sein.');

  const legend = readLegend(json.legend, problems);
  const layers = json.layers;
  if (!Array.isArray(layers) || !layers.length || !layers.every((l) => Array.isArray(l) && l.length && l.every((r) => typeof r === 'string'))) {
    problems.push('„layers“ muss eine Liste von Ebenen sein, jede Ebene eine Liste von Textzeilen.');
    throw new LevelError(label, problems);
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

  for (const type of ['robotStart', 'goal']) {
    const count = blocks.filter((b) => b.type === type).length;
    if (count !== 1) problems.push(`Der Raum braucht genau einmal „${type}“, gefunden: ${count}.`);
  }
  const windowIds = new Set(blocks.filter((b) => b.type === 'window').map((b) => b.params.id));
  for (const b of blocks) {
    if (b.type === 'button' && b.params.target && !windowIds.has(b.params.target)) {
      problems.push(`Knopf „${b.params.id}“ (Zeichen „${b.char}“) zeigt auf „${b.params.target}“, aber so ein Fenster gibt es im Raum nicht.`);
    }
  }
  if (problems.length) throw new LevelError(label, [...new Set(problems)]);
  return buildLevel(json, file, cellSize, width, depth, blocks);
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
    if (def.needsId && !params.id) problems.push(`${at}: „${type}“ braucht eine „id“.`);
    if (def.needsTarget && !params.target) problems.push(`${at}: „${type}“ braucht ein „target“ (die id des Fensters).`);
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
      for (const box of def.boxes(b.params)) solids.push(turnBox(box, b, cs));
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
    id: file.replace(/\.json$/, ''), name: json.name, cellSize: cs, width, depth, blocks, solids, cameraWalls,
    start: { x: start.x, y: start.y0, z: start.z },
    goal: { x: goal.x, y: goal.y0, z: goal.z },
    hazards: blocks.filter((b) => b.def.hazard),
    buttons: blocks.filter((b) => b.type === 'button'),
    windows: groupWindows(blocks.filter((b) => b.type === 'window')),
    /** Baustein, auf dessen Oberkante die Füße an dieser Stelle stehen, sonst null. */
    blockUnder(x, feetY, z) {
      const col = Math.round(x / cs + (width - 1) / 2);
      const row = Math.round(z / cs + (depth - 1) / 2);
      return columns.get(`${row},${col}`)?.find((b) => Math.abs(b.y1 - feetY) < 0.12) ?? null;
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

function groupWindows(cells) {
  const byId = new Map();
  for (const c of cells) {
    if (!byId.has(c.params.id)) byId.set(c.params.id, []);
    byId.get(c.params.id).push(c);
  }
  return [...byId].map(([id, list]) => ({
    id, cells: list, facing: list[0].facing, y0: list[0].y0,
    x: list.reduce((s, c) => s + c.x, 0) / list.length,
    z: list.reduce((s, c) => s + c.z, 0) / list.length,
  }));
}
