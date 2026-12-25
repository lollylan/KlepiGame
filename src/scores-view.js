// Bestenliste wie am Spielautomaten: Röhrenbild, Klötzchenschrift und ein Kürzel aus drei Zeichen.
// Bedienung: tippen, Pfeiltasten, Gamepad (über menu.js) oder die Pfeile über und unter jedem Zeichen.
import { PLACES } from './highscore.js';

const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
const number = (value) => value.toLocaleString('de-DE');

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// Jedes Zeichen ist 5 Punkte breit und 7 hoch, Zeile für Zeile von oben
const GLYPHS = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#', B: '####./#...#/#...#/####./#...#/#...#/####.', C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.', E: '#####/#..../#..../####./#..../#..../#####', F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.###.', H: '#...#/#...#/#...#/#####/#...#/#...#/#...#', I: '.###./..#../..#../..#../..#../..#../.###.',
  J: '..###/...#./...#./...#./...#./#..#./.##..', K: '#...#/#..#./#.#../##.../#.#../#..#./#...#', L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#', N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#', O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....', Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#', R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.', T: '#####/..#../..#../..#../..#../..#../..#..', U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..', W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#', X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..', Z: '#####/....#/...#./..#../.#.../#..../#####',
  Ä: '#...#/.###./#...#/#...#/#####/#...#/#...#', Ö: '#...#/.###./#...#/#...#/#...#/#...#/.###.', Ü: '#...#/...../#...#/#...#/#...#/#...#/.###.',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.', 1: '..#../.##../..#../..#../..#../..#../.###.', 2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '####./....#/....#/.###./....#/....#/####.', 4: '...#./..##./.#.#./#..#./#####/...#./...#.', 5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '.###./#..../#..../####./#...#/#...#/.###.', 7: '#####/....#/...#./..#../..#../..#../..#..', 8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/....#/.###.',
  '.': '...../...../...../...../...../...../..#..', ',': '...../...../...../...../...../..#../.#...', '-': '...../...../...../.###./...../...../.....',
  ':': '...../...../..#../...../..#../...../.....', '!': '..#../..#../..#../..#../..#../...../..#..', '?': '.###./#...#/....#/...#./..#../...../..#..',
  '+': '...../..#../..#../#####/..#../..#../.....', '×': '...../#...#/.#.#./..#../.#.#./#...#/.....', '/': '....#/....#/...#./..#../.#.../#..../#....',
};

