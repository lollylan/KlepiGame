// Das bearbeitete Level als Daten. Jede Funktion liefert ein neues Dokument und lässt das alte
// unverändert, dadurch ist Rückgängig nur ein Zurückblättern. Ohne Grafik und ohne Browser nutzbar.
//
// Dokument: { json, added }. json ist genau der Inhalt der Level-Datei, added sind Legendenzeichen,
// die der Editor selbst vergeben hat. Nur die räumt er wieder weg, wenn sie niemand mehr benutzt.
import { fishPath } from '../machines.js';
import { createCrates } from '../crates.js';
import { BLOCKS, CLIMB, isClimbable } from '../block-types.js';
import { CUP_RADIUS, centrifugeSize } from '../machines.js';

export const MIN_SIZE = 4;
export const MAX_SIZE = 40;
export const MAX_LAYERS = 6;

const FAVORITES = {
  floor: '.', virusFloor: 'V', wall: '#', window: 'W', chair: 'S', table: 'K', magazines: 'M',
  plant: 'T', toyBox: 'k', brick: 'b', aquarium: 'Q', counter: 'E', shelf: 'G', showcase: 'L', vending: 'X',
  waterDispenser: 'w', coatRack: 'g', floorLamp: 'l', brochures: 'p', divider: 'I', transportBox: 'x', labBench: 'L', fridge: 'F', microscope: 'm', wasteBin: 'e', centrifuge: 'O', button: 'B', robotStart: 'R', goal: 'Z',
};
const POOL = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz=+*%&@§$!?<>~^|/:;_-ÄÖÜäöüßÀÁÂÃÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕØÙÚÛàáâãåæçèéêëìíîïñòóôõøùúûΓΔΘΛΞΠΣΦΨΩαβγδεζηθικλμνξπρστφχψωБГДЖЗИЙЛПФЦЧШЩЫЭЮЯбвгджзийклмнптфцчшщыэюя'];

