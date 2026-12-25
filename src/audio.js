// Ton: Musik je Raum, Geräusche und Klepis Ausrufe. Alles liegt in assets/ und wird erst geladen, wenn es gebraucht wird.
// Browser erlauben Ton erst nach dem ersten Klick oder Tastendruck, darauf wartet unlock().
const BASE = new URL('../assets/', import.meta.url);

// Welches Geräusch gehört zu welchem Ereignis der Simulation?
const SOUND_OF = {
  open: 'tuer', ventilate: 'fenster', slow: 'maschine', light: 'licht', belt: 'maschine', station: 'maschine', recall: 'zapp', sent: 'zapp',
  pickup: 'nehmen', form: 'nehmen', magazine: 'nehmen', swapped: 'nehmen', takenDown: 'nehmen',
  sorted: 'ablegen', placed: 'ablegen', cooled: 'frost', lastMagazine: 'fertig', allSorted: 'fertig', goal: 'ziel',
  wrongBinder: 'falsch', wrongRack: 'falsch', grumble: 'falsch', tooWarm: 'falsch', crateLost: 'falsch',
  handsFull: 'klemmt', locked: 'klemmt', notYet: 'klemmt', crateBlocked: 'klemmt', slide: 'rutschen',
  frozen: 'frost', snapped: 'schnappt', rage: 'wut', jam: 'fax', fell: 'absturz',
  virus: 'treffer', shock: 'strom', fax: 'fax', faxCable: 'fax', faxForm: 'fax', faxCard: 'fax', splash: 'platsch', stamp: 'stempel', ink: 'welle',
};
const BUTTONS = ['open', 'ventilate', 'slow', 'light', 'belt', 'recall', 'sent']; // hier klackt zuerst der Knopf
const HITS = ['virus', 'shock', 'fax', 'faxCable', 'faxForm', 'faxCard', 'splash', 'stamp', 'ink'];
const SHOUTS = {
  start: ['ruf_start1', 'ruf_start2'], hit: ['ruf_aua1', 'ruf_aua2', 'ruf_aua3', 'ruf_aua4'], wrong: ['ruf_falsch1', 'ruf_falsch2'],
  all: ['ruf_alles1'], goal: ['ruf_geschafft1', 'ruf_geschafft2', 'ruf_geschafft3'],
};
const NAMES = [...new Set([...Object.values(SOUND_OF), 'knopf', 'sprung', 'landung', 'menue', 'waehlen', 'zurueck', 'blatt', ...Object.values(SHOUTS).flat()])];
const FADE = 1.1;       // Sekunden für den Wechsel zwischen zwei Musikstücken
const SHOUT_PAUSE = 7;  // so lange schweigt Klepi mindestens zwischen zwei Ausrufen
const loud = (value) => value * value; // Regler fühlt sich so gleichmäßig an

export function createAudio(settings) {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  let context = null;
  let buses = null;
  let loops = null;
  let wanted = null;   // Musikstück, das laufen soll
  let current = null;  // { id, source, gain }
  let quiet = false;   // während ein Film läuft
  let lastShout = -99;
  const buffers = new Map();
  const lastPlayed = new Map();

  const load = async (path) => {
    const response = await fetch(new URL(path, BASE));
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return context.decodeAudioData(await response.arrayBuffer());
  };
  const glide = (param, value, seconds) => {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  };

  function unlock() {
    if (!Context) return;
    if (!context) {
      context = new Context();
      const bus = (key) => {
        const gain = context.createGain();
        gain.gain.value = loud(settings.values[key]);
        gain.connect(context.destination);
        return gain;
      };
      buses = { musik: bus('musik'), effekte: bus('effekte'), stimme: bus('stimme') };
      for (const name of NAMES) load(`ton/${name}.mp3`).then((buffer) => buffers.set(name, buffer)).catch(() => {}); // ein fehlendes Geräusch darf das Spiel nicht stören
      playMusic();
    }
    if (context.state === 'suspended' && !document.hidden) context.resume().catch(() => {});
  }
  for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    (document.hidden ? context.suspend() : context.resume()).catch(() => {});
  });
  settings.onChange((key, value) => { if (buses?.[key]) glide(buses[key].gain, loud(value), 0.08); });

  function fadeOut() {
    if (!current) return;
    const { source, gain } = current;
    glide(gain.gain, 0, FADE);
    source.stop(context.currentTime + FADE + 0.1);
    current = null;
  }
  async function playMusic() {
    if (!context) return;
    const id = quiet ? null : wanted;
    if (current?.id === id) return;
    fadeOut();
    if (!id) return;
    try {
      loops ??= await (await fetch(new URL('musik/schleifen.json', BASE))).json();
      if (!loops[id]) return;
      const buffer = await load(`musik/${id}.mp3`);
      if (id !== wanted || quiet || current?.id === id) return; // inzwischen ist etwas anderes dran
      fadeOut();
      const source = context.createBufferSource();
      const gain = context.createGain();
      Object.assign(source, { buffer, loop: true, loopStart: loops[id].start, loopEnd: loops[id].ende });
      gain.gain.value = 0;
      source.connect(gain).connect(buses.musik);
      source.start(0, loops[id].start);
      glide(gain.gain, 1, FADE);
      current = { id, source, gain };
    } catch { /* ohne Musik weiterspielen */ }
  }

  function play(name, { gain = 1, rate = 1, bus = 'effekte', gap = 0.06 } = {}) {
    const buffer = buffers.get(name);
    if (!buffer || context.state !== 'running') return;
    const now = context.currentTime;
    if (now - (lastPlayed.get(name) ?? -9) < gap) return;
    lastPlayed.set(name, now);
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    volume.gain.value = gain;
    source.connect(volume).connect(buses[bus]);
    source.start();
  }
  /** Klepi sagt etwas, aber nicht ständig. chance: Wahrscheinlichkeit von 0 bis 1. */
  function shout(kind, chance = 1, always = false) {
    if (!context || Math.random() > chance || (!always && context.currentTime - lastShout < SHOUT_PAUSE)) return;
    lastShout = context.currentTime;
    const list = SHOUTS[kind];
    setTimeout(() => play(list[Math.floor(Math.random() * list.length)], { bus: 'stimme' }), kind === 'goal' ? 650 : 140);
  }

  return {
    /** Musikstück wechseln, null ist Stille. */
    music(id) { wanted = id; playMusic(); },
    /** Im Film spielt die Musik aus dem Film. */
    film(on) { quiet = on; playMusic(); },
    play,
    shout,
    jumped: () => play('sprung', { rate: 0.94 + Math.random() * 0.12 }),
    landed: (speed) => play('landung', { gain: Math.min(1, 0.25 + speed / 14), rate: 0.92 + Math.random() * 0.16, gap: 0.12 }),
    /** Geräusch und Ausruf zu einem Ereignis der Simulation. */
    event(event) {
      if (BUTTONS.includes(event)) play('knopf');
      if (SOUND_OF[event]) play(SOUND_OF[event], { rate: 0.97 + Math.random() * 0.06, gap: event === 'locked' ? 1.2 : 0.09 });
      if (HITS.includes(event)) shout('hit', 0.6);
      if (['wrongRack', 'wrongBinder'].includes(event)) shout('wrong', 0.45);
      if (event === 'allSorted') shout('all', 0.7);
      if (event === 'goal') shout('goal', 1, true);
    },
    get state() { return { bereit: context?.state ?? 'zu', geladen: buffers.size, musik: current?.id ?? null }; },
  };
}
