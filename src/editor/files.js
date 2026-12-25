// Level-Dateien öffnen und speichern. Chrome und Edge schreiben direkt in die gewählte Datei,
// andere Browser laden sie herunter. Es wird nichts an einen Server geschickt.
const TYPES = [{ description: 'Level', accept: { 'application/json': ['.json'] } }];
export const canOverwrite = 'showSaveFilePicker' in window;

const cancelled = (error) => error?.name === 'AbortError';

export function readJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Kein gültiges JSON. Oft fehlt ein Komma oder ein Anführungszeichen. Meldung: ${error.message}`);
  }
}

async function get(path) {
  const response = await fetch(new URL(`../../${path}`, import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Datei ${path} nicht gefunden (HTTP ${response.status}).`);
  return readJson(await response.text());
}
/** Empfang und Systemcheck gibt es einmal, jeden anderen Raum je Schwierigkeitsstufe in deren Ordner. */
export const listRooms = async () => {
  const [{ intro, tutorial, rooms }, { stufen }] = await Promise.all([get('levels/index.json'), get('content/stufen.json')]);
  return [intro, tutorial, ...Object.keys(stufen).flatMap((stufe) => rooms.map((room) => `${stufe}/${room}`))].filter(Boolean);
};
export const loadRoom = (file) => get(`levels/${file}`);
export const loadGameSettings = () => get('content/spiel.json');

/** Liefert { json, name, handle } oder null, wenn abgebrochen wurde. */
export async function pickFile() {
  if ('showOpenFilePicker' in window) {
    try {
      const [handle] = await window.showOpenFilePicker({ types: TYPES });
      return readFile(await handle.getFile(), handle);
    } catch (error) {
      if (cancelled(error)) return null;
      throw error;
    }
  }
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  const file = await new Promise((resolve) => {
    input.addEventListener('change', () => resolve(input.files[0]));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
  return file ? readFile(file) : null;
}

export async function readFile(file, handle = null) {
  return { json: readJson(await file.text()), name: file.name, handle };
}

export const fileNameFor = (name) => `${name.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'raum'}.json`;

/** Liefert { name, handle } der geschriebenen Datei oder null, wenn abgebrochen wurde. */
export async function saveFile(text, { name, handle }, askWhere) {
  if (canOverwrite) {
    try {
      const target = (!askWhere && handle) || await window.showSaveFilePicker({ suggestedName: name, types: TYPES });
      const stream = await target.createWritable();
      await stream.write(text);
      await stream.close();
      return { name: target.name, handle: target };
    } catch (error) {
      if (cancelled(error)) return null;
      throw error;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { name, handle: null };
}
