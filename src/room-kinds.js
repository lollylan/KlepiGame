// Sorten der neueren Räume aus content/: Elektroden, Impfstoffe, Akten, Stationen der Aufbereitung und Korrekturen der Abrechnung.
import { createKinds } from './tube-kinds.js';
import { checkLetters } from './diagnosis-kinds.js';
import { LEADS } from './heart.js';

/** Bilder auf den Schildern der Stationen, gezeichnet in office-view.js. */
const STATION_PICTURES = ['tropfen', 'schild', 'lupe', 'paket', 'dampf'];
const REPAIR_PICTURES = ['karte', 'befund', 'doppelt', 'kalender'];
const need = (file, id, ok, text) => { if (!ok) throw new Error(`${file}, Sorte „${id}“: ${text}`); };

const LEAD_FILE = 'content/elektroden.json';
export const leadKinds = createKinds(LEAD_FILE, 'Elektrode', (id, k) => {
  need(LEAD_FILE, id, Object.hasOwn(LEADS, id), `Unbekanntes Kürzel. Erlaubt sind: ${Object.keys(LEADS).join(', ')}.`);
  need(LEAD_FILE, id, k.ort && k.tipp, '„ort“ und „tipp“ dürfen nicht fehlen.');
});

export const vaccineKinds = createKinds('content/impfstoffe.json', 'Impfstoffsorte');
/** Temperaturen in Grad Celsius, je Sekunde und je Kühlakku. */
export const coldSettings = { start: 5, min: 2, max: 8, jeSekunde: 0.4, heizung: 1.3, kuehlakku: 2.5 };

const RECORD_FILE = 'content/akten.json';
export const recordKinds = createKinds(RECORD_FILE, 'Akte', (id, k) => {
  need(RECORD_FILE, id, typeof k.behalten === 'boolean', '„behalten“ muss true oder false sein.');
  need(RECORD_FILE, id, k.text && k.tipp, '„text“ und „tipp“ dürfen nicht fehlen.');
});
/** {-14} wird zum Jahr vor 14 Jahren. */
export const fillYears = (text, year = new Date().getFullYear()) => text.replace(/\{-(\d+)\}/g, (_, n) => year - Number(n));

const STATION_FILE = 'content/aufbereitung.json';
export const stationKinds = createKinds(STATION_FILE, 'Station', (id, k) => {
  need(STATION_FILE, id, STATION_PICTURES.includes(k.bild), `„bild“ muss eines davon sein: ${STATION_PICTURES.join(', ')}.`);
});
let instruments = [];
/** look zählt ab 1. */
export const instrumentName = (look = 1) => instruments[look - 1] ?? 'Instrument';

const REPAIR_FILE = 'content/korrekturen.json';
export const repairKinds = createKinds(REPAIR_FILE, 'Korrektur', checkLetters(REPAIR_FILE, REPAIR_PICTURES));

export async function loadRoomKinds() {
  const [, vaccines, , stations] = await Promise.all([leadKinds.load(), vaccineKinds.load(), recordKinds.load(), stationKinds.load(), repairKinds.load()]);
  for (const key of Object.keys(coldSettings)) if (Number.isFinite(vaccines.temperatur?.[key])) coldSettings[key] = vaccines.temperatur[key];
  instruments = stations.instrumente ?? [];
}
