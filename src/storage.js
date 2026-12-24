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
