// Startmenü, Filmliste, Einstellungen und Pause. Bedienbar mit Maus, Tastatur (Pfeile, Eingabe, Esc) und Gamepad.
const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

// Von oben nach unten: Was hier zuerst sichtbar ist, bekommt Tasten und Gamepad
const LAYERS = ['#film', '#scores', '#settings', '#films', '#levels', '#own', '#duo', '#info', '#pause', '#duel', '#end', '#start', '#menu'];
const VOLUMES = ['musik', 'effekte', 'stimme'];
const GRAPHICS = { auto: 'grafikAuto', hoch: 'grafikHoch', sparsam: 'grafikSparsam' };
const FIRST_REPEAT = 0.38; // Sekunden, bis ein gehaltenes Steuerkreuz weiterspringt
const REPEAT = 0.14;
const ARMED = 4000;        // Millisekunden, die ein Löschknopf auf den zweiten Klick wartet

const icon = (path) => document.createRange().createContextualFragment(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`);
const PLAY = 'M8 5v14l11-7z';
const EDIT = 'm4 20 1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500 17.500 10';
const EXPORT = 'M12 4v11M7.500 10.500 12 15l4.500-4.500M4 20h16';
const REMOVE = 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5';

/** on: { play, rooms, scores, film(id), level(id), resume, restart, toMenu, pause, coop, duel, duelBack, newPlayer, own: { list, play(id), load, save(id), remove(id) } } */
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
  label('#m-duo .name', t.zuZweit);
  // Zu zweit braucht Tastatur oder Gamepads: Auf Handy und Tablet ist der Knopf gesperrt
  const handheld = matchMedia('(pointer: coarse)');
  const lockDuo = () => {
    $('#m-duo').disabled = handheld.matches;
    $('#m-duo small').textContent = handheld.matches ? t.nurDesktop : '';
  };
  handheld.addEventListener('change', lockDuo);
  lockDuo();
  label('#m-own', t.eigene);
  label('#m-settings', t.einstellungen);
  label('#m-new', t.neuerSpieler);
  const duo = texts.zuZweit;
  $('#duo-title').textContent = t.zuZweit;
  $('#duo-text').textContent = duo.text;
  $('#duo-one').textContent = duo.namen[0];
  $('#duo-two').textContent = duo.namen[1];
  $('#duo-pads').textContent = duo.gamepads;
  for (const [id, name, text] of [['#duo-coop', duo.koop, duo.koopText], ['#duo-duel', duo.duell, duo.duellText]]) {
    $(`${id} span`).textContent = name;
    $(`${id} small`).textContent = text;
  }
  $('#own-title').textContent = t.eigene;
  $('#own-text').textContent = t.eigeneText;
  $('#own-build').textContent = t.raumBauen;
  $('#own-load').textContent = t.raumLaden;
  for (const node of document.querySelectorAll('.back')) {
    node.textContent = t.zurueck;
    node.addEventListener('click', goBack);
  }
  $('#films-title').textContent = t.filme;
  $('#films-text').textContent = t.filmeText;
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

  // ---------- Eigene Räume ----------
  const day = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const ownNote = (text, bad = false) => {
    $('#own-note').textContent = text;
    $('#own-note').classList.toggle('bad', bad);
  };
  /** Liste neu aufbauen. Auch der Editor in einem anderen Tab ändert sie. */
  function showOwn() {
    const rooms = on.own.list();
    $('#m-own i').textContent = rooms.length || '';
    $('#own-list').hidden = !rooms.length;
    $('#own-list').replaceChildren(...rooms.map(({ id, name, zeit, problem }) => {
      const play = el('button', { type: 'button', className: problem ? 'open-room draft' : 'open-room' }, icon(PLAY),
        el('span', {}, el('b', { textContent: name }), el('small', { textContent: problem ? t.raumUnfertig : fill(t.raumStand, { zeit: day.format(zeit) }) })));
      play.addEventListener('click', () => (problem ? ownNote(fill(t.raumProblem, { raum: name, grund: problem }), true) : on.own.play(id)));
      const tool = (tag, props, text, path) => el(tag, { ...props, className: 'tool', title: text, ariaLabel: `${text}: ${name}` }, icon(path));
      const edit = tool('a', { href: `./editor.html?eigen=${encodeURIComponent(id)}` }, t.raumBearbeiten, EDIT);
      const save = tool('button', { type: 'button' }, t.raumSpeichern, EXPORT);
      save.addEventListener('click', () => on.own.save(id).then((text) => text && ownNote(text), (error) => ownNote(error.message, true)));
      // Löschen braucht zwei Klicks, denn zurückholen lässt sich der Raum nicht
      const remove = tool('button', { type: 'button' }, t.raumLoeschen, REMOVE);
      let armed = false;
      remove.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          remove.classList.add('armed');
          remove.replaceChildren(t.raumWirklich);
          remove.ariaLabel = `${t.raumWirklich} ${name}`;
          setTimeout(disarm, ARMED);
          return;
        }
        const gone = on.own.remove(id);
        showOwn();
        ownNote(fill(gone ? t.raumWeg : t.raumBleibt, { raum: name }), !gone);
        focus('#own-list button, #own-build');
      });
      remove.addEventListener('blur', disarm);
      function disarm() {
        if (!armed) return;
        armed = false;
        remove.classList.remove('armed');
        remove.replaceChildren(icon(REMOVE));
        remove.ariaLabel = `${t.raumLoeschen}: ${name}`;
      }
      return el('li', {}, play, edit, save, remove);
    }));
  }
  function openOwn() {
    showOwn();
    ownNote('');
    openPanel('#own', () => { $('#own').hidden = true; focus('#m-own'); }, '#own-list button, #own-build');
  }
  addEventListener('storage', () => { if (!$('#menu').hidden) showOwn(); });
  addEventListener('pageshow', (event) => { if (event.persisted) showOwn(); }); // mit „Zurück“ aus dem Editor
  function openSettings(from) {
    openPanel('#settings', () => { $('#settings').hidden = true; focus(from); }, '#v-musik');
  }
  function goBack() {
    const layer = topLayer()?.id;
    audio.play('zurueck');
    if (layer === 'scores') return $('#scores').dispatchEvent(new Event('back'));
    if (['settings', 'films', 'info', 'levels', 'own', 'duo'].includes(layer)) return back?.();
    if (layer === 'duel') return on.duelBack();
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
  const closeDuo = () => { $('#duo').hidden = true; focus('#m-duo'); };
  click('#m-duo', () => openPanel('#duo', closeDuo, '#duo-coop'));
  click('#duo-coop', () => { $('#duo').hidden = true; on.coop(); });
  click('#duo-duel', () => { $('#duo').hidden = true; on.duel(); });
  // Neuer Spieler: Der zweite Klick bestätigt, denn der Spielstand ist danach weg
  let fresh = 0;
  const calm = () => { clearTimeout(fresh); fresh = 0; label('#m-new', t.neuerSpieler); $('#m-new').classList.remove('armed'); };
  click('#m-new', () => {
    if (!fresh) {
      label('#m-new', t.neuerSpielerSicher);
      $('#m-new').classList.add('armed');
      fresh = setTimeout(calm, ARMED);
      return;
    }
    calm();
    on.newPlayer();
  });
  $('#m-new').addEventListener('blur', calm);
  click('#m-own', openOwn);
  click('#own-load', () => on.own.load().then((result) => { if (!result) return; showOwn(); ownNote(result.text, result.bad); }));
  click('#m-settings', () => openSettings('#m-settings'));
  click('#p-settings', () => openSettings('#p-settings'));
  click('#s-done', goBack);
  click('#p-go', () => on.resume());
  click('#p-again', () => on.restart());
  click('#p-menu', () => on.toMenu());
  click('#end-menu', () => on.toMenu());
  $('#pause-toggle').addEventListener('click', (event) => { event.currentTarget.blur(); on.pause(); });
  // Ein leiser Klick für jeden Knopf außerhalb des Spiels
  addEventListener('click', (event) => { if (event.target.id !== 's-done' && event.target.closest?.('.primary, .second, #menu-list button, .tasks button, #films-list button, #own-list button, #scores .key')) audio.play('waehlen'); });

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
      $('#m-films').hidden = $('#m-scores').hidden = $('#m-new').hidden = fresh;
      $('#menu-film').play().catch(() => {});
      showOwn();
      focus('#m-play');
    },
    openOwn,
    hide() {
      $('#menu').hidden = $('#own').hidden = true;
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
    /** Im Duell: Pause ohne Einstellungen, die gelten erst für die nächste Runde. */
    setDuel(on) { $('#p-settings').hidden = on; },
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
