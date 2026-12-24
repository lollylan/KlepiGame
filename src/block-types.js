// Katalog aller Bausteine, die in einer Level-Legende stehen dürfen.
// Hier steht nur, wie groß und wie fest ein Baustein ist. Das Aussehen steckt in level-view.js.
//
// boxes(p) liefert Kollisionskästen relativ zur Feldmitte: [x, y, z, Breite, Höhe, Tiefe],
// y zählt ab der Unterkante des Bausteins. height(p) ist die Höhe der Oberkante, auf der man steht.
// Grundausrichtung ist "south" (blickt zur Kamera); der Lader dreht die Kästen bei anderer Ausrichtung.

export const FACINGS = { south: 0, east: 1, north: 2, west: 3 };
export const WALL_HEIGHT = 3;
const COLLISION_HEIGHT = 8; // unsichtbar höher, damit niemand über die Wand hüpft

const column = (width, height) => [[0, 0, 0, width, height, width]];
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
  table: { height: () => 0.5, boxes: () => column(1, 0.5) },
  magazines: {
    numbers: ['height'],
    height: (p) => p.height ?? 0.35,
    boxes: (p) => column(0.9, p.height ?? 0.35),
  },
  plant: { height: () => 5, boxes: () => column(0.7, 5) },
  button: {
    numbers: ['duration'], needsId: true, needsTarget: true, noSafePoint: true,
    height: () => 0.2, boxes: () => column(0.9, 0.2),
  },
  robotStart: { marker: true, once: true },
  goal: { marker: true, once: true },
};
