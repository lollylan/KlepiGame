// Die Bausteinleiste des Editors: Namen, Reihenfolge und Startwerte.
// Kommt in block-types.js ein neuer Baustein dazu, erscheint er von selbst unter „Weitere“.
import { BLOCKS } from '../block-types.js';

const item = (label, type, params = {}) => ({ label, spec: { type, params } });

export const NAMES = {
  floor: 'Boden', virusFloor: 'Virenboden', wall: 'Wand', window: 'Fenster', chair: 'Stuhl', table: 'Tisch',
  toyBox: 'Spielzeugkiste', brick: 'Riesenbaustein', magazines: 'Zeitschriften', aquarium: 'Aquarium', counter: 'Tresen',
  shelf: 'Regal', showcase: 'Bausteinvitrine', vending: 'Snackautomat', plant: 'Pflanze', waterDispenser: 'Wasserspender',
  coatRack: 'Garderobe', floorLamp: 'Stehlampe', brochures: 'Prospektständer', divider: 'Raumteiler',
  transportBox: 'Transportbox', labBench: 'Labortisch', fridge: 'Laborkühlschrank', microscope: 'Mikroskop', wasteBin: 'Abwurfeimer',
  paperBox: 'Papierkarton', switchCabinet: 'Netzwerkschrank', serverRack: 'Serverschrank', battery: 'Notstrom-Batterie', serverTower: 'Hoher Server', acUnit: 'Klimagerät',
  cable: 'Kabel', socket: 'Buchse', powerFloor: 'Stromplatte', fax: 'Faxgerät',
  tube: 'Röhrchen', rack: 'Röhrchenständer', centrifuge: 'Zentrifuge', button: 'Knopf', robotStart: 'Start', goal: 'Ziel',
};

// \u00ad erlaubt eine Trennung in der schmalen Leiste
const groups = [
  { title: 'Boden', items: [item('Boden', 'floor'), item('Virenboden', 'virusFloor')] },
  {
    title: 'Stufe 1: vom Boden',
    items: [
      item('Stuhl', 'chair'), item('Hocker', 'chair', { back: false }), item('Tisch', 'table'),
      item('Zeitschriften', 'magazines'), item('Spielzeug\u00adkiste', 'toyBox'), item('Riesen\u00adbaustein', 'brick'),
      item('Transport\u00adbox', 'transportBox'), item('Papier\u00adkarton', 'paperBox'),
    ],
  },
  {
    title: 'Stufe 2: von Stufe 1',
    items: [
      item('Hoher Stapel', 'magazines', { height: 1.25 }), item('Halbhohes Regal', 'shelf', { height: 1.25 }),
      item('Kleine Vitrine', 'showcase', { height: 1.25 }), item('Aquarium', 'aquarium'), item('Tresen', 'counter'),
      item('Labortisch', 'labBench'), item('Netzwerk\u00adschrank', 'switchCabinet'),
    ],
  },
  {
    title: 'Stufe 3: von Stufe 2',
    items: [item('Hohes Regal', 'shelf', { height: 2 }), item('Baustein\u00advitrine', 'showcase', { height: 2 }), item('Snackautomat', 'vending'), item('Laborkühl\u00adschrank', 'fridge'), item('Server\u00adschrank', 'serverRack')],
  },
  {
    title: 'Nicht erklimmbar',
    items: [
      item('Pflanze', 'plant'), item('Wasser\u00adspender', 'waterDispenser'), item('Garderobe', 'coatRack'),
      item('Stehlampe', 'floorLamp'), item('Prospekt\u00adständer', 'brochures'), item('Raumteiler', 'divider'),
      item('Mikroskop', 'microscope'), item('Abwurfeimer', 'wasteBin'),
      item('Notstrom-Batterie', 'battery'), item('Hoher Server', 'serverTower'), item('Klimagerät', 'acUnit'),
    ],
  },
  {
    title: 'Aufgabe',
    items: [item('Start', 'robotStart'), item('Ziel', 'goal'), item('Knopf', 'button', { id: 'knopf', action: 'ventilate', target: 'fenster', duration: 9 }), item('Fenster', 'window', { id: 'fenster' })],
  },
  {
    title: 'Labor',
    items: [item('Röhrchen', 'tube', { kind: 'a' }), item('Röhrchen\u00adständer', 'rack', { kind: 'a' }), item('Zentrifuge links\u00adherum', 'centrifuge'), item('Zentrifuge rechts\u00adherum', 'centrifuge', { turn: 'right' }), item('Bremsknopf', 'button', { id: 'bremse', action: 'slow', duration: 20 })],
  },
  {
    title: 'Serverraum',
    items: [
      item('Kabel', 'cable', { kind: 'a' }), item('Buchse', 'socket', { kind: 'a' }),
      item('Strom\u00adplatte', 'powerFloor', { kind: 'a' }), item('Strom im Takt', 'powerFloor', { pulse: 1.6 }),
      item('Faxgerät', 'fax'), item('Fax, das zielt', 'fax', { aim: true }),
    ],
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

const WITH_FRONT = new Set(['window', 'toyBox', 'aquarium', 'counter', 'shelf', 'showcase', 'vending', 'waterDispenser', 'brochures', 'divider', 'transportBox', 'labBench', 'fridge', 'microscope', 'wasteBin', 'rack', 'paperBox', 'switchCabinet', 'serverRack', 'battery', 'serverTower', 'acUnit', 'socket', 'fax']);
/** Hat der Baustein eine Vorderseite? */
export const canTurn = ({ type, params }) => WITH_FRONT.has(type) || (type === 'chair' && params.back !== false) || (type === 'wall' && !!params.decor);
/** Hängt an der Wand und soll am Raumrand von selbst nach innen zeigen. */
export const facesInward = ({ type, params }) => type === 'window' || (type === 'wall' && !!params.decor);
export const nameOf = (spec) => PALETTE.flatMap((g) => g.items).find((i) => i.spec.type === spec.type
  && i.spec.params.back === spec.params.back && i.spec.params.decor === spec.params.decor
  && (spec.type !== 'powerFloor' || !i.spec.params.pulse === !spec.params.pulse) && (spec.type !== 'fax' || !i.spec.params.aim === !spec.params.aim)
  && (spec.type !== 'button' || (i.spec.params.action === 'slow') === (spec.params.action === 'slow'))
  && (spec.type !== 'centrifuge' || (i.spec.params.turn === 'right') === (spec.params.turn === 'right'))
  && (i.spec.params.height ?? 0) === (spec.params.height ?? 0))?.label ?? NAMES[spec.type] ?? spec.type;
