// Spielstand und Reglerwerte, nur im Browser (localStorage). Nichts verlässt den Rechner.
const PREFIX = 'roboter-quartal:';

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback;
  } catch {
    return fallback; // Speicher gesperrt oder beschädigt: einfach ohne weiterspielen
  }
}
/** Liefert false, wenn der Browser nicht speichert: privates Fenster oder kein Platz. Dann läuft das Spiel eben ohne. */
function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Jede Schwierigkeitsstufe hat ihre eigene Liste. „mittel“ behält den alten Namen, damit ältere Spielstände weiter gelten.
let level = 'mittel';
const stateKey = () => (level === 'mittel' ? 'stand' : `stand-${level}`);

export const progress = {
  /** Ab jetzt gilt der Spielstand dieser Stufe. */
  use(id) { level = id; },
  parts: (id = level) => {
    const parts = read(id === 'mittel' ? 'stand' : `stand-${id}`, { teile: [] })?.teile;
    return Array.isArray(parts) ? parts : [];
  },
  add(roomId) {
    write(stateKey(), { teile: [...new Set([...progress.parts(), roomId])] });
  },
  /** Löscht den Stand der gewählten Stufe und den Systemcheck. */
  clear() {
    write(stateKey(), { teile: [] });
    if (!level.startsWith('koop-')) write('systemcheck', null); // zu zweit gibt es keinen Systemcheck
    write(`punkte-${level}`, null); // ein neuer Durchgang, der alte Eintrag bleibt auf der Bestenliste
  },
  /** Neuer Spieler: alle Stufen, allein und zu zweit, dazu Systemcheck, gesehene Filme und das Kürzel. Bestenliste, eigene Räume und Einstellungen bleiben. */
  clearAll(ids) {
    for (const id of ids.flatMap((i) => [i, `koop-${i}`])) {
      write(id === 'mittel' ? 'stand' : `stand-${id}`, { teile: [] });
      write(`punkte-${id}`, null);
    }
    write('systemcheck', null);
    write('filme', []);
    write('kuerzel', '');
  },
  /** Systemcheck: 'fertig', 'uebersprungen' oder null. Wer schon Räume geschafft hat, braucht ihn nicht mehr. */
  check: () => read('systemcheck', null) ?? (progress.parts().length ? 'uebersprungen' : null),
  setCheck: (value) => write('systemcheck', value),
};

/** Punkte des laufenden Durchgangs der gewählten Stufe: bestes Ergebnis je Raum und sein Eintrag auf der Bestenliste. */
export const runScores = {
  load() {
    const run = read(`punkte-${level}`, null);
    const rooms = run?.raeume && typeof run.raeume === 'object' ? run.raeume : {};
    return { raeume: Object.fromEntries(Object.entries(rooms).filter(([, p]) => Number.isFinite(p))), eintrag: typeof run?.eintrag === 'string' ? run.eintrag : null };
  },
  save: (run) => write(`punkte-${level}`, run),
};

/** Bestenliste über alle Stufen und das zuletzt eingegebene Kürzel. */
export const savedScores = {
  load() {
    const list = read('bestenliste', []);
    return Array.isArray(list) ? list.filter((e) => e && typeof e.name === 'string' && Number.isFinite(e.punkte)) : [];
  },
  save: (list) => write('bestenliste', list),
  name: () => { const name = read('kuerzel', ''); return typeof name === 'string' ? name : ''; },
  setName: (name) => write('kuerzel', name),
};

/** Einstellungen aus dem Startmenü. Lautstärken von 0 bis 1, grafik: 'auto', 'hoch' oder 'sparsam'. */
export function createSettings() {
  const defaults = { musik: 0.6, effekte: 0.8, stimme: 1, grafik: 'auto', untertitel: true, stufe: '' }; // stufe leer: Es gilt der Standard aus content/stufen.json
  const saved = read('einstellungen', {});
  const values = { ...defaults };
  for (const key of Object.keys(defaults)) if (typeof saved?.[key] === typeof defaults[key]) values[key] = saved[key];
  const listeners = [];
  return {
    values,
    onChange: (fn) => listeners.push(fn),
    set(key, value) {
      values[key] = value;
      write('einstellungen', values);
      listeners.forEach((fn) => fn(key, value));
    },
  };
}

/** Welche Filme schon liefen. Ein gesehener Film startet nicht noch einmal von selbst. */
export const seenFilms = {
  all: () => {
    const list = read('filme', []);
    return Array.isArray(list) ? list : [];
  },
  add: (id) => write('filme', [...new Set([...seenFilms.all(), id])]),
  clear: () => write('filme', []),
};

/** Eigene Räume samt Inhalt der Level-Datei, siehe own-rooms.js. */
export const savedRooms = {
  load() {
    const list = read('eigene', []);
    return Array.isArray(list) ? list.filter((r) => typeof r?.id === 'string' && typeof r.json?.name === 'string' && Number.isFinite(r.zeit)) : [];
  },
  save: (list) => write('eigene', list),
};

/** Arbeitsstand des Level-Editors, damit beim Neuladen nichts verloren geht. */
export const editorDraft = {
  load: () => read('editor', null),
  save: (draft) => write('editor', draft),
};

/** Reglerwerte. Wird content/spielgefuehl.json geändert, gilt wieder die Datei statt alter Browserwerte. */
export function createTuning(defaults) {
  const base = JSON.stringify(defaults);
  const saved = read('regler', null);
  const values = { ...defaults };
  if (saved?.base === base) {
    for (const key of Object.keys(defaults)) if (Number.isFinite(saved.values?.[key])) values[key] = saved.values[key];
  }
  return {
    values, defaults,
    set(key, value) {
      values[key] = value;
      write('regler', { base, values });
    },
    reset() {
      Object.assign(values, defaults);
      write('regler', null);
    },
  };
}
