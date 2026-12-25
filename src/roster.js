// Dienstplan aus content/dienstplan.json: wer im Team was wünscht und ob ein Plan dazu passt. Reine Logik, keine Grafik.
import { createKinds } from './tube-kinds.js';
import { difficulty } from './difficulty.js';

export const DAYS = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag' };
const ORDER = Object.keys(DAYS);
const FILE = 'content/dienstplan.json';

// Regeln eines Wunsches. Mit Tagen: value ist die Liste. Mit einer anderen Person: other ist ihr Tag, 0 bis 4.
const DAY_RULES = {
  nur: (day, value) => value.includes(ORDER[day]),
  nicht: (day, value) => !value.includes(ORDER[day]),
};
const TEAM_RULES = {
  vor: (day, other) => day < other,
  nach: (day, other) => day > other,
  direktVor: (day, other) => day === other - 1,
  direktNach: (day, other) => day === other + 1,
  nichtNeben: (day, other) => Math.abs(day - other) !== 1,
};

/** Wer ist mit seinem Tag unzufrieden? placed: Map Person -> Tag. Wünsche mit einer Person zählen erst, wenn auch sie hängt. */
export function unhappy(wishes, placed) {
  return [...placed.keys()].filter((id) => {
    const day = ORDER.indexOf(placed.get(id));
    return Object.entries(wishes[id]?.regeln ?? {}).some(([rule, value]) => (DAY_RULES[rule]
      ? !DAY_RULES[rule](day, value)
      : placed.has(value) && !TEAM_RULES[rule](day, ORDER.indexOf(placed.get(value)))));
  });
}

/** Alle Pläne, mit denen jeder zufrieden ist. */
export function solutions(wishes) {
  const found = [];
  const fill = (ids, days, placed) => {
    if (!ids.length) return void (unhappy(wishes, placed).length || found.push(Object.fromEntries(placed)));
    for (const day of days) fill(ids.slice(1), days.filter((d) => d !== day), new Map(placed).set(ids[0], day));
  };
  fill(Object.keys(wishes), ORDER, new Map());
  return found;
}

function checkWeek(wishes, ids, at) {
  if (Object.keys(wishes ?? {}).sort().join() !== [...ids].sort().join()) throw new Error(`${at}: Es braucht genau einen Wunsch je Person (${ids.join(', ')}).`);
  for (const [id, wish] of Object.entries(wishes)) {
    if (typeof wish.wunsch !== 'string' || !wish.wunsch) throw new Error(`${at}, Person „${id}“: „wunsch“ fehlt.`);
    for (const [rule, value] of Object.entries(wish.regeln ?? {})) {
      const good = DAY_RULES[rule] ? Array.isArray(value) && value.length && value.every((d) => Object.hasOwn(DAYS, d))
        : TEAM_RULES[rule] && value !== id && ids.includes(value);
      if (!good) throw new Error(`${at}, Person „${id}“: Die Regel „${rule}“ stimmt nicht. Erlaubt sind ${Object.keys(DAY_RULES).join(', ')} mit Tagen (${ORDER.join(', ')}) und ${Object.keys(TEAM_RULES).join(', ')} mit einer anderen Person.`);
    }
  }
  if (!solutions(wishes).length) throw new Error(`${at}: Mit diesen Wünschen geht kein Plan auf.`);
}

const staff = createKinds(FILE, 'Person', (id, k) => {
  if (!k.name) throw new Error(`${FILE}, Person „${id}“: „name“ fehlt.`);
});
let weeks = {}; // je Stufe eine Liste, „alle“ gilt für Stufen ohne eigene

export function setRoster(json) {
  staff.set(json);
  const ids = staff.ids();
  if (ids.length !== ORDER.length) throw new Error(`${FILE}: Unter „sorten“ müssen genau ${ORDER.length} Personen stehen, eine je Wochentag.`);
  const lists = Array.isArray(json.wochen) ? { alle: json.wochen } : json.wochen ?? {};
  if (!Object.keys(lists).length) throw new Error(`${FILE}: Unter „wochen“ fehlt mindestens eine Woche mit Wünschen.`);
  for (const [stufe, list] of Object.entries(lists)) {
    if (!Array.isArray(list) || !list.length) throw new Error(`${FILE}: Unter „wochen“, Stufe „${stufe}“, fehlt mindestens eine Woche mit Wünschen.`);
    list.forEach((week, i) => checkWeek(week, ids, `${FILE}, Stufe „${stufe}“, Woche ${i + 1}`));
  }
  weeks = lists;
}
export async function loadRoster() {
  setRoster(await staff.load());
}
export const staffIds = staff.ids;
export const staffKind = staff.get;
/** Wünsche der Woche Nummer round, danach geht es von vorn los. */
export const weekWishes = (round) => {
  const list = weeks[difficulty.id] ?? weeks.alle ?? weeks.mittel ?? Object.values(weeks)[0] ?? [];
  return list[round % list.length] ?? {};
};
/** Alle Wochen je Stufe, für die Prüfung. */
export const allWeeks = () => weeks;
