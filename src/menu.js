// Startmenü, Filmliste, Einstellungen und Pause. Bedienbar mit Maus, Tastatur (Pfeile, Eingabe, Esc) und Gamepad.
const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

// Von oben nach unten: Was hier zuerst sichtbar ist, bekommt Tasten und Gamepad
const LAYERS = ['#film', '#scores', '#settings', '#films', '#levels', '#info', '#pause', '#end', '#start', '#menu'];
const VOLUMES = ['musik', 'effekte', 'stimme'];
const GRAPHICS = { auto: 'grafikAuto', hoch: 'grafikHoch', sparsam: 'grafikSparsam' };
const FIRST_REPEAT = 0.38; // Sekunden, bis ein gehaltenes Steuerkreuz weiterspringt
const REPEAT = 0.14;

/** on: { play, rooms, scores, film(id), level(id), resume, restart, toMenu, pause } */
export function createMenu(texts, settings, audio, on) {
  const t = texts.menue;
  let back = null;       // wohin „Zurück“ führt
  let padBefore = {};
  let repeatIn = 0;

  const label = (id, text) => { $(`${id} span`).textContent = text; };
  $('#menu-title').textContent = texts.start.titel;
  label('#m-rooms', t.liste);
  label('#m-films', t.filme);
  label('#m-scores', t.bestenliste);
  label('#m-level', t.stufe);
  $('#levels-title').textContent = t.stufe;
  $('#levels-text').textContent = t.stufeText;
  label('#m-duo', t.zuZweit);
  label('#m-own', t.eigene);
  label('#m-settings', t.einstellungen);
  for (const id of ['#m-duo', '#m-own']) $(`${id} i`).textContent = t.folgt;
  for (const node of document.querySelectorAll('.back')) {
    node.textContent = t.zurueck;
    node.addEventListener('click', goBack);
  }
  $('#films-title').textContent = t.filme;
  $('#films-text').textContent = t.filmeText;
  $('#info-link').textContent = t.editor;
  $('#pause-title').textContent = t.pause;
  $('#p-go').textContent = t.weiterspielen;
  $('#p-again').textContent = t.neuStarten;
  $('#p-settings').textContent = $('#settings-title').textContent = t.einstellungen;
  $('#p-menu').textContent = $('#end-menu').textContent = t.zumMenue;
  $('#s-done').textContent = t.schliessen;
  $('#pause-toggle').ariaLabel = $('#pause-toggle').title = t.pauseKnopf;
  $('#film-skip span').textContent = t.ueberspringen;
  $('#film-wait').textContent = t.filmLaedt;

  // ---------- Einstellungen ----------
  $('#volumes').replaceChildren(...VOLUMES.map((key) => {
    const input = el('input', { type: 'range', id: `v-${key}`, min: 0, max: 100, step: 5, value: Math.round(settings.values[key] * 100) });
    const output = el('output', { htmlFor: input.id });
    const show = () => {
      output.textContent = `${input.value} %`;
      input.style.setProperty('--fill', `${input.value}%`);
    };
    input.addEventListener('input', () => {
      settings.set(key, Number(input.value) / 100);
      show();
      if (key === 'effekte') audio.play('nehmen', { gap: 0.15 });
      if (key === 'stimme') audio.play('ruf_geschafft1', { bus: 'stimme', gap: 0.9 });
    });
    show();
    return el('div', { className: 'volume' }, el('label', { htmlFor: input.id, textContent: t[key] }), output, input);
  }));
  $('#s-subtitles').checked = settings.values.untertitel;
  $('#s-subtitles').nextElementSibling.textContent = t.untertitel;
  $('#s-subtitles').addEventListener('change', (event) => settings.set('untertitel', event.target.checked));
  const full = $('#s-full');
  full.nextElementSibling.textContent = t.vollbild;
  full.parentElement.hidden = !document.fullscreenEnabled;
  full.addEventListener('change', () => (full.checked ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => { full.checked = !!document.fullscreenElement; }));
  document.addEventListener('fullscreenchange', () => { full.checked = !!document.fullscreenElement; });
  $('#graphics legend').textContent = t.grafik;
  $('#graphics p').textContent = t.grafikText;
  $('#graphics .choices').replaceChildren(...Object.entries(GRAPHICS).map(([value, text]) => {
    const input = el('input', { type: 'radio', name: 'grafik', value, checked: settings.values.grafik === value });
    input.addEventListener('change', () => settings.set('grafik', value));
    return el('label', {}, input, el('span', { textContent: t[text] }));
  }));

  // ---------- Ebenen ----------
  const focus = (selector) => $(selector)?.focus({ preventScroll: true });
  function openPanel(id, after, first) {
    back = after;
    $(id).hidden = false;
    $(id).scrollTop = 0;
    focus(first);
    audio.play('blatt');
  }
  function openInfo(title, text, link) {
    $('#info-title').textContent = title;
    $('#info-text').textContent = text;
    $('#info-link').hidden = !link;
    openPanel('#info', () => { $('#info').hidden = true; focus(link ? '#m-own' : '#m-duo'); }, link ? '#info-link' : '#info .back');
  }
  function openSettings(from) {
    openPanel('#settings', () => { $('#settings').hidden = true; focus(from); }, '#v-musik');
  }
  function goBack() {
    const layer = topLayer()?.id;
    audio.play('zurueck');
    if (layer === 'scores') return $('#scores').dispatchEvent(new Event('back'));
    if (['settings', 'films', 'info', 'levels'].includes(layer)) return back?.();
    if (layer === 'pause') return on.resume();
    if (layer === 'start' || layer === 'end') return on.toMenu();
  }
  const topLayer = () => LAYERS.map((id) => $(id)).find((node) => !node.hidden) ?? null;

  const click = (id, fn) => $(id).addEventListener('click', fn);
  click('#m-play', () => on.play());
  click('#m-rooms', () => { audio.play('blatt'); on.rooms(); });
  click('#m-scores', () => on.scores().then(() => focus('#m-scores')));
  click('#m-films', () => openPanel('#films', () => { $('#films').hidden = true; focus('#m-films'); }, '#films-list button:not(:disabled), #films .back'));
  const closeLevels = () => { $('#levels').hidden = true; focus('#m-level'); };
  click('#m-level', () => openPanel('#levels', closeLevels, '#levels-list [aria-current]'));
  click('#m-duo', () => openInfo(t.zuZweit, t.zuZweitText, false));
  click('#m-own', () => openInfo(t.eigene, t.eigeneText, true));
  click('#m-settings', () => openSettings('#m-settings'));
  click('#p-settings', () => openSettings('#p-settings'));
  click('#s-done', goBack);
  click('#p-go', () => on.resume());
  click('#p-again', () => on.restart());
  click('#p-menu', () => on.toMenu());
  click('#end-menu', () => on.toMenu());
  $('#pause-toggle').addEventListener('click', (event) => { event.currentTarget.blur(); on.pause(); });
  // Ein leiser Klick für jeden Knopf außerhalb des Spiels
  addEventListener('click', (event) => { if (event.target.id !== 's-done' && event.target.closest?.('.primary, .second, #menu-list button, .tasks button, #films-list button, #scores .key')) audio.play('waehlen'); });

  // ---------- Tastatur und Gamepad ----------
  const stops = (layer) => [...layer.querySelectorAll('button, a[href], input, summary')].filter((n) => !n.disabled && n.tabIndex >= 0 && n.offsetParent !== null && !(n.type === 'radio' && !n.checked));
  /** Springt zum nächsten Knopf in dieser Richtung, gemessen am Bildschirm. */
  function move(dx, dy) {
    const layer = topLayer();
    if (!layer || layer.id === 'film') return false;
    const here = document.activeElement;
    const list = stops(layer);
    if (!layer.contains(here) || !list.includes(here)) return list[0]?.focus(), true;
    if (dy && here.classList.contains('slot')) return here.dispatchEvent(new CustomEvent('spin', { detail: -dy })), true; // Kürzel der Bestenliste: hoch und runter blättert
    if (dx && here.type === 'range') { here.value = Number(here.value) + dx * 5; here.dispatchEvent(new Event('input')); return true; }
    if (dx && here.type === 'radio') {
      const group = [...layer.querySelectorAll(`input[name="${here.name}"]`)];
      const next = group[group.indexOf(here) + dx];
      if (next) { next.checked = true; next.dispatchEvent(new Event('change')); next.focus(); }
      return true;
    }
    const middle = (node) => { const r = (node.type === 'radio' ? node.closest('fieldset') : node).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [x, y] = middle(here);
    let best = null;
    for (const node of list) {
      if (node === here) continue;
      const [nx, ny] = middle(node);
      const along = (nx - x) * dx + (ny - y) * dy;
      const aside = Math.abs((nx - x) * dy) + Math.abs((ny - y) * dx);
      if (along < 4) continue;
      const cost = along + aside * (dy ? 0.35 : 2.5);
      if (!best || cost < best.cost) best = { node, cost };
    }
    if (!best && dy && list.length > 1) best = { node: list.at(dy < 0 ? -1 : 0) }; // oben und unten springt die Auswahl um
    if (best) { best.node.focus(); best.node.scrollIntoView({ block: 'nearest' }); audio.play('menue'); }
    return true;
  }
  const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const layer = topLayer();
    if (event.code === 'Escape' && !event.repeat) {
      if (layer) goBack(); else on.pause();
      return;
    }
    if (layer && ARROWS[event.code] && move(...ARROWS[event.code])) event.preventDefault();
  });

  return {
    get open() { return !!topLayer(); },
    /** Startmenü zeigen. next: { aufgabe, name } oder null, fresh: noch nie gespielt. */
    show({ next, fresh, done, total }) {
      for (const id of LAYERS) $(id).hidden = id !== '#menu';
      $('#loading').hidden = true;
      $('#hud').hidden = $('#pause-toggle').hidden = $('#tuning-toggle').hidden = true;
      $('#tuning').hidden = true;
      label('#m-play', fresh ? t.neu : t.weiter);
      $('#m-play small').textContent = fresh ? '' : next?.aufgabe ?? fill(t.stand, { fertig: done, alle: total });
      $('#m-films').hidden = $('#m-scores').hidden = fresh;
      $('#menu-film').play().catch(() => {});
      focus('#m-play');
    },
    hide() {
      $('#menu').hidden = true;
      $('#menu-film').pause();
    },
    /** levels: [{ id, name, text, done, total }], current: Kürzel der gewählten Stufe. */
    setLevels(levels, current) {
      $('#m-level i').textContent = levels.find((l) => l.id === current)?.name ?? '';
      $('#levels-list').replaceChildren(...levels.map(({ id, name, text, done, total }, index) => {
        const bars = el('span', { className: 'bars', ariaHidden: 'true' }, ...levels.map((_, i) => el('i', { className: i <= index ? 'on' : '', style: `height: ${40 + (60 * i) / Math.max(1, levels.length - 1)}%` })));
        const button = el('button', { type: 'button' }, bars, el('span', {}, el('b', { textContent: name }), el('small', { textContent: text })),
          el('span', { className: 'count', textContent: fill(t.stufeStand, { fertig: done, alle: total }) }));
        if (id === current) button.setAttribute('aria-current', 'true');
        button.addEventListener('click', () => { closeLevels(); on.level(id); });
        return el('li', {}, button);
      }));
    },
    /** films: [{ id, name, free }] */
    setFilms(films) {
      $('#films-list').replaceChildren(...films.map(({ id, name, free }) => {
        const button = el('button', { type: 'button', disabled: !free },
          free ? el('img', { src: new URL(`../assets/filme/${id}.jpg`, import.meta.url).href, alt: '', width: 320, height: 180, loading: 'lazy' }) : el('span', { className: 'closed' }),
          el('b', { textContent: name }), ...(free ? [] : [el('small', { textContent: t.filmZu })]));
        button.addEventListener('click', () => on.film(id).then(() => button.focus({ preventScroll: true })));
        return el('li', {}, button);
      }));
    },
    pause(task) {
      $('#pause-task').textContent = task;
      $('#pause').hidden = false;
      $('#pause-toggle').hidden = true;
      focus('#p-go');
      audio.play('blatt');
    },
    closePause() {
      $('#pause').hidden = $('#settings').hidden = true;
      $('#pause-toggle').hidden = false;
      document.activeElement?.blur();
    },
    /** Einmal je Bild: Gamepad im Menü. */
    update(dt) {
      const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
      if (!pad) return;
      const pressed = (i) => pad.buttons[i]?.pressed ?? false;
      const now = {
        x: (pressed(15) || pad.axes[0] > 0.6 ? 1 : 0) - (pressed(14) || pad.axes[0] < -0.6 ? 1 : 0),
        y: (pressed(13) || pad.axes[1] > 0.6 ? 1 : 0) - (pressed(12) || pad.axes[1] < -0.6 ? 1 : 0),
        a: pressed(0), b: pressed(1), start: pressed(9),
      };
      const layer = topLayer();
      if (now.start && !padBefore.start) {
        if (!layer) on.pause(); else if (layer.id === 'pause') on.resume();
      }
      if (layer) {
        if (now.a && !padBefore.a) {
          if (layer.id === 'film') $('#film-skip').click();
          else if (layer.contains(document.activeElement)) document.activeElement.click();
        }
        if (now.b && !padBefore.b) goBack();
        repeatIn -= dt;
        const turned = now.x !== padBefore.x || now.y !== padBefore.y;
        if ((now.x || now.y) && (turned || repeatIn <= 0)) {
          repeatIn = turned ? FIRST_REPEAT : REPEAT;
          move(now.y ? 0 : now.x, now.y);
        }
      }
      padBefore = now;
    },
  };
}
