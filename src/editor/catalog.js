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
  tube: 'Röhrchen', rack: 'Röhrchenständer', centrifuge: 'Zentrifuge', button: 'Knopf', robotStart: 'Start', goal: 'Aufgabenliste',
  looseMagazine: 'Lose Zeitschrift', magazineShelf: 'Lesezirkel-Regal', waterFloor: 'Wasser', plunger: 'Pömpel', cloggedToilet: 'Verstopftes Klo', fish: 'Fisch zum Mitreiten',
  gate: 'Schleusentür', powerCell: 'Akku', chargeDock: 'Ladestation', colleague: 'Kollege beim Abschied',
  crate: 'Karton', rollStool: 'Rollhocker', stockSpot: 'Platz für Kartons', slickFloor: 'Gewischter Boden', storeShelf: 'Lagerregal', palletRack: 'Schwerlastregal', wetSign: 'Aufsteller Rutschgefahr',
  form: 'Formular', binder: 'Ordner', fileCabinet: 'Karteischrank', monitor: 'Bildschirm',
  letter: 'Arztbrief', diagnosis: 'Diagnosenschrank', examCouch: 'Untersuchungsliege', skeleton: 'Skelett',
  shiftCard: 'Namensschild', shiftDay: 'Dienstplan-Tafel', safe: 'Tresor', coffeeMachine: 'Kaffeemaschine',
  heartPad: 'Herztakt-Platte', dummy: 'EKG-Übungspuppe', electrode: 'Elektrode', ecgScreen: 'EKG-Bildschirm',
  vaccine: 'Impfstoff', coolBox: 'Kühlbox', vaccineFridge: 'Impfstoff-Kühlschrank', coolPack: 'Kühlakku', heater: 'Heizlüfter',
  record: 'Akte', archiveShelf: 'Archivregal', shredder: 'Aktenvernichter', belt: 'Förderband', instrument: 'Instrument', station: 'Aufbereitungs-Station',
  boss: 'Fehlerteufel', claim: 'Fehlermeldung', repair: 'Korrektur-Station',
  toilet: 'Klo', bucket: 'Putzeimer', paperRolls: 'Klopapier', sink: 'Waschbecken', towelRack: 'Handtuchhalter', hygieneCabinet: 'Hygieneschrank', stallWall: 'Kabinenwand',
};

