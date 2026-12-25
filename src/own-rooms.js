// Eigene Räume: im Level-Editor gebaut oder als Datei geladen, gespeichert nur in diesem Browser.
// Spiel und Editor teilen sich diese Liste.
import { inspectLevel } from './level-loader.js';
import { MAX_SIZE, formatLevel } from './editor/document.js';
import { savedRooms } from './storage.js';

const PREFIX = 'eigen-';
/** Zum Raumthema gehört die Musik des Raums, aus dem es stammt. Nur zwei heißen anders. */
const MUSIC = { keller: 'aktenkeller', digital: 'systemcheck' };
export const musicOfTheme = (theme) => MUSIC[theme] ?? theme;
export const isOwn = (id) => typeof id === 'string' && id.startsWith(PREFIX);

const newId = () => `${PREFIX}${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

export const ownRooms = {
  /** [{ id, json, zeit }], der zuletzt geänderte zuerst. */
  list: () => savedRooms.load().sort((a, b) => b.zeit - a.zeit),
  get: (id) => savedRooms.load().find((r) => r.id === id) ?? null,
  /** Legt einen Raum an oder überschreibt den mit dieser Kennung. Liefert die Kennung oder null, wenn der Browser nicht speichern kann. */
  save(json, id = null) {
    const entry = { id: id ?? newId(), json, zeit: Date.now() };
    return savedRooms.save([...savedRooms.load().filter((r) => r.id !== entry.id), entry]) ? entry.id : null;
  },
  remove: (id) => savedRooms.save(savedRooms.load().filter((r) => r.id !== id)),
  /** Nimmt den Inhalt einer Level-Datei auf. Liefert { id, known, problems }: id null heißt nicht aufgenommen, known heißt, genau dieser Raum war schon da. */
  add(json) {
    const { level, problems } = inspectLevel(json);
    if (!level) return { id: null, problems };
    if (level.width > MAX_SIZE || level.depth > MAX_SIZE) return { id: null, problems: [`Der Raum ist ${level.width} mal ${level.depth} Felder groß, erlaubt sind höchstens ${MAX_SIZE} pro Seite.`] };
    const text = formatLevel(json);
    const twin = savedRooms.load().find((r) => formatLevel(r.json) === text);
    if (twin) return { id: twin.id, known: true, problems };
    const id = ownRooms.save(json);
    return { id, problems: id ? problems : ['Der Browser hat keinen Platz mehr oder erlaubt das Speichern nicht.'] };
  },
};
