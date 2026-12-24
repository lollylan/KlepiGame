// Röhrchensorten aus content/roehrchen.json: Kappenfarbe, Zeichen, Name. Spiel und Editor laden sie beim Start.
export const SHAPES = { kreis: 24, dreieck: 3, quadrat: 4, sechseck: 6 }; // Eckenzahl
const UNKNOWN = { name: 'Unbekannte Sorte', farbe: '#8b98a5', zeichen: 'sechseck', wofuer: '' };
const kinds = new Map();

export async function loadTubeKinds() {
  const file = 'content/roehrchen.json';
  const response = await fetch(new URL(`../${file}`, import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Datei ${file} nicht gefunden (HTTP ${response.status}).`);
  let json;
  try {
    json = JSON.parse(await response.text());
  } catch (error) {
    throw new Error(`Die Datei ${file} ist kein gültiges JSON. Oft fehlt ein Komma oder ein Anführungszeichen.\nMeldung: ${error.message}`);
  }
  setTubeKinds(json);
}

export function setTubeKinds(json) {
  const file = 'content/roehrchen.json';
  const entries = Object.entries(json?.sorten ?? {});
  if (!entries.length) throw new Error(`${file}: Unter „sorten“ steht keine Röhrchensorte.`);
  for (const [id, k] of entries) {
    if (!/^#[0-9a-f]{6}$/i.test(k?.farbe ?? '')) throw new Error(`${file}, Sorte „${id}“: „farbe“ muss so aussehen: "#d8433b".`);
    if (!Object.hasOwn(SHAPES, k.zeichen)) throw new Error(`${file}, Sorte „${id}“: „zeichen“ muss eines davon sein: ${Object.keys(SHAPES).join(', ')}.`);
  }
  kinds.clear();
  for (const [id, k] of entries) kinds.set(id, { ...UNKNOWN, ...k, name: k.name || `Sorte ${id}` });
}

export const tubeKindIds = () => [...kinds.keys()];
export const tubeKind = (id) => kinds.get(id) ?? UNKNOWN;

/** Farbe des Zeichens, die auf der Kappenfarbe gut lesbar ist. */
export function signColor(farbe) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(farbe.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#16324f' : '#fffdf4';
}
