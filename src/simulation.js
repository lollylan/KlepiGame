// Ein Raum als Simulation: verbindet Physik, Spieler, Gegner und Aufgaben, ohne Grafik.
// Läuft im Spiel, in den automatischen Tests und im Probespiel des Editors.
import { createPhysics, STEP } from './physics.js';
import { createPlayer } from './player.js';
import { createVirusField } from './enemies.js';
import { createTasks } from './tasks.js';
import { createMachines } from './machines.js';

export function createSimulation(level) {
  const physics = createPhysics(level);
  const player = createPlayer(physics, level.start);
  const virusField = createVirusField(level);
  const machines = createMachines(level);
  const tasks = createTasks(level, virusField, machines);
  let safePoint = { ...level.start };

  function rememberSafePoint() {
    if (!player.grounded || player.groundedTime < 0.05) return;
    const block = level.blockUnder(player.pos.x, player.feetY, player.pos.z);
    if (!block || !level.isTop(block) || block.def.hazard || block.def.noSafePoint) return;
    safePoint = { x: block.x, y: block.y1, z: block.z };
  }

  return {
    level, physics, player, virusField, tasks, machines,
    get safePoint() { return safePoint; },
    /** Rechnet einen festen Zeitschritt und liefert die Ereignisse. */
    step(intent, tuning) {
      machines.update(STEP);
      player.step(STEP, intent, tuning, machines.platforms);
      physics.step();
      virusField.update(STEP);
      const events = tasks.update(player);
      if (virusField.touches(player)) {
        player.respawn(safePoint, intent);
        events.push('virus');
      } else if (player.pos.y < -5) {
        player.respawn(safePoint, intent);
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
      machines.restart();
      player.respawn(safePoint);
      player.heading = Math.PI;
    },
    dispose: () => physics.dispose(),
  };
}
