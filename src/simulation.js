// Ein Raum als Simulation: verbindet Physik, Spieler, Gegner und Aufgaben, ohne Grafik.
// Läuft im Spiel, in den automatischen Tests und im Probespiel des Editors.
import { createPhysics, STEP } from './physics.js';
import { createPlayer } from './player.js';
import { createFaxes, createPowerField, createVirusField, createWaterField } from './enemies.js';
import { createTasks } from './tasks.js';
import { createCrates } from './crates.js';
import { createHeart } from './heart.js';
import { createColdChain } from './cold-chain.js';
import { createLight, createShredders } from './shredder.js';
import { createBelts } from './belts.js';
import { createBoss } from './boss.js';
import { createMachines } from './machines.js';

const SIDE = 0.2; // zu zweit stehen die Klepis am Start so weit links und rechts der Mitte
const STILL = { x: 0, z: 0, jumpPressed: false, jumpHeld: false };

/** count: 1 oder 2 Klepis im selben Raum. */
export function createSimulation(level, count = 1) {
  const physics = createPhysics(level);
  const startOf = (i) => (count > 1 ? { ...level.start, x: level.start.x + (i ? SIDE : -SIDE) } : level.start);
  const players = Array.from({ length: count }, (_, i) => createPlayer(physics, startOf(i), i));
  const player = players[0];
  const virusField = createVirusField(level);
  const machines = createMachines(level);
  const crates = createCrates(level, physics);
  const light = createLight();
  const belts = createBelts(level);
  const heart = createHeart(level);
  const tasks = createTasks(level, virusField, machines, crates, { light, belts });
  const cold = createColdChain(level, tasks);
  const shredders = createShredders(level, tasks);
  const boss = createBoss(level, tasks);
  const platforms = [...machines.platforms, ...heart.platforms];
  const leads = tasks.items.filter((t) => t.family === 'electrode');
  const power = createPowerField(level, tasks.isPlugged);
  const faxes = createFaxes(level);
  const water = createWaterField(level, tasks.isDrained);
  let safePoints = players.map((_, i) => ({ ...startOf(i) }));
  let whose = []; // zu jedem Ereignis des letzten Schritts: welcher Klepi es ausgelöst hat

  function rememberSafePoint(p) {
    if (!p.grounded || p.groundedTime < 0.05) return;
    const block = level.blockUnder(p.pos.x, p.feetY, p.pos.z);
    if (!block || !level.isTop(block) || block.def.hazard || block.def.noSafePoint) return;
    if (block.def.wet && water.depth > 0) return;
    if ((block.def.live && !power.isSafe(block)) || faxes.exposes(block)) return;
    safePoints[p.index] = { x: block.x, y: block.y1, z: block.z };
  }

  return {
    level, physics, player, players, virusField, tasks, machines, power, faxes, water, crates, light, belts, heart, cold, shredders, boss,
    get safePoint() { return safePoints[0]; },
    /** Zu jedem Ereignis des letzten Schritts die Nummer des Klepis. */
    get whose() { return whose; },
    /** Rechnet einen festen Zeitschritt und liefert die Ereignisse. Zu zweit ist intent eine Liste, ein Eintrag je Klepi. */
    step(intent, tuning) {
      const intents = [].concat(intent);
      const events = [];
      whose = [];
      const tell = (who, ...list) => { for (const e of list) { events.push(e); whose.push(who); } };
      machines.update(STEP, water.depth < 1);
      tell(0, ...crates.update(STEP, players, intents, tasks.openGates).map((e) => (e.type === 'stored' ? tasks.stored(e.crate) : e.type)));
      heart.update(STEP, leads.length ? leads.filter((t) => t.state === 'sorted').length / leads.length : 0.5);
      for (const p of players) {
        p.flow = belts.flow(p);
        p.step(STEP, intents[p.index] ?? STILL, tuning, platforms);
      }
      physics.step();
      virusField.update(STEP);
      power.update(STEP);
      water.update(STEP);
      tell(0, ...faxes.update(STEP, players));
      for (const p of players) {
        tasks.use(p.index);
        tell(p.index, ...tasks.update(p), ...cold.update(STEP, p));
      }
      shredders.update(STEP, players, tell);
      tell(0, ...boss.update(STEP, players));
      light.update(STEP);
      physics.setOpenGates(tasks.openGates);
      if (tasks.done) return events;
      for (const p of players) {
        const back = () => p.respawn(crates.clear(safePoints[p.index]), intents[p.index]);
        const struck = boss.touches(p);
        if (virusField.touches(p)) {
          back();
          tell(p.index, 'virus');
        } else if (power.touches(p)) {
          back();
          tell(p.index, 'shock');
        } else if (water.touches(p)) {
          back();
          tell(p.index, 'splash');
        } else if (faxes.touches(p)) {
          back();
          tasks.use(p.index);
          tell(p.index, tasks.faxHit());
        } else if (struck) {
          back();
          tell(p.index, struck);
        } else if (p.pos.y < -5) {
          back();
          tell(p.index, 'fell');
        } else {
          rememberSafePoint(p);
        }
      }
      return events;
    },
    restart() {
      safePoints = players.map((_, i) => ({ ...startOf(i) }));
      whose = [];
      virusField.restart();
      tasks.restart();
      physics.setOpenGates(tasks.openGates);
      machines.restart();
      crates.restart();
      power.restart();
      faxes.restart();
      water.restart();
      for (const part of [light, belts, heart, cold, shredders, boss]) part.restart();
      for (const p of players) {
        p.respawn(safePoints[p.index]);
        p.heading = Math.PI;
      }
    },
    dispose: () => physics.dispose(),
  };
}