// \u00ad erlaubt eine Trennung in der schmalen Leiste
const groups = [
  { title: 'Boden', items: [item('Boden', 'floor'), item('Virenboden', 'virusFloor'), item('Wasser', 'waterFloor'), item('Gewischter Boden', 'slickFloor')] },
  {
    title: 'Stufe 1: vom Boden',
    items: [
      item('Stuhl', 'chair'), item('Hocker', 'chair', { back: false }), item('Tisch', 'table'),
      item('Zeitschriften', 'magazines'), item('Spielzeug\u00adkiste', 'toyBox'), item('Riesen\u00adbaustein', 'brick'),
      item('Transport\u00adbox', 'transportBox'), item('Papier\u00adkarton', 'paperBox'), item('Unter\u00adsuchungs\u00adliege', 'examCouch'), item('Liege, Kopfende', 'examCouch', { head: true }),
      item('Tresor', 'safe'), item('Klo', 'toilet'), item('Putzeimer', 'bucket'), item('Klopapier', 'paperRolls'),
    ],
  },
  {
    title: 'Stufe 2: von Stufe 1',
    items: [
      item('Hoher Stapel', 'magazines', { height: 1.25 }), item('Halbhohes Regal', 'shelf', { height: 1.25 }),
      item('Kleine Vitrine', 'showcase', { height: 1.25 }), item('Aquarium', 'aquarium'), item('Tresen', 'counter'),
      item('Labortisch', 'labBench'), item('Netzwerk\u00adschrank', 'switchCabinet'),
      item('Wasch\u00adbecken', 'sink'), item('Handtuch\u00adhalter', 'towelRack'), item('Kartei\u00adschrank', 'fileCabinet', { height: 1.25 }), item('Lagerregal', 'storeShelf', { height: 1.25 }),
    ],
  },
  {
    title: 'Stufe 3: von Stufe 2',
    items: [item('Hohes Regal', 'shelf', { height: 2 }), item('Baustein\u00advitrine', 'showcase', { height: 2 }), item('Snackautomat', 'vending'), item('Laborkühl\u00adschrank', 'fridge'), item('Server\u00adschrank', 'serverRack'), item('Hygiene\u00adschrank', 'hygieneCabinet'), item('Hoher Kartei\u00adschrank', 'fileCabinet', { height: 2 })],
  },
  {
    title: 'Nicht erklimmbar',
    items: [
      item('Pflanze', 'plant'), item('Wasser\u00adspender', 'waterDispenser'), item('Garderobe', 'coatRack'),
      item('Stehlampe', 'floorLamp'), item('Prospekt\u00adständer', 'brochures'), item('Raumteiler', 'divider'),
      item('Mikroskop', 'microscope'), item('Abwurfeimer', 'wasteBin'),
      item('Notstrom-Batterie', 'battery'), item('Hoher Server', 'serverTower'), item('Klimagerät', 'acUnit'), item('Kabinen\u00adwand', 'stallWall'), item('Bildschirm', 'monitor'), item('Kaffee\u00admaschine', 'coffeeMachine'), item('Skelett', 'skeleton'), item('Schwerlast\u00adregal', 'palletRack'), item('Aufsteller Rutsch\u00adgefahr', 'wetSign'),
    ],
  },
  {
    title: 'Aufgabe',
    items: [item('Start', 'robotStart'), item('Aufgaben\u00adliste', 'goal'), item('Lose Zeitschrift', 'looseMagazine'), item('Lesezirkel-Regal', 'magazineShelf'), item('Knopf', 'button', { id: 'knopf', action: 'ventilate', target: 'fenster', duration: 9 }), item('Fenster', 'window', { id: 'fenster' })],
  },
  {
    title: 'Empfang',
    items: [item('Schleusen\u00adtür', 'gate', { id: 'schleuse' }), item('Türöffner', 'button', { id: 'tueroeffner', action: 'open', target: 'schleuse' }), item('Akku', 'powerCell'), item('Lade\u00adstation', 'chargeDock'), item('Team beim Abschied', 'colleague')],
  },
  {
    title: 'Anmeldung',
    items: [item('Formular', 'form', { kind: 'a' }), item('Ordner', 'binder', { kind: 'a' })],
  },
  {
    title: 'Arztzimmer',
    items: [item('Arztbrief', 'letter', { kind: 'a' }), item('Diagnosen\u00adschrank', 'diagnosis', { kind: 'a' })],
  },
  {
    title: 'Büro',
    items: [item('Namens\u00adschild', 'shiftCard', { kind: 'a' }), item('Dienstplan-Tafel', 'shiftDay', { day: 'mo' })],
  },
  {
    title: 'Lager',
    items: [item('Karton', 'crate', { kind: 'a' }), item('Platz für Kartons', 'stockSpot', { kind: 'a' }), item('Rollhocker', 'rollStool'), item('Rückhol\u00adknopf', 'button', { id: 'rueckholer', action: 'recall' })],
  },
  {
    title: 'Toilette',
    items: [item('Pömpel', 'plunger'), item('Verstopftes Klo', 'cloggedToilet'), item('Fisch zum Mitreiten', 'fish')],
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
    title: 'EKG-Raum',
    items: [item('Übungs\u00adpuppe', 'dummy'), item('Elektrode', 'electrode', { kind: 'ra' }), item('Herztakt-Platte', 'heartPad', { wave: 'p' }), item('EKG-Bildschirm', 'ecgScreen')],
  },
  {
    title: 'Impfzimmer',
    items: [item('Impfstoff', 'vaccine', { kind: 'a' }), item('Kühlbox', 'coolBox'), item('Impfstoff-Kühl\u00adschrank', 'vaccineFridge'), item('Kühlakku', 'coolPack'), item('Heizlüfter', 'heater')],
  },
  {
    title: 'Aufbereitung',
    items: [item('Instrument', 'instrument'), item('Station', 'station', { kind: 'a' }), item('Förderband', 'belt', { id: 'band' }), item('Weichen\u00adknopf', 'button', { id: 'weiche', action: 'belt' })],
  },
  {
    title: 'Aktenkeller',
    items: [item('Akte', 'record', { kind: 'a' }), item('Archivregal', 'archiveShelf'), item('Akten\u00advernichter', 'shredder'), item('Lichtknopf', 'button', { id: 'licht', action: 'light', duration: 12 })],
  },
  {
    title: 'Abrechnung',
    items: [item('Fehlerteufel', 'boss'), item('Fehler\u00admeldung', 'claim', { kind: 'a' }), item('Korrektur', 'repair', { kind: 'a' }), item('Sendeknopf', 'button', { id: 'senden', action: 'send' })],
  },
  {
    title: 'Wände',
    items: [item('Wand', 'wall'), item('Niedrige Wand', 'wall', { height: 0.9 }), item('Wand mit Uhr', 'wall', { decor: 'clock' }), item('Wand mit Plakat', 'wall', { decor: 'poster' }), item('Praxistür', 'wall', { decor: 'door' })],
  },
];
const known = new Set(groups.flatMap((g) => g.items.map((i) => i.spec.type)));
const others = Object.keys(BLOCKS).filter((type) => !known.has(type));
if (others.length) groups.push({ title: 'Weitere', items: others.map((type) => item(NAMES[type] ?? type, type)) });

