// Sorten mit Farbe, Zeichen und Name aus content/. Hier: die Röhrchen; cable-kinds.js nutzt dasselbe für Kabel, form-kinds.js für Formulare.
export const SHAPES = { kreis: 24, dreieck: 3, quadrat: 4, raute: 4, sechseck: 6 }; // Eckenzahl
/** Drehung, mit der ein Zylinder mit so vielen Ecken wie das Zeichen aussieht. */
export const signTurn = (zeichen) => ({ dreieck: Math.PI, quadrat: Math.PI / 4 }[zeichen] ?? 0);
const checkSign = (file) => (id, k) => {
  if (!Object.hasOwn(SHAPES, k.zeichen)) throw new Error(`${file}, Sorte „${id}“: „zeichen“ muss eines davon sein: ${Object.keys(SHAPES).join(', ')}.`);
};
const UNKNOWN = { name: 'Unbekannte Sorte', farbe: '#8b98a5', zeichen: 'sechseck', wofuer: '' };

/** check(id, eintrag) prüft statt des Zeichens etwas anderes, z. B. die Arztbriefe der Diagnosen. */
export function createKinds(file, label, check = checkSign(file)) {
  const kinds = new Map();
  function set(json) {
    const entries = Object.entries(json?.sorten ?? {});
    if (!entries.length) throw new Error(`${file}: Unter „sorten“ steht keine ${label}.`);
    for (const [id, k] of entries) {
      if (!/^#[0-9a-f]{6}$/i.test(k?.farbe ?? '')) throw new Error(`${file}, Sorte „${id}“: „farbe“ muss so aussehen: "#d8433b".`);
      check(id, k);
    }
    kinds.clear();
    for (const [id, k] of entries) kinds.set(id, { ...UNKNOWN, ...k, name: k.name || `Sorte ${id}` });
  }
  return {
    set,
    async load() {
      const response = await fetch(new URL(`../${file}`, import.meta.url), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Datei ${file} nicht gefunden (HTTP ${response.status}).`);
      let json;
      try {
        json = JSON.parse(await response.text());
      } catch (error) {
        throw new Error(`Die Datei ${file} ist kein gültiges JSON. Oft fehlt ein Komma oder ein Anführungszeichen.\nMeldung: ${error.message}`);
      }
      set(json);
      return json;
    },
    ids: () => [...kinds.keys()],
    get: (id) => kinds.get(id) ?? UNKNOWN,
  };
}

const tubes = createKinds('content/roehrchen.json', 'Röhrchensorte');
export const loadTubeKinds = tubes.load;
export const setTubeKinds = tubes.set;
export const tubeKindIds = tubes.ids;
export const tubeKind = tubes.get;

/** Farbe des Zeichens, die auf der Kappenfarbe gut lesbar ist. */
export function signColor(farbe) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(farbe.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#16324f' : '#fffdf4';
}
