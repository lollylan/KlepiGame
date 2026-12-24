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

export function createSimulation(level) {
  const physics = createPhysics(level);
  const player = createPlayer(physics, level.start);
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
  let safePoint = { ...level.start };

  function rememberSafePoint() {
    if (!player.grounded || player.groundedTime < 0.05) return;
    const block = level.blockUnder(player.pos.x, player.feetY, player.pos.z);
    if (!block || !level.isTop(block) || block.def.hazard || block.def.noSafePoint) return;
    if (block.def.wet && water.depth > 0) return;
    if ((block.def.live && !power.isSafe(block)) || faxes.exposes(block)) return;
    safePoint = { x: block.x, y: block.y1, z: block.z };
  }

  return {
    level, physics, player, virusField, tasks, machines, power, faxes, water, crates, light, belts, heart, cold, shredders, boss,
    get safePoint() { return safePoint; },
    /** Rechnet einen festen Zeitschritt und liefert die Ereignisse. */
    step(intent, tuning) {
      machines.update(STEP, water.depth < 1);
      const pushed = crates.update(STEP, player, intent, tasks.openGates).map((e) => (e.type === 'stored' ? tasks.stored(e.crate) : e.type));
      heart.update(STEP, leads.length ? leads.filter((t) => t.state === 'sorted').length / leads.length : 0.5);
      player.flow = belts.flow(player);
      player.step(STEP, intent, tuning, platforms);
      physics.step();
      virusField.update(STEP);
      power.update(STEP);
      water.update(STEP);
      const events = [...pushed, ...faxes.update(STEP, player), ...tasks.update(player), ...cold.update(STEP, player), ...shredders.update(STEP, player), ...boss.update(STEP, player)];
      light.update(STEP);
      const struck = boss.touches(player);
      physics.setOpenGates(tasks.openGates);
      if (tasks.done) return events;
      if (virusField.touches(player)) {
        player.respawn(crates.clear(safePoint), intent);
        events.push('virus');
      } else if (power.touches(player)) {
        player.respawn(crates.clear(safePoint), intent);
        events.push('shock');
      } else if (water.touches(player)) {
        player.respawn(crates.clear(safePoint), intent);
        events.push('splash');
      } else if (faxes.touches(player)) {
        player.respawn(crates.clear(safePoint), intent);
        events.push(tasks.faxHit());
      } else if (struck) {
        player.respawn(crates.clear(safePoint), intent);
        events.push(struck);
      } else if (player.pos.y < -5) {
        player.respawn(crates.clear(safePoint), intent);
        events.push('fell');
      } else {
        rememberSafePoint();
      }
      return events;
    },
    restart() {
      safePoint = { ...level.start };
      virusField.restart();
      tasks.restart();
      physics.setOpenGates(tasks.openGates);
      machines.restart();
      crates.restart();
      power.restart();
      faxes.restart();
      water.restart();
      for (const part of [light, belts, heart, cold, shredders, boss]) part.restart();
      player.respawn(safePoint);
      player.heading = Math.PI;
    },
    dispose: () => physics.dispose(),
  };
}
