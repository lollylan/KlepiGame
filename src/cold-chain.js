// Impfzimmer: Ein getragener Impfstoff wird wärmer, Heizlüfter beschleunigen das, Kühlakkus kühlen. Reine Logik, keine Grafik.
import { coldSettings } from './room-kinds.js';
import { difficulty } from './difficulty.js';

export const HEAT_RANGE = 2.3; // so weit bläst ein Heizlüfter, in Feldern
const PACK_REACH = 0.75;
const PACK_PAUSE = 7;          // so lange ist ein Kühlakku nach dem Benutzen weg

export function createColdChain(level, tasks) {
  const cs = level.cellSize;
  const heaters = level.blocks.filter((b) => b.type === 'heater');
  const packs = level.blocks.filter((b) => b.type === 'coolPack').map((block) => ({ block, away: 0 }));
  const near = ({ pos, feetY }, b, reach) => Math.hypot(pos.x - b.x, pos.z - b.z) < reach * cs && feetY > b.y0 - 0.6 * cs && feetY < b.y0 + 1.2 * cs;
  let item = null;
  const cold = {
    packs,
    temperature: null, // Grad Celsius, null heißt: Er trägt keinen Impfstoff
    heated: false,
    update(dt, player) {
      for (const p of packs) p.away = Math.max(0, p.away - dt);
      const carried = tasks.carried?.family === 'vaccine' ? tasks.carried : null;
      if (carried !== item) { item = carried; cold.temperature = carried ? coldSettings.start : null; }
      cold.heated = false;
      if (!carried) return [];
      cold.heated = heaters.some((h) => near(player, h, HEAT_RANGE));
      cold.temperature += (coldSettings.jeSekunde + (cold.heated ? coldSettings.heizung : 0)) * difficulty.waerme * dt;
      const events = [];
      const pack = packs.find((p) => !p.away && near(player, p.block, PACK_REACH));
      if (pack) {
        pack.away = PACK_PAUSE;
        cold.temperature -= coldSettings.kuehlakku;
        events.push('cooled');
      }
      const lost = cold.temperature > coldSettings.max ? 'tooWarm' : cold.temperature < coldSettings.min ? 'frozen' : null;
      if (!lost) return events;
      tasks.drop();
      item = cold.temperature = null;
      return [lost];
    },
    restart() {
      item = cold.temperature = null;
      cold.heated = false;
      for (const p of packs) p.away = 0;
    },
  };
  return cold;
}