const toSpec = (value) => {
  const { type, ...params } = typeof value === 'string' ? { type: value } : value;
  return { type, params };
};
const toValue = ({ type, params }) => {
  const kept = Object.entries(params).filter(([key, v]) => v !== undefined && !(key === 'facing' && v === 'south') && !(key === 'back' && v === true));
  return kept.length ? { type, ...Object.fromEntries(kept) } : type;
};
const identity = (spec) => {
  const value = toValue(spec);
  return typeof value === 'string' ? value : JSON.stringify(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
};
export const sameSpec = (a, b) => identity(a) === identity(b);

export const widthOf = (doc) => doc.json.layers[0][0].length;
export const depthOf = (doc) => doc.json.layers[0].length;
export const docFromJson = (json) => ({ json, added: [] });

export function newDocument(name, width, depth) {
  const row = (left, mid, right) => left + mid.repeat(width - 2) + right;
  const empty = Array.from({ length: depth }, () => ' '.repeat(width));
  const doc = docFromJson({
    name, cellSize: 1,
    legend: { '#': 'wall', '=': { type: 'wall', height: 0.9 }, '.': 'floor', R: 'robotStart', Z: 'goal' },
    layers: [
      empty.map(() => '.'.repeat(width)),
      empty.map((_, r) => (r === 0 ? '#'.repeat(width) : r === depth - 1 ? '='.repeat(width) : row('#', ' ', '#'))),
      empty,
    ],
  });
  const middle = Math.floor(width / 2);
  const started = setCells(doc, 1, [{ row: depth - 3, col: middle }], { type: 'robotStart', params: {} });
  return setCells(started, 1, [{ row: 1, col: middle }], { type: 'goal', params: {} });
}

export function blockAt(doc, { layer, row, col }) {
  const char = doc.json.layers[layer]?.[row]?.[col];
  return !char || char === ' ' ? null : toSpec(doc.json.legend[char]);
}

/** Setzt auf alle Felder denselben Baustein. spec null leert die Felder. */
export function setCells(doc, layer, cells, spec) {
  if (!cells.length) return doc;
  const legend = { ...doc.json.legend };
  const added = [...doc.added];
  const grid = doc.json.layers.map((rows) => rows.map((r) => [...r]));
  let char = ' ';
  if (spec) {
    char = Object.keys(legend).find((c) => identity(toSpec(legend[c])) === identity(spec));
    if (!char) {
      char = [FAVORITES[spec.type], ...POOL].find((c) => c && !Object.hasOwn(legend, c));
      if (!char) throw new Error('Alle Zeichen der Legende sind vergeben. Bitte weniger verschiedene Bausteine verwenden.');
      legend[char] = toValue(spec);
      added.push(char);
    }
    if (BLOCKS[spec.type]?.once) {
      // Start und Ziel gibt es nur einmal: Neu setzen heißt versetzen
      cells = cells.slice(-1);
      for (const rows of grid) for (const r of rows) r.forEach((c, i) => { if (c !== ' ' && toSpec(legend[c]).type === spec.type) r[i] = ' '; });
    }
  }
  for (const { row, col } of cells) grid[layer][row][col] = char;
  return finish(doc, { legend, layers: grid.map((rows) => rows.map((r) => r.join(''))) }, added);
}

export function moveCell(doc, from, to) {
  const spec = blockAt(doc, from);
  if (!spec) return doc;
  return setCells(setCells(doc, from.layer, [from], null), to.layer, [to], spec);
}

/** Ändert Eigenschaften aller Bausteine, auf die test zutrifft. */
export function changeWhere(doc, test, params) {
  let next = doc;
  doc.json.layers.forEach((rows, layer) => rows.forEach((text, row) => [...text].forEach((_, col) => {
    const spec = blockAt(doc, { layer, row, col });
    if (spec && test(spec, { layer, row, col })) next = setCells(next, layer, [{ row, col }], { type: spec.type, params: { ...spec.params, ...params } });
  })));
  return next;
}

/** Wandfarbe. Der Normalfall steht nicht in der Datei. */
export function setTheme(doc, theme) {
  const { theme: _, name, ...rest } = doc.json;
  return { ...doc, json: { name, ...(theme === 'wartezimmer' ? {} : { theme }), ...rest } };
}
export const setName = (doc, name) => ({ ...doc, json: { ...doc.json, name } });

export function addLayer(doc) {
  if (doc.json.layers.length >= MAX_LAYERS) return doc;
  const empty = Array.from({ length: depthOf(doc) }, () => ' '.repeat(widthOf(doc)));
  return { ...doc, json: { ...doc.json, layers: [...doc.json.layers, empty] } };
}

/**
 * Macht den Raum rechts und vorn größer oder kleiner. Die Randwände bleiben dabei Rand: Neue Reihen
 * entstehen direkt vor ihnen und übernehmen nur Boden und Wände, keine Möbel.
 */
export function resize(doc, width, depth) {
  const limit = (n) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(n)));
  const legend = { ...doc.json.legend };
  const extend = (char) => {
    if (char === ' ') return ' ';
    const { type, params } = toSpec(legend[char]);
    if (BLOCKS[type].fillsCell) return char;
    if (type !== 'wall') return type === 'window' ? wallChar() : ' ';
    if (!params.decor) return char;
    return wallChar(params.height);
  };
  const added = [...doc.added];
  const wallChar = (height) => {
    const spec = { type: 'wall', params: { height } };
    const found = Object.keys(legend).find((c) => sameSpec(toSpec(legend[c]), spec));
    if (found) return found;
    const char = ['#', ...POOL].find((c) => !Object.hasOwn(legend, c));
    legend[char] = toValue(spec);
    added.push(char);
    return char;
  };
  const fit = (list, size, copy) => {
    const inner = list.slice(0, -1);
    while (inner.length > size - 1) inner.pop();
    while (inner.length < size - 1) inner.push(copy(inner.at(-1)));
    return [...inner, list.at(-1)];
  };
  const layers = doc.json.layers.map((rows) => {
    const wide = rows.map((text) => fit([...text], limit(width), extend));
    return fit(wide, limit(depth), (row) => row.map(extend)).map((r) => r.join(''));
  });
  return finish(doc, { legend, layers }, added);
}

function finish(doc, { legend, layers }, added) {
  const used = new Set(layers.flat().flatMap((text) => [...text]));
  const kept = added.filter((c) => used.has(c));
  for (const c of added) if (!used.has(c)) delete legend[c];
  const same = layers.every((rows, l) => rows.every((r, i) => r === doc.json.layers[l][i])) && layers[0].length === depthOf(doc)
    && Object.keys(legend).length === Object.keys(doc.json.legend).length;
  return same ? doc : { json: { ...doc.json, legend, layers }, added: kept };
}

/** Schreibt das Level so, dass man die Karten auch im Texteditor gut lesen kann. */
export function formatLevel(json) {
  const inline = (v) => {
    if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
    if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')}}`;
    return JSON.stringify(v);
  };
  const parts = Object.entries(json).map(([key, value]) => {
    let text = inline(value);
    if (key === 'legend') text = `{\n${Object.entries(value).map(([k, v]) => `    ${JSON.stringify(k)}: ${inline(v)}`).join(',\n')}\n  }`;
    if (key === 'layers') text = `[\n${value.map((rows) => `    [\n${rows.map((r) => `      ${JSON.stringify(r)}`).join(',\n')}\n    ]`).join(',\n')}\n  ]`;
    return `  ${JSON.stringify(key)}: ${text}`;
  });
  return `{\n${parts.join(',\n')}\n}\n`;
}

