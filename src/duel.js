// Duell: zwei Klepis treten im selben Raum gegeneinander an, jeder in seiner Bildhälfte.
// Jede Hälfte ist das ganze Spiel noch einmal, in einem eigenen Rahmen (index.html?duell=0 und ?duell=1). So hat jeder
// seine eigene Welt, seine eigene Kamera und seine eigenen Anzeigen. Dieses Modul lädt die Rahmen, reicht die Tasten
// weiter, zählt herunter, stoppt die Zeit und führt die Wertung über alle Runden.
import { roomScore } from './highscore.js';
import { DUO_KEYS } from './input.js';

const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
const number = (value) => value.toLocaleString('de-DE');
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const LIMIT = 60;   // Sekunden, die der Zweite noch hat, sobald der Erste abgehakt hat
const BONUS = 1000; // Punkte für den Schnelleren, mal Faktor der Stufe
const COUNT = 0.8;  // Sekunden je Zahl beim Herunterzählen

/** rooms(): [{ id, file, name, aufgabe }], level(): gewählte Stufe { id, name, punkte }, rules: Punkteregeln, on: { begin(roomId), leave() } */
export function createDuel({ texts, audio, rules, rooms, level, on }) {
  const t = texts.duell;
  const names = texts.zuZweit.namen;
  const halves = [...document.querySelectorAll('#duel-stage .half')];
  halves.forEach((half, i) => { half.querySelector('.tag span').textContent = names[i]; });
  $('#duel-list-title').textContent = t.liste;

  let phase = 'off';   // off, lobby, loading, count, racing, over, result, final
  let paused = false;
  let room = null;     // der Raum dieser Runde
  let round = 0;       // gleiche Briefe und Wünsche für beide
  let frames = [];
  let starters = [];
  let results = [null, null]; // je Klepi { seconds, virusHits }, null: nicht geschafft
  let left = 0;        // Restzeit des Zweiten
  let ticker = 0;
  let timers = [];
  let session = { best: {}, wins: [0, 0], rounds: 0 };
  let last = null;     // Wertung der letzten Runde

  const later = (fn, seconds) => timers.push(setTimeout(fn, seconds * 1000));
  const banner = (i, text) => {
    const node = halves[i].querySelector('.banner');
    node.hidden = !text;
    node.textContent = text ?? '';
  };
  const totals = () => [0, 1].map((i) => Object.values(session.best).reduce((sum, pair) => sum + pair[i], 0));

  function clear() {
    for (const id of timers) clearTimeout(id);
    timers = [];
    clearInterval(ticker);
    ticker = 0;
    for (const frame of frames) frame.remove();
    frames = [];
    starters = [];
    $('#duel-count').hidden = true;
    banner(0, null);
    banner(1, null);
  }

  // ---------- Tasten ----------
  // Die Tastatur gehört dem Fenster, nicht den Rahmen. Jede Hälfte hört nur auf ihre eigenen Tasten.
  function forward(event) {
    if (!frames.length || !DUO_KEYS.has(event.code)) return;
    if (event.type === 'keydown' && (phase !== 'racing' || paused || event.ctrlKey || event.metaKey || event.altKey)) return;
    if (phase === 'racing' && !paused) event.preventDefault();
    for (const frame of frames) {
      const view = frame.contentWindow;
      view?.dispatchEvent(new view.KeyboardEvent(event.type, { code: event.code, key: event.key, repeat: event.repeat }));
    }
  }
  addEventListener('keydown', forward, true);
  addEventListener('keyup', forward, true);
  const letGo = () => { for (const frame of frames) frame.contentWindow?.dispatchEvent(new Event('blur')); };
  addEventListener('blur', letGo);

  // ---------- Eine Runde ----------
  function race(target) {
    clear();
    room = target;
    round = Math.floor(Math.random() * 60);
    results = [null, null];
    paused = false;
    phase = 'loading';
    $('#duel').hidden = true;
    $('#duel-stage').hidden = false;
    document.activeElement?.blur();
    on.begin(room.id);
    frames = halves.map((half, i) => {
      banner(i, t.wartet);
      const frame = el('iframe', { src: `./index.html?duell=${i}&stufe=${encodeURIComponent(level().id)}${/[?&]test\b/.test(location.search) ? '&test' : ''}`, title: names[i], tabIndex: -1 });
      half.prepend(frame);
      return frame;
    });
  }
  function countDown() {
    phase = 'count';
    banner(0, null);
    banner(1, null);
    const box = $('#duel-count');
    box.hidden = false;
    ['3', '2', '1'].forEach((text, i) => later(() => { box.textContent = text; audio.play('menue'); }, i * COUNT));
    later(() => {
      box.textContent = t.los;
      phase = 'racing';
      for (const start of starters) start();
    }, 3 * COUNT);
    later(() => { box.hidden = true; }, 3 * COUNT + 0.9);
  }
  function finished(i, result) {
    if (phase !== 'racing' || results[i]) return;
    results[i] = result;
    banner(i, fill(t.fertig, { zeit: clock(result.seconds) }));
    const other = 1 - i;
    if (results[other]) return over();
    // Der Zweite hat jetzt noch eine Frist, sonst wartet der Erste ewig
    left = LIMIT;
    banner(other, fill(t.noch, { sekunden: left }));
    ticker = setInterval(() => {
      if (paused) return;
      left--;
      banner(other, left > 0 ? fill(t.noch, { sekunden: left }) : t.zuSpaet);
      if (left <= 0) over();
    }, 1000);
  }
  function over() {
    if (phase !== 'racing') return;
    phase = 'over';
    clearInterval(ticker);
    letGo();
    const factor = level().punkte ?? 1;
    const scores = results.map((r) => r && roomScore(rules, factor, r.seconds, r.virusHits));
    const [a, b] = results;
    const winner = a && b ? (a.seconds < b.seconds ? 0 : b.seconds < a.seconds ? 1 : -1) : a ? 0 : b ? 1 : -1;
    const bonus = Math.round(BONUS * factor);
    const points = scores.map((s, i) => (s ? s.punkte + (winner === i ? bonus : 0) : 0));
    const before = session.best[room.id] ?? [0, 0];
    session.best[room.id] = [0, 1].map((i) => Math.max(before[i], points[i]));
    session.rounds++;
    if (winner >= 0) session.wins[winner]++;
    last = { winner, bonus, points, results: [...results] };
    later(() => { clear(); show('result'); }, 1.8);
  }

  // ---------- Zettel: Auswahl, Ergebnis einer Runde, Endstand ----------
  const chip = (i) => el('i', { className: `chip ${i ? 'two' : 'one'}` });
  function show(view) {
    phase = view;
    $('#duel-stage').hidden = true;
    $('#pause-toggle').hidden = true;
    const sums = totals();
    const pair = (values) => ({ a: number(values[0]), b: number(values[1]) });
    const lead = sums[0] === sums[1] ? -1 : sums[0] > sums[1] ? 0 : 1;
    if (view === 'lobby') {
      $('#duel-title').textContent = t.titel;
      $('#duel-text').textContent = fill(t.text, { stufe: level().name });
    } else if (view === 'result') {
      $('#duel-title').textContent = last.winner < 0 ? (last.results.some(Boolean) ? t.gleich : t.keiner) : fill(t.sieger, { name: names[last.winner] });
      $('#duel-text').textContent = `${room.aufgabe ?? room.name}, ${room.name}`;
    } else {
      $('#duel-title').textContent = lead < 0 ? t.endGleich : fill(t.endSieger, { name: names[lead] });
      $('#duel-text').textContent = `${fill(t.endText, { runden: session.rounds, ...pair(sums) })} ${fill(t.runden, pair(session.wins))}`;
    }
    $('#duel-result').hidden = view !== 'result';
    if (view === 'result') {
      $('#duel-result').replaceChildren(...[0, 1].map((i) => {
        const r = last.results[i];
        return el('div', { className: i === last.winner ? 'who won' : 'who' },
          el('h3', {}, chip(i), names[i]),
          el('p', { className: 'points', textContent: fill(texts.abschluss.punkte, { punkte: number(last.points[i]) }) }),
          el('p', { textContent: r ? `${t.zeit} ${clock(r.seconds)}, ${t.patzer} ${r.virusHits}` : t.offen }),
          el('p', { className: 'bonus', textContent: i === last.winner ? fill(t.bonus, { punkte: number(last.bonus) }) : '' }));
      }));
    }
    $('#duel-list-title').hidden = $('#duel-list').hidden = false;
    $('#duel-list').replaceChildren(...rooms().map((r) => {
      const best = session.best[r.id];
      const button = el('button', { type: 'button', disabled: view === 'final', className: best ? 'played' : '' },
        el('span', { className: 'task', textContent: r.aufgabe ?? r.name }), el('span', { className: 'place', textContent: r.name }));
      // Neben jedem gespielten Raum steht, was er beiden gebracht hat
      if (best) button.append(el('span', { className: 'points' }, chip(0), number(best[0]), chip(1), number(best[1])));
      if (r.id === room?.id && view !== 'lobby') button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => race(r));
      return el('li', {}, button);
    }));
    $('#duel-total').hidden = !session.rounds;
    $('#duel-total').replaceChildren(t.gesamt, ' ', chip(0), el('b', { textContent: number(sums[0]) }), ' ', chip(1), el('b', { textContent: number(sums[1]) }));
    $('#duel-again').hidden = view !== 'result';
    $('#duel-again').textContent = t.nochmal;
    $('#duel-end').textContent = view === 'final' || !session.rounds ? t.zumMenue : t.beenden;
    $('#duel').hidden = false;
    $('#duel').scrollTop = 0;
    (view === 'result' ? $('#duel-again') : view === 'final' ? $('#duel-end') : $('#duel-list button'))?.focus({ preventScroll: true });
  }

  /** „Duell beenden“: erst der Endstand, dann zurück ins Menü. */
  function back() {
    if (phase === 'lobby' || phase === 'final' || !session.rounds) return on.leave();
    return show('final');
  }
  $('#duel-again').addEventListener('click', () => race(room));
  $('#duel-end').addEventListener('click', back);

  // Hier meldet sich jede Bildhälfte an, sobald sie geladen ist
  window.klepiDuell = {
    join: (index) => ({
      seat: true, index, room, round,
      get paused() { return paused || phase === 'over'; },
      ready({ start }) {
        starters[index] = start;
        if (phase === 'loading' && starters[0] && starters[1]) countDown();
      },
      finished: (result) => finished(index, result),
    }),
  };

  return {
    /** Läuft gerade eine Runde (vom Laden bis zum Abhaken)? */
    get racing() { return ['loading', 'count', 'racing', 'over'].includes(phase); },
    get active() { return phase !== 'off'; },
    get title() { return fill(t.pause, { raum: room?.name ?? '' }); },
    /** Raumauswahl für ein neues Duell. */
    open() {
      session = { best: {}, wins: [0, 0], rounds: 0 };
      room = null;
      show('lobby');
    },
    back,
    /** Liefert false, solange noch geladen oder heruntergezählt wird. */
    pause() {
      if (phase !== 'racing' || paused) return false;
      paused = true;
      letGo();
      return true;
    },
    resume() { paused = false; },
    restart() { race(room); },
    stop() {
      clear();
      phase = 'off';
      paused = false;
      $('#duel').hidden = $('#duel-stage').hidden = true;
    },
  };
}
