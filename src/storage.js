// Spielstand und Reglerwerte, nur im Browser (localStorage). Nichts verlässt den Rechner.
const PREFIX = 'roboter-quartal:';

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback;
  } catch {
    return fallback; // Speicher gesperrt oder beschädigt: einfach ohne weiterspielen
  }
}
function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* privates Fenster: dann eben ohne Speichern */ }
}

export const progress = {
  parts: () => {
    const parts = read('stand', { teile: [] })?.teile;
    return Array.isArray(parts) ? parts : [];
  },
  add(roomId) {
    write('stand', { teile: [...new Set([...progress.parts(), roomId])] });
  },
  clear() {
    write('stand', { teile: [] });
    write('systemcheck', null);
  },
  /** Systemcheck: 'fertig', 'uebersprungen' oder null. Wer schon Räume geschafft hat, braucht ihn nicht mehr. */
  check: () => read('systemcheck', null) ?? (progress.parts().length ? 'uebersprungen' : null),
  setCheck: (value) => write('systemcheck', value),
};

/** Einstellungen aus dem Startmenü. Lautstärken von 0 bis 1, grafik: 'auto', 'hoch' oder 'sparsam'. */
export function createSettings() {
  const defaults = { musik: 0.6, effekte: 0.8, stimme: 1, grafik: 'auto', untertitel: true };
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
