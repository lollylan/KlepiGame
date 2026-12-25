// Punkte und Bestenliste. Die Regeln stehen in content/spiel.json unter „punkte“, der Faktor je Stufe in content/stufen.json.
import { runScores, savedScores } from './storage.js';

export const PLACES = 10;
const NORMAL = { raum: 5000, proSekunde: 5, proPatzer: 250, mindestens: 500 };

/** Punkte für einen geschafften Raum: Grundwert minus Zeit und Patzer, mal Faktor der Stufe. */
export function roomScore(rules, factor, seconds, slips) {
  const r = { ...NORMAL, ...rules };
  const zeit = Math.round(seconds * r.proSekunde);
  const patzer = slips * r.proPatzer;
  const punkte = Math.round(Math.max(r.mindestens, r.raum - zeit - patzer) * factor);
  return { zeit, patzer, faktor: factor, punkte };
}

/** Merkt sich je Raum das beste Ergebnis dieses Durchgangs. Liefert, ob es besser war als bisher. */
export function recordRoom(roomId, points) {
  const run = runScores.load();
  if ((run.raeume[roomId] ?? -1) >= points) return false;
  run.raeume[roomId] = points;
  runScores.save(run);
  return true;
}
/** Summe der besten Ergebnisse dieser Räume im laufenden Durchgang. */
export const runTotal = (roomIds) => roomIds.reduce((sum, id) => sum + (runScores.load().raeume[id] ?? 0), 0);

const sorted = (list) => [...list].sort((a, b) => b.punkte - a.punkte || a.zeit - b.zeit).slice(0, PLACES);

export const table = {
  /** [{ id, name, punkte, stufe, zeit }], der beste Eintrag zuerst. */
  list: () => sorted(savedScores.load()),
  /** Der Eintrag dieses Durchgangs, falls er noch auf der Liste steht. */
  mine: () => table.list().find((e) => e.id === runScores.load().eintrag) ?? null,
  /** Platz (ab 1), den diese Punktzahl bekäme. 0: Sie reicht nicht für die Liste. */
  place(points) {
    const at = table.list().findIndex((e) => points > e.punkte);
    const place = at < 0 ? table.list().length + 1 : at + 1;
    return points > 0 && place <= PLACES ? place : 0;
  },
  /** Trägt den laufenden Durchgang ein. Liefert die Kennung des Eintrags. */
  add(name, punkte, stufe) {
    const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
    savedScores.save(sorted([...savedScores.load(), { id, name, punkte, stufe, zeit: Date.now() }]));
    runScores.save({ ...runScores.load(), eintrag: id });
    return id;
  },
  /** Der Durchgang ist besser geworden: Sein Eintrag bekommt die neue Punktzahl. */
  raise(id, punkte) {
    savedScores.save(sorted(savedScores.load().map((e) => (e.id === id ? { ...e, punkte } : e))));
  },
};
