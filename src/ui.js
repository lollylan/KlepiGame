// Oberfläche: Zettel, Uhr, Meldungen und Einstellfeld. Alle Texte kommen aus content/.
import { cableKind } from './cable-kinds.js';
import { crateKind } from './crate-kinds.js';
import { formKind } from './form-kinds.js';
import { staffKind } from './roster.js';
import { leadKinds, recordKinds, vaccineKinds } from './room-kinds.js';
import { SHAPES, signColor, tubeKind } from './tube-kinds.js';

const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const svg = (markup) => document.createRange().createContextualFragment(markup);
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
export const formatTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;
const formatNumber = (value) => value.toLocaleString('de-DE', { maximumFractionDigits: 2 });

const SLIDERS = {
  tempo: [2, 9, 0.1], sprunghoehe: [0.6, 3, 0.05], schwerkraft: [10, 50, 0.5], kameraabstand: [3.5, 13, 0.25],
};
const FINE_SLIDERS = {
  kamerawinkel: [15, 65, 1], griffigkeit: [8, 90, 1], kulanzzeit: [0, 0.3, 0.01], vormerkzeit: [0, 0.3, 0.01],
};

/** Röhrchenkappe oder Kabelstecker als kleines Bild: Farbe, Zeichen und Zustand. */
const PICTURES = {
  instrument: ['#dce6e6', '<path d="m9 6 8 12M19 6l-8 12" stroke="#3f5a76" stroke-width="2" stroke-linecap="round"/><circle cx="9.500" cy="20" r="2.300" fill="none" stroke="#3f5a76" stroke-width="1.800"/><circle cx="18.500" cy="20" r="2.300" fill="none" stroke="#3f5a76" stroke-width="1.800"/>'],
  claim: ['#f6c9c9', '<path d="M8.500 6h11v16h-11z" fill="#fffdf4" stroke="#16324f" stroke-width="1.600" stroke-linejoin="round"/><path d="M14 9.500v5.500M14 18.300v.2" stroke="#b5202e" stroke-width="2.400" stroke-linecap="round"/>'],
  send: ['#ffe9a3', '<path d="M7 9.500h14v9.500H7z" fill="#fffdf4" stroke="#16324f" stroke-width="1.600" stroke-linejoin="round"/><path d="m7.500 10 6.500 5 6.500-5" fill="none" stroke="#16324f" stroke-width="1.600" stroke-linejoin="round"/>'],
  letter: ['#cdebc9', '<path d="M8.5 6h11v16h-11z" fill="#fffdf4" stroke="#16324f" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 14h6M11 16.500h6M11 19h4" stroke="#16324f" stroke-width="1.3"/><path d="M14 8v4M12 10h4" stroke="#d8433b" stroke-width="1.7"/>'],
  magazine: ['#e2574c', '<path d="M9 7h10v14H9z" fill="#fffdf4"/><path d="M11 10h6M11 13h6M11 16h4" stroke="#16324f" stroke-width="1.4"/>'],
  powerCell: ['#cdebc9', '<path d="M10.5 8.5h7v13h-7zM12.5 6.5h3v2h-3z" fill="#3f9a58"/><path d="m14.8 10.5-3 5h2.2l-.8 4 3-5H14z" fill="#ffc531"/>'],
  plunger: ['#f0c39a', '<path d="M14 4.5v11" stroke="#7a4d28" stroke-width="2.4" stroke-linecap="round"/><path d="M8.5 21.5c0-4.5 2-7 5.5-7s5.5 2.5 5.5 7z" fill="#b5301f"/>'],
};
/** Gesicht vom Namensschild als kleines Bild. mood: calm, happy oder angry. */
const MOUTHS = { calm: 'M10.5 18h7', happy: 'M9.500 16.500c1.500 3.500 7.500 3.500 9 0', angry: 'M10 19.500c1.500-3 6.500-3 8 0M8.500 9.500l3.500 1.600M19.500 9.500 16 11.100' };
const face = (color, mood) => {
  const ink = signColor(color);
  return `<circle class="cap" cx="14" cy="14" r="12" fill="${color}"/><circle cx="10.5" cy="12.8" r="1.6" fill="${ink}"/><circle cx="17.5" cy="12.8" r="1.6" fill="${ink}"/><path d="${MOUTHS[mood]}" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`;
};
function capIcon({ kind, state, family }) {
  const tick = state === 'sorted' ? '<circle class="tick-back" cx="23" cy="23" r="6.5"/><path class="tick" d="m20 23 2.2 2.3 4-4.6" style="stroke-width:2.2"/>' : '';
  if (family === 'shift') return el('i', { className: state }, svg(`<svg viewBox="0 0 28 28" aria-hidden="true">${face(state === 'lying' ? '#fffdf4' : staffKind(kind).farbe, state === 'sorted' ? 'happy' : 'calm')}${tick}</svg>`));
  if (PICTURES[family]) {
    const [color, picture] = PICTURES[family];
    return el('i', { className: state === 'lying' ? 'open' : state }, svg(`<svg viewBox="0 0 28 28" aria-hidden="true"><circle class="cap" cx="14" cy="14" r="12.5" fill="${color}"/>${picture}${tick}</svg>`));
  }
  if (family === 'electrode') {
    // V1 bis V6 mit Namen, die Extremitäten nur in ihrer Farbe
    const { farbe, kurz } = leadKinds.get(kind);
    const label = kurz ? `<text x="14" y="18.500" text-anchor="middle" font-size="12.500" font-weight="800" fill="${state === 'lying' ? '#16324f' : signColor(farbe)}">${kurz}</text>` : `<circle cx="14" cy="14" r="5" fill="${state === 'lying' ? farbe : signColor(farbe)}"/>`;
    return el('i', { className: state }, svg(`<svg viewBox="0 0 28 28" aria-hidden="true"><circle class="cap" cx="14" cy="14" r="12" fill="${farbe}"/>${label}${tick}</svg>`));
  }
  if (family === 'record') {
    const { farbe } = recordKinds.get(kind);
    return el('i', { className: state === 'lying' ? 'open' : state }, svg(`<svg viewBox="0 0 28 28" aria-hidden="true"><circle class="cap" cx="14" cy="14" r="12.5" fill="#efe6d2"/><path d="M6.500 8.500h5.500l1.500 2h8v10h-15z" fill="${farbe}" stroke="#16324f" stroke-width="1.500" stroke-linejoin="round"/>${tick}</svg>`));
  }
  const { farbe, zeichen } = ({ cable: cableKind, form: formKind, crate: crateKind, vaccine: vaccineKinds.get }[family] ?? tubeKind)(kind);
  const n = SHAPES[zeichen];
  const start = zeichen === 'quadrat' ? Math.PI / 4 : -Math.PI / 2;
  const points = Array.from({ length: n }, (_, i) => [14 + Math.cos(start + (i / n) * Math.PI * 2) * 6.5, 14 + Math.sin(start + (i / n) * Math.PI * 2) * 6.5].map((v) => v.toFixed(1)).join()).join(' ');
  const symbol = `<polygon points="${points}" fill="${state === 'lying' ? farbe : signColor(farbe)}"/>`;
  return el('i', { className: state }, svg(`<svg viewBox="0 0 28 28" aria-hidden="true"><circle class="cap" cx="14" cy="14" r="12" fill="${farbe}"/>${symbol}${tick}</svg>`));
}

