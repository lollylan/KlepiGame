// Der Fehlerteufel in der Abrechnung: stempelt dorthin, wo Klepi steht, und schickt Tintenwellen. Jede behobene Fehlermeldung schwächt ihn. Reine Logik, keine Grafik.
import { difficulty } from './difficulty.js';

const WARN = 1.25;             // so lange ist der Ring am Boden zu sehen, bevor der Stempel kracht (mal difficulty.teufel.warnung)
export const STAMP_REACH = 1.15;
const STAY = 0.7;              // so lange bleibt der Stempel stehen
const WAVE_SPEED = 4.6;
const WAVE_RANGE = 24;
const WAVE_TOP = 0.32;         // darüber hüpft man hinweg, auch auf Möbeln ist man sicher
const GRACE = 1.8;             // Schonzeit nach einem Treffer
const CALM_START = 3.5;        // so lange lässt er Klepi am Anfang in Ruhe
const PAUSES = [3.5, 3.1, 2.8]; // Sekunden zwischen zwei Angriffen je Stufe seiner Wut (mal difficulty.teufel.pause)

export function createBoss(level, tasks) {
  const cs = level.cellSize;
  const block = level.blocks.find((b) => b.type === 'boss') ?? null;
  const claims = tasks.items.filter((t) => t.family === 'claim');
  let timer = 0;
  let grace = []; // Schonzeit je Klepi
  let attacks = 0;
  const warn = WARN * difficulty.teufel.warnung;
  const pauses = PAUSES.map((p) => p * difficulty.teufel.pause);
  const boss = {
    block, warn, stamps: [], waves: [], stage: 0, slam: 0,
    total: claims.length,
    get left() { return claims.filter((t) => t.state !== 'sorted').length; },
    get dizzy() { return boss.total > 0 && boss.left === 0; },
    get gone() { return tasks.sent; },
    update(dt, players) {
      if (!block) return [];
      const events = [];
      const all = [].concat(players);
      const player = all[attacks % all.length]; // zu zweit kommen beide abwechselnd dran
      grace = all.map((_, i) => Math.max(0, (grace[i] ?? 0) - dt));
      boss.slam = Math.max(0, boss.slam - dt);
      const stage = boss.total ? Math.min(2, Math.floor(((boss.total - boss.left) / boss.total) * 3)) : 0;
      if (stage > boss.stage && !boss.dizzy) events.push('rage');
      boss.stage = stage;
      for (const s of boss.stamps) {
        s.age += dt;
        s.fresh = false; // gilt nur im Augenblick des Aufschlags
        if (!s.down && s.age >= warn) { s.down = true; s.fresh = true; boss.slam = 0.3; }
      }
      boss.stamps = boss.stamps.filter((s) => s.age < warn + STAY);
      for (const w of boss.waves) w.r += WAVE_SPEED * cs * dt;
      boss.waves = boss.waves.filter((w) => w.r < WAVE_RANGE * cs);
      if (boss.dizzy) {
        boss.stamps = [];
        boss.waves = [];
        return events;
      }
      timer += dt;
      if (timer < pauses[boss.stage]) return events;
      timer = 0;
      attacks++;
      if (boss.stage === 2 && attacks % 2) {
        boss.waves.push({ x: block.x, z: block.z + 0.6 * cs, r: 1.2 * cs });
        return events;
      }
      const aim = (x, z, age) => boss.stamps.push({ x, z, y: block.y0, age, down: false, fresh: false });
      aim(player.pos.x, player.pos.z, 0);
      // Der zweite Stempel kommt etwas später dort herunter, wohin Klepi gerade läuft
      if (boss.stage > 0) aim(player.pos.x + player.vel.x * 0.9, player.pos.z + player.vel.z * 0.9, -0.45);
      return events;
    },
    /** Liefert 'stamp', 'ink' oder null. */
    touches({ pos, feetY, index = 0 }) {
      const hitBy = boss.stamps.some((s) => s.fresh && Math.hypot(s.x - pos.x, s.z - pos.z) < STAMP_REACH * cs) ? 'stamp' : boss.waves.some((w) => Math.abs(Math.hypot(w.x - pos.x, w.z - pos.z) - w.r) < 0.22 * cs && feetY < block.y0 + WAVE_TOP * cs) ? 'ink' : null;
      if (!hitBy || grace[index] > 0) return null;
      grace[index] = GRACE;
      if (hitBy === 'ink') boss.stamps = [];
      else boss.stamps = boss.stamps.filter((s) => s.fresh); // die übrigen treffen in diesem Augenblick noch den zweiten Klepi
      return hitBy;
    },
    restart() {
      Object.assign(boss, { stamps: [], waves: [], stage: 0, slam: 0 });
      timer = pauses[0] - CALM_START;
      grace = [];
      attacks = 0;
    },
  };
  boss.restart();
  return boss;
}
