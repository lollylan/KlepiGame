// Was sich bewegt und Klepi mitnimmt: Zentrifugen als Karussell, per Knopf zu bremsen, und schwimmende Fische. Reine Rechnung, keine Grafik.
//
// Becher und Fischrücken sind Plattformen, auf denen man von oben landet und mitfährt. Sie stehen nicht in der Physik:
// Von der Seite und von unten geht man hindurch, dadurch kann kein Becher den Roboter einklemmen.
const SLOW = 0.4;      // gebremst drehen sie mit diesem Anteil ihres Tempos
const EASE = 1.6;      // so zügig wechselt das Tempo
export const CUPS = 4;
export const CUP_RADIUS = 0.58;
export const centrifugeSize = (params) => ({ radius: params.radius ?? 2.5, seconds: params.seconds ?? 11, height: params.height ?? 0.75, turn: params.turn === 'right' ? -1 : 1 });

export const fishSettings = (params) => ({ range: params.range ?? 4, seconds: params.seconds ?? 4, top: 0.45, corners: parseCorners(params.corners) });
export const parseCorners = (text) => (text ? text.split(', ').map((part) => { const [turn, length] = part.split(' '); return { turn, length: Number(length) }; }) : []);
const BEND = 0.45; // Ecken schwimmt er als Bogen, so weit davor beginnt er

/** Strecke eines Fisches: cells sind die berührten Felder, points die Linie mit runden Ecken, legs die Wegmarken von Anfang, Ecken und Ende. */
export function fishPath(block, cs) {
  const { range, corners } = fishSettings(block.params);
  let facing = block.facing;
  let at = { x: block.x, z: block.z, row: block.row, col: block.col };
  const cells = [{ row: at.row, col: at.col }];
  const stops = [at];
  const go = (length) => {
    const dx = Math.round(Math.sin((facing * Math.PI) / 2));
    const dz = Math.round(Math.cos((facing * Math.PI) / 2));
    for (let i = 1; i <= Math.ceil(length); i++) cells.push({ row: at.row + dz * i, col: at.col + dx * i });
    at = { x: at.x + dx * length * cs, z: at.z + dz * length * cs, row: at.row + dz * length, col: at.col + dx * length };
    stops.push(at);
  };
  go(range);
  for (const { turn, length } of corners) {
    facing = (facing + (turn === 'left' ? 1 : 3)) % 4;
    go(length);
  }
  const legs = [0];
  const points = [{ x: stops[0].x, z: stops[0].z, d: 0 }];
  const add = (x, z) => {
    const last = points.at(-1);
    points.push({ x, z, d: last.d + Math.hypot(x - last.x, z - last.z) });
  };
  stops.slice(1).forEach((p, i) => {
    const before = stops[i];
    const after = stops[i + 2];
    if (!after) return add(p.x, p.z);
    const near = (o) => { const t = (BEND * cs) / Math.hypot(o.x - p.x, o.z - p.z); return { x: p.x + (o.x - p.x) * t, z: p.z + (o.z - p.z) * t }; };
    const a = near(before);
    const b = near(after);
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      add((1 - t) ** 2 * a.x + 2 * t * (1 - t) * p.x + t * t * b.x, (1 - t) ** 2 * a.z + 2 * t * (1 - t) * p.z + t * t * b.z);
      if (k === 4) legs.push(points.at(-1).d);
    }
  });
  legs.push(points.at(-1).d);
  return { cells, points, legs };
}

export function createMachines(level) {
  const cs = level.cellSize;
  const centrifuges = level.blocks.filter((b) => b.type === 'centrifuge').map((block) => {
    const { radius, seconds, height, turn } = centrifugeSize(block.params);
    return {
      block, angle: 0, speed: (turn * Math.PI * 2) / seconds, radius: radius * cs,
      cups: Array.from({ length: CUPS }, () => ({ x: 0, z: 0, dx: 0, dz: 0, top: block.y0 + height * cs, reach: CUP_RADIUS * cs })),
    };
  });
  const place = (c) => c.cups.forEach((cup, i) => {
    const a = c.angle + (i / CUPS) * Math.PI * 2;
    const x = c.block.x + Math.cos(a) * c.radius;
    const z = c.block.z - Math.sin(a) * c.radius;
    cup.dx = x - cup.x;
    cup.dz = z - cup.z;
    cup.x = x;
    cup.z = z;
  });
  // Fische schwimmen ihre Strecke hin und zurück und werden an Enden und Ecken langsam, dort steigt man bequem um
  const fishes = level.blocks.filter((b) => b.type === 'fish').map((block) => {
    const { seconds, top } = fishSettings(block.params);
    return { block, seconds, top: block.y0 + top * cs, ...fishPath(block, cs), time: 0, turn: 0, pad: { x: block.x, z: block.z, dx: 0, dz: 0, top: 0, reach: 0.55 * cs } };
  });
  const swim = (f, dry) => {
    const phase = (f.time / f.seconds) % 2;
    const way = (phase < 1 ? phase : 2 - phase) * f.legs.at(-1);
    const leg = Math.max(1, f.legs.findIndex((d) => d >= way));
    const from = f.legs[leg - 1];
    const size = f.legs[leg] - from;
    const along = from + (0.5 - 0.5 * Math.cos(((way - from) / size) * Math.PI)) * size;
    const i = Math.max(1, f.points.findIndex((p) => p.d >= along - 1e-9));
    const a = f.points[i - 1];
    const b = f.points[i];
    const share = (along - a.d) / (b.d - a.d);
    const x = a.x + (b.x - a.x) * share;
    const z = a.z + (b.z - a.z) * share;
    f.turn = Math.atan2(b.x - a.x, b.z - a.z) + (phase < 1 ? 0 : Math.PI); // Blick in Schwimmrichtung
    Object.assign(f.pad, { dx: x - f.pad.x, dz: z - f.pad.z, x, z, top: dry ? -100 : f.top }); // ohne Wasser kein Fisch
  };
  let pace = 1;
  const machines = {
    slowLeft: 0, // Restzeit der Bremse in Sekunden
    slowTotal: 1,
    slow(seconds) { machines.slowLeft = machines.slowTotal = seconds; },
    centrifuges, fishes,
    platforms: [...centrifuges.flatMap((c) => c.cups), ...fishes.map((f) => f.pad)],
    /** dry: Das Wasser läuft ab, die Fische sind weg. */
    update(dt, dry = false) {
      for (const f of fishes) { f.time += dt; swim(f, dry); }
      pace += ((machines.slowLeft > 0 ? SLOW : 1) - pace) * (1 - Math.exp(-dt * EASE));
      machines.slowLeft = Math.max(0, machines.slowLeft - dt);
      for (const c of centrifuges) {
        c.angle = (c.angle + c.speed * pace * dt) % (Math.PI * 2);
        place(c);
      }
    },
    restart() {
      pace = 1;
      machines.slowLeft = 0;
      for (const c of centrifuges) { c.angle = 0; place(c); }
      for (const f of fishes) { f.time = 0; swim(f, false); }
      for (const cup of machines.platforms) cup.dx = cup.dz = 0;
    },
  };
  machines.restart();
  return machines;
}