/** Tastenkappen zum Text einer Übung. Pfeile stehen als hoch, links, runter, rechts in der Textdatei. */
const TURNS = { hoch: 0, links: 270, runter: 180, rechts: 90 };
const arrow = (turn) => svg(`<svg viewBox="0 0 12 12" aria-hidden="true"><path transform="rotate(${turn} 6 6)" d="M6 10V2M2.5 5.5 6 2l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
const keycap = (name) => (name in TURNS ? el('kbd', { ariaLabel: `Pfeil ${name}` }, arrow(TURNS[name])) : el('kbd', { textContent: name }));

export function showError(error) {
  $('#loading').hidden = true;
  $('#error').hidden = false;
  $('#error pre').textContent = error.message ?? String(error);
}

export function createUi(texts, learning, tuning) {
  let toastTimer = 0;
  let lastTime = '';

  // Startzettel
  $('#start h1').textContent = texts.start.titel;
  document.querySelectorAll('[data-text]').forEach((n) => { n.textContent = texts.start[n.dataset.text]; });
  for (const box of document.querySelectorAll('.arrows')) {
    for (const turn of [0, 270, 180, 90]) box.append(el('kbd', {}, arrow(turn)));
  }
  $('#duo-note').textContent = texts.zuZweit.zettel;
  $('#controls summary').textContent = texts.start.steuerung;
  $('#skip').textContent = texts.start.ueberspringen;
  $('#check-title').textContent = texts.systemcheck.titel;
  $('#letter').replaceChildren(...texts.start.geschichte.map((t) => el('p', { textContent: t })));
  for (const n of document.querySelectorAll('.list-title')) n.textContent = texts.start.liste;
  $('#clear').textContent = texts.start.loeschen;
  $('#parts-label').textContent = texts.anzeige.teile;
  $('#tuning-toggle span').textContent = texts.anzeige.regler;
  $('#temp-label').textContent = texts.anzeige.temperatur;
  $('#boss-label').textContent = texts.anzeige.gegner;
  $('#roster-title').textContent = texts.anzeige.wunschzettel;
  $('#again').textContent = texts.abschluss.nochmal;

  buildTuning();

  function buildTuning() {
    const t = texts.regler;
    const panel = $('#tuning');
    const refresh = [];
    const reach = el('p', { className: 'reach' });
    const row = ([key, [min, max, step]]) => {
      const [name, unit] = t[key];
      const input = el('input', { type: 'range', id: `r-${key}`, min, max, step });
      const output = el('output', { htmlFor: input.id });
      const show = () => {
        input.value = tuning.values[key];
        output.textContent = `${formatNumber(tuning.values[key])} ${unit}`;
      };
      input.addEventListener('input', () => { tuning.set(key, Number(input.value)); update(); });
      // Nach dem Ziehen gehören die Pfeiltasten wieder dem Roboter
      input.addEventListener('pointerup', () => input.blur());
      refresh.push(show);
      return el('div', { className: 'row' }, el('label', { htmlFor: input.id, textContent: name }), output, input);
    };
    function update() {
      refresh.forEach((fn) => fn());
      const { schwerkraft: g, sprunghoehe: h, tempo } = tuning.values;
      const air = Math.sqrt((2 * h) / g) * (1 + 1 / Math.sqrt(1.35)); // 1.35 = Fallbeschleunigung aus player.js
      reach.textContent = fill(t.sprungweite, { weite: (air * tempo).toLocaleString('de-DE', { maximumFractionDigits: 1 }) });
    }
    const exportText = () => `${JSON.stringify(tuning.values, null, 2)}\n`;
    const copy = el('button', { type: 'button', className: 'main', textContent: t.kopieren });
    copy.addEventListener('click', async () => {
      let done = t.kopiert;
      try { await navigator.clipboard.writeText(exportText()); } catch { done = t.kopierenFehler; }
      copy.textContent = done;
      setTimeout(() => { copy.textContent = t.kopieren; }, 1800);
    });
    const save = el('button', { type: 'button', textContent: t.speichern });
    save.addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' }));
      el('a', { href: url, download: 'spielgefuehl.json' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const reset = el('button', { type: 'button', className: 'reset', textContent: t.zuruecksetzen });
    reset.addEventListener('click', () => { tuning.reset(); update(); });
    const close = el('button', { type: 'button', className: 'close', ariaLabel: t.schliessen }, svg('<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg>'));
    close.addEventListener('click', () => ui.toggleTuning(false));
    panel.append(
      el('h2', { id: 'tuning-title', textContent: t.titel }), close,
      el('p', { className: 'hint', textContent: t.hinweis }),
      ...Object.entries(SLIDERS).map(row), reach,
      el('details', {}, el('summary', { textContent: t.fein }), ...Object.entries(FINE_SLIDERS).map(row)),
      el('div', { className: 'buttons' }, copy, save, reset),
    );
    // Angeklickte Knöpfe sollen nicht auf die Leertaste reagieren, während man springt
    panel.addEventListener('click', (event) => { if (event.detail > 0) event.target.closest('button, summary')?.blur(); });
    update();
  }

  /** Zeilen der Aufgabenliste: Kästchen, Aufgabe, Raum. fresh ist der Eintrag, der gerade abgehakt wurde. */
  function taskRows(tasks, current, choose, fresh = null) {
    const points = (value) => fill(texts.abschluss.punkteKurz, { punkte: value.toLocaleString('de-DE') });
    return tasks.map(({ id, name, aufgabe, done, locked, last, punkte }) => {
      const button = el('button', { type: 'button', className: done ? 'done' : '', disabled: !!locked },
        svg('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="17" height="17" rx="3"/><path pathLength="1" d="m6 11.5 5 5.5L22 3"/></svg>'),
        el('span', { className: 'task', textContent: aufgabe ?? name }), el('span', { className: 'place', textContent: last ? texts.start.finale : name }));
      // Neben jedem geschafften Raum steht, was er gebracht hat: So sieht man schon unterwegs, wo man steht
      if (Number.isFinite(punkte)) button.append(el('span', { className: 'points', textContent: points(punkte) }));
      if (last) button.title = texts.start.finaleZu;
      if (done) button.append(el('span', { className: 'sr-only', textContent: ', erledigt' }));
      if (id === current) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => choose(id));
      return el('li', { className: id === fresh ? 'fresh' : '' }, button);
    });
  }

  const ui = {
    onPlay: (fn) => $('#play').addEventListener('click', fn),
    onNext: (fn) => $('#next').addEventListener('click', fn),
    onAgain: (fn) => $('#again').addEventListener('click', fn),
    onClear: (fn) => $('#clear').addEventListener('click', () => { fn(); $('#play').focus(); }),
    onSkip: (fn) => $('#skip').addEventListener('click', () => { fn(); $('#play').focus(); }),
    onToggle: (fn) => $('#tuning-toggle').addEventListener('click', (e) => { e.currentTarget.blur(); fn(); }),

    /** Nach dem Raumwechsel: Zettel und Texte des Raums. */
    setRoom(text) {
      $('#hint').textContent = text.hinweis ?? '';
      $('#play').textContent = text.knopf ?? texts.start.knopf;
      $('#scene').setAttribute('aria-label', `Spielfeld: ${text.name}`);
    },
    /** tasks: [{ id, name, aufgabe, done }], choose(id) wählt einen Raum. */
    setTaskList(tasks, current, choose, skippable) {
      $('#skip').hidden = !skippable;
      const list = $('#task-list');
      const focused = [...list.children].findIndex((li) => li.contains(document.activeElement));
      list.replaceChildren(...taskRows(tasks, current, choose));
      if (focused >= 0) list.children[focused]?.firstChild.focus({ preventScroll: true });
      $('#clear').hidden = !tasks.some((t) => t.done);
      const total = tasks.reduce((sum, t) => sum + (t.punkte ?? 0), 0);
      $('#run-total').hidden = !total;
      $('#run-total').textContent = fill(texts.abschluss.zwischenstand, { gesamt: total.toLocaleString('de-DE'), fertig: tasks.filter((t) => Number.isFinite(t.punkte)).length, alle: tasks.filter((t) => t.punkte !== undefined).length });
    },
    /** Zu zweit: Der Startzettel nennt die Tasten beider Klepis. */
    setDuo: (on) => document.body.classList.toggle('duo', on),
    showStart() {
      $('#loading').hidden = true;
      $('#start').hidden = false;
      $('#play').focus({ preventScroll: true });
    },
    showGame() {
      $('#start').hidden = $('#end').hidden = true;
      $('#hud').hidden = $('#pause-toggle').hidden = $('#tuning-toggle').hidden = false;
      document.activeElement?.blur();
    },
    /** Erzählszene: nur das Bild, Sprechblasen und der Hinweis zum Überspringen. */
    showStory() {
      ui.showGame();
      $('#hud').hidden = $('#pause-toggle').hidden = $('#tuning-toggle').hidden = true;
      ui.hideToast();
    },
    /** Im Trainingsprogramm sehen die Anzeigen anders aus, und eine Uhr gibt es dort nicht. */
    setDigital: (on) => document.body.classList.toggle('digital', on),
    /** Schwarzes Bild mit Klepis Augen und einer Zeile Text, null öffnet den Blick wieder. */
    boot(line) {
      const box = $('#boot');
      box.classList.toggle('on', !!line);
      if (line) $('#boot-text').textContent = line;
    },
    /** Liste der Übungen beim Systemcheck, null blendet sie aus. Sonst steht dort der Stand der Aufgabenliste. */
    setCheck(tutorial) {
      $('#check').hidden = !tutorial;
      $('#tasks-done').hidden = !!tutorial;
      if (!tutorial) {
        $('#coach').hidden = $('#speech').hidden = true;
        return;
      }
      $('#check-list').replaceChildren(...tutorial.steps.map((step) => {
        const row = el('li', { className: step.done ? 'done' : '' }, svg('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="17" height="17" rx="3"/><path pathLength="1" d="m6 11.5 5 5.5L22 3"/></svg>'), texts.systemcheck.schritte[step.id].name);
        if (step === tutorial.current) row.setAttribute('aria-current', 'step');
        return row;
      }));
    },
    /** Hinweis unten: { tasten, gamepad, text }, pad zeigt die Gamepad-Taste statt der Tastatur. good: Lob statt Aufgabe. */
    coach({ tasten = [], gamepad = '', text }, pad = false, good = false) {
      $('#coach').hidden = false;
      $('#coach').classList.toggle('good', good);
      $('#coach-keys').replaceChildren(...(pad ? (gamepad ? [keycap(gamepad)] : []) : tasten.map(keycap)));
      $('#coach-text').textContent = text;
    },
    /** Karte zum Lesen, etwa der Arztbrief: { von, text, tipp, offen }, null klappt sie zu. more: zu zweit die Karte des anderen Klepis darunter. */
    letter(brief, more = null) {
      $('#brief').hidden = !brief;
      $('#brief-more').hidden = !more;
      if (more) {
        $('#brief-more h2').textContent = more.von;
        $('#brief-more .text').textContent = more.text;
        $('#brief-more .tip').hidden = !more.tipp;
        $('#brief-more .tip').textContent = more.tipp;
        $('#brief-more .open').textContent = more.offen;
      }
      if (!brief) return;
      $('#brief-from').textContent = brief.von;
      $('#brief-text').textContent = brief.text;
      $('#brief-tip').hidden = !brief.tipp;
      $('#brief-tip').textContent = brief.tipp;
      $('#brief-open').textContent = brief.offen;
    },
    /** Wunschzettel zum Dienstplan: [{ name, farbe, wunsch, seen, carried, tag, mood }], null blendet ihn aus. */
    roster(people) {
      $('#roster').hidden = !people;
      if (!people) return;
      const found = people.filter((p) => p.seen);
      $('#roster-list').replaceChildren(...found.map((p) => el('li', { className: `${p.mood}${p.carried ? ' held' : ''}` },
        svg(`<svg viewBox="0 0 28 28" aria-hidden="true">${face(p.farbe, p.mood)}</svg>`),
        el('h3', {}, p.name, p.tag ? el('span', { textContent: p.tag }) : ''), el('p', { textContent: p.wunsch ?? '' }))));
      const open = people.length - found.length;
      $('#roster-open').hidden = !open;
      $('#roster-open').textContent = fill(open === 1 ? texts.anzeige.einSchildFehlt : texts.anzeige.schilderFehlen, { zahl: open });
    },
    /** Sprechblase an einer Bildschirmstelle, ohne Text verschwindet sie. */
    speech(text, x = 0, y = 0) {
      $('#speech').hidden = !text;
      if (!text) return;
      if ($('#speech').textContent !== text) $('#speech').textContent = text;
      const half = $('#speech').offsetWidth / 2 + 12;
      const left = Math.min(innerWidth - half, Math.max(half, x));
      $('#speech').style.transform = `translate(${left}px, ${Math.max(80, y)}px) translate(-50%, -100%)`;
      $('#speech').style.setProperty('--tip', `${Math.min(half - 30, Math.max(30 - half, x - left))}px`);
    },
    /** done: je Aufgabe true oder false. */
    setParts(done) {
      $('#parts').replaceChildren(...done.map((d) => el('i', { className: d ? 'found' : '' })));
      $('#parts').setAttribute('aria-label', `${done.filter(Boolean).length} von ${done.length} Aufgaben erledigt`);
      $('#parts').setAttribute('role', 'img');
    },
    /** Was im Raum zu tun ist: [{ kind, state, family }], leer blendet die Anzeige aus. Zeitschriften und Formulare werden gezählt statt einzeln gezeigt. */
    setTubes(tubes) {
      $('#tubes').hidden = !tubes.length;
      const families = new Set(tubes.map((t) => t.family));
      $('#tubes-label').textContent = [families.has('tube') && texts.anzeige.roehrchen, families.has('cable') && texts.anzeige.kabel, families.has('plunger') && texts.anzeige.poempel, families.has('form') && texts.anzeige.formulare, families.has('letter') && texts.anzeige.briefe, families.has('shift') && texts.anzeige.dienstplan, families.has('crate') && texts.anzeige.kartons, families.has('electrode') && texts.anzeige.elektroden, families.has('vaccine') && texts.anzeige.impfstoffe, families.has('record') && texts.anzeige.akten, families.has('instrument') && texts.anzeige.instrumente, families.has('claim') && texts.anzeige.fehler, families.has('powerCell') && texts.anzeige.akku, families.has('magazine') && texts.anzeige.zeitschriften].filter(Boolean).join(', ');
      const magazines = tubes.filter((t) => t.family === 'magazine');
      const got = magazines.filter((t) => t.state !== 'lying').length;
      const shelved = magazines.every((t) => t.state === 'sorted');
      $('#tubes-row').replaceChildren(...tubes.filter((t) => t.family !== 'magazine' && t.family !== 'form').sort((a, b) => (a.family === 'shift' && b.family === 'shift' ? a.kind.localeCompare(b.kind) : 0)).map(capIcon));
      // Formulare: je Sorte ein Zeichen und wie viele schon im Ordner sind
      const forms = tubes.filter((t) => t.family === 'form');
      for (const kind of [...new Set(forms.map((t) => t.kind))].sort()) {
        const same = forms.filter((t) => t.kind === kind);
        const filed = same.filter((t) => t.state === 'sorted').length;
        const state = filed === same.length ? 'sorted' : same.some((t) => t.state === 'carried') ? 'carried' : 'lying';
        $('#tubes-row').append(el('span', { className: 'count', title: formKind(kind).name }, capIcon({ family: 'form', kind, state }), el('b', { textContent: `${filed}/${same.length}` })));
      }
      if (magazines.length) $('#tubes-row').append(capIcon({ family: 'magazine', state: shelved ? 'sorted' : got ? 'carried' : 'lying' }), el('b', { textContent: `${got} von ${magazines.length}` }));
      $('#tubes-row').setAttribute('role', 'img');
      $('#tubes-row').setAttribute('aria-label', `${tubes.filter((t) => t.state === 'sorted').length} von ${tubes.length} erledigt`);
    },
    showEnd({ roomId, room, next, minutes, seconds, virusHits, tasks, choose, score }) {
      const t = texts.abschluss;
      const hits = room.treffer === null ? null : room.treffer ?? t.viren; // null: In diesem Raum kann nichts passieren
      ui.setCheck(null);
      ui.letter(null);
      ui.roster(null);
      $('#end-virus').hidden = room.treffer === null;
      ui.hideToast();
      $('#hud').hidden = true;
      $('#end-list').hidden = !tasks.length; // eigene Räume stehen auf keiner Liste
      $('#end-list').replaceChildren(...taskRows(tasks, null, choose, roomId));
      $('#end-title').textContent = room.titel;
      $('#end-text').textContent = fill(room.text, { uhr: formatTime(minutes), raum: room.name, zeit: `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` });
      if (hits) $('#end-virus').textContent = fill(virusHits === 0 ? hits.null : virusHits === 1 ? hits.einer : hits.viele, { zahl: virusHits });
      // Punkte: was der Raum gebracht hat, wie gerechnet wurde und die Summe der Stufe
      $('#end-score').hidden = !score;
      if (score) {
        const points = (value) => value.toLocaleString('de-DE');
        $('#end-score b').textContent = fill(t.punkte, { punkte: points(score.punkte) });
        $('#end-score span').textContent = fill(t.rechnung, { zeit: points(score.zeit), patzer: points(score.patzer), faktor: formatNumber(score.faktor) });
        $('#end-score small').textContent = `${score.rekord ? t.rekord : fill(t.bisher, { beste: points(score.beste) })} ${fill(t.gesamt, { gesamt: points(score.gesamt) })}`;
      }
      $('#next').hidden = !next;
      $('#next').textContent = next ? fill(t.weiter, { aufgabe: next.aufgabe, raum: next.name }) : '';
      $('#end-next').hidden = !!next || !tasks.length;
      $('#end-next').textContent = t.ende;
      const lesson = learning[roomId];
      $('#learn').hidden = !lesson?.text;
      $('#learn').classList.toggle('draft', !!lesson?.text?.startsWith('[PLATZHALTER'));
      $('#learn h3').textContent = lesson?.thema ?? '';
      $('#learn p').textContent = lesson?.text ?? '';
      $('#end').hidden = false;
      (next ? $('#next') : $('#again')).focus({ preventScroll: true });
    },
    setTime(minutes) {
      const text = formatTime(minutes);
      if (text === lastTime) return;
      lastTime = text;
      $('#time').textContent = text;
      $('#hour').style.transform = `rotate(${minutes / 2}deg)`;
      $('#minute').style.transform = `rotate(${Math.floor(minutes) * 6}deg)`;
    },
    /** Balken oben: timers sind [{ left, total, label, ending, danger }], der erste laufende gilt. */
    setTimer(timers, warnTime) {
      const { left, total, label: running, ending, danger } = timers.find((t) => t.left > 0) ?? { left: 0 };
      $('#airing').hidden = left <= 0;
      if (left <= 0) return;
      const warn = !!danger && left < warnTime;
      const label = texts.anzeige[left < warnTime ? ending : running];
      if ($('#airing-label').textContent !== label) $('#airing-label').textContent = label;
      $('#airing').classList.toggle('warn', warn);
      $('#airing-bar').style.transform = `scaleX(${left / total})`;
    },
    /** Thermometer für den getragenen Impfstoff, die Skala reicht von 0 bis 10 Grad. null blendet es aus. */
    setTemperature(value, { min, max }, heated) {
      $('#temp').hidden = value === null;
      if (value === null) return;
      const box = $('#temp');
      box.classList.toggle('warn', value > max - 1 || value < min + 0.4);
      box.classList.toggle('heated', heated);
      box.style.setProperty('--at', `${Math.min(100, value * 10)}%`);
      box.style.setProperty('--from', `${min * 10}%`);
      box.style.setProperty('--to', `${100 - max * 10}%`);
      const text = `${value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;
      if ($('#temp-value').textContent !== text) $('#temp-value').textContent = text;
    },
    /** Lebensbalken des Endgegners: { left, total }, null blendet ihn aus. */
    setBoss(boss) {
      $('#boss').hidden = !boss;
      if (!boss) return;
      if ($('#boss-row').childElementCount !== boss.total) $('#boss-row').replaceChildren(...Array.from({ length: boss.total }, () => el('i')));
      [...$('#boss-row').children].forEach((n, i) => n.classList.toggle('gone', i >= boss.left));
      $('#boss-row').setAttribute('aria-label', `noch ${boss.left} von ${boss.total} Fehlern`);
    },
    toast(text, seconds = 4, values = {}) {
      $('#toast').textContent = fill(text, values);
      $('#toast').classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(ui.hideToast, seconds * 1000);
    },
    hideToast: () => $('#toast').classList.remove('show'),
    toggleTuning(force) {
      const show = force ?? $('#tuning').hidden;
      $('#tuning').hidden = !show;
      $('#tuning-toggle').setAttribute('aria-expanded', String(show));
    },
  };
  return ui;
}
