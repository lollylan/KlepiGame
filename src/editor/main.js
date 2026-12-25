// Einstieg des Level-Editors: verbindet Dokument, Zeichenfläche, Leisten und Probespiel.
import { inspectLevel } from '../level-loader.js';
import { createRobotView } from '../robot-view.js';
import { editorDraft } from '../storage.js';
import { ownRooms } from '../own-rooms.js';
import { cableKind, cableKindIds, loadCableKinds } from '../cable-kinds.js';
import { crateKind, crateKindIds, loadCrateKinds } from '../crate-kinds.js';
import { diagnosisKind, diagnosisKindIds, loadDiagnosisKinds } from '../diagnosis-kinds.js';
import { formKind, formKindIds, loadFormKinds } from '../form-kinds.js';
import { faxSettings } from '../enemies.js';
import { beltSpeed } from '../belts.js';
import { fishSettings } from '../machines.js';
import { DAYS, loadRoster, staffIds, staffKind } from '../roster.js';
import { leadKinds, loadRoomKinds, recordKinds, repairKinds, stationKinds, vaccineKinds } from '../room-kinds.js';
import { loadTubeKinds, tubeKind, tubeKindIds } from '../tube-kinds.js';
import { BLOCKS, BUTTON_ACTIONS, FACINGS, KIND_FILES, THEMES, TURNS, WALL_HEIGHT } from '../block-types.js';
import {
  newDocument, docFromJson, setCells, blockAt, moveCell, changeWhere, sameSpec, setName, setTheme, addLayer, resize,
  widthOf, depthOf, formatLevel, adviseLevel, MAX_LAYERS, MIN_SIZE, MAX_SIZE,
} from './document.js';
import { PALETTE, LAYER_NAMES, canTurn, facesInward, nameOf } from './catalog.js';
import { createEditorScene } from './scene.js';
import { canOverwrite, fileNameFor, listRooms, loadGameSettings, loadRoom, pickFile, readFile, saveFile } from './files.js';

const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const FACING_ORDER = Object.keys(FACINGS);
const FACING_NAMES = { south: 'vorn', east: 'rechts', north: 'hinten', west: 'links' };
const HISTORY = 200;
const MAX_CORNERS = 6;
const HINTS = {
  set: 'Klicken oder ziehen setzt, mit Umschalt eine ganze Fläche. Rechte Maustaste radiert.',
  erase: 'Klicken oder ziehen leert Felder dieser Ebene, mit Umschalt eine ganze Fläche.',
  select: 'Baustein anklicken und rechts einstellen. Ziehen verschiebt ihn, Entf löscht ihn.',
};
const VIEW_HINT = ' Mausrad zoomt, mit Leertaste verschieben.';

