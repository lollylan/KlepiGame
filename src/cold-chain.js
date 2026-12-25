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
  let hands = []; // je Klepi: { item, temperature, heated }
  const hand = (index) => (hands[index] ??= { item: null, temperature: null, heated: false });
  const cold = {
    packs,
    /** Grad Celsius, null heißt: Niemand trägt einen Impfstoff. Zu zweit zählt der wärmere. */
    get temperature() { return hands.reduce((most, h) => (h?.temperature != null && (most === null || h.temperature > most) ? h.temperature : most), null); },
    get heated() { return hands.some((h) => h?.heated); },
    /** Temperatur dessen, was dieser Klepi trägt. */
    of: (index) => hand(index),
    /** Vorher muss tasks.use() auf diesen Klepi zeigen. */
    update(dt, player) {
      const who = player.index ?? 0;
      const h = hand(who);
      if (who === 0) for (const p of packs) p.away = Math.max(0, p.away - dt);
      const carried = tasks.carried?.family === 'vaccine' ? tasks.carried : null;
      if (carried !== h.item) { h.item = carried; h.temperature = carried ? coldSettings.start : null; }
      h.heated = false;
      if (!carried) return [];
      h.heated = heaters.some((x) => near(player, x, HEAT_RANGE));
      h.temperature += (coldSettings.jeSekunde + (h.heated ? coldSettings.heizung : 0)) * difficulty.waerme * dt;
      const events = [];
      const pack = packs.find((p) => !p.away && near(player, p.block, PACK_REACH));
      if (pack) {
        pack.away = PACK_PAUSE;
        h.temperature -= coldSettings.kuehlakku;
        events.push('cooled');
      }
      const lost = h.temperature > coldSettings.max ? 'tooWarm' : h.temperature < coldSettings.min ? 'frozen' : null;
      if (!lost) return events;
      tasks.drop();
      h.item = h.temperature = null;
      h.heated = false;
      return [lost];
    },
    restart() {
      hands = [];
      for (const p of packs) p.away = 0;
    },
  };
  return cold;
}
