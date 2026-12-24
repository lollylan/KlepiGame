// Oberfläche: Zettel, Uhr, Meldungen und Einstellfeld. Alle Texte kommen aus content/.
import { cableKind } from './cable-kinds.js';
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
function capIcon({ kind, state, family }) {
  const { farbe, zeichen } = (family === 'cable' ? cableKind : tubeKind)(kind);
  const n = SHAPES[zeichen];
  const start = n === 4 ? Math.PI / 4 : -Math.PI / 2;
  const points = Array.from({ length: n }, (_, i) => [14 + Math.cos(start + (i / n) * Math.PI * 2) * 6.5, 14 + Math.sin(start + (i / n) * Math.PI * 2) * 6.5].map((v) => v.toFixed(1)).join()).join(' ');
  const symbol = `<polygon points="${points}" fill="${state === 'lying' ? farbe : signColor(farbe)}"/>`;
  const tick = state === 'sorted' ? '<circle class="tick-back" cx="23" cy="23" r="6.5"/><path class="tick" d="m20 23 2.2 2.3 4-4.6" style="stroke-width:2.2"/>' : '';
  return el('i', { className: state }, svg(`<svg viewBox="0 0 28 28" aria-hidden="true"><circle class="cap" cx="14" cy="14" r="12" fill="${farbe}"/>${symbol}${tick}</svg>`));
}

export function showError(error) {
  $('#loading').hidden = true;
  $('#error').hidden = false;
  $('#error pre').textContent = error.message ?? String(error);
}

export function createUi(texts, learning, game, tuning) {
  let toastTimer = 0;
  let lastTime = '';

  // Startzettel
  $('#start h1').textContent = texts.start.titel;
  document.querySelectorAll('[data-text]').forEach((n) => { n.textContent = texts.start[n.dataset.text]; });
  for (const turn of [0, 270, 180, 90]) {
    $('.arrows').append(el('kbd', {}, svg(`<svg viewBox="0 0 12 12" aria-hidden="true"><path transform="rotate(${turn} 6 6)" d="M6 10V2M2.5 5.5 6 2l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`)));
  }
  $('#play').textContent = texts.start.knopf;
  $('#rooms-label').textContent = texts.start.raumwahl;
  $('#clear').textContent = texts.start.loeschen;
  $('#parts-label').textContent = texts.anzeige.teile;
  $('#tuning-toggle span').textContent = texts.anzeige.regler;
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

  // Dokument aus drei Streifen: geborgene Teile liegen auf, fehlende sind gestrichelt
  function drawDocument(count) {
    const strips = [
      'M2 2H98V44L84 40 70 47 54 41 38 48 20 42 2 47Z',
      'M2 51 20 46 38 52 54 45 70 51 84 44 98 48V88L82 93 64 87 46 94 28 88 2 93Z',
      'M2 97 28 92 46 98 64 91 82 97 98 92V138H2Z',
    ];
    const lines = '<path d="M12 14h40" stroke="#ffc531" stroke-width="7"/><path d="M12 26h70M12 34h52" stroke="#16324f" stroke-width="2.5"/>';
    $('#document').replaceChildren(svg(`<svg viewBox="0 0 100 140">${strips.map((d, i) => (i < count
      ? `<g class="${i === count - 1 ? 'new' : ''}"><path class="found" d="${d}"/>${i ? '' : lines}</g>`
      : `<path class="missing" d="${d}"/>`)).join('')}</svg>`));
  }

  const ui = {
    onPlay: (fn) => $('#play').addEventListener('click', fn),
    onNext: (fn) => $('#next').addEventListener('click', fn),
    onAgain: (fn) => $('#again').addEventListener('click', fn),
    onClear: (fn) => $('#clear').addEventListener('click', () => { fn(); $('#play').focus(); }),
    onToggle: (fn) => $('#tuning-toggle').addEventListener('click', (e) => { e.currentTarget.blur(); fn(); }),

    /** Nach dem Raumwechsel: Zettel und Texte des Raums. */
    setRoom(text) {
      $('.letter').replaceChildren(...(text.zettel ?? []).map((t) => el('p', { textContent: t })));
      $('#scene').setAttribute('aria-label', `Spielfeld: ${text.name}`);
      for (const b of $('#rooms').children) b.setAttribute('aria-pressed', String(b.textContent === text.name));
    },
    /** rooms: [{ name, choose }], leer ohne Spielstand. */
    setRoomChoice(rooms) {
      $('#rooms').replaceChildren(...rooms.map(({ name, choose }) => {
        const button = el('button', { type: 'button', textContent: name });
        button.addEventListener('click', choose);
        return button;
      }));
      $('#saved').hidden = !rooms.length;
    },
    showStart() {
      $('#loading').hidden = true;
      $('#start').hidden = false;
      $('#tuning-toggle').hidden = false;
      $('#play').focus({ preventScroll: true });
    },
    showGame(parts) {
      $('#start').hidden = $('#end').hidden = true;
      $('#hud').hidden = false;
      ui.setParts(parts);
      document.activeElement?.blur();
    },
    setParts(count) {
      $('#parts').replaceChildren(...Array.from({ length: game.teileGesamt }, (_, i) => el('i', { className: i < count ? 'found' : '' })));
      $('#parts').setAttribute('aria-label', `${count} von ${game.teileGesamt} Teilen`);
      $('#parts').setAttribute('role', 'img');
    },
    /** Röhrchen und Kabel: [{ kind, state, family }], leer blendet die Anzeige aus. */
    setTubes(tubes) {
      $('#tubes').hidden = !tubes.length;
      const families = new Set(tubes.map((t) => t.family));
      $('#tubes-label').textContent = [families.has('tube') && texts.anzeige.roehrchen, families.has('cable') && texts.anzeige.kabel].filter(Boolean).join(', ');
      $('#tubes-row').replaceChildren(...tubes.map(capIcon));
      $('#tubes-row').setAttribute('role', 'img');
      $('#tubes-row').setAttribute('aria-label', `${tubes.filter((t) => t.state === 'sorted').length} von ${tubes.length} eingesteckt`);
    },
    showEnd({ roomId, room, next, minutes, virusHits, parts }) {
      const t = texts.abschluss;
      const hits = room.treffer ?? t.viren;
      ui.hideToast();
      $('#hud').hidden = true;
      drawDocument(parts);
      $('#end-title').textContent = room.titel;
      $('#end-text').textContent = fill(room.text, { uhr: formatTime(minutes) });
      $('#end-virus').textContent = fill(virusHits === 0 ? hits.null : virusHits === 1 ? hits.einer : hits.viele, { zahl: virusHits });
      $('#next').hidden = !next;
      $('#next').textContent = next ? fill(t.weiter, { raum: next.name }) : '';
      $('#end-next').hidden = !!next;
      $('#end-next').textContent = parts >= game.teileGesamt ? t.ende : t.endeUnvollstaendig;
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
