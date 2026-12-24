// Die Bausteinleiste des Editors: Namen, Reihenfolge und Startwerte.
// Kommt in block-types.js ein neuer Baustein dazu, erscheint er von selbst unter „Weitere“.
import { BLOCKS } from '../block-types.js';

const item = (label, type, params = {}) => ({ label, spec: { type, params } });

export const NAMES = {
  floor: 'Boden', virusFloor: 'Virenboden', wall: 'Wand', window: 'Fenster', chair: 'Stuhl', table: 'Tisch',
  toyBox: 'Spielzeugkiste', brick: 'Riesenbaustein', magazines: 'Zeitschriften', aquarium: 'Aquarium', counter: 'Tresen',
  shelf: 'Regal', showcase: 'Bausteinvitrine', vending: 'Snackautomat', plant: 'Pflanze', waterDispenser: 'Wasserspender',
  coatRack: 'Garderobe', floorLamp: 'Stehlampe', brochures: 'Prospektständer', divider: 'Raumteiler', button: 'Knopf', robotStart: 'Start', goal: 'Ziel',
};

// \u00ad erlaubt eine Trennung in der schmalen Leiste
const groups = [
  { title: 'Boden', items: [item('Boden', 'floor'), item('Virenboden', 'virusFloor')] },
  {
    title: 'Stufe 1: vom Boden',
    items: [
      item('Stuhl', 'chair'), item('Hocker', 'chair', { back: false }), item('Tisch', 'table'),
      item('Zeitschriften', 'magazines'), item('Spielzeug\u00adkiste', 'toyBox'), item('Riesen\u00adbaustein', 'brick'),
    ],
  },
  {
    title: 'Stufe 2: von Stufe 1',
    items: [
      item('Hoher Stapel', 'magazines', { height: 1.25 }), item('Halbhohes Regal', 'shelf', { height: 1.25 }),
      item('Kleine Vitrine', 'showcase', { height: 1.25 }), item('Aquarium', 'aquarium'), item('Tresen', 'counter'),
    ],
  },
  {
    title: 'Stufe 3: von Stufe 2',
    items: [item('Hohes Regal', 'shelf', { height: 2 }), item('Baustein\u00advitrine', 'showcase', { height: 2 }), item('Snackautomat', 'vending')],
  },
  {
    title: 'Nicht erklimmbar',
    items: [
      item('Pflanze', 'plant'), item('Wasser\u00adspender', 'waterDispenser'), item('Garderobe', 'coatRack'),
      item('Stehlampe', 'floorLamp'), item('Prospekt\u00adständer', 'brochures'), item('Raumteiler', 'divider'),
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

const WITH_FRONT = new Set(['window', 'toyBox', 'aquarium', 'counter', 'shelf', 'showcase', 'vending', 'waterDispenser', 'brochures', 'divider']);
/** Hat der Baustein eine Vorderseite? */
export const canTurn = ({ type, params }) => WITH_FRONT.has(type) || (type === 'chair' && params.back !== false) || (type === 'wall' && !!params.decor);
/** Hängt an der Wand und soll am Raumrand von selbst nach innen zeigen. */
export const facesInward = ({ type, params }) => type === 'window' || (type === 'wall' && !!params.decor);
export const nameOf = (spec) => PALETTE.flatMap((g) => g.items).find((i) => i.spec.type === spec.type
  && i.spec.params.back === spec.params.back && i.spec.params.decor === spec.params.decor
  && (i.spec.params.height ?? 0) === (spec.params.height ?? 0))?.label ?? NAMES[spec.type] ?? spec.type;
