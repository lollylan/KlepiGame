// Diagnosen aus content/diagnosen.json: Name, Farbe und Bild auf dem Schild, dazu die Arztbriefe, die darauf passen.
import { createKinds } from './tube-kinds.js';

/** Bilder auf den Schildern, gezeichnet in office-view.js. */
export const PICTURES = ['kopf', 'herz', 'knochen', 'blume', 'fuss', 'thermometer'];
const FILE = 'content/diagnosen.json';
/** Prüfung für Sorten mit Bild und Briefen, auch für die Korrekturen der Abrechnung. */
export const checkLetters = (file, pictures) => (id, k) => {
  if (!pictures.includes(k.bild)) throw new Error(`${file}, Sorte „${id}“: „bild“ muss eines davon sein: ${pictures.join(', ')}.`);
  if (!Array.isArray(k.briefe) || !k.briefe.length || !k.briefe.every((b) => b?.von && b?.text)) throw new Error(`${file}, Sorte „${id}“: „briefe“ braucht mindestens einen Brief mit „von“ und „text“.`);
};
const kinds = createKinds(FILE, 'Diagnose', checkLetters(FILE, PICTURES));
export const loadDiagnosisKinds = kinds.load;
export const setDiagnosisKinds = kinds.set;
export const diagnosisKindIds = kinds.ids;
export const diagnosisKind = kinds.get;
