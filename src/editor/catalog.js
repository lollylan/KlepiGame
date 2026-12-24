// Die Bausteinleiste des Editors: Namen, Reihenfolge und Startwerte.
// Kommt in block-types.js ein neuer Baustein dazu, erscheint er von selbst unter „Weitere“.
import { BLOCKS } from '../block-types.js';

const item = (label, type, params = {}) => ({ label, spec: { type, params } });

export const NAMES = {
  floor: 'Boden', virusFloor: 'Virenboden', wall: 'Wand', window: 'Fenster', chair: 'Stuhl', table: 'Tisch',
  magazines: 'Zeitschriften', plant: 'Pflanze', button: 'Knopf', robotStart: 'Start', goal: 'Ziel',
};

const groups = [
  { title: 'Boden', items: [item('Boden', 'floor'), item('Virenboden', 'virusFloor')] },
  {
    title: 'Möbel',
    items: [
      item('Stuhl', 'chair'), item('Hocker', 'chair', { back: false }), item('Tisch', 'table'),
      item('Zeitschriften', 'magazines'), item('Hoher Stapel', 'magazines', { height: 1.1 }), item('Pflanze', 'plant'),
    ],
  },
  {
    title: 'Aufgabe',
    items: [item('Start', 'robotStart'), item('Ziel', 'goal'), item('Knopf', 'button', { id: 'knopf', action: 'ventilate', target: 'fenster', duration: 9 }), item('Fenster', 'window', { id: 'fenster' })],
  },
  {
    title: 'Wände',
    items: [item('Wand', 'wall'), item('Niedrige Wand', 'wall', { height: 0.9 }), item('Wand mit Uhr', 'wall', { decor: 'clock' }), item('Wand mit Plakat', 'wall', { decor: 'poster' })],
  },
];
const known = new Set(groups.flatMap((g) => g.items.map((i) => i.spec.type)));
const others = Object.keys(BLOCKS).filter((type) => !known.has(type));
if (others.length) groups.push({ title: 'Weitere', items: others.map((type) => item(NAMES[type] ?? type, type)) });

export const PALETTE = groups;
export const LAYER_NAMES = ['Boden', 'Möbel und Wände', 'Obendrauf'];

/** Hat der Baustein eine Vorderseite? */
export const canTurn = ({ type, params }) => type === 'window' || (type === 'chair' && params.back !== false) || (type === 'wall' && !!params.decor);
/** Hängt an der Wand und soll am Raumrand von selbst nach innen zeigen. */
export const facesInward = ({ type, params }) => type === 'window' || (type === 'wall' && !!params.decor);
export const nameOf = (spec) => PALETTE.flatMap((g) => g.items).find((i) => i.spec.type === spec.type
  && i.spec.params.back === spec.params.back && i.spec.params.decor === spec.params.decor
  && (i.spec.params.height ?? 0) === (spec.params.height ?? 0))?.label ?? NAMES[spec.type] ?? spec.type;
