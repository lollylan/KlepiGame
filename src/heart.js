// EKG-Raum: Platten, die sich im Takt des Herzschlags heben, und die Plätze der zehn Elektroden auf der Übungspuppe. Reine Rechnung, keine Grafik.
//
// Jede Platte gehört zu einer Zacke der EKG-Kurve. Hebt sich die R-Zacke, schleudert sie Klepi hoch.
export const PAD_REST = 0.3;  // Ruhehöhe über dem Boden
const PAD_REACH = 0.62;
const FLING = 9.2;            // Tempo nach oben, reicht von der Zacke aus gut 1,5 Felder höher
const FAST = 1.8;             // Sekunden je Herzschlag, solange noch Elektroden fehlen
const CALM = 2.7;             // … und wenn alle kleben

/** Wann im Schlag (0 bis 1), wie breit und wie hoch die Zacke ist. */
export const WAVES = {
  p: { at: 0.16, width: 0.055, lift: 0.45, trace: 0.16 },
  q: { at: 0.305, width: 0.02, lift: 0.12, trace: -0.14 },
  r: { at: 0.36, width: 0.024, lift: 0.75, trace: 1, fling: true },
  s: { at: 0.415, width: 0.022, lift: 0.12, trace: -0.26 },
  t: { at: 0.66, width: 0.075, lift: 0.6, trace: 0.28 },
};
const bump = (phase, { at, width }) => Math.exp(-(((phase - at) / width) ** 2) / 2);
/** Ausschlag der EKG-Kurve, etwa -0.3 bis 1. */
export const ecg = (phase) => Object.values(WAVES).reduce((sum, w) => sum + w.trace * bump(phase, w), 0);

/** Plätze der Elektroden, in Feldern von der Mitte des Brustbeins (4. Zwischenrippenraum) aus. Rechts der Puppe ist links im Bild. */
export const LEADS = {
  ra: [-7, 3.4], la: [7, 3.4], rl: [-1.8, 8.8], ll: [1.8, 8.8],
  v1: [-0.95, 0], v2: [0.95, 0], v3: [1.75, 0.8], v4: [2.6, 1.55], v5: [3.7, 1.55], v6: [4.75, 1.55],
};
/** Dieselbe Form wie ein Ständer aus dem Level, damit tasks.js sie gleich behandeln kann. */
export const leadSpots = (level) => level.blocks.filter((b) => b.type === 'dummy').flatMap((b) => Object.entries(LEADS)
  .map(([kind, [x, z]]) => ({ x: b.x + x * level.cellSize, y0: b.y0, z: b.z + z * level.cellSize, facing: 0, params: { kind } })));

export function createHeart(level) {
  const cs = level.cellSize;
  const pads = level.blocks.filter((b) => b.type === 'heartPad').map((block) => ({
    block, wave: WAVES[block.params.wave ?? 'p'], x: block.x, z: block.z, dx: 0, dy: 0, dz: 0, top: 0, reach: PAD_REACH * cs, rises: true, fling: 0,
  }));
  const place = (phase) => {
    for (const p of pads) {
      const top = p.block.y0 + (PAD_REST + p.wave.lift * bump(phase, p.wave)) * cs;
      p.dy = p.top ? top - p.top : 0;
      p.top = top;
    }
  };
  const heart = {
    phase: 0, beats: 0, seconds: FAST, platforms: pads, pads,
    /** calm: 0 bis 1, Anteil der Elektroden, die schon kleben. */
    update(dt, calm) {
      heart.seconds = FAST + (CALM - FAST) * calm;
      const before = heart.phase;
      heart.phase += dt / heart.seconds;
      for (const p of pads) p.fling = p.wave.fling && before < p.wave.at && heart.phase >= p.wave.at ? FLING : 0;
      if (heart.phase >= 1) { heart.phase -= 1; heart.beats++; }
      place(heart.phase);
    },
    restart() {
      heart.phase = heart.beats = 0;
      for (const p of pads) { p.top = 0; p.fling = 0; }
      place(0);
    },
  };
  heart.restart();
  return heart;
}
