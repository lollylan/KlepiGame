import { difficulty } from './difficulty.js';

// Gegner: Virenboden, Wasser, Stromplatten und Faxgeräte. Jeder hat dieselbe Form: update(dt), touches(player) und restart().
const RETURN_TIME = 0.5;   // so lange wachsen die Viren sichtbar nach, bevor sie wieder wirken
export const WARN_TIME = 3; // so früh vor der Rückkehr wird gewarnt
const EDGE = 0.1;          // kleine Kulanz am Feldrand

export function createVirusField(level) {
  const half = level.cellSize / 2 - EDGE;
  const field = {
    cells: level.hazards,
    airing: 0,      // Restzeit der Lüftung in Sekunden
    airingTotal: 1,
    strength: 1,    // 1 = Viren voll da, 0 = weggelüftet (steuert die Darstellung)
    get active() { return field.airing <= 0 && field.strength >= 1; },
    air(seconds) {
      field.airing = field.airingTotal = seconds;
    },
    restart() {
      field.airing = 0;
      field.strength = 1;
    },
    update(dt) {
      if (field.airing > 0) {
        field.airing = Math.max(0, field.airing - dt);
        field.strength = Math.max(0, field.strength - dt / 0.6);
      } else {
        field.strength = Math.min(1, field.strength + dt / RETURN_TIME);
      }
    },
    covers: (x, z) => level.hazards.some((c) => Math.abs(c.x - x) < half && Math.abs(c.z - z) < half),
    touches(player) {
      if (!field.active) return false;
      const { x, z } = player.pos;
      return level.hazards.some((c) => Math.abs(c.x - x) < half && Math.abs(c.z - z) < half
        && player.feetY < c.y1 + 0.12 && player.feetY > c.y1 - 0.5);
    },
  };
  return field;
}

export const WATER_DEPTH = 0.2; // in Feldern
const DRAIN_TIME = 3.5;         // so lange läuft es ab
const DRAIN_DELAY = 1.2;        // so lange pumpt vorher der Pömpel

/** Wasser auf dem Boden. isDrained() sagt, ob der Abfluss wieder frei ist. */
export function createWaterField(level, isDrained) {
  const cells = level.blocks.filter((b) => b.def.wet);
  const half = level.cellSize / 2 - EDGE;
  let time = 0;
  const field = {
    depth: 1, // 1 = voll, 0 = trocken
    update(dt) {
      if (!isDrained()) return;
      time += dt;
      field.depth = Math.min(1, Math.max(0, 1 - (time - DRAIN_DELAY) / DRAIN_TIME));
    },
    // Der letzte Rest ist nur noch eine Pfütze und harmlos
    touches: ({ pos, feetY }) => field.depth > 0.3 && cells.some((c) => Math.abs(c.x - pos.x) < half && Math.abs(c.z - pos.z) < half
      && feetY < c.y1 + WATER_DEPTH * 0.7 * level.cellSize && feetY > c.y1 - 0.5),
    restart() { time = 0; field.depth = 1; },
  };
  return field;
}

/**
 * Stromplatten. Mit kind schaltet das passende Kabel sie dauerhaft ab, mit pulse gehen sie im Takt an und aus.
 * isDead(kind) sagt, ob das Kabel schon steckt.
 */
export function createPowerField(level, isDead) {
  const half = level.cellSize / 2 - EDGE;
  const groups = new Map();
  for (const cell of level.blocks.filter((b) => b.type === 'powerFloor')) {
    const { kind, pulse, phase } = cell.params;
    const key = `${kind}|${pulse}|${phase}`;
    if (!groups.has(key)) groups.set(key, { kind, pulse, phase: phase ?? 0, cells: [], live: true, warn: false });
    groups.get(key).cells.push(cell);
  }
  let time = 0;
  const field = {
    groups: [...groups.values()], // live: Strom an, warn: geht gleich an
    update(dt) {
      time += dt;
      for (const g of field.groups) {
        const dead = !!g.kind && isDead(g.kind);
        const beat = g.pulse ? (time / (2 * g.pulse) + g.phase) % 1 : 0; // erste Hälfte an, zweite aus
        g.live = !dead && beat < 0.5;
        g.warn = !dead && !g.live && (1 - beat) * 2 * g.pulse < 0.5;
      }
    },
    /** Für immer aus: Hier darf man wieder anfangen. */
    isSafe: (cell) => !!cell.params.kind && isDead(cell.params.kind),
    touches: ({ pos, feetY }) => field.groups.some((g) => g.live && g.cells.some((c) => Math.abs(c.x - pos.x) < half && Math.abs(c.z - pos.z) < half
      && feetY < c.y1 + 0.12 && feetY > c.y1 - 0.5)),
    restart() { time = 0; field.update(0); },
  };
  field.restart();
  return field;
}

const RING = 0.8;         // so lange klingelt das Fax, bevor es spuckt
const AIM_LOCK = 0.25;    // so kurz vor dem Schuss steht die Richtung fest
const SHEET_SPEED = 4.4;
const SHEET_TOP = 0.42;   // so hoch fliegt das Papier, darüber hüpft man hinweg
const GRACE = 1.2;        // Schonzeit nach einem Treffer
export const faxSettings = (p) => ({ aim: p.aim === true, pause: p.seconds ?? 2.6, jam: p.duration ?? 10, range: p.range ?? 6 });

