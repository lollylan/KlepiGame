// Aktenkeller: Der Aktenvernichter rollt herum und wittert Papier. Akten, die weg dürfen, frisst er. Akten, die bleiben müssen, reißt er Klepi aus der Hand.
// Dazu das Licht, das nach dem Knopfdruck eine Weile brennt. Reine Logik, keine Grafik.
import { recordKinds } from './room-kinds.js';
import { difficulty } from './difficulty.js';

const ROAM = 1.5;   // Felder je Sekunde
const HUNT = 2.5;   // mit Papier in der Nase, langsamer als Klepi
const SMELL = 5.5;  // so weit riecht er Papier
const BITE = 0.85;
const PATIENCE = 3; // so lange lauert er vor einem Möbel, dann verliert er die Lust
const BORED = 5;
const REACH_UP = 0.4; // höher kommt er nicht, auf Möbeln ist man sicher
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createLight() {
  const light = {
    left: 0, total: 1,
    on(seconds) { light.left = light.total = seconds; },
    update(dt) { light.left = Math.max(0, light.left - dt); },
    restart() { light.left = 0; },
  };
  return light;
}

export function createShredders(level, tasks) {
  const cs = level.cellSize;
  const key = (row, col) => row * 1000 + col;
  const blocked = new Set(level.blocks.filter((b) => b.layer > 0 && !b.def.marker).map((b) => key(b.row, b.col)));
  const free = new Map(level.blocks.filter((b) => b.layer === 0 && b.def.fillsCell && !blocked.has(key(b.row, b.col))).map((b) => [key(b.row, b.col), b]));
  const cellAt = (x, z) => ({ row: Math.round(z / cs + (level.depth - 1) / 2), col: Math.round(x / cs + (level.width - 1) / 2) });

  /** Nächstes Feld auf dem kürzesten Weg, null wenn es keinen gibt oder er schon da ist. */
  function nextCell(from, to) {
    const goal = key(to.row, to.col);
    const start = key(from.row, from.col);
    if (goal === start || !free.has(goal)) return null;
    // Rückwärts vom Ziel aus suchen: Der erste Nachbar des Starts ist dann schon der nächste Schritt
    const seen = new Set([goal]);
    let edge = [to];
    while (edge.length) {
      const next = [];
      for (const c of edge) for (const [dr, dc] of SIDES) {
        const n = { row: c.row + dr, col: c.col + dc };
        const k = key(n.row, n.col);
        if (k === start) return free.get(key(c.row, c.col));
        if (seen.has(k) || !free.has(k)) continue;
        seen.add(k);
        next.push(n);
      }
      edge = next;
    }
    return null;
  }

  const list = level.blocks.filter((b) => b.type === 'shredder').map((block) => ({ block, y0: block.y0, facing: 0, params: {} }));
  const cells = [...free.values()];
  const reset = (s) => Object.assign(s, { x: s.block.x, z: s.block.z, turn: 0, pause: 0, munching: 0, hunting: false, goal: null, trips: 0, waiting: 0, bored: 0 });
  list.forEach(reset);

  function walk(s, x, z, speed, dt) {
    const dx = x - s.x;
    const dz = z - s.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.001) return;
    const share = Math.min(1, (speed * difficulty.vernichter * cs * dt) / length);
    s.x += dx * share;
    s.z += dz * share;
    s.turn = Math.atan2(dx, dz);
  }

  return {
    list,
    /** emit(wer, ereignis): Zu zweit jagt er den Näheren, der eine Akte trägt. */
    update(dt, players, emit) {
      const events = [];
      const all = [].concat(players);
      const paperOf = (p) => { const held = tasks.carriedOf(p.index ?? 0); return held?.family === 'record' ? held : null; };
      for (const s of list) {
        s.munching = Math.max(0, s.munching - dt);
        s.pause = Math.max(0, s.pause - dt);
        const away = (p) => Math.hypot(p.pos.x - s.x, p.pos.z - s.z);
        const player = [...all].sort((a, b) => (!!paperOf(b) - !!paperOf(a)) || away(a) - away(b))[0];
        const paper = paperOf(player);
        const tell = (event) => (emit ? emit(player.index ?? 0, event) : events.push(event));
        const distance = away(player);
        s.bored = Math.max(0, s.bored - dt);
        s.hunting = !!paper && distance < SMELL * cs && !s.pause && !s.bored;
        if (s.pause) continue;
        if (paper && distance < BITE * cs && player.feetY < s.y0 + REACH_UP * cs) {
          s.pause = 2.6;
          s.hunting = false;
          s.goal = s.block; // danach trollt er sich erst einmal in seine Ecke
          s.step = null;
          tasks.use(player.index ?? 0);
          if (recordKinds.get(paper.kind).behalten) {
            tasks.drop();
            tasks.lastSnapped = paper;
            tell('snapped');
          } else {
            s.munching = 2.2;
            tell(tasks.shred(paper, s));
          }
          continue;
        }
        const here = cellAt(s.x, s.z);
        const there = cellAt(player.pos.x, player.pos.z);
        const same = here.row === there.row && here.col === there.col;
        if (s.hunting && same) { walk(s, player.pos.x, player.pos.z, HUNT, dt); continue; }
        // Steht Klepi auf einem Möbel, wartet er davor
        const prey = s.hunting && free.has(key(there.row, there.col)) ? there : null;
        if (s.hunting && !prey) {
          s.turn = Math.atan2(player.pos.x - s.x, player.pos.z - s.z);
          s.waiting += dt;
          if (s.waiting > PATIENCE) { s.waiting = 0; s.bored = BORED; s.goal = s.block; }
          continue;
        }
        s.waiting = 0;
        if (!prey && (!s.goal || (s.goal.row === here.row && s.goal.col === here.col))) {
          s.trips++;
          s.goal = cells[Math.floor(((Math.sin(s.trips * 78.2 + s.block.col) * 437.5) % 1 + 1) % 1 * cells.length)];
        }
        if (!s.step || Math.hypot(s.step.x - s.x, s.step.z - s.z) < 0.06 || s.target !== (prey ? 'prey' : 'roam')) {
          s.target = prey ? 'prey' : 'roam';
          s.step = nextCell(here, prey ?? s.goal);
          if (!s.step) { s.goal = null; continue; }
        }
        walk(s, s.step.x, s.step.z, prey ? HUNT : ROAM, dt);
      }
      return events;
    },
    restart() { for (const s of list) { reset(s); s.step = null; } },
  };
}
