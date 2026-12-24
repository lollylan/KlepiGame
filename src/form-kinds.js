// Formularsorten aus content/formulare.json: Farbe, Zeichen, Name. Aufbau wie bei den Röhrchen.
import { createKinds } from './tube-kinds.js';

const kinds = createKinds('content/formulare.json', 'Formularsorte');
export const loadFormKinds = kinds.load;
export const setFormKinds = kinds.set;
export const formKindIds = kinds.ids;
export const formKind = kinds.get;