/** Faxgeräte: klingeln, spucken Papier, und wer obendrauf springt, löst einen Papierstau aus. */
export function createFaxes(level) {
  const cs = level.cellSize;
  const faxes = level.blocks.filter((b) => b.type === 'fax').map((block) => {
    const turn = (block.facing * Math.PI) / 2;
    const settings = faxSettings(block.params);
    return { block, ...settings, pause: settings.pause * difficulty.fax.pause, home: turn, turn, timer: 0, jamLeft: 0, ringing: false, pressed: false, sheets: [] };
  });
  const blockedAt = (f, x, z) => level.isSolidAt(x, f.block.y0 + 0.25 * cs, z);
  // Felder in der Schussbahn sind keine sicheren Punkte, sonst stünde man nach einem Treffer wieder mittendrin
  for (const f of faxes) {
    f.lane = new Set();
    for (let d = 0.8; !f.aim; d += 0.5) {
      const x = f.block.x + Math.sin(f.home) * d * cs;
      const z = f.block.z + Math.cos(f.home) * d * cs;
      if (blockedAt(f, x, z)) break;
      f.lane.add(`${Math.round(x / cs * 2)},${Math.round(z / cs * 2)}`);
    }
  }
  let grace = []; // Schonzeit je Klepi
  const api = {
    list: faxes,
    get jamLeft() { return Math.max(0, ...faxes.map((f) => f.jamLeft)); },
    get jamTotal() { return faxes.find((f) => f.jamLeft === api.jamLeft)?.jam ?? 1; },
    /** Kann ein Fax dieses Feld treffen? */
    exposes: (b) => faxes.some((f) => b.y1 < f.block.y0 + SHEET_TOP * cs && b.y1 > f.block.y0 - cs && (f.aim
      ? Math.hypot(b.x - f.block.x, b.z - f.block.z) < f.range * cs
      : f.lane.has(`${Math.round(b.x / cs * 2)},${Math.round(b.z / cs * 2)}`))),
    /** Liefert 'jam', wenn gerade jemand auf ein Fax gesprungen ist. */
    update(dt, player) {
      const events = [];
      const players = [].concat(player); // zu zweit: Das Fax zielt auf den Näheren
      grace = players.map((_, i) => Math.max(0, (grace[i] ?? 0) - dt));
      for (const f of faxes) {
        const { block } = f;
        for (const s of f.sheets) { s.x += s.dx * dt; s.z += s.dz * dt; s.age += dt; }
        f.sheets = f.sheets.filter((s) => s.age < 6 && !blockedAt(f, s.x, s.z));
        const away = (p) => Math.hypot(p.pos.x - block.x, p.pos.z - block.z);
        const inSight = (p) => away(p) < f.range * cs && Math.abs(p.feetY - block.y0) < 1.5 * cs;
        const target = [...players].sort((a, b) => (inSight(b) - inSight(a)) || away(a) - away(b))[0];
        const dx = target.pos.x - block.x;
        const dz = target.pos.z - block.z;
        const on = players.some((p) => p.grounded && Math.abs(p.pos.x - block.x) < 0.62 * cs && Math.abs(p.pos.z - block.z) < 0.62 * cs && Math.abs(p.feetY - block.y1) < 0.12);
        if (on && !f.pressed) {
          f.jamLeft = f.jam;
          f.timer = 0;
          f.ringing = false;
          events.push('jam');
        }
        f.pressed = on;
        if (f.jamLeft > 0) { f.jamLeft = Math.max(0, f.jamLeft - dt); continue; }
        const sees = !f.aim || inSight(target);
        if (!sees && !f.ringing) { f.timer = 0; continue; }
        f.timer += dt;
        f.ringing = f.timer > f.pause - RING;
        if (f.aim && f.timer < f.pause - AIM_LOCK) f.turn = Math.atan2(dx, dz);
        if (f.timer < f.pause) continue;
        f.timer = 0;
        f.ringing = false;
        const [sin, cos] = [Math.sin(f.turn), Math.cos(f.turn)];
        f.sheets.push({ x: block.x + sin * 0.75 * cs, z: block.z + cos * 0.75 * cs, y: block.y0, dx: sin * SHEET_SPEED * difficulty.fax.tempo * cs, dz: cos * SHEET_SPEED * difficulty.fax.tempo * cs, age: 0 });
      }
      return events;
    },
    /** Getroffen? Das Papier ist dann weg und es gibt eine kurze Schonzeit. */
    touches(player) {
      const who = player.index ?? 0;
      if (grace[who] > 0) return false;
      for (const f of faxes) {
        const hit = f.sheets.find((s) => Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 0.5 * cs && player.feetY < s.y + SHEET_TOP * cs && player.feetY > s.y - 0.6 * cs);
        if (!hit) continue;
        f.sheets.splice(f.sheets.indexOf(hit), 1);
        grace[who] = GRACE;
        return true;
      }
      return false;
    },
    restart() {
      grace = [];
      for (const f of faxes) Object.assign(f, { turn: f.home, timer: 0, jamLeft: 0, ringing: false, pressed: false, sheets: [] });
    },
  };
  return api;
}