async function main() {
  const canvas = $('#board');
  const [settings] = await Promise.all([loadGameSettings(), loadTubeKinds(), loadCableKinds(), loadFormKinds(), loadCrateKinds(), loadDiagnosisKinds(), loadRoster(), loadRoomKinds()]);
  const robot = await createRobotView(settings.figur);
  let board;
  try {
    board = createEditorScene(canvas, robot);
  } catch {
    throw new Error('Dieser Browser kann keine 3D-Grafik anzeigen (WebGL 2). Bitte einen aktuellen Browser verwenden und dort die Hardwarebeschleunigung einschalten.');
  }

  // ---------- Zustand ----------
  // file gehört zum Verlauf: Rückgängig nach dem Laden darf nie in die falsche Datei speichern.
  // own ist die Kennung unter „Eigene Räume“. Ohne name und own ist der Raum noch nirgends gespeichert.
  const newFile = (name = null, handle = null, saved = null, own = null) => ({ name, handle, saved, own });
  let doc = newDocument('Neuer Raum', 12, 10);
  let file = newFile(null, null, formatLevel(doc.json));
  let level = null;
  let problems = [];
  let past = [];
  let future = [];
  let base = null; // Stand vor der laufenden Änderung
  let layer = 1;
  let tool = 'set';
  let brush = null;
  let autoFacing = true;
  let selected = null;
  let stroke = null;
  let keyCursor = null;
  let probe = null;

  // ---------- Änderungen und Verlauf ----------
  /** Zeigt eine Änderung sofort, commit() macht daraus einen Schritt für Rückgängig. */
  function edit(next) {
    if (next === doc) return;
    base ??= { doc, file };
    doc = next;
    refresh();
  }
  function commit() {
    if (base && base.doc !== doc) {
      past.push(base);
      if (past.length > HISTORY) past.shift();
      future = [];
    }
    base = null;
    refreshPanels();
  }
  const apply = (next) => { edit(next); commit(); };
  function travel(from, to) {
    if (stroke || !from.length) return;
    commit();
    to.push({ doc, file });
    const size = [widthOf(doc), depthOf(doc)].join();
    ({ doc, file } = from.pop());
    selected = null;
    layer = Math.min(layer, doc.json.layers.length - 1);
    show();
    refreshPanels();
    if (size !== [widthOf(doc), depthOf(doc)].join()) board.fit(); // sonst bleibt der Ausschnitt, wo er ist
  }
  const undo = () => { if (base) commit(); travel(past, future); };
  const redo = () => travel(future, past);

  function replaceDocument(next, nextFile) {
    commit();
    past.push({ doc, file });
    future = [];
    doc = next;
    file = nextFile;
    layer = Math.min(1, doc.json.layers.length - 1);
    selected = null;
    show();
    refreshPanels();
    board.fit();
  }

  let queued = false;
  function refresh() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; show(); });
  }
  function show() {
    ({ level, problems } = inspectLevel(doc.json));
    board.setLevel(level, layer);
    board.setSelection(selected);
    showCheck();
    showFileState();
    showLayers();
    clearTimeout(show.timer);
    show.timer = setTimeout(saveDraft, 400);
  }
  const saveDraft = () => editorDraft.save({ json: doc.json, added: doc.added, fileName: file.name, saved: file.saved, own: file.own });
  addEventListener('pagehide', saveDraft);

  function refreshPanels() {
    $('#undo').disabled = !past.length;
    $('#redo').disabled = !future.length;
    if (document.activeElement !== $('#name')) $('#name').value = doc.json.name;
    $('#width').value = widthOf(doc);
    $('#depth').value = depthOf(doc);
    $('#theme').value = doc.json.theme ?? 'wartezimmer';
    showFileState();
    showLayers();
    showProps();
    showPalette();
  }

  let toastTimer = 0;
  function toast(text) {
    $('#toast').textContent = text;
    $('#toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500);
  }

  // ---------- Bausteinleiste ----------
  const items = PALETTE.flatMap((g) => g.items);
  const images = board.thumbnails(items.map((i) => i.spec));
  const tiles = new Map();
  for (const group of PALETTE) {
    $('#palette').append(el('h2', { textContent: group.title }), el('div', { className: 'tiles' }, ...group.items.map((item) => {
      const tile = el('button', { type: 'button', className: 'tile' }, el('img', { src: images[items.indexOf(item)], alt: '', draggable: false }), el('span', { textContent: item.label }));
      tile.addEventListener('click', () => { chooseBrush(item.spec, item); });
      tiles.set(item, tile);
      return tile;
    })));
  }
  let activeItem = null;
  function chooseBrush(spec, item) {
    brush = { type: spec.type, params: { ...spec.params } };
    activeItem = item ?? items.find((i) => nameOf(i.spec) === nameOf(spec) && i.spec.type === spec.type) ?? null;
    autoFacing = !spec.params.facing;
    selected = null;
    const isFloor = PALETTE[0].items.some((i) => i.spec.type === spec.type);
    if (item && isFloor) layer = 0;
    else if (item && layer === 0) layer = 1;
    layer = Math.min(layer, doc.json.layers.length - 1);
    setTool('set');
  }
  function showPalette() {
    for (const [item, tile] of tiles) tile.setAttribute('aria-pressed', String(tool === 'set' && item === activeItem));
  }

  function specFor({ row, col }) {
    let { params } = brush;
    if (facesInward(brush) && autoFacing) {
      const facing = row === 0 ? 'south' : row === depthOf(doc) - 1 ? 'north' : col === 0 ? 'east' : col === widthOf(doc) - 1 ? 'west' : 'south';
      params = { ...params, facing };
    }
    if (brush.type === 'button' && !['slow', 'recall'].includes(params.action)) {
      // Der Knopf öffnet ein vorhandenes Fenster (oder eine Tür), auch wenn es einen anderen Namen hat
      const ids = targetIds(params.action);
      if (ids.length && !ids.includes(params.target)) params = { ...params, target: ids[0] };
    }
    return { type: brush.type, params };
  }
  /** Was ein Knopf mit dieser Wirkung öffnen kann: Schleusentüren oder Fenster. */
  const targetIds = (action) => [...new Set(inspectLevel(doc.json).level?.blocks.filter((b) => b.type === (action === 'open' ? 'gate' : 'window')).map((b) => b.params.id) ?? [])];

  function paint(cells, erase) {
    let next = doc;
    try {
      if (erase) next = setCells(next, layer, cells, null);
      else {
        const groups = [];
        for (const cell of cells) {
          const spec = specFor(cell);
          const group = groups.find((g) => sameSpec(g.spec, spec));
          if (group) group.cells.push(cell);
          else groups.push({ spec, cells: [cell] });
        }
        for (const g of groups) next = setCells(next, layer, g.cells, g.spec);
      }
    } catch (error) {
      toast(error.message);
    }
    edit(next);
  }

  // ---------- Werkzeuge und Ebenen ----------
  function setTool(next) {
    tool = next;
    $(`#tools input[value="${tool}"]`).checked = true;
    if (tool !== 'select') selected = null;
    $('#hint').textContent = HINTS[tool] + VIEW_HINT;
    canvas.dataset.tool = tool;
    refresh();
    refreshPanels();
  }
  function setLayer(next) {
    if (next < 0 || next >= doc.json.layers.length) return;
    layer = next;
    if (selected && selected.layer !== layer) selected = null;
    refresh();
    refreshPanels();
  }
  document.querySelectorAll('#tools input').forEach((i) => i.addEventListener('change', () => { setTool(i.value); canvas.focus(); }));

  function showLayers() {
    const box = $('#layers');
    if (box.children.length !== doc.json.layers.length) {
      box.replaceChildren(...doc.json.layers.map((_, i) => {
        const input = el('input', { type: 'radio', name: 'layer', value: i });
        input.addEventListener('change', () => setLayer(i));
        return el('label', {}, input, el('kbd', { textContent: i + 1 }), el('span', { textContent: LAYER_NAMES[i] ?? 'Darüber' }), el('output'));
      }).reverse()); // oben in der Liste ist oben im Raum
    }
    for (const label of box.children) {
      const input = label.querySelector('input');
      input.checked = Number(input.value) === layer;
      const count = doc.json.layers[input.value].join('').replaceAll(' ', '').length;
      label.querySelector('output').textContent = count || 'leer';
    }
    $('#add-layer').disabled = doc.json.layers.length >= MAX_LAYERS;
  }
  $('#add-layer').addEventListener('click', () => { apply(addLayer(doc)); setLayer(doc.json.layers.length - 1); });

  // ---------- Eigenschaften ----------
  function showProps() {
    const box = $('#props');
    const placed = selected && blockAt(doc, selected);
    const spec = placed ?? (tool === 'set' ? brush : null);
    const title = el('h2', { id: 'props-title', textContent: spec ? nameOf(spec) : 'Baustein' });
    if (!spec) {
      box.replaceChildren(title, el('p', { className: 'note', textContent: tool === 'erase' ? 'Der Radierer hat keine Einstellungen.' : 'Klicke im Raum auf einen Baustein, um ihn einzustellen.' }));
      return;
    }
    const fields = placed ? fieldsFor(spec, changeSelected) : fieldsFor(spec, changeBrush);
    const about = placed ? `Ausgewählt: Zeile ${selected.row + 1}, Spalte ${selected.col + 1}` : 'Gilt für die nächsten Bausteine.';
    box.replaceChildren(title, el('p', { className: 'note', textContent: fields.length || placed ? about : 'Keine Einstellungen nötig.' }), ...fields);
    if (placed) {
      const remove = el('button', { type: 'button', className: 'plain', textContent: 'Baustein löschen' });
      remove.addEventListener('click', removeSelected);
      box.append(remove);
    }
  }
  function changeBrush(params, done) {
    brush = { ...brush, params: { ...brush.params, ...params } };
    if ('facing' in params) autoFacing = false;
    if (done) showProps();
  }
  function changeSelected(params, done) {
    const at = selected;
    const spec = blockAt(doc, at);
    // Ein Fenster aus mehreren Feldern ändert sich als Ganzes
    const group = spec.type === 'window' ? level.windows.find((w) => w.cells.some((c) => c.layer === at.layer && c.row === at.row && c.col === at.col)) : null;
    const cells = group ? group.cells.map(({ layer: l, row, col }) => ({ layer: l, row, col })) : [at];
    let next = changeWhere(doc, (_, p) => cells.some((c) => c.layer === p.layer && c.row === p.row && c.col === p.col), params);
    if (group && params.id && params.id !== group.id && !level.windows.some((w) => w !== group && w.id === group.id)) {
      // Knöpfe, die dieses Fenster öffnen, kennen auch den neuen Namen
      next = changeWhere(next, (s) => s.type === 'button' && s.params.target === group.id, { target: params.id });
    }
    edit(next);
    if (done) commit();
  }
  function removeSelected() {
    if (!selected) return;
    const at = selected;
    selected = null;
    apply(setCells(doc, at.layer, [at], null));
  }

  function fieldsFor(spec, change) {
    const { type, params } = spec;
    const range = (label, key, value, [min, max, step], unit) => {
      const input = el('input', { type: 'range', min, max, step, value });
      const output = el('output', { textContent: `${Number(value).toLocaleString('de-DE')} ${unit}` });
      input.addEventListener('input', () => {
        output.textContent = `${Number(input.value).toLocaleString('de-DE')} ${unit}`;
        change({ [key]: Number(input.value) }, false);
      });
      input.addEventListener('change', () => change({ [key]: Number(input.value) }, true));
      return el('label', { className: 'field range' }, el('span', { textContent: label }), output, input);
    };
    const select = (label, key, value, options) => {
      const input = el('select', {}, ...options.map(([v, text]) => el('option', { value: v, textContent: text, selected: v === (value ?? '') })));
      input.addEventListener('change', () => change({ [key]: input.value || undefined }, true));
      return el('label', { className: 'field' }, el('span', { textContent: label }), input);
    };
    const fields = [];
    if (type === 'wall') {
      fields.push(range('Höhe', 'height', params.height ?? WALL_HEIGHT, [0.5, 3, 0.1], 'Felder'));
      fields.push(select('Schmuck', 'decor', params.decor, [['', 'keiner'], ['clock', 'Uhr'], ['poster', 'Plakat'], ['door', 'Praxistür']]));
    }
    const { heightRange } = BLOCKS[type];
    if (heightRange) {
      fields.push(range('Höhe', 'height', params.height ?? heightRange[3], heightRange, 'Felder'));
      fields.push(el('p', { className: 'note', textContent: 'Klepi springt 1 Feld hoch. Höheres braucht eine Stufe davor.' }));
    }
    if (BLOCKS[type].kinds) {
      const family = BLOCKS[type].kinds;
      const [ids, kind] = { tube: [tubeKindIds(), tubeKind], cable: [cableKindIds(), cableKind], form: [formKindIds(), formKind], crate: [crateKindIds(), crateKind], diagnosis: [diagnosisKindIds(), diagnosisKind], staff: [staffIds(), staffKind],
        ...Object.fromEntries(Object.entries({ lead: leadKinds, vaccine: vaccineKinds, record: recordKinds, station: stationKinds, repair: repairKinds }).map(([name, k]) => [name, [k.ids(), k.get]])) }[family];
      const file = KIND_FILES[family];
      const options = [...new Set([params.kind, ...ids])].filter(Boolean).map((id) => [id, ids.includes(id) ? kind(id).name.replace(/\u00ad/g, '') : `${id} (fehlt in ${file})`]);
      if (BLOCKS[type].kindOptional) options.unshift(['', 'kein Kabel']);
      fields.push(select({ powerFloor: 'Schaltet ab', letter: 'Diagnose', diagnosis: 'Diagnose', shiftCard: 'Person', electrode: 'Elektrode', station: 'Schritt', claim: 'Fehler', repair: 'Korrektur', record: 'Akte' }[type] ?? 'Sorte', 'kind', params.kind, options));
      const notes = {
        tube: 'Klepi nimmt es im Vorbeigehen mit und steckt es in einen Ständer derselben Sorte.',
        cable: 'Klepi zieht es hinter sich her und steckt es in eine Buchse derselben Sorte.',
        form: 'Klepi trägt bis zu drei auf einmal und heftet jedes in den Ordner derselben Sorte.',
        crate: 'Klepi schiebt ihn auf den Platz derselben Sorte. Auf gewischtem Boden rutscht er, bis ihn etwas aufhält. Ein Rückholknopf im Raum hilft, wenn er sich festfährt.',
        letter: 'Klepi trägt immer einen und liest ihn dabei. Den Text dazu nimmt das Spiel aus content/diagnosen.json. Er gehört in den Schrank mit dieser Diagnose.',
        diagnosis: 'Name, Bild und Briefe stehen in content/diagnosen.json. Ein Schrank ohne passenden Brief ist eine falsche Fährte. Das Schild ist zwei Felder breit, also Platz daneben lassen.',
        shiftCard: 'Klepi trägt immer eins und hängt es an einen Tag der Dienstplan-Tafel. Im Raum braucht es alle fünf Personen, jede einmal. Namen und Wünsche stehen in content/dienstplan.json.',
        electrode: 'Klepi trägt immer eine und stellt sich damit auf ihren Ring auf der Übungspuppe. Jede gibt es nur einmal. Texte stehen in content/elektroden.json.',
        vaccine: 'Wird wärmer, solange Klepi ihn trägt. Jede Sorte passt in jeden Impfstoff-Kühlschrank. Temperaturen stehen in content/impfstoffe.json.',
        record: 'Ob die Akte ins Archiv oder in den Aktenvernichter gehört, steht in content/akten.json.',
        station: 'Jedes Instrument muss durch alle fünf Stationen, in der Reihenfolge aus content/aufbereitung.json. Das Schild ist zwei Felder breit, also Platz daneben lassen.',
        claim: 'Klepi liest die Meldung und bringt sie zur passenden Korrektur. Jede behobene schwächt den Fehlerteufel. Texte stehen in content/korrekturen.json.',
        repair: 'Das Schild ist zwei Felder breit, also Platz daneben lassen.',
        powerFloor: 'Steckt dieses Kabel, ist die Platte für immer aus.',
      };
      fields.push(el('p', { className: 'note', textContent: notes[type] ?? `Farben und Namen stehen in content/${file}.` }));
    }
    if (type === 'shiftDay') {
      fields.push(select('Wochentag', 'day', params.day, Object.entries(DAYS)));
      fields.push(el('p', { className: 'note', textContent: 'Jeder Wochentag gehört genau einmal in den Raum. Ein Feld ist drei Felder breit: Mit zwei Feldern Abstand ergeben alle fünf eine durchgehende Tafel.' }));
    }
    if (type === 'powerFloor') {
      const beat = select('Strom', 'pulse', params.pulse ? 'takt' : '', [['', 'dauerhaft'], ['takt', 'im Takt']]);
      beat.querySelector('select').addEventListener('change', (event) => {
        event.stopImmediatePropagation();
        change(event.target.value ? { pulse: 1.6 } : { pulse: undefined, phase: undefined }, true);
      }, { capture: true });
      fields.push(beat);
      if (params.pulse) {
        fields.push(range('An und aus je', 'pulse', params.pulse, [0.8, 4, 0.1], 's'));
        const shift = select('Beginnt', 'phase', params.phase ? '0.5' : '', [['', 'an'], ['0.5', 'aus (gegengleich)']]);
        shift.querySelector('select').addEventListener('change', (event) => {
          event.stopImmediatePropagation();
          change({ phase: event.target.value ? 0.5 : undefined }, true);
        }, { capture: true });
        fields.push(shift);
      }
    }
    if (type === 'fax') {
      const { aim, pause, jam, range: reach } = faxSettings(params);
      const input = el('input', { type: 'checkbox', checked: aim });
      input.addEventListener('change', () => change({ aim: input.checked || undefined, range: undefined }, true));
      fields.push(el('label', { className: 'field check' }, input, el('span', { textContent: 'zielt auf Klepi' })));
      if (aim) fields.push(range('Reichweite', 'range', reach, [3, 12, 0.5], 'Felder'));
      fields.push(range('Alle', 'seconds', pause, [1.5, 6, 0.1], 's'));
      fields.push(range('Papierstau', 'duration', jam, [4, 30, 1], 's'));
    }
    if (type === 'fish') {
      const { range: way, seconds, corners } = fishSettings(params);
      const setCorners = (list, done = true) => change({ corners: list.map((c) => `${c.turn} ${c.length}`).join(', ') || undefined }, done);
      fields.push(range('Geradeaus', 'range', way, [1, 12, 1], 'Felder'));
      corners.forEach((corner, i) => {
        // Immer vom aktuellen Stand ausgehen: Beim Ziehen am Regler wird die Leiste nicht neu aufgebaut
        const update = (changes, done) => {
          Object.assign(corner, changes);
          setCorners(corners, done);
        };
        const turn = select(`Ecke ${i + 1}: Abbiegen`, 'turn', corner.turn, [['left', 'nach links'], ['right', 'nach rechts']]);
        turn.querySelector('select').addEventListener('change', (event) => {
          event.stopImmediatePropagation();
          update({ turn: event.target.value }, true);
        }, { capture: true });
        const input = el('input', { type: 'range', min: 1, max: 12, step: 1, value: corner.length });
        const output = el('output', { textContent: `${corner.length} Felder` });
        input.addEventListener('input', () => { output.textContent = `${input.value} Felder`; update({ length: Number(input.value) }, false); });
        input.addEventListener('change', () => update({ length: Number(input.value) }, true));
        fields.push(turn, el('label', { className: 'field range' }, el('span', { textContent: 'und dann weiter' }), output, input));
      });
      const add = el('button', { type: 'button', className: 'link', textContent: 'Ecke hinzufügen', hidden: corners.length >= MAX_CORNERS });
      add.addEventListener('click', () => { setCorners([...corners, { turn: 'right', length: 2 }]); showProps(); });
      const remove = el('button', { type: 'button', className: 'link', textContent: 'Letzte Ecke entfernen', hidden: !corners.length });
      remove.addEventListener('click', () => { setCorners(corners.slice(0, -1)); showProps(); });
      fields.push(el('div', { className: 'corner-buttons' }, add, remove));
      fields.push(range('Ganze Strecke in', 'seconds', seconds, [2, 20, 0.5], 's'));
      fields.push(el('p', { className: 'note', textContent: 'Schwimmt in Blickrichtung los, um die Ecken und zurück. Klepi nimmt er mit. Die weiße Linie zeigt den Weg.' }));
    }
    if (type === 'heartPad') {
      fields.push(select('Zacke', 'wave', params.wave ?? 'p', [['p', 'P: hebt sich sanft'], ['q', 'Q: zuckt kurz'], ['r', 'R: schleudert Klepi hoch'], ['s', 'S: zuckt kurz'], ['t', 'T: hebt sich breit']]));
      fields.push(el('p', { className: 'note', textContent: 'Alle Platten im Raum bewegen sich im selben Herzschlag, eine nach der anderen von P bis T.' }));
    }
    if (type === 'instrument') fields.push(select('Aussehen', 'look', String(params.look ?? 1), [['1', 'Schere'], ['2', 'Pinzette'], ['3', 'Nadelhalter']]));
    if (type === 'belt') {
      const input = el('input', { type: 'text', value: params.id ?? '', maxLength: 24, spellcheck: false, autocomplete: 'off' });
      input.addEventListener('change', () => change({ id: input.value.trim() || undefined }, true));
      fields.push(el('label', { className: 'field' }, el('span', { textContent: 'Name' }), input));
      fields.push(range('Tempo', 'speed', beltSpeed(params), [1, 6, 0.2], 'Felder/s'));
      fields.push(el('p', { className: 'note', textContent: 'Läuft in Blickrichtung. Bänder mit gleichem Namen dreht ein Weichenknopf gemeinsam um.' }));
    }
    const plain = {
      dummy: 'Braucht viel Platz: 17 Felder breit, 8 nach hinten und 11 nach vorn. Gesetzt wird die Mitte des Brustbeins.',
      vaccineFridge: 'Das Schild ist zwei Felder breit, also Platz daneben lassen.', archiveShelf: 'Hier gehören Akten hin, die noch aufbewahrt werden müssen. Das Schild ist zwei Felder breit.',
      heater: 'Im orangen Kreis wird der Impfstoff viel schneller warm.', coolPack: 'Kühlt den getragenen Impfstoff und liegt nach einer Weile wieder da.',
      shredder: 'Rollt herum und jagt Klepi, wenn er eine Akte trägt. Er fährt nur auf freiem Boden, auf Möbeln ist Klepi sicher.',
      boss: 'Drei Felder breit, am besten an der Rückwand in der Mitte. Es darf nur einen geben. Ein Sendeknopf besiegt ihn zum Schluss.',
    }[type];
    if (plain) fields.push(el('p', { className: 'note', textContent: plain }));
    if (type === 'plunger') fields.push(el('p', { className: 'note', textContent: 'Klepi trägt immer einen, egal zu welchem verstopften Klo. Sind alle frei, läuft das Wasser im ganzen Raum ab.' }));
    if (type === 'rollStool') fields.push(el('p', { className: 'note', textContent: 'Klepi schiebt ihn vor hohe Regale und steigt darauf. Er gehört auf keinen bestimmten Platz.' }));
    if (type === 'looseMagazine') fields.push(el('p', { className: 'note', textContent: 'Klepi sammelt sie im Vorbeigehen ein und legt sie ins Lesezirkel-Regal. Abhaken geht erst, wenn alle dort liegen.' }));
    if (type === 'centrifuge') {
      fields.push(select('Drehung', 'turn', params.turn ?? 'left', Object.entries(TURNS)));
      fields.push(range('Reichweite', 'radius', params.radius ?? 2.5, [1.5, 4, 0.5], 'Felder'));
      fields.push(range('Eine Runde', 'seconds', params.seconds ?? 11, [6, 24, 1], 's'));
    }
    if (type === 'chair') {
      const input = el('input', { type: 'checkbox', checked: params.back !== false });
      input.addEventListener('change', () => change({ back: input.checked ? undefined : false }, true));
      fields.push(el('label', { className: 'field check' }, input, el('span', { textContent: 'mit Lehne' })));
    }
    if (type === 'window' || type === 'gate') {
      const input = el('input', { type: 'text', value: params.id, maxLength: 24, spellcheck: false, autocomplete: 'off' });
      input.addEventListener('change', () => {
        const id = input.value.trim();
        if (id) change({ id }, true);
        else input.value = params.id;
      });
      fields.push(el('label', { className: 'field' }, el('span', { textContent: 'Name' }), input), el('p', { className: 'note', textContent: type === 'gate' ? 'Türen mit gleichem Namen gehen gemeinsam auf und bleiben offen.' : 'Fenster mit gleichem Namen gehen gemeinsam auf.' }));
    }
    if (type === 'button') {
      const ids = targetIds(params.action);
      const slow = params.action === 'slow';
      const gate = params.action === 'open';
      const recall = params.action === 'recall';
      const free = { belt: 'Dreht alle Förderbänder im Raum um.', light: 'Macht im dunklen Keller eine Weile Licht.', send: 'Besiegt den Fehlerteufel, sobald alle Fehlermeldungen behoben sind.' }[params.action]; // brauchen kein Ziel
      const what = select('Wirkung', 'action', params.action ?? 'ventilate', Object.entries(BUTTON_ACTIONS));
      what.querySelector('select').addEventListener('change', (event) => {
        // Zum Lüften braucht der Knopf ein Fenster, zum Bremsen nicht
        event.stopImmediatePropagation();
        change({ action: event.target.value, target: ['slow', 'recall', 'belt', 'light', 'send'].includes(event.target.value) ? undefined : targetIds(event.target.value)[0] ?? (event.target.value === 'open' ? 'schleuse' : 'fenster') }, true);
      }, { capture: true });
      fields.push(what);
      if (slow) fields.push(el('p', { className: 'note', textContent: 'Bremst alle Zentrifugen im Raum.' }));
      else if (recall) fields.push(el('p', { className: 'note', textContent: 'Holt alle Kartons, die noch nicht am Platz sind, und den Rollhocker an den Anfang zurück.' }));
      else if (free) fields.push(el('p', { className: 'note', textContent: free }));
      else if (!ids.length) fields.push(el('p', { className: 'note', textContent: gate ? 'Noch keine Schleusentür im Raum. Setze eine, der Knopf öffnet sie dann.' : 'Noch kein Fenster im Raum. Setze eins, der Knopf öffnet es dann.' }));
      else fields.push(select('Öffnet', 'target', params.target, [...new Set(ids.includes(params.target) || !selected ? ids : [params.target, ...ids])].map((id) => [id, ids.includes(id) ? id : `${id} (fehlt)`])));
      if (!gate && !recall && !['belt', 'send'].includes(params.action)) fields.push(range(slow ? 'Bremst' : params.action === 'light' ? 'Licht brennt' : 'Lüften', 'duration', params.duration ?? 12, [3, 30, 1], 's'));
    }
    if (canTurn(spec)) {
      const auto = !selected && facesInward(spec) && autoFacing;
      const now = auto ? null : params.facing ?? 'south';
      fields.push(el('fieldset', { className: 'field' }, el('legend', { textContent: auto ? 'Blickt nach (am Rand automatisch)' : 'Blickt nach' }), el('div', { className: 'segments' }, ...['west', 'north', 'south', 'east'].map((f) => {
        const input = el('input', { type: 'radio', name: 'facing', checked: f === now });
        input.addEventListener('change', () => change({ facing: f }, true));
        return el('label', {}, input, FACING_NAMES[f]);
      }))));
    }
    return fields;
  }
  function turnBlock() {
    const spec = selected ? blockAt(doc, selected) : tool === 'set' ? brush : null;
    if (!spec || !canTurn(spec)) return;
    const facing = FACING_ORDER[(FACING_ORDER.indexOf(spec.params.facing ?? 'south') + 1) % 4];
    (selected ? changeSelected : changeBrush)({ facing }, true);
  }

  // ---------- Prüfung, Name, Größe ----------
  function showCheck() {
    const tips = level && !problems.length ? adviseLevel(level) : [];
    $('#check').dataset.state = problems.length ? 'bad' : tips.length ? 'tips' : 'good';
    $('#check-title').textContent = problems.length ? 'Noch nicht spielbar' : tips.length ? 'Spielbar, mit Hinweis' : 'Raum ist spielbar';
    $('#check-list').replaceChildren(...[...problems, ...tips].map((text) => el('li', { textContent: text })));
  }
  function showFileState() {
    const dirty = formatLevel(doc.json) !== file.saved;
    const place = file.own ? 'Eigene Räume' : file.name;
    $('#file-state').textContent = place ? `${place}${dirty ? ', geändert' : ', gespeichert'}` : dirty ? 'noch nicht gespeichert' : '';
    $('#save').title = `${file.name ? `Speichert in ${file.name}` : 'Speichert unter „Eigene Räume“ im Spiel'} (Strg+S)`;
    $('#save-as').hidden = !canSaveAs();
    $('#save-own').hidden = !file.name;
    $('#file-state').classList.toggle('dirty', dirty);
  }
  $('#name').addEventListener('input', () => { if ($('#name').value.trim()) edit(setName(doc, $('#name').value.trim())); });
  $('#name').addEventListener('change', () => { commit(); $('#name').value = doc.json.name; });
  $('#theme').append(...Object.entries(THEMES).map(([value, textContent]) => el('option', { value, textContent })));
  $('#theme').addEventListener('change', () => apply(setTheme(doc, $('#theme').value)));
  for (const id of ['width', 'depth']) {
    $(`#${id}`).addEventListener('change', () => {
      const read = (key, old) => { const n = Number($(`#${key}`).value); return Number.isFinite(n) && n ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(n))) : old; };
      selected = null;
      apply(resize(doc, read('width', widthOf(doc)), read('depth', depthOf(doc))));
      show();
      board.fit();
    });
  }

  // ---------- Maus ----------
  let spaceHeld = false;
  let panning = null;
  const same = (a, b) => a && b && a.row === b.row && a.col === b.col;
  /** Alle Felder zwischen zwei Punkten, damit schnelles Ziehen keine Lücken lässt. */
  function line(a, b) {
    const steps = Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
    return Array.from({ length: steps + 1 }, (_, i) => ({
      row: Math.round(a.row + ((b.row - a.row) * i) / (steps || 1)), col: Math.round(a.col + ((b.col - a.col) * i) / (steps || 1)),
    }));
  }
  function area(a, b) {
    const cells = [];
    for (let row = Math.min(a.row, b.row); row <= Math.max(a.row, b.row); row++) {
      for (let col = Math.min(a.col, b.col); col <= Math.max(a.col, b.col); col++) cells.push({ row, col });
    }
    return cells;
  }
  function selectAt(cell) {
    // Erst die eigene Ebene, sonst die oberste, auf der hier etwas steht
    const order = [layer, ...doc.json.layers.map((_, i) => i).reverse()];
    const found = order.find((l) => blockAt(doc, { ...cell, layer: l }));
    selected = found === undefined ? null : { layer: found, ...cell };
    if (selected) layer = found;
    refresh();
    refreshPanels();
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (stroke || panning) return;
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    keyCursor = null;
    if (event.button === 1 || (event.button === 0 && spaceHeld)) {
      event.preventDefault();
      panning = { x: event.clientX, y: event.clientY };
      canvas.classList.add('panning');
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    const erase = event.button === 2 || tool === 'erase';
    const kind = tool === 'select' && !erase ? 'select' : event.shiftKey ? 'area' : 'free';
    const cell = board.pick(event.clientX, event.clientY, erase || kind === 'select');
    if (!cell) {
      if (kind === 'select') { selected = null; refresh(); refreshPanels(); }
      return;
    }
    if (erase) selected = null;
    stroke = { kind, erase, from: cell, last: cell };
    if (kind === 'free') paint([cell], erase);
    if (kind === 'select') selectAt(cell);
    hover(event);
  });
  function hover(event) {
    const erase = stroke ? stroke.erase : tool === 'erase';
    const mode = erase ? 'erase' : tool;
    const cell = board.pick(event.clientX, event.clientY, erase || (tool === 'select' && !stroke));
    if (stroke && cell) {
      if (stroke.kind === 'free' && !same(cell, stroke.last)) paint(line(stroke.last, cell), erase);
      stroke.last = cell;
    }
    if (stroke?.kind === 'area') board.setCursor({ ...stroke.from, row2: stroke.last.row, col2: stroke.last.col, mode });
    else board.setCursor(cell && { ...cell, mode });
  }
  canvas.addEventListener('pointermove', (event) => {
    if (panning) {
      board.pan(event.clientX - panning.x, event.clientY - panning.y);
      panning = { x: event.clientX, y: event.clientY };
      return;
    }
    hover(event);
  });
  canvas.addEventListener('pointerleave', () => { if (!stroke && !keyCursor) board.setCursor(null); });
  canvas.addEventListener('pointerup', (event) => {
    if (panning) { panning = null; canvas.classList.remove('panning'); return; }
    if (!stroke) return;
    const { kind, erase, from, last } = stroke;
    stroke = null;
    if (kind === 'area') paint(area(from, last), erase);
    if (kind === 'select' && selected && !same(from, last)) {
      const to = { layer: selected.layer, ...last };
      edit(moveCell(doc, selected, to));
      selected = to;
    }
    commit();
    hover(event);
  });
  function cancelStroke() {
    panning = null;
    canvas.classList.remove('panning');
    if (!stroke) return false;
    stroke = null;
    if (base) { ({ doc, file } = base); base = null; }
    board.setCursor(null);
    refresh();
    refreshPanels();
    return true;
  }
  canvas.addEventListener('pointercancel', cancelStroke);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
    board.zoom(Math.exp(Math.max(-120, Math.min(120, pixels)) * (event.ctrlKey ? 0.006 : 0.0016)), event.clientX, event.clientY);
  }, { passive: false });

  // ---------- Ansicht ----------
  function setView(mode) {
    $(`#view input[value="${mode}"]`).checked = true;
    $('#turn-view').hidden = mode === 'plan';
    board.setMode(mode);
  }
  document.querySelectorAll('#view input').forEach((i) => i.addEventListener('change', () => { setView(i.value); canvas.focus(); }));
  $('#turn-view').addEventListener('click', () => board.turn(1));
  $('#fit').addEventListener('click', board.fit);
  let fitted = false;
  new ResizeObserver(() => { board.resize(); if (!fitted) board.fit(); }).observe(canvas);

  // ---------- Laden und Speichern ----------
  const dialog = $('#open-dialog');
  function showOpenError(name, list) {
    $('#open-error').replaceChildren(
      el('strong', { textContent: `${name} lässt sich nicht laden` }),
      el('ul', {}, ...list.slice(0, 8).map((text) => el('li', { textContent: text }))),
      ...(list.length > 8 ? [el('p', { textContent: `und ${list.length - 8} weitere Fehler` })] : []),
    );
    $('#open-error').hidden = false;
    if (!dialog.open) openDialog(true);
  }
  function loadJson({ json, name, handle, own = null }) {
    const result = inspectLevel(json, name);
    if (!result.level) return showOpenError(name, result.problems);
    const { width, depth } = result.level;
    if (width > MAX_SIZE || depth > MAX_SIZE || width < MIN_SIZE || depth < MIN_SIZE) {
      return showOpenError(name, [`Der Raum ist ${width} mal ${depth} Felder groß. Der Editor kann ${MIN_SIZE} bis ${MAX_SIZE} Felder pro Seite.`]);
    }
    const next = docFromJson(json);
    replaceDocument(next, newFile(own ? null : name, handle, formatLevel(json), own));
    dialog.close();
    toast(`${name} geladen. Rückgängig holt den vorigen Raum zurück.`);
  }
  async function openDialog(keepError = false) {
    if (!keepError) $('#open-error').hidden = true;
    const own = ownRooms.list();
    $('#own-group').hidden = !own.length;
    $('#own-rooms').replaceChildren(...own.map(({ id, json }) => {
      const button = el('button', { type: 'button', textContent: json.name });
      button.addEventListener('click', () => loadJson({ json, name: json.name, own: id }));
      return button;
    }));
    if (!dialog.open) dialog.showModal();
    try {
      const rooms = await listRooms();
      $('#rooms').replaceChildren(...rooms.map((name) => {
        const button = el('button', { type: 'button', textContent: name });
        button.addEventListener('click', () => attempt(name, async () => loadJson({ json: await loadRoom(name), name, handle: null })));
        return button;
      }));
    } catch (error) {
      $('#rooms').replaceChildren(el('p', { className: 'note', textContent: `Die Räume des Projekts sind nicht lesbar: ${error.message}` }));
    }
  }
  async function attempt(name, action) {
    try { await action(); } catch (error) { showOpenError(name, [error.message]); }
  }
  $('#open').addEventListener('click', () => openDialog());
  $('#pick').addEventListener('click', () => attempt('Die Datei', async () => { const picked = await pickFile(); if (picked) loadJson(picked); }));
  $('#new').addEventListener('click', () => {
    const next = newDocument('Neuer Raum', 12, 10);
    replaceDocument(next, newFile(null, null, formatLevel(next.json)));
    toast('Neuer Raum. Rückgängig holt den vorigen zurück.');
  });
  addEventListener('dragover', (event) => event.preventDefault());
  addEventListener('drop', (event) => {
    event.preventDefault();
    const dropped = event.dataTransfer.files[0];
    if (dropped && !probe) attempt(dropped.name, async () => loadJson(await readFile(dropped)));
  });

  /** „Speichern unter“ fragt nach dem Ort. Ohne diese Möglichkeit lädt der Browser Dateien immer nur herunter, dann reicht „Speichern“. */
  const canSaveAs = () => canOverwrite || !file.name;
  /** Speichert unter „Eigene Räume“. Ein Raum aus einer Datei wird dabei zur Kopie, die Datei bleibt, wie sie ist. */
  function saveOwn() {
    commit();
    const text = formatLevel(doc.json);
    const id = ownRooms.save(doc.json, file.own);
    if (!id) return toast('Der Browser hat keinen Platz mehr oder erlaubt das Speichern nicht. Speichere den Raum als Datei.');
    const from = file.name;
    if (from) file = newFile(null, null, text, id);
    else Object.assign(file, { own: id, saved: text }); // auch ältere Stände im Verlauf gehören zu diesem Raum
    showFileState();
    saveDraft();
    toast(from ? `Kopie liegt unter „Eigene Räume“. Speichern ändert ab jetzt die Kopie, nicht mehr ${from}.`
      : problems.length ? 'Unter „Eigene Räume“ gespeichert. Der Raum ist noch nicht spielbar.' : 'Unter „Eigene Räume“ gespeichert. Im Spiel steht er im Startmenü.');
  }
  async function save(askWhere = false) {
    if (!askWhere && !file.name) return saveOwn();
    commit();
    const text = formatLevel(doc.json);
    const target = file;
    try {
      const written = await saveFile(text, { name: target.name ?? fileNameFor(doc.json.name), handle: target.handle }, askWhere);
      if (!written) return;
      if (target.own) return toast(`${written.name} gespeichert. Du arbeitest weiter am Raum unter „Eigene Räume“.`);
      // Nur dieser und künftige Stände gehören zur neuen Datei
      if (target.handle && target.handle === written.handle) target.saved = text;
      else file = newFile(written.name, written.handle, text);
      showFileState();
      saveDraft();
      toast(problems.length ? `${written.name} gespeichert. Der Raum ist noch nicht spielbar.` : `${written.name} gespeichert.`);
    } catch (error) {
      toast(`Speichern hat nicht geklappt: ${error.message}`);
    }
  }
  $('#save').addEventListener('click', () => save());
  $('#save-as').addEventListener('click', () => save(true));
  $('#save-own').addEventListener('click', saveOwn);

  // ---------- Probespiel: das echte Spiel in einem Rahmen ----------
  function startProbe() {
    if (probe) return;
    commit();
    ({ level, problems } = inspectLevel(doc.json));
    if (problems.length) {
      showCheck();
      $('#check').scrollIntoView({ block: 'nearest' });
      $('#check').focus();
      return toast(`Noch nicht spielbar: ${problems[0]}`);
    }
    const frame = el('iframe', { title: 'Probespiel', src: './index.html?probe', allow: 'gamepad' });
    probe = { frame, restart: null };
    window.editorProbe = {
      json: doc.json, file: file.name ?? 'probe.json',
      ready(restart) { probe.restart = restart; frame.contentWindow.focus(); },
      finished({ seconds, virusHits }) {
        const time = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
        $('#probe-result').textContent = `Geschafft in ${time} Minuten, Treffer: ${virusHits}`;
      },
      exit: endProbe,
    };
    $('#probe-result').textContent = '';
    $('#probe').append(frame);
    $('#probe').hidden = false;
    frame.focus();
  }
  function endProbe() {
    if (!probe) return;
    probe.frame.remove();
    probe = null;
    window.editorProbe = null;
    $('#probe').hidden = true;
    canvas.focus();
  }
  $('#play').addEventListener('click', startProbe);
  $('#probe-exit').addEventListener('click', endProbe);
  $('#probe-again').addEventListener('click', () => {
    $('#probe-result').textContent = '';
    probe?.restart?.();
    probe?.frame.contentWindow.focus();
  });

  $('#undo').addEventListener('click', undo);
  $('#redo').addEventListener('click', redo);

  // ---------- Tastatur ----------
  const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  addEventListener('keydown', (event) => {
    if (probe) { if (event.key === 'Escape') endProbe(); return; }
    if (dialog.open) return;
    const typing = event.target.closest?.('input[type="text"], input[type="number"], select');
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === 's') { event.preventDefault(); save(event.shiftKey && canSaveAs()); return; }
      if (typing) return;
      if (key === 'z') { event.preventDefault(); (event.shiftKey ? redo : undo)(); }
      if (key === 'y') { event.preventDefault(); redo(); }
      return;
    }
    if (typing || event.altKey) return;
    const onBoard = document.activeElement === canvas || document.activeElement === document.body;
    if (event.key === ' ' && onBoard) { event.preventDefault(); spaceHeld = true; return; }
    if (ARROWS[event.key] && document.activeElement === canvas) {
      event.preventDefault();
      const [dr, dc] = ARROWS[event.key];
      const at = keyCursor ?? { row: Math.floor(depthOf(doc) / 2), col: Math.floor(widthOf(doc) / 2) };
      keyCursor = { row: Math.min(depthOf(doc) - 1, Math.max(0, at.row + dr)), col: Math.min(widthOf(doc) - 1, Math.max(0, at.col + dc)) };
      board.setCursor({ ...keyCursor, mode: tool });
      return;
    }
    if (event.key === 'Enter' && document.activeElement === canvas && keyCursor && !stroke) {
      if (tool === 'select') selectAt(keyCursor);
      else { paint([keyCursor], tool === 'erase'); commit(); }
      return;
    }
    if (event.key === 'Delete' && !stroke) {
      if (selected) removeSelected();
      else if (keyCursor && document.activeElement === canvas) { paint([keyCursor], true); commit(); }
      return;
    }
    if (event.key === 'Escape') { if (!cancelStroke()) { selected = null; refresh(); refreshPanels(); } return; }
    if (event.repeat || stroke) return;
    const number = Number(event.key);
    if (number >= 1 && number <= doc.json.layers.length) return setLayer(number - 1);
    const shortcuts = {
      s: () => setTool('set'), x: () => setTool('erase'), a: () => setTool('select'), r: turnBlock, p: startProbe, f: board.fit,
      v: () => setView(board.mode === 'plan' ? 'schraeg' : 'plan'),
      q: () => board.mode === 'schraeg' && board.turn(-1), e: () => board.mode === 'schraeg' && board.turn(1),
    };
    shortcuts[event.key.toLowerCase()]?.();
  });
  addEventListener('keyup', (event) => { if (event.key === ' ') spaceHeld = false; });
  addEventListener('blur', () => { spaceHeld = false; });

  // ---------- Start ----------
  const draft = editorDraft.load();
  if (draft && inspectLevel(draft.json).level) {
    doc = { json: draft.json, added: Array.isArray(draft.added) ? draft.added : [] };
    const own = typeof draft.own === 'string' ? draft.own : null;
    file = newFile(draft.fileName ?? null, null, own && !ownRooms.get(own) ? null : draft.saved ?? null, own); // im Spiel gelöscht: gilt als ungespeichert
  }
  chooseBrush(PALETTE[1].items[0].spec, PALETTE[1].items[0]);
  show();
  board.resize();
  board.fit();
  fitted = true;
  $('#loading').hidden = true;
  // Aus dem Startmenü: ?eigen=<Kennung> öffnet diesen Raum, ?neu beginnt einen. Danach verschwindet beides aus der Adresse, sonst käme es beim Neuladen wieder.
  const query = new URLSearchParams(location.search);
  if (query.has('eigen') || query.has('neu')) {
    const unsaved = formatLevel(doc.json) !== file.saved;
    const own = ownRooms.get(query.get('eigen'));
    if (query.has('neu')) {
      if (unsaved) toast('Dein angefangener Raum ist noch da. „Neu“ beginnt einen frischen.');
      else $('#new').click();
    } else if (!own) toast('Diesen Raum gibt es nicht mehr.');
    else if (file.own === own.id && unsaved) toast('Deine letzten Änderungen waren noch nicht gespeichert, hier sind sie wieder.');
    else loadJson({ json: own.json, name: own.json.name, own: own.id });
    query.delete('eigen');
    query.delete('neu');
    history.replaceState(null, '', `${location.pathname}${query.size ? `?${query}` : ''}`);
  }
  if (query.has('test')) window.editor = { get doc() { return doc; }, get level() { return level; }, get problems() { return problems; } };
}

if (location.protocol !== 'file:') {
  main().catch((error) => {
    $('#loading').hidden = true;
    $('#error').hidden = false;
    $('#error pre').textContent = error.message ?? String(error);
    console.error(error);
  });
}
