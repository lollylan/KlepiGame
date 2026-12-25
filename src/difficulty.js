// Schwierigkeitsstufen aus content/stufen.json. Jede hat eigene Räume in levels/<kürzel>/ und Regler, die für alle Räume der Stufe gelten.
// difficulty ist die gerade gewählte Stufe. Die anderen Module lesen ihre Werte, wenn sie einen Raum aufbauen.
const FILE = 'content/stufen.json';
const NORMAL = { name: 'Mittel', text: '', fax: { pause: 1, tempo: 1 }, teufel: { pause: 1, warnung: 1 }, waerme: 1, vernichter: 1, punkte: 1, tipps: 'nachFehler', stationen: 'zurueck' };
const HINTS = ['sofort', 'nachFehler', 'nie'];
const STATIONS = ['weiter', 'zurueck'];

const all = new Map([['mittel', NORMAL]]);
let standard = 'mittel';
export const difficulty = { id: 'mittel', ...NORMAL };

export function setDifficulties(json) {
  const entries = Object.entries(json?.stufen ?? {});
  if (!entries.length) throw new Error(`${FILE}: Unter „stufen“ steht keine Stufe.`);
  const factor = (value) => typeof value === 'number' && value > 0;
  for (const [id, s] of entries) {
    const at = `${FILE}, Stufe „${id}“`;
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`${at}: Das Kürzel ist auch der Ordnername, erlaubt sind Kleinbuchstaben, Ziffern und Bindestrich.`);
    if (!s?.name) throw new Error(`${at}: „name“ fehlt.`);
    for (const [group, key] of [['fax', 'pause'], ['fax', 'tempo'], ['teufel', 'pause'], ['teufel', 'warnung']]) {
      if (s[group]?.[key] !== undefined && !factor(s[group][key])) throw new Error(`${at}: „${group}.${key}“ muss eine Zahl größer als 0 sein.`);
    }
    for (const key of ['waerme', 'vernichter', 'punkte']) if (s[key] !== undefined && !factor(s[key])) throw new Error(`${at}: „${key}“ muss eine Zahl größer als 0 sein.`);
    if (s.tipps !== undefined && !HINTS.includes(s.tipps)) throw new Error(`${at}: „tipps“ muss eines davon sein: ${HINTS.join(', ')}.`);
    if (s.stationen !== undefined && !STATIONS.includes(s.stationen)) throw new Error(`${at}: „stationen“ muss eines davon sein: ${STATIONS.join(', ')}.`);
  }
  all.clear();
  for (const [id, s] of entries) all.set(id, { ...NORMAL, ...s, fax: { ...NORMAL.fax, ...s.fax }, teufel: { ...NORMAL.teufel, ...s.teufel } });
  standard = all.has(json.standard) ? json.standard : entries[Math.floor(entries.length / 2)][0];
  setDifficulty(all.has(difficulty.id) ? difficulty.id : standard);
}

export async function loadDifficulties() {
  const response = await fetch(new URL(`../${FILE}`, import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Datei ${FILE} nicht gefunden (HTTP ${response.status}).`);
  let json;
  try {
    json = JSON.parse(await response.text());
  } catch (error) {
    throw new Error(`Die Datei ${FILE} ist kein gültiges JSON. Oft fehlt ein Komma oder ein Anführungszeichen.\nMeldung: ${error.message}`);
  }
  setDifficulties(json);
  return json;
}

/** Wählt eine Stufe. Ein unbekanntes Kürzel führt zur Standardstufe. Liefert das Kürzel, das jetzt gilt. */
export function setDifficulty(id) {
  const known = all.has(id) ? id : standard;
  Object.assign(difficulty, all.get(known), { id: known });
  return known;
}
/** Alle Stufen in der Reihenfolge der Datei: [{ id, name, text }] */
export const difficulties = () => [...all].map(([id, s]) => ({ id, name: s.name, text: s.text }));
/** Wo der Raum dieser Stufe liegt, von levels/ aus. */
export const levelPath = (file, id = difficulty.id) => `${id}/${file}`;