/** Hinweise, die das Spielen nicht verhindern, aber meistens ein Versehen sind. */
export function adviseLevel(level) {
  const tips = [];
  const under = (marker) => level.blocks.filter((b) => b.row === marker.row && b.col === marker.col && b.layer < marker.layer && !b.def.marker).at(-1);
  for (const [type, label] of [['robotStart', 'Der Startplatz'], ['goal', 'Die Aufgabenliste']]) {
    const marker = level.blocks.find((b) => b.type === type);
    if (!marker) continue;
    const ground = under(marker);
    if (!ground || ground.y1 < marker.y0 - 0.01) tips.push(`${label} hat keinen Boden unter sich.`);
    else if (type === 'robotStart' && ground.def.wet) tips.push('Der Startplatz steht unter Wasser. Klepi würde sofort zurückgesetzt.');
    else if (type === 'robotStart' && ground.def.live) tips.push('Der Startplatz liegt auf einer Stromplatte. Klepi würde sofort zurückgesetzt.');
    else if (type === 'robotStart' && ground.def.hazard) tips.push('Der Startplatz liegt auf Virenboden. Klepi würde sofort zurückgesetzt.');
  }
  const airing = level.buttons.filter((b) => (b.params.action ?? 'ventilate') === 'ventilate');
  const targets = new Set(airing.map((b) => b.params.target));
  const opened = new Set(level.buttons.filter((b) => b.params.action === 'open').map((b) => b.params.target));
  if (level.blocks.some((b) => b.type === 'gate' && !opened.has(b.params.id))) tips.push('Eine Schleusentür lässt sich mit keinem Knopf öffnen.');
  if (airing.length && level.windows.some((w) => !targets.has(w.id))) tips.push('Ein Fenster lässt sich mit keinem Knopf öffnen.');
  const has = (type) => level.blocks.some((b) => b.type === type);
  if (has('waterFloor') && !has('plunger') && !has('belt')) tips.push('Es gibt Wasser, aber keinen Pömpel. Es läuft nie ab.');
  if (has('fish') && !has('waterFloor')) tips.push('Der Fisch sitzt auf dem Trockenen. Setze Wasser darunter.');
  for (const fish of has('waterFloor') ? level.blocks.filter((b) => b.type === 'fish') : []) {
    const { cells } = fishPath(fish, level.cellSize);
    const at = (c, test) => level.blocks.some((b) => b.row === c.row && b.col === c.col && test(b));
    if (cells.some((c) => !at(c, (b) => b.type === 'waterFloor'))) tips.push('Die Strecke des Fisches führt aus dem Wasser heraus.');
    else if (cells.some((c) => at(c, (b) => b.layer > 0 && !b.def.marker))) tips.push('Auf der Strecke des Fisches steht etwas im Weg, er schwimmt hindurch.');
  }
  if (level.hazards.length && !has('looseMagazine') && !has('form') && !has('letter') && !has('vaccine') && !airing.length && !level.tubes.length && !level.cables.length) tips.push('Es gibt Virenboden, aber keinen Knopf zum Lüften.');
  if (has('claim') && has('boss') && !level.buttons.some((b) => b.params.action === 'send')) tips.push('Der Fehlerteufel verschwindet erst mit einem Sendeknopf ganz.');
  if (level.theme === 'keller' && !level.buttons.some((b) => b.params.action === 'light')) tips.push('Im Keller ist es dunkel, und es gibt keinen Lichtknopf.');
  const floating = level.blocks.filter((b) => b.layer > 0 && !b.def.marker && !b.def.merge
    && !level.blocks.some((o) => o.row === b.row && o.col === b.col && o.layer < b.layer && !o.def.marker && Math.abs(o.y1 - b.y0) < 0.01));
  if (floating.length) tips.push(floating.length === 1 ? 'Ein Baustein schwebt in der Luft.' : `${floating.length} Bausteine schweben in der Luft.`);
  const tubeKinds = new Set(level.tubes.map((t) => t.params.kind));
  if (level.racks.some((r) => !tubeKinds.has(r.params.kind))) tips.push('Ein Ständer bleibt leer: Zu seiner Sorte gibt es kein Röhrchen.');
  const formKinds = new Set(level.blocks.filter((b) => b.type === 'form').map((b) => b.params.kind));
  if (level.blocks.some((b) => b.type === 'binder' && !formKinds.has(b.params.kind))) tips.push('Ein Ordner bleibt leer: Zu seiner Sorte gibt es kein Formular.');
  const crates = createCrates(level);
  if (crates.goods.some((c) => !crates.canArrive(c))) tips.push('Ein Karton lässt sich von seinem Anfang aus nicht an seinen Platz schieben.');
  if (crates.goods.length && !level.buttons.some((b) => b.params.action === 'recall')) tips.push('Es gibt Kartons, aber keinen Rückholknopf. Wer sich festfährt, muss neu anfangen.');
  const crateKinds = new Set(crates.goods.map((c) => c.kind));
  if (level.blocks.some((b) => b.type === 'stockSpot' && !crateKinds.has(b.params.kind))) tips.push('Ein Platz bleibt leer: Zu seiner Sorte gibt es keinen Karton.');
  const cableKinds = new Set(level.cables.map((c) => c.params.kind));
  if (level.sockets.some((s) => !cableKinds.has(s.params.kind))) tips.push('Eine Buchse bleibt leer: Zu ihrer Sorte gibt es kein Kabel.');
  if (level.blocks.some((b) => b.def.live && b.params.kind && !cableKinds.has(b.params.kind))) tips.push('Eine Stromplatte geht nie aus: Zu ihrer Sorte gibt es kein Kabel.');
  for (const c of level.blocks.filter((b) => b.type === 'centrifuge')) {
    // Becher gehen durch Möbel hindurch, das sieht falsch aus
    const { radius, height } = centrifugeSize(c.params);
    const inWay = level.blocks.some((b) => b !== c && !b.def.marker && b.layer > 0 && b.y1 > c.y0 + (height - 0.3) * level.cellSize && b.y0 < c.y0 + height * level.cellSize
      && Math.abs(Math.hypot(b.row - c.row, b.col - c.col) - radius) < CUP_RADIUS + 0.4);
    if (inWay) tips.push('Im Schwenkbereich der Zentrifuge steht etwas im Weg.');
  }
  const spinning = level.blocks.filter((b) => b.type === 'centrifuge').map((c) => ({ ...centrifugeSize(c.params), c }));
  const clash = spinning.some((a, i) => spinning.slice(i + 1).some((b) => Math.abs((a.c.y0 - b.c.y0) / level.cellSize + a.height - b.height) < 0.3
    && Math.hypot(a.c.row - b.c.row, a.c.col - b.c.col) < a.radius + b.radius + 2 * CUP_RADIUS));
  if (clash) tips.push('Zwei Zentrifugen stehen so nah, dass sich ihre Becher berühren können.');
  const high = tooHigh(level);
  if (high.length) tips.push(high.length === 1 ? 'Auf ein Möbelstück kommt Klepi nicht hinauf. Es fehlt eine Stufe davor.' : `Auf ${high.length} Möbel kommt Klepi nicht hinauf. Es fehlt eine Stufe davor.`);
  return tips;
}

