// Kabelsorten aus content/kabel.json: Farbe, Zeichen, Name. Aufbau wie bei den Röhrchen.
import { createKinds } from './tube-kinds.js';

const kinds = createKinds('content/kabel.json', 'Kabelsorte');
export const loadCableKinds = kinds.load;
export const setCableKinds = kinds.set;
export const cableKindIds = kinds.ids;
export const cableKind = kinds.get;
