// Katalog aller Bausteine, die in einer Level-Legende stehen dürfen.
// Hier steht nur, wie groß und wie fest ein Baustein ist. Das Aussehen steckt in level-view.js und furniture.js.
//
// boxes(p) liefert Kollisionskästen relativ zur Feldmitte: [x, y, z, Breite, Höhe, Tiefe],
// y zählt ab der Unterkante des Bausteins. height(p) ist die Höhe der Oberkante, auf der man steht.
// Grundausrichtung ist "south" (blickt zur Kamera); der Lader dreht die Kästen bei anderer Ausrichtung.

export const FACINGS = { south: 0, east: 1, north: 2, west: 3 };
export const WALL_HEIGHT = 3;
export const THEMES = { wartezimmer: 'Türkis', labor: 'Pfirsich', serverraum: 'Schiefer', toilette: 'Salbei', lager: 'Sand', arztzimmer: 'Lavendel', buero: 'Oliv', ekg: 'Rosé', impfzimmer: 'Eisblau', aufbereitung: 'Minze', keller: 'Keller, dunkel', abrechnung: 'Nachtblau', digital: 'Trainingsprogramm' }; // Wandfarben, Werte in shapes.js
export const BUTTON_ACTIONS = { ventilate: 'Fenster öffnen', slow: 'Zentrifugen bremsen', open: 'Schleusentür öffnen', recall: 'Kartons zurückholen', light: 'Licht einschalten', belt: 'Förderbänder umdrehen', send: 'Abrechnung senden' }; // was ein Knopf auslöst, siehe tasks.js
/** Ecken einer Fischstrecke, z. B. "right 3, left 2": abbiegen, dann so viele Felder weiter. */
export const CORNERS = /^(left|right) [1-9]\d?(, (left|right) [1-9]\d?)*$/;
export const TURNS = { left: 'linksherum', right: 'rechtsherum' };
/** Wo Farben und Namen der Sorten stehen. */
export const KIND_FILES = { tube: 'roehrchen.json', cable: 'kabel.json', form: 'formulare.json', crate: 'waren.json', diagnosis: 'diagnosen.json', staff: 'dienstplan.json', lead: 'elektroden.json', vaccine: 'impfstoffe.json', record: 'akten.json', station: 'aufbereitung.json', repair: 'korrekturen.json' };
const COLLISION_HEIGHT = 8; // unsichtbar höher, damit niemand über die Wand hüpft

// Höhenstufen: Klepi springt 1 Feld hoch. Stufe 1 (bis 0,6) geht vom Boden aus, Stufe 2 (1,25) erst
// von Stufe 1, Stufe 3 (2,0) erst von Stufe 2. Höhen knapp um 1 Feld vermeiden, sie wirken wie Glückssache.
export const CLIMB = 1.05; // höchste Stufe, die ein voller Sprung samt Tritthilfe schafft (1,1 geht nicht mehr)
export const isClimbable = (def) => !def.marker && !def.blocked && !def.visibleHeight;

const column = (width, height) => [[0, 0, 0, width, height, width]];
/** Möbel mit einstellbarer Höhe. range: [kleinste, größte, Schritt, normale Höhe] */
const adjustable = (width, range) => ({
  numbers: ['height'], heightRange: range,
  height: (p) => p.height ?? range[3],
  boxes: (p) => column(width, p.height ?? range[3]),
});
const fixed = (height) => ({ height: () => height, boxes: () => column(1, height) });
/** Hindernis, auf das niemand kommt: unsichtbar höher als jeder Sprung. shown ist die sichtbare Höhe. */
const obstacle = (width, shown, depth = width) => ({
  blocked: true, shown, height: () => 5, boxes: () => [[0, 0, 0, width, 5, depth]],
});
const wall = {
  merge: true,
  numbers: ['height', 'collisionHeight'],
  height: (p) => p.collisionHeight ?? COLLISION_HEIGHT,
  visibleHeight: (p) => p.height ?? WALL_HEIGHT,
  boxes: (p) => column(1, p.collisionHeight ?? COLLISION_HEIGHT),
};