/** Standflächen, zu denen keine Stufe führt. Grob gerechnet: nur Höhe und Abstand, keine Wände dazwischen. */
export function tooHigh(level) {
  const columns = new Map();
  for (const b of level.blocks) if (!b.def.marker) columns.set(`${b.row},${b.col}`, [...(columns.get(`${b.row},${b.col}`) ?? []), b]);
  let open = [...columns.values()].filter((c) => c.every((b) => isClimbable(b.def))).map((c) => c.reduce((top, b) => (b.y1 > top.y1 ? b : top)));
  const cs = level.cellSize;
  const gap = (a, b) => Math.hypot(Math.max(0, Math.abs(a.row - b.row) - 1), Math.max(0, Math.abs(a.col - b.col) - 1));
  // Kartons und Rollhocker lassen sich als Stufe überallhin schieben
  const lift = Math.max(0, ...level.blocks.map((b) => b.def.push ?? 0)) * cs;
  const reach = (f) => (f.def.fillsCell ? f.y1 + lift : f.y1);
  // Die R-Zacke im EKG schleudert Klepi hinauf
  const flings = level.blocks.filter((b) => b.type === 'heartPad' && b.params.wave === 'r');
  let fresh = open.filter((b) => b.y1 < 0.01 || (b.y1 <= 2.3 * cs && flings.some((f) => gap(f, b) <= 2)));
  open = open.filter((b) => !fresh.includes(b));
  while (fresh.length && open.length) {
    const next = open.filter((b) => fresh.some((f) => b.y1 - reach(f) <= CLIMB * cs + 0.001 && gap(f, b) <= 2));
    open = open.filter((b) => !next.includes(b));
    fresh = next;
  }
  return open;
}