export const PALETTE = groups;
export const LAYER_NAMES = ['Boden', 'Möbel und Wände', 'Obendrauf'];

const WITH_FRONT = new Set(['window', 'toyBox', 'aquarium', 'counter', 'shelf', 'showcase', 'vending', 'waterDispenser', 'brochures', 'divider', 'transportBox', 'labBench', 'fridge', 'microscope', 'wasteBin', 'rack', 'paperBox', 'switchCabinet', 'serverRack', 'battery', 'serverTower', 'acUnit', 'socket', 'fax', 'toilet', 'cloggedToilet', 'sink', 'towelRack', 'hygieneCabinet', 'stallWall', 'magazineShelf', 'paperRolls', 'fish', 'gate', 'chargeDock', 'binder', 'fileCabinet', 'monitor', 'storeShelf', 'palletRack', 'wetSign', 'diagnosis', 'examCouch', 'skeleton', 'shiftDay', 'safe', 'coffeeMachine', 'ecgScreen', 'vaccineFridge', 'heater', 'archiveShelf', 'belt', 'station', 'repair', 'boss']);
/** Hat der Baustein eine Vorderseite? */
export const canTurn = ({ type, params }) => WITH_FRONT.has(type) || (type === 'chair' && params.back !== false) || (type === 'wall' && !!params.decor);
/** Hängt an der Wand und soll am Raumrand von selbst nach innen zeigen. */
export const facesInward = ({ type, params }) => type === 'window' || (type === 'wall' && !!params.decor);
export const nameOf = (spec) => PALETTE.flatMap((g) => g.items).find((i) => i.spec.type === spec.type
  && i.spec.params.back === spec.params.back && i.spec.params.decor === spec.params.decor
  && !i.spec.params.head === !spec.params.head
  && (spec.type !== 'powerFloor' || !i.spec.params.pulse === !spec.params.pulse) && (spec.type !== 'fax' || !i.spec.params.aim === !spec.params.aim)
  && (spec.type !== 'button' || (i.spec.params.action ?? 'ventilate') === (spec.params.action ?? 'ventilate'))
  && (spec.type !== 'centrifuge' || (i.spec.params.turn === 'right') === (spec.params.turn === 'right'))
  && (i.spec.params.height ?? 0) === (spec.params.height ?? 0))?.label ?? NAMES[spec.type] ?? spec.type;