export const BLOCKS = {
  floor: { merge: true, fillsCell: true, height: () => 1, boxes: () => column(1, 1) },
  virusFloor: { merge: true, fillsCell: true, hazard: true, height: () => 1, boxes: () => column(1, 1) },
  wall,
  window: { ...wall, needsId: true },
  chair: {
    height: () => 0.5,
    boxes: (p) => (p.back === false
      ? column(1, 0.5)
      : [[0, 0, 0, 1, 0.5, 1], [0, 0.5, -0.43, 1, 0.6, 0.14]]),
  },
  table: fixed(0.5),
  toyBox: fixed(0.5),
  brick: adjustable(1, [0.3, 2, 0.05, 0.6]),
  magazines: adjustable(0.9, [0.15, 2, 0.05, 0.35]),
  aquarium: fixed(1.25),
  counter: fixed(1.25),
  shelf: adjustable(1, [0.5, 2.5, 0.05, 1.25]),
  showcase: adjustable(1, [0.8, 2.5, 0.05, 2]),
  vending: fixed(2),
  plant: obstacle(0.7, 1.65),
  waterDispenser: obstacle(0.66, 1.6),
  coatRack: obstacle(0.4, 1.8),
  floorLamp: obstacle(0.4, 1.8),
  transportBox: fixed(0.5),
  labBench: fixed(1.25),
  fridge: fixed(2),
  microscope: obstacle(0.5, 0.75),
  wasteBin: obstacle(0.6, 0.85),
  tube: { marker: true, kinds: 'tube', shown: 0.75 },
  rack: { ...obstacle(0.9, 1.75, 0.7), kinds: 'tube' },
  cable: { marker: true, kinds: 'cable', shown: 0.8 },
  socket: { ...obstacle(0.9, 1.9, 0.42), kinds: 'cable' },
  // kind: dieses Kabel schaltet den Strom ab. pulse: im Takt an und aus, phase 0.5 läuft gegengleich (siehe enemies.js)
  powerFloor: { merge: true, fillsCell: true, live: true, kinds: 'cable', kindOptional: true, numbers: ['pulse', 'phase'], height: () => 1, boxes: () => column(1, 1) },
  fax: { numbers: ['seconds', 'duration', 'range'], noSafePoint: true, height: () => 0.75, boxes: () => column(0.94, 0.75) },
  paperBox: fixed(0.5),
  switchCabinet: fixed(1.25),
  serverRack: fixed(2),
  battery: obstacle(0.94, 0.85),
  serverTower: obstacle(0.96, 2.3),
  acUnit: obstacle(0.9, 1.6),
  looseMagazine: { marker: true, shown: 0.3 }, // liegt herum, wird im Vorbeigehen eingesammelt und kommt ins Lesezirkel-Regal
  magazineShelf: obstacle(0.94, 1.6, 0.6),
  // Wasser: Klepi bekommt einen Kurzschluss. Läuft ab, sobald alle Pömpel an verstopften Toiletten waren.
  waterFloor: { merge: true, fillsCell: true, wet: true, height: () => 1, boxes: () => column(1, 1) },
  plunger: { marker: true, shown: 1 },
  cloggedToilet: obstacle(0.8, 1.15),
  // Fisch, der Klepi trägt: schwimmt range Felder in Blickrichtung, dann um die Ecken in corners, und zurück (siehe machines.js)
  fish: { marker: true, numbers: ['range', 'seconds'], shown: 0.5 },
  // Anmeldung: Formulare trägt Klepi zu mehreren, jedes kommt in den Ordner seiner Sorte
  form: { marker: true, kinds: 'form', shown: 0.95 },
  binder: { ...obstacle(0.9, 1.6, 0.7), kinds: 'form' },
  fileCabinet: adjustable(1, [0.5, 2.5, 0.05, 1.25]),
  monitor: obstacle(0.5, 0.65, 0.3),
  // Arztzimmer: Klepi liest den Brief und bringt ihn zum Karteischrank mit der passenden Diagnose
  letter: { marker: true, kinds: 'diagnosis', shown: 0.95 },
  diagnosis: { ...obstacle(0.94, 2.15, 0.7), kinds: 'diagnosis' },
  examCouch: fixed(0.5),
  skeleton: obstacle(0.6, 1.95),
  // Büro: Jedes Namensschild kommt an einen Wochentag der Wandtafel. Wer wann kann, steht im Wunschzettel (siehe roster.js)
  shiftCard: { marker: true, kinds: 'staff', shown: 1 },
  shiftDay: { ...obstacle(0.94, 2.4, 0.5), day: true },
  safe: fixed(0.5),
  coffeeMachine: obstacle(0.5, 0.6),
  // Lager: push ist die Höhe dessen, was Klepi schiebt (siehe crates.js). Auf gewischtem Boden rutscht es weiter.
  crate: { marker: true, kinds: 'crate', push: 0.6, shown: 0.6 },
  rollStool: { marker: true, push: 0.5, shown: 0.5 },
  stockSpot: { marker: true, kinds: 'crate', shown: 0.05 },
  slickFloor: { merge: true, fillsCell: true, slick: true, height: () => 1, boxes: () => column(1, 1) },
  storeShelf: adjustable(1, [0.5, 2.5, 0.05, 1.25]),
  palletRack: obstacle(0.98, 2.1),
  wetSign: obstacle(0.6, 0.95),
  // Empfang: Schleusentür (öffnet ein Knopf mit action „open“ für immer), Akku samt Ladestation, Team beim Abschied
  gate: { ...obstacle(1, 1.9, 0.3), needsId: true, gate: true },
  powerCell: { marker: true, shown: 0.7 },
  chargeDock: obstacle(0.9, 1.7, 0.5),
  colleague: { marker: true, numbers: ['order'], shown: 1.9 },
  toilet: { height: () => 0.5, boxes: () => [[0, 0, 0, 1, 0.5, 1], [0, 0.5, -0.38, 0.9, 0.55, 0.24]] },
  bucket: fixed(0.5),
  paperRolls: adjustable(1, [0.3, 2, 0.05, 0.6]),
  sink: fixed(1.25),
  towelRack: adjustable(1, [0.5, 2, 0.05, 1.25]),
  hygieneCabinet: fixed(2),
  stallWall: obstacle(1, 1.9, 0.14),
  // Nabe in der Mitte, die Becher kreisen im Abstand radius (siehe machines.js)
  centrifuge: { ...obstacle(0.8, 0.8), numbers: ['radius', 'seconds', 'height'], heightRange: [0.3, 2, 0.05, 0.75], wide: (p) => (p.radius ?? 2.5) + 0.6 },
  brochures: obstacle(0.6, 1.5),
  divider: obstacle(1, 1.7, 0.2),
  button: {
    numbers: ['duration'], needsId: true, needsTarget: true, noSafePoint: true,
    height: () => 0.2, boxes: () => column(0.9, 0.2),
  },
  // EKG-Raum: Platten heben sich im Herztakt (siehe heart.js), die Puppe liegt flach am Boden und bringt ihre zehn Plätze selbst mit
  heartPad: { marker: true, shown: 0.4 },
  dummy: { marker: true, once: true, shown: 0.05 },
  electrode: { marker: true, kinds: 'lead', shown: 0.9 },
  ecgScreen: { marker: true, shown: 2.7 },
  // Impfzimmer: Der Impfstoff wird beim Tragen wärmer (siehe cold-chain.js)
  vaccine: { marker: true, kinds: 'vaccine', shown: 0.8 },
  coolBox: fixed(0.5),
  vaccineFridge: obstacle(0.96, 2.4, 0.8),
  coolPack: { marker: true, shown: 0.7 },
  heater: obstacle(0.6, 0.95),
  // Aktenkeller: Der Aktenvernichter fährt selbst (siehe shredder.js)
  record: { marker: true, kinds: 'record', shown: 0.95 },
  archiveShelf: obstacle(0.96, 2.4, 0.8),
  shredder: { marker: true, shown: 1.1 },
  // Aufbereitungsraum: Förderbänder (siehe belts.js) und Stationen in fester Reihenfolge
  belt: { numbers: ['speed'], noSafePoint: true, height: () => 0.5, boxes: () => column(1, 0.5) },
  instrument: { marker: true, numbers: ['look'], shown: 0.9 },
  station: { ...obstacle(0.94, 2.15, 0.7), kinds: 'station' },
  // Abrechnung: Fehlerteufel (siehe boss.js), Fehlermeldungen und die Stationen zum Beheben
  boss: { ...obstacle(3, 3.4, 1.6), wide: () => 1.6 },
  claim: { marker: true, kinds: 'repair', shown: 0.95 },
  repair: { ...obstacle(0.94, 2.15, 0.7), kinds: 'repair' },
  robotStart: { marker: true, once: true },
  goal: { marker: true, once: true },
};