/** Text in Klötzchenschrift: ein Bild aus Quadraten, daneben derselbe Text für Vorleseprogramme. */
export function pixel(text, className = '') {
  const chars = [...String(text).toUpperCase().replace(/ß/g, 'SS').replace(/−/g, '-')];
  let d = '';
  chars.forEach((char, at) => {
    GLYPHS[char]?.split('/').forEach((row, y) => {
      // Nebeneinander liegende Punkte werden ein Balken, dann bleiben keine Haarlinien dazwischen
      for (const run of row.matchAll(/#+/g)) d += `M${at * 6 + run.index} ${y}h${run[0].length}v1h-${run[0].length}z`;
    });
  });
  const picture = document.createRange().createContextualFragment(`<svg viewBox="0 0 ${Math.max(1, chars.length * 6 - 1)} 7" aria-hidden="true" shape-rendering="crispEdges"><path d="${d}" fill="currentColor"/></svg>`);
  return el('span', { className: `px ${className}`.trim() }, picture, el('span', { className: 'sr-only', textContent: text }));
}

const CHEVRON = '<svg viewBox="0 0 7 4" aria-hidden="true" shape-rendering="crispEdges"><path d="M3 0h1v1h1v1h1v1h1v1h-7v-1h1v-1h1v-1h1z" fill="currentColor"/></svg>';

/** levelName(id): Name der Stufe für die Liste. touch(): Wird gerade mit dem Finger gespielt? */
export function createScoresView(texts, audio, levelName, touch) {
  const t = texts.bestenliste;
  const box = $('#scores');
  let entry = null;  // während der Eingabe: { letters, slots, ok, done }
  let close = null;  // schließt die Liste

  const open = (...children) => {
    box.replaceChildren(el('div', { className: 'screen' }, ...children));
    box.hidden = false;
    box.scrollTop = 0;
  };

  function setLetter(i, char) {
    entry.letters[i] = char;
    entry.slots[i].replaceChildren(pixel(char));
    entry.slots[i].ariaLabel = fill(t.buchstabe, { nummer: i + 1, zeichen: char });
  }
  function spin(i, step) {
    const at = LETTERS.indexOf(entry.letters[i]);
    setLetter(i, LETTERS[(at + step + LETTERS.length) % LETTERS.length]);
    audio.play('menue');
  }
  const focusAt = (i) => (entry.slots[i] ?? entry.ok).focus({ preventScroll: true });
  const focused = () => (entry ? [...entry.slots, entry.ok].indexOf(document.activeElement) : -1);

  // Zurück (Esc, B am Gamepad): bei der Eingabe ein Zeichen nach links, sonst zu
  box.addEventListener('back', () => {
    if (!entry) return close?.();
    if (focused() > 0) focusAt(focused() - 1);
  });
  addEventListener('keydown', (event) => {
    if (!entry || box.hidden || event.ctrlKey || event.altKey || event.metaKey) return;
    const at = focused();
    if (event.key === 'Backspace') {
      event.preventDefault();
      return focusAt(Math.max(0, (at < 0 ? 1 : at) - 1));
    }
    const char = event.key.length === 1 ? event.key.toUpperCase() : '';
    if (!char || !LETTERS.includes(char)) return;
    event.preventDefault();
    const slot = at < 0 ? 0 : Math.min(at, entry.slots.length - 1);
    setLetter(slot, char);
    audio.play('menue');
    focusAt(slot + 1);
  });

  return {
    /** Fragt das Kürzel ab. Liefert es, sobald OK gedrückt ist. */
    enter({ punkte, rang, name }) {
      const start = [...name.toUpperCase()].filter((c) => LETTERS.includes(c)).join('').padEnd(3, 'A').slice(0, 3);
      const ok = el('button', { type: 'button', className: 'key' }, pixel(t.ok));
      entry = { letters: [], slots: [], ok };
      const columns = [...start].map((char, i) => {
        const slot = el('button', { type: 'button', className: 'slot' });
        entry.slots.push(slot);
        const arrow = (step, label) => {
          const button = el('button', { type: 'button', className: step > 0 ? 'turn' : 'turn down', tabIndex: -1, ariaLabel: label });
          button.innerHTML = CHEVRON;
          button.addEventListener('click', () => { slot.focus({ preventScroll: true }); spin(i, step); });
          return button;
        };
        slot.addEventListener('spin', (event) => spin(i, event.detail));
        // Eingabe und A am Gamepad bestätigen das Zeichen, ein Klick mit Maus oder Finger wählt es nur an
        slot.addEventListener('click', (event) => focusAt(event.detail ? i : i + 1));
        const column = el('div', { className: 'column' }, arrow(1, t.vor), slot, arrow(-1, t.zurueck));
        setLetter(i, char);
        return column;
      });
      open(
        el('h2', { id: 'scores-title' }, pixel(t.neu)),
        el('p', { className: 'total' }, pixel(number(punkte))),
        el('p', { className: 'place' }, pixel(fill(t.platz, { rang }))),
        el('p', { className: 'dim ask' }, pixel(t.name)),
        el('div', { className: 'slots' }, ...columns, ok),
        el('p', { className: 'dim' }, pixel(touch() ? t.hinweisTouch : t.hinweis)),
      );
      focusAt(0);
      return new Promise((resolve) => {
        ok.addEventListener('click', () => {
          const letters = entry.letters.join('');
          entry = null;
          resolve(letters);
        });
      });
    },
    /** Zeigt die Liste, mine ist die Kennung der eigenen Zeile. Fertig, sobald jemand weiterdrückt. */
    show(list, mine = null, title = t.titel) {
      entry = null;
      const row = (e, i) => el('li', { className: e?.id === mine ? 'mine' : '', style: `--i: ${i}` },
        pixel(String(i + 1), 'num'), pixel(e?.name ?? '---'), pixel(e ? number(e.punkte) : '-', 'num'), pixel(e ? levelName(e.stufe) : ''));
      const next = el('button', { type: 'button', className: 'key' }, pixel(t.weiter));
      open(
        el('h2', { id: 'scores-title' }, pixel(title)),
        el('div', { className: 'head', ariaHidden: 'true' }, pixel(t.rang, 'num'), pixel(t.kuerzel), pixel(t.punkte, 'num'), pixel(t.stufe)),
        el('ol', {}, ...Array.from({ length: PLACES }, (_, i) => row(list[i], i))),
        next,
      );
      next.focus({ preventScroll: true });
      box.querySelector('.mine')?.scrollIntoView({ block: 'nearest' });
      return new Promise((resolve) => {
        close = () => {
          close = null;
          box.hidden = true;
          resolve();
        };
        next.addEventListener('click', () => close?.());
      });
    },
  };
}
