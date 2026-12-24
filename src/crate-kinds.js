// Warensorten im Lager aus content/waren.json: Farbe, Zeichen, Name. Aufbau wie bei den Röhrchen.
import { createKinds } from './tube-kinds.js';

const kinds = createKinds('content/waren.json', 'Warensorte');
export const loadCrateKinds = kinds.load;
export const setCrateKinds = kinds.set;
export const crateKindIds = kinds.ids;
export const crateKind = kinds.get;
