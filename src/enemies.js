// Gegner: bisher nur der Virenboden. Spätere Gegner (Faxgerät …) bekommen hier eigene Funktionen
// mit derselben Form: update(dt), touches(player) und restart().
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
