// Einstieg: lädt Inhalte und verbindet die Module. Spielregeln stehen in simulation.js.
import * as THREE from 'three';
import { initPhysics, STEP } from './physics.js';
import { inspectLevel, loadLevel, parseLevel } from './level-loader.js';
import { isOwn, musicOfTheme, ownRooms } from './own-rooms.js';
import { fileNameFor, pickFile, saveFile } from './editor/files.js';
import { formatLevel } from './editor/document.js';
import { createSimulation } from './simulation.js';
import { createLevelView } from './level-view.js';
import { createVirusView } from './enemies-view.js';
import { createRobotView } from './robot-view.js';
import { createFollowCamera } from './camera.js';
import { createInput } from './input.js';
import { createTouch } from './touch.js';
import { createUi, showError } from './ui.js';
import { createTutorial } from './tutorial.js';
import { farewellLength, speakerAt } from './front-view.js';
import { createSettings, createTuning, progress, runScores, savedScores, seenFilms } from './storage.js';
import { startLoop } from './loop.js';
import { robotShadow, robotShadow2 } from './shapes.js';
import { createDuel } from './duel.js';
import { createLighting } from './lighting.js';
import { createAudio } from './audio.js';
import { createEffects } from './effects.js';
import { createFilm } from './film.js';
import { createMenu } from './menu.js';
import { recordRoom, roomScore, runTotal, table } from './highscore.js';
import { createScoresView } from './scores-view.js';
import { WARN_TIME } from './enemies.js';
import { difficulties, difficulty, levelPath, loadDifficulties, setDifficulty } from './difficulty.js';
import { cableKind, loadCableKinds } from './cable-kinds.js';
import { crateKind, loadCrateKinds } from './crate-kinds.js';
import { diagnosisKind, loadDiagnosisKinds } from './diagnosis-kinds.js';
import { formKind, loadFormKinds } from './form-kinds.js';
import { DAYS, loadRoster, staffKind, weekWishes } from './roster.js';
import { loadTubeKinds, tubeKind } from './tube-kinds.js';
import { coldSettings, fillYears, instrumentName, leadKinds, loadRoomKinds, recordKinds, repairKinds, stationKinds, vaccineKinds } from './room-kinds.js';

// Je Aufgabenart die passenden Einträge aus texte.json, Abschnitt „meldungen“
const LINES = {
  tube: { take: 'mitgenommen', put: 'einsortiert', wrong: 'falscherStaender', all: 'alleEinsortiert', open: 'verschlossen', kind: tubeKind },
  cable: { take: 'kabelGenommen', put: 'eingesteckt', wrong: 'falscheBuchse', all: 'alleEingesteckt', open: 'kabelFehlen', kind: cableKind },
  form: { put: 'abgeheftet', all: 'alleAbgeheftet', open: 'formulareFehlen', kind: formKind },
  letter: { take: 'briefGenommen', put: 'briefEinsortiert', wrong: 'falscheDiagnose', all: 'alleBriefe', open: 'briefeFehlen', kind: diagnosisKind },
  shift: { take: 'schildGenommen', put: 'planSteht', all: 'planFertig', open: 'planLuecken', kind: staffKind },
  crate: { put: 'eingeraeumt', all: 'alleEingeraeumt', open: 'kartonsFehlen', kind: crateKind },
  plunger: { take: 'poempelGenommen', put: 'freigepoempelt', all: 'alleFrei', open: 'kloVerstopft' },
  powerCell: { take: 'akkuGenommen', put: 'akkuLaedt', all: 'alleAkkus', open: 'akkuFehlt' },
  electrode: { take: 'elektrodeGenommen', put: 'elektrodeKlebt', wrong: 'falscherPlatz', all: 'alleElektroden', open: 'elektrodenFehlen', kind: leadKinds.get },
  vaccine: { take: 'impfstoffGenommen', put: 'impfstoffKalt', all: 'alleImpfstoffe', open: 'impfstoffeFehlen', kind: vaccineKinds.get },
  record: { take: 'akteGenommen', put: 'akteArchiviert', wrong: 'falscheAkte', all: 'alleAkten', open: 'aktenFehlen', kind: recordKinds.get },
  instrument: { take: 'instrumentGenommen', put: 'instrumentFertig', wrong: 'falscheStation', all: 'alleInstrumente', open: 'instrumenteFehlen' },
  claim: { take: 'fehlerGenommen', put: 'fehlerBehoben', wrong: 'falscheKorrektur', all: 'allesKorrigiert', open: 'fehlerUebrig', kind: repairKinds.get },
  send: { put: 'gesendet', all: 'gesendet', open: 'sendenFehlt' },
  magazine: { put: 'zeitschriftenAbgelegt', all: 'alleZeitschriften', open: 'zeitschriftenFehlen' },
};
const COUNTED = ['letter', 'electrode', 'record', 'instrument', 'claim']; // hier stehen Fehlgriffe auf dem Abschlusszettel, und die Karte zeigt danach einen Tipp
const nameOf = ({ family, kind, block }) => (family === 'instrument' ? instrumentName(block.params.look) : LINES[family].kind?.(kind).name);
/** Fachsatz zum Anhängen an die Meldung line. Nennt sie den Gegenstand nicht, steht sein Name davor, außer bei Elektroden, deren Sätze ihn schon enthalten. Leer, solange der Satz fehlt oder Platzhalter ist. */
const factOf = ({ family, kind }, line) => {
  const wofuer = LINES[family].kind?.(kind)?.wofuer;
  if (!wofuer || wofuer.startsWith('[PLATZHALTER')) return '';
  return line.includes('{name}') || family === 'electrode' ? ` ${wofuer}` : ` {name}: ${wofuer}`;
};
const PLAN_EVENTS = ['placed', 'swapped', 'takenDown', 'grumble', 'faxCard']; // danach sieht der Dienstplan anders aus
const BOOT_ZOOM = 1.1;  // Sekunden, die die Kamera in Klepis Gesicht fliegt
const WORLD = 34;       // Radius, bei dem das ganze Trainingsprogramm zu sehen ist
const NO_INTENT = { x: 0, z: 0, jumpPressed: false, jumpHeld: false };
const TINT = '#ffc531'; // Gehäuse des zweiten Klepis
const WIDE = 0.8;       // zu zweit: so viel weiter geht die Kamera je Meter Abstand der beiden zurück
const DEEP = 1.4;       // dasselbe für den Abstand in die Tiefe
const FRONT = 0.06;     // so weit rückt die Mitte je Meter Tiefe zum Klepi, der näher an der Kamera steht
const TILT = 3.5;       // Grad, die die Kamera je Meter Tiefe (und je Meter, den sie nicht zurückkann) steiler schaut
const TILT_MAX = 72;
const NEAR = 5;

async function loadJson(path) {
  const response = await fetch(new URL(`../${path}`, import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Datei ${path} nicht gefunden (HTTP ${response.status}).`);
  try {
    return JSON.parse(await response.text());
  } catch (error) {
    throw new Error(`Die Datei ${path} ist kein gültiges JSON. Oft fehlt ein Komma oder ein Anführungszeichen.\nMeldung: ${error.message}`);
  }
}

function createRenderer(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    throw new Error('Dieser Browser kann keine 3D-Grafik anzeigen (WebGL 2). Bitte einen aktuellen Browser verwenden und dort die Hardwarebeschleunigung einschalten.');
  }
  return renderer;
}

/** Probespiel: Der Editor zeigt das Spiel in einem Rahmen und reicht den Raum direkt herein. */
function findProbe() {
  if (window.parent === window || !new URLSearchParams(location.search).has('probe')) return null;
  return window.parent.editorProbe ?? null;
}

/** Duell: Das Spiel läuft zweimal nebeneinander, je in einem Rahmen. duel.js reicht jedem seinen Platz herein. */
function findSeat() {
  const index = new URLSearchParams(location.search).get('duell');
  if (window.parent === window || index === null) return null;
  return window.parent.klepiDuell?.join(Number(index)) ?? null;
}

async function main() {
  const seat = findSeat();
  const probe = findProbe() ?? seat; // ein Platz im Duell verhält sich wie ein Probespiel: kein Menü, keine Filme, kein Spielstand
  const canvas = document.getElementById('scene');
  const renderer = createRenderer(canvas);
  const [game, texts, learning, defaults, index, films] = await Promise.all([
    loadJson('content/spiel.json'), loadJson('content/texte.json'), loadJson('content/lernen.json'),
    loadJson('content/spielgefuehl.json'), loadJson('levels/index.json'), loadJson('content/filme.json'), initPhysics(), loadTubeKinds(), loadCableKinds(), loadFormKinds(), loadCrateKinds(), loadDiagnosisKinds(), loadRoster(), loadRoomKinds(), loadDifficulties(),
  ]);
  const robot = await createRobotView(game.figur, seat?.index === 1 ? TINT : null);
  let robot2 = null; // der zweite Klepi, entsteht beim ersten Spiel zu zweit
  const tuning = createTuning(defaults);
  const ui = createUi(texts, learning, tuning);
  const input = createInput(canvas);
  if (seat) input.setMode(`seat${seat.index}`);
  createTouch(input, canvas, texts.anzeige);
  /** Hinweis mit Tasten: Auf dem Touchscreen stehen dort die Bedienelemente und, wo nötig, ein eigener Satz. */
  const coachFor = (step) => (input.device === 'touch' ? { ...step, gamepad: step.touchTaste ?? '', text: step.touch ?? step.text } : step);
  const noKeys = () => input.device !== 'keys';
  const settings = createSettings();
  if (seat) settings.values.musik = 0; // die Musik spielt das Fenster drumherum, sonst liefe sie doppelt
  // Die Stufe aus den Einstellungen, zum Testen auch index.html?stufe=schwer
  progress.use(setDifficulty(new URLSearchParams(location.search).get('stufe') || settings.values.stufe));
  const audio = createAudio(settings);
  const film = createFilm(films, settings, audio);
  const scoresView = createScoresView(texts, audio, (id) => {
    const name = (key) => difficulties().find((d) => d.id === key)?.name ?? key;
    return id?.startsWith('koop-') ? texts.zuZweit.stufe.replace('{stufe}', name(id.slice(5))) : name(id);
  }, () => input.device === 'touch');

  const scene = new THREE.Scene();
  scene.add(robot.root);
  const lighting = createLighting(renderer, scene, settings);
  lighting.shade(robot.root);
  const effects = createEffects(scene);

  // ---------- Räume ----------
  const rooms = index.rooms.map((file) => ({ file, id: file.replace(/\.json$/, '') }));
  // Der Systemcheck steht oben auf der Liste. Erst danach (oder nach Überspringen) sind die Aufgaben frei.
  const checkRoom = index.tutorial ? { file: index.tutorial, id: index.tutorial.replace(/\.json$/, '') } : null;
  // Der Systemcheck hat zwei Räume: Die Bühne ist die echte Praxis (Abschied und Aufwachen), geübt wird im Trainingsprogramm.
  const stageFile = checkRoom && index.intro;
  const wish = new URLSearchParams(location.search).get('raum'); // z. B. index.html?raum=labor zum Testen
  let duo = false; // zwei Klepis spielen zusammen: eigener Spielstand, kein Systemcheck
  const isBooted = () => duo || !checkRoom || !!progress.check() || rooms.some((r) => r.id === wish);
  // Hinweis und Auftrag dürfen im Raum selbst stehen, dann passen sie zu genau diesem Aufbau
  const textOf = (id) => (room?.own && room.id === id ? { ...texts.eigenerRaum, name: room.name, aufgabe: room.name, ...room.texts }
    : { name: id, ...texts.raeume[id], ...(room?.id === id && !room.stage ? room.texts : {}) });
  const finishedRooms = () => rooms.filter((r) => progress.parts().includes(r.id));
  let room = null; // { id, stage, sim, levelView, virusView }

  function enter(level, id = level.id, stage = false) {
    if (room) {
      scene.remove(room.levelView.group, room.virusView.group);
      room.levelView.dispose();
      room.virusView.dispose();
      room.sim.dispose();
    }
    const sim = createSimulation(level, duo && !stage ? 2 : 1);
    room = { id, stage, sim, duo, own: isOwn(id), name: level.name, theme: level.theme, texts: level.texts, stufe: difficulty.id, levelView: createLevelView(level), virusView: createVirusView(level, sim.virusField) };
    scene.add(room.levelView.group, room.virusView.group);
    lighting.enter(level, room.levelView.group);
    lighting.shade(room.virusView.group, false); // hunderte Viren: Ihre Schatten sähe man kaum
    ui.setDigital(level.theme === 'digital');
    effects.clear();
    effects.setMotes(level.theme !== 'digital');
    audio.music(state === 'menu' ? 'menue' : musicOf(id, stage));
    if (stage) setStage(sim);
    robot.setAwake(!stage, true);
    intro = 0;
    reveal = revealGoal = WORLD;
    offerRooms();
    clockStart = toMinutes(textOf(id).uhrStart ?? '18:00');
    played = 0;
  }
  /** In der echten Praxis schaut Klepi zur Kamera, und die Liste leuchtet erst, wenn er wach ist. */
  function setStage(sim) {
    sim.player.heading = 0.35;
    sim.tasks.hold = true;
  }
  /** Lädt einen Raum für den Startzettel. Beim Systemcheck ist das die Bühne. */
  async function show(target) {
    const stage = target === checkRoom && !!stageFile;
    enter(await loadLevel(stage ? stageFile : target === checkRoom ? target.file : levelPath(target.file)), target.id, stage);
  }
  let loading = false;
  /** Lädt einen Raum; done läuft danach. Ein zweiter Klick währenddessen zählt nicht. */
  async function open(target, done) {
    if (loading) return;
    loading = true;
    try {
      if (room?.id !== target.id || room.stufe !== difficulty.id || room.duo !== duo) await show(target);
      done?.();
    } catch (error) {
      fail(error);
    } finally {
      loading = false;
    }
  }
  /** Die Aufgabenliste: ein Eintrag je Raum, die Reihenfolge ist frei. */
  function fail(error) {
    showError(error);
    console.error(error);
  }
  // Der Endgegner wartet, bis alles andere abgehakt ist. Mit ?raum=… kommt man zum Testen trotzdem hin
  const finale = rooms.find((r) => r.file === index.finale);
  const finaleClosed = () => !!finale && finale.id !== wish && !finishedRooms().includes(finale) && rooms.some((r) => r !== finale && !finishedRooms().includes(r));
  const listTasks = () => {
    const points = runScores.load().raeume;
    return rooms.map((r) => ({ id: r.id, ...textOf(r.id), done: finishedRooms().includes(r), last: r === finale && finaleClosed(), punkte: points[r.id] ?? null }));
  };
  const listAll = () => [
    ...(checkRoom && !duo ? [{ id: checkRoom.id, ...textOf(checkRoom.id), done: progress.check() === 'fertig' }] : []),
    ...listTasks().map((t) => ({ ...t, locked: !isBooted() || t.last })),
  ];
  const roomById = (id) => [checkRoom, ...rooms].find((r) => r?.id === id);
  function offerRooms() {
    ui.setRoom(textOf(room.id));
    ui.setTaskList(listAll(), room.id, (id) => open(roomById(id)), !isBooted());
  }

  const follow = createFollowCamera((...args) => room.sim.physics.cameraClearance(...args));
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    follow.resize(innerWidth / innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  const toMinutes = (text) => text.split(':').reduce((h, m) => Number(h) * 60 + Number(m), 0);
  const clockEnd = toMinutes(game.uhrEnde) || 1439;
  let clockStart = 1080;

  let state = 'menu'; // menu, farewell, boot, playing, finished
  let paused = false;
  let played = 0;
  let time = 0;
  let virusHits = 0;
  let wrongRacks = 0;
  let sortedCount = 0;
  let letterRound = 0;    // welcher von mehreren Briefen je Diagnose (oder welche Woche im Dienstplan) diesmal dran ist
  const hinted = new Set(); // Briefe, die schon einmal falsch lagen: Dort steht jetzt der Tipp
  let wasAiring = false;
  let groundY = 0; // Höhe der letzten Standfläche, dort liegt das Kabel
  let controls = null;
  let tutorial = null;    // nur im Systemcheck
  let coachKey = '';
  let intro = 0;          // Sekunden seit Beginn des Abschieds, Infinity heißt: Das Team ist gegangen
  let zoom = 0;           // 0 bis 1: Flug in Klepis Gesicht
  let reveal = WORLD;     // Radius der sichtbaren Welt im Trainingsprogramm
  let revealGoal = WORLD;
  let skipPause = null;
  let frame = 0;          // Dauer des letzten Bildes
  let intent = NO_INTENT;
  let intent2 = NO_INTENT;             // zu zweit: der zweite Klepi
  let groundY2 = 0;
  const shown2 = new THREE.Vector3();
  const feet2 = new THREE.Vector3();
  const middle = new THREE.Vector3();  // zwischen beiden, dorthin schaut die Kamera
  const pair = { grounded: true };
  const shown = new THREE.Vector3(); // Position zwischen zwei Rechenschritten, für ruckelfreie Anzeige
  const minutes = () => Math.min(clockEnd, clockStart + played * game.spielminutenProSekunde);

  const eye = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  const from = new THREE.Vector3();
  const lookingAt = new THREE.Vector3();
  /** Kamera in der echten Praxis: neben dem Zettel, beim Abschied näher dran, zuletzt in Klepis Gesicht. */
  function stageCamera() {
    const { x, z } = room.sim.level.start;
    const telling = state === 'farewell' || state === 'boot';
    if (telling) {
      eye.set(x + 2.6, 3.6, z + 6.4);
      gaze.set(x + 2.4, 1, z - 1.2);
    } else {
      eye.set(x - 1.4 + Math.sin(time * 0.15) * 0.5, 7.4, z + 8.3);
      gaze.set(x - 0.6, 0.2, z - 1.3);
    }
    if (zoom > 0) {
      const t = zoom * zoom * (3 - 2 * zoom);
      const { heading } = room.sim.player;
      eye.lerp(from.set(x + Math.sin(heading) * 0.75, 1, z + Math.cos(heading) * 0.75), t);
      gaze.lerp(from.set(x, 0.95, z), Math.min(1, t * 1.6));
    }
    // Zwischen Zettel und Abschied fährt die Kamera, sonst steht sie
    const follows = state === 'farewell' && intro < 2.5 ? 1 - Math.exp(-frame * 3) : 1;
    follow.camera.position.lerp(eye, follows);
    lookingAt.lerp(gaze, follows);
    follow.camera.lookAt(lookingAt);
  }

  const showTubes = () => ui.setTubes(tutorial ? [] : room.sim.tasks.items);
  /** Was auf der Karte zum getragenen Ding steht. null: Es gibt nichts zu lesen. */
  function cardOf(item) {
    const say = texts.anzeige;
    const hint = (tipp) => (difficulty.tipps === 'sofort' || (difficulty.tipps !== 'nie' && hinted.has(item)) ? tipp : '');
    if (item?.family === 'letter' || item?.family === 'claim') {
      const { briefe, tipp } = (item.family === 'letter' ? diagnosisKind : repairKinds.get)(item.kind);
      if (!briefe) return null;
      // Gibt es eine Sorte zweimal im Raum, bekommt jede Fehlermeldung ihren eigenen Text
      const twin = room.sim.tasks.items.filter((t) => t.family === item.family && t.kind === item.kind).indexOf(item);
      return { ...briefe[(letterRound + twin) % briefe.length], tipp: hint(tipp), offen: item.family === 'letter' ? say.diagnose : say.korrekturOffen };
    }
    if (item?.family === 'electrode') {
      const { name, ort, tipp } = leadKinds.get(item.kind);
      return { von: name, text: ort, tipp: hint(tipp), offen: say.elektrodeOffen };
    }
    if (item?.family === 'record') {
      const { name, text, tipp } = recordKinds.get(item.kind);
      return { von: name, text: fillYears(text), tipp: hint(fillYears(tipp)), offen: say.akteOffen };
    }
    if (item?.family === 'instrument') {
      const order = stationKinds.ids();
      const wanted = difficulty.tipps === 'sofort' ? order[item.step] : item.wanted;
      const done = order.slice(0, item.step).map((id) => stationKinds.get(id).name.replace(/\u00ad/g, ''));
      return {
        von: nameOf(item), text: done.length ? say.schritteFertig.replace('{liste}', done.join(', ')) : say.schritteKeine,
        tipp: order.indexOf(wanted) >= item.step ? hint(stationKinds.get(wanted).tipp) : '', offen: say.schrittOffen,
      };
    }
    return null;
  }
  function showLetter() {
    const { tasks } = room.sim;
    if (!room.duo) return ui.letter(cardOf(tasks.carriedOf(0)));
    // Zu zweit steht über jeder Karte, wem sie gehört
    const cards = [0, 1].map((i) => { const card = cardOf(tasks.carriedOf(i)); return card && { ...card, von: `${texts.zuZweit.namen[i]}: ${card.von}` }; }).filter(Boolean);
    return ui.letter(cards[0] ?? null, cards[1] ?? null);
  }
  /** Worauf die Kamera schaut: allein auf Klepi, zu zweit auf die Mitte, und je weiter die beiden auseinander sind, desto weiter weg. */
  function focus() {
    if (!room.duo) return [shown, room.sim.player, tuning.values];
    const [a, b] = room.sim.players;
    // Abstand der beiden quer zum Blick und in die Tiefe. In die Tiefe sieht die Kamera weniger Boden,
    // vor allem zu sich hin: Dort braucht sie mehr Abstand, und die Mitte rückt ein Stück zum vorderen Klepi.
    const [sin, cos] = [Math.sin(follow.yaw), Math.cos(follow.yaw)];
    const [dx, dz] = [shown2.x - shown.x, shown2.z - shown.z];
    const deep = dx * sin + dz * cos; // > 0: der zweite steht näher an der Kamera
    const across = Math.abs(dx * cos - dz * sin);
    middle.lerpVectors(shown, shown2, 0.5 + Math.sign(deep) * Math.min(0.25, Math.abs(deep) * FRONT));
    pair.grounded = a.grounded || b.grounded;
    const wide = Math.max(tuning.values.kameraabstand, NEAR + Math.max(across * WIDE, Math.abs(deep) * DEEP));
    // Dazu kippt sie steiler: Von oben passen beide ins Bild, auch wenn eine Wand sie nicht weiter zurücklässt
    const short = Math.max(0, wide - follow.distance - 1);
    const tilt = Math.min(TILT_MAX, tuning.values.kamerawinkel + Math.abs(deep) * TILT + short * TILT);
    return [middle, pair, { ...tuning.values, kameraabstand: wide, kamerawinkel: Math.max(tuning.values.kamerawinkel, tilt) }];
  }

  /** Wunschzettel aller, deren Namensschild Klepi schon gefunden hat, und wer damit gerade hadert. */
  function showRoster() {
    const { items, unhappy } = room.sim.tasks;
    const cards = items.filter((t) => t.family === 'shift').sort((a, b) => (a.kind < b.kind ? -1 : 1));
    if (!cards.length) return ui.roster(null);
    const wishes = weekWishes(letterRound);
    ui.roster(cards.map((c) => ({
      ...staffKind(c.kind), wunsch: wishes[c.kind]?.wunsch, seen: c.seen, carried: c.state === 'carried',
      tag: DAYS[c.rack?.params.day], mood: c.state === 'sorted' ? 'happy' : unhappy.includes(c.kind) ? 'angry' : 'calm',
    })));
  }

  // ---------- Systemcheck ----------
  const colleagues = () => room.sim.level.blocks.filter((b) => b.type === 'colleague').sort((a, b) => (a.params.order ?? 1) - (b.params.order ?? 1));
  const spot = new THREE.Vector3();
  /** Sprechblase über der Person, die sich gerade verabschiedet. */
  function showFarewell() {
    const people = colleagues();
    const who = state === 'farewell' ? speakerAt(intro, people.length) : -1;
    const line = who < 0 ? null : texts.systemcheck.abschied[who];
    if (!line) return ui.speech(null);
    spot.set(people[who].x, people[who].y0 + 2.15, people[who].z).project(follow.camera);
    ui.speech(line, ((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight);
  }
  /** Hinweis und Übungsliste, nur wenn sich etwas geändert hat. */
  function showCoach() {
    const { current, praising } = tutorial;
    const pad = noKeys();
    const carrying = !!room.sim.tasks.carried;
    const key = [current.id, praising, input.device, carrying, tutorial.steps.map((s) => s.done)].join();
    if (key === coachKey) return;
    coachKey = key;
    ui.setCheck(tutorial);
    const step = texts.systemcheck.schritte[current.id];
    if (praising) ui.coach({ text: step.lob }, pad, true);
    else ui.coach(carrying && step.unterwegs ? { text: step.unterwegs } : coachFor(step), pad);
  }

  /** Wartet, bis die Zeit um ist oder jemand springt. */
  const pause = (seconds) => new Promise((resolve) => {
    const done = () => { clearTimeout(timer); skipPause = null; resolve(); };
    const timer = setTimeout(done, seconds * 1000);
    skipPause = done;
  });
  const musicOf = (id, stage = false) => (stage ? 'menue' : isOwn(id) ? musicOfTheme(room.theme) : id); // Musikstücke heißen wie die Räume
  /** Erster Teil des Systemchecks: die Vorgeschichte als Film. Fehlt er, verabschiedet sich das Team in der echten Praxis. */
  async function tellStory() {
    // Wer sie schon kennt, fängt gleich mit dem Hochfahren an
    if (!film.has('intro') || (!film.seen('intro') && await film.play('intro') === 'fehler')) return sayGoodbye();
    room.sim.restart();
    setStage(room.sim);
    tutorial = null;
    intro = zoom = 0;
    input.setEnabled(true);
    ui.showStory();
    return bootUp(await loadLevel(checkRoom.file));
  }
  async function sayGoodbye() {
    room.sim.restart();
    setStage(room.sim);
    robot.setAwake(false, true);
    tutorial = null;
    state = 'farewell';
    intro = zoom = 0;
    input.setEnabled(true);
    ui.showStory();
    ui.coach(coachFor(texts.systemcheck.abschiedUeberspringen), noKeys());
    const level = loadLevel(checkRoom.file);
    await pause(farewellLength(colleagues().length));
    await bootUp(await level);
  }
  /** Klepi geht an: Flug in sein Gesicht, Augen auf, und das Trainingsprogramm baut sich um ihn herum auf. */
  async function bootUp(level) {
    state = 'boot';
    ui.speech(null);
    ui.setCheck(null);
    robot.setAwake(true);
    await pause(BOOT_ZOOM);
    for (const [i, line] of texts.systemcheck.hochfahren.entries()) {
      ui.boot(line);
      await pause(i ? 1.2 : 1.6);
      if (i) continue;
      enter(level, checkRoom.id); // hinter dem schwarzen Bild
      reveal = 0;
      revealGoal = 0;
    }
    ui.boot(null);
    start();
    reveal = 0;
    revealGoal = WORLD;
  }
  /** Nach dem Systemcheck: Die Gitterwelt zieht sich zusammen, und Klepi wacht in der echten Praxis auf. */
  async function wakeUp(result) {
    const stage = loadLevel(stageFile);
    await pause(1.3);
    revealGoal = 0;
    await pause(0.8);
    ui.setCheck(null);
    ui.boot(texts.systemcheck.aufwachen);
    await pause(1.5);
    enter(await stage, checkRoom.id, true);
    intro = Infinity;
    zoom = 0;
    room.sim.tasks.hold = false;
    robot.setAwake(true, true);
    ui.boot(null);
    await pause(0.7);
    robot.jumped();
    await pause(0.5);
    ui.showEnd(result());
  }

  let starting = false;
  /** Startet den gewählten Raum. Beim ersten Mal läuft vorher sein Film. */
  async function play() {
    if (starting || state === 'farewell' || state === 'boot') return;
    starting = true;
    menu.hide();
    try {
      if (room.stage) await tellStory();
      else {
        audio.music(musicOf(room.id));
        if (!probe && !wish && film.has(room.id) && !film.seen(room.id)) await film.play(room.id);
        start();
        if (!seat?.index) audio.shout('start', 0.8, true); // im Duell ruft nur einer
      }
    } catch (error) {
      fail(error);
    } finally {
      starting = false;
    }
  }
  function start() {
    const { sim } = room;
    const { player } = sim;
    sim.restart();
    robot.reset();
    robot2?.reset();
    played = virusHits = wrongRacks = sortedCount = 0;
    letterRound = seat?.round ?? Math.floor(Math.random() * 60); // im Duell bekommen beide dieselben Briefe und Wünsche
    sim.tasks.round = letterRound;
    hinted.clear();
    wasAiring = false;
    state = 'playing';
    paused = false;
    effects.clear();
    audio.music(musicOf(room.id));
    shown.copy(player.pos);
    if (room.duo) shown2.copy(sim.players[1].pos);
    follow.snap(...focus());
    input.setEnabled(true);
    ui.showGame();
    ui.boot(null);
    tutorial = !probe && room.id === checkRoom?.id && sim.level.steps ? createTutorial(sim.level) : null;
    reveal = revealGoal = WORLD;
    coachKey = '';
    ui.setCheck(tutorial);
    showDone();
    showTubes();
    showLetter();
    showRoster();
    ui.hideToast();
    const { auftrag, hinweis } = textOf(room.id);
    const task = auftrag ?? (room.own ? hinweis : null); // eigene Räume haben keinen Startzettel, auf dem der Hinweis stünde
    if ((!probe || seat) && task) ui.toast(task, 6);
  }

  function finish() {
    state = 'finished';
    document.getElementById('pause-toggle').hidden = true;
    input.setEnabled(false);
    intent = intent2 = NO_INTENT;
    robot.jumped();
    if (room.duo) robot2.jumped();
    if (probe) {
      ui.setParts([true]);
      return probe.finished({ seconds: played, virusHits });
    }
    if (room.own) {
      // Zählt weder für die Aufgabenliste noch für die Bestenliste
      showDone();
      const result = { roomId: room.id, room: textOf(room.id), next: null, minutes: minutes(), seconds: played, virusHits, tasks: [], score: null };
      setTimeout(() => { if (state === 'finished') ui.showEnd(result); }, 1500);
      return;
    }
    if (tutorial) showCoach();
    if (room.id === checkRoom?.id) progress.setCheck('fertig');
    else progress.add(room.id);
    showDone();
    const score = room.id === checkRoom?.id ? null : scoreRoom();
    const next = nextRoom();
    const result = () => ({ roomId: room.id, room: textOf(room.id), next: next && textOf(next.id), minutes: minutes(), seconds: played, virusHits, tasks: listAll(), choose: (id) => open(roomById(id), play), score });
    if (tutorial && stageFile) {
      played = 0; // in der Praxis ist keine Zeit vergangen
      wakeUp(result).catch(fail);
    } else setTimeout(() => showResult(result, score).catch(fail), 1500);
  }
  /** Punkte für den eben geschafften Raum. Je Raum zählt das beste Ergebnis des Durchgangs. */
  function scoreRoom() {
    const score = roomScore(game.punkte, difficulty.punkte, played, virusHits);
    const rekord = recordRoom(room.id, score.punkte);
    return { ...score, rekord, beste: runScores.load().raeume[room.id], gesamt: runTotal(rooms.map((r) => r.id)) };
  }
  /** Ist die Liste abgehakt und der Durchgang gut genug, kommt die Bestenliste mit dem Kürzel. */
  async function offerHighscore(total) {
    const mine = table.mine();
    if (mine) {
      if (total <= mine.punkte) return;
      table.raise(mine.id, total);
      return scoresView.show(table.list(), mine.id, texts.bestenliste.besser);
    }
    const rang = table.place(total);
    if (!rang) return;
    const name = await scoresView.enter({ punkte: total, rang, name: savedScores.name() });
    savedScores.setName(name);
    const id = table.add(name, total, duo ? `koop-${difficulty.id}` : difficulty.id);
    await scoresView.show(table.list(), id);
  }
  /** Ist die ganze Liste zum ersten Mal abgehakt, kommt vor dem Zettel der Abspann. */
  async function showResult(result, score) {
    if (state !== 'finished') return;
    const all = finishedRooms().length === rooms.length;
    if (all && !film.seen('ende')) {
      audio.music('ende');
      await film.play('ende');
    }
    if (all && score?.rekord) await offerHighscore(score.gesamt);
    if (state !== 'finished') return;
    ui.showEnd(result());
  }
  /** Die nächste offene Aufgabe auf der Liste, nach dem Ende geht es oben weiter. */
  function nextRoom() {
    const here = rooms.findIndex((r) => r.id === room.id);
    return [...rooms.slice(here + 1), ...rooms.slice(0, here)].find((r) => !finishedRooms().includes(r) && !(r === finale && finaleClosed())) ?? null;
  }
  const showDone = () => ui.setParts(probe ? [false] : room.own ? [state === 'finished'] : listTasks().map((t) => t.done));

  /** who: welcher Klepi das Ereignis ausgelöst hat (zu zweit 0 oder 1). */
  function handle(event, who = 0) {
    const figure = who ? robot2 : robot;
    room.sim.tasks.use(who); // ab hier ist „das Getragene“ das, was dieser Klepi trägt
    audio.event(event);
    effects.event(event, who ? shown2 : shown);
    if (tutorial) {
      // Hier spricht nur der Hinweis unten, Meldungen lägen darüber
      if (event === 'goal') finish();
      if (event === 'fell') figure.reset();
      return;
    }
    if (event === 'ventilate') ui.toast(texts.meldungen.lueften);
    const say = texts.meldungen;
    if (event === 'open') ui.toast(say.tuerOffen);
    if (event === 'slow') ui.toast(say.bremsen);
    const { tasks } = room.sim;
    const missing = tasks.items.filter((t) => t.state !== 'sorted');
    if (event === 'pickup') {
      ui.toast(say[LINES[tasks.carried.family].take], 4, { name: nameOf(tasks.carried) });
    }
    if (event === 'form') ui.toast(say.formularGenommen, 3.5, { name: formKind(tasks.lastTaken.kind).name });
    if (event === 'handsFull') ui.toast(say.stapelVoll);
    if (event === 'wrongBinder') ui.toast(say.falscherOrdner[wrongRacks++ % say.falscherOrdner.length]);
    if (event === 'magazine') ui.toast(say.zeitschrift[sortedCount++ % say.zeitschrift.length]);
    if (event === 'lastMagazine') ui.toast(say.alleGefunden, 5);
    if (event === 'wrongRack') {
      const list = say[LINES[tasks.carried.family].wrong];
      ui.toast(list[wrongRacks++ % list.length]);
      if (COUNTED.includes(tasks.carried.family)) {
        hinted.add(tasks.carried);
        virusHits++;
      }
    }
    if (event === 'sorted') {
      const { put } = LINES[tasks.lastSorted.family];
      const lines = tasks.lastSorted.family === 'claim' && room.sim.boss.dizzy ? [say.allesKorrigiert] : say[tasks.lastSorted.shredded ? 'akteVernichtet' : put];
      const line = lines[sortedCount++ % lines.length];
      const fact = factOf(tasks.lastSorted, line);
      ui.toast(line + fact, fact || lines.length === 1 ? 7 : 3, { name: nameOf(tasks.lastSorted) });
    }
    if (event === 'allSorted') {
      const line = say[LINES[tasks.lastSorted.family].all];
      const fact = factOf(tasks.lastSorted, line);
      ui.toast(line + fact, fact ? 8 : 5, { name: nameOf(tasks.lastSorted) });
    }
    if (event === 'placed') ui.toast(say.schildHaengt[sortedCount++ % say.schildHaengt.length], 3);
    if (event === 'swapped') ui.toast(say.schildGetauscht, 4, { name: staffKind(tasks.carried.kind).name });
    if (event === 'takenDown') ui.toast(say.schildAbgenommen, 3, { name: staffKind(tasks.carried.kind).name });
    if (event === 'grumble') {
      ui.toast(say.gemecker[wrongRacks++ % say.gemecker.length], 4.5, { name: staffKind(tasks.lastGrumbler).name });
      virusHits++; // Gemecker steht auf dem Abschlusszettel
    }
    if (event === 'locked') {
      const same = missing.filter((t) => t.family === missing[0].family);
      const lying = same.filter((t) => t.state === 'lying').length;
      // Alle eingesammelt, aber noch auf dem Kopf: dann fehlt nur der Weg zum Regal
      if (missing[0].family === 'magazine') ui.toast(lying ? say.zeitschriftenFehlen : say.nochAblegen, 4, { zahl: lying });
      else if (missing[0].family === 'shift') {
        const open = same.filter((t) => t.state !== 'placed').length;
        ui.toast(open ? say.planLuecken : say.planUnzufrieden, 4, { zahl: open });
      } else ui.toast(say[LINES[missing[0].family].open], 4, { zahl: same.length });
    }
    if (event === 'station') {
      const { name, wofuer } = stationKinds.get(tasks.lastStation.params.kind);
      ui.toast(wofuer || name, 4);
    }
    if (event === 'light') ui.toast(say.lichtAn);
    if (event === 'belt') ui.toast(say.weiche);
    if (event === 'cooled') ui.toast(say.gekuehlt, 3);
    if (event === 'notYet') ui.toast(say.nochNichtSenden);
    if (event === 'sent') ui.toast(say.gesendet, 6);
    if (event === 'rage') ui.toast(say.wut[Math.min(room.sim.boss.stage, say.wut.length) - 1], 5);
    if (['tooWarm', 'frozen', 'snapped'].includes(event)) {
      const list = { tooWarm: say.zuWarm, frozen: [say.eingefroren], snapped: say.geschnappt }[event];
      ui.toast(list[virusHits++ % list.length], 5);
      if (event === 'snapped') hinted.add(tasks.lastSnapped);
    }
    if (event === 'slide') ui.toast(say.rutscht, 4.5);
    if (event === 'crateBlocked') ui.toast(say.klemmt[wrongRacks++ % say.klemmt.length]);
    if (event === 'crateLost') ui.toast(say.festgefahren, 6);
    if (event === 'recall') ui.toast(say.zurueckgeholt);
    if (event === 'jam') ui.toast(say.papierstau, 3.5);
    if (['pickup', 'magazine', 'lastMagazine', 'form', 'sorted', 'allSorted', 'faxCable', 'faxForm', 'tooWarm', 'frozen', 'snapped', 'sent', ...PLAN_EVENTS].includes(event)) showTubes();
    if (['pickup', 'sorted', 'allSorted', ...PLAN_EVENTS].includes(event)) showRoster();
    if (['pickup', 'wrongRack', 'sorted', 'allSorted', 'station', 'snapped'].includes(event)) showLetter();
    if (event === 'fell') ui.toast(texts.meldungen.gefallen);
    if (event === 'goal') finish();
    const hit = { virus: say.virus, shock: say.strom, fax: say.fax, faxCable: say.faxKabel, faxForm: say.faxFormular, faxCard: say.faxSchild, splash: say.wasser, stamp: say.stempel, ink: say.welle }[event];
    if (hit) {
      ui.toast(hit[virusHits % hit.length], 3.5);
      virusHits++;
    }
    if (hit || event === 'fell') figure.reset();
  }

  ui.onPlay(play);
  ui.onAgain(play);
  ui.onNext(() => { const next = nextRoom(); if (next) open(next, play); });
  ui.onClear(() => {
    progress.clear();
    if (!duo) seenFilms.clear();
    open(duo ? rooms[0] : checkRoom ?? rooms[0], offerRooms);
  });
  ui.onSkip(() => { progress.setCheck('uebersprungen'); open(rooms[0], offerRooms); });
  ui.onToggle(() => ui.toggleTuning());
  // Das Einstellfeld ist nur noch zum Abstimmen da: Knopf und Taste T gibt es allein mit index.html?regler
  const tunable = new URLSearchParams(location.search).has('regler');
  document.body.classList.toggle('tunable', tunable);
  input.onToggleTuning(() => { if (tunable && document.getElementById('scores').hidden && !seat && !duel.active) ui.toggleTuning(); }); // dort ist T ein Buchstabe fürs Kürzel
  input.onConfirm(() => { if (probe && !seat && state !== 'playing') play(); }); // sonst kümmert sich das Menü ums Gamepad

  // ---------- Zu zweit ----------
  const duel = createDuel({
    texts, audio, rules: game.punkte,
    rooms: () => rooms.map((r) => ({ ...r, ...textOf(r.id) })),
    level: () => difficulty,
    on: {
      /** Solange das Duell läuft, ruht das Spiel dahinter. */
      begin(roomId) {
        state = 'duel';
        paused = false;
        input.setEnabled(false);
        menu.hide();
        menu.setDuel(true);
        document.getElementById('pause-toggle').hidden = false;
        audio.music(roomId);
      },
      leave: () => toMenu().catch(fail),
    },
  });
  /** Zusammen spielen: dieselbe Liste, aber zwei Klepis im Raum und ein eigener Spielstand. */
  async function startDuo() {
    if (loading || starting) return;
    loading = true;
    try {
      if (!robot2) {
        robot2 = await createRobotView(game.figur, TINT);
        scene.add(robot2.root);
        lighting.shade(robot2.root);
      }
      duo = true;
      progress.use(`koop-${difficulty.id}`);
      input.setMode('duo');
      ui.setDuo(true);
      robot2.root.visible = true;
      await show(rooms.find((r) => !finishedRooms().includes(r) && !(r === finale && finaleClosed())) ?? rooms[0]);
      menu.hide();
      ui.showStart();
    } catch (error) {
      fail(error);
    } finally {
      loading = false;
    }
  }
  function endDuo() {
    duo = false;
    progress.use(difficulty.id);
    input.setMode('solo');
    ui.setDuo(false);
    robot2.root.visible = false;
    robotShadow2.value.w = -1;
  }
  /** Neuer Spieler: alles auf Anfang, nur die Bestenliste, eigene Räume und Einstellungen bleiben. */
  async function newPlayer() {
    if (loading || starting) return;
    progress.clearAll(difficulties().map((d) => d.id));
    await toMenu(true);
  }

  // ---------- Startmenü und Pause ----------
  const filmList = () => [
    { id: 'intro', name: texts.menue.vorgeschichte, free: film.seen('intro') || isBooted() },
    ...rooms.map((r) => ({ id: r.id, name: textOf(r.id).name, free: film.seen(r.id) || finishedRooms().includes(r) })),
    { id: 'ende', name: texts.menue.abspann, free: film.seen('ende') || finishedRooms().length === rooms.length },
  ].filter((f) => film.has(f.id));
  const menu = createMenu(texts, settings, audio, {
    play: () => play(),
    rooms: () => { menu.hide(); ui.showStart(); },
    scores: () => scoresView.show(table.list(), table.mine()?.id),
    film: (id) => film.play(id),
    level: (id) => chooseLevel(id).catch(fail),
    coop: () => startDuo(),
    duel: () => { menu.hide(); duel.open(); },
    duelBack: () => duel.back(),
    newPlayer: () => newPlayer().catch(fail),
    pause() {
      if (duel.racing) {
        if (duel.pause()) menu.pause(duel.title);
        return;
      }
      if (state !== 'playing' || paused || probe) return;
      paused = true;
      input.setEnabled(false);
      menu.pause(textOf(room.id).aufgabe ?? '');
    },
    resume() {
      if (duel.racing) {
        menu.closePause();
        return duel.resume();
      }
      if (!paused) return;
      menu.closePause();
      input.setEnabled(true);
      paused = false;
    },
    restart() {
      menu.closePause();
      if (duel.racing) duel.restart(); else start();
    },
    toMenu: () => toMenu().catch(fail),
    own: {
      list: () => ownRooms.list().map(({ id, json, zeit }) => ({ id, name: json.name, zeit, problem: inspectLevel(json).problems[0] })),
      play: (id) => playOwn(id),
      load: loadOwn,
      async save(id) {
        const { json } = ownRooms.get(id);
        const written = await saveFile(formatLevel(json), { name: fileNameFor(json.name), handle: null }, true);
        return written && texts.menue.raumGespeichert.replace('{datei}', () => written.name);
      },
      remove: (id) => ownRooms.remove(id),
    },
  });
  /** Startet einen eigenen Raum aus dem Menü. Es gelten die Regler der gewählten Stufe. */
  function playOwn(id) {
    if (starting || loading) return;
    try {
      enter(parseLevel(ownRooms.get(id)?.json, id), id);
    } catch (error) {
      return fail(error);
    }
    return play();
  }
  /** Nimmt eine Level-Datei in die eigenen Räume auf. Liefert { text, bad } für den Zettel oder null, wenn abgebrochen wurde. */
  async function loadOwn() {
    const t = texts.menue;
    try {
      const picked = await pickFile();
      if (!picked) return null;
      const { id, known, problems } = ownRooms.add(picked.json);
      const say = (text, bad) => ({ text: text.replace(/\{(raum|datei|grund)\}/g, (_, key) => ({ raum: picked.json?.name, datei: picked.name, grund: problems[0] })[key]), bad });
      if (!id) return say(t.raumFehler, true);
      if (known) return say(t.raumSchonDa, false);
      return problems.length ? say(t.raumProblem, true) : say(t.raumGeladen, false);
    } catch (error) {
      return { text: error.message, bad: true };
    }
  }
  /** Andere Stufe: eigene Räume, eigener Spielstand. */
  async function chooseLevel(id) {
    if (id === difficulty.id || loading || starting) return;
    settings.set('stufe', id);
    progress.use(setDifficulty(id));
    await toMenu(true);
  }
  const levelList = () => difficulties().map((d) => ({ ...d, done: rooms.filter((r) => progress.parts(d.id).includes(r.id)).length, total: rooms.length }));
  /** Zurück ins Startmenü. Die nächste offene Aufgabe ist dort schon gewählt. fresh: Der Raum wird in jedem Fall neu geladen. */
  async function toMenu(fresh = false) {
    duel.stop();
    menu.setDuel(false);
    if (duo) {
      endDuo();
      fresh = true;
    }
    const wasPlaying = state !== 'menu';
    const wasOwn = room.own;
    state = 'menu';
    paused = false;
    input.setEnabled(false);
    ui.setCheck(null);
    ui.letter(null);
    ui.roster(null);
    ui.hideToast();
    const open = !isBooted() ? checkRoom : wasOwn ? nextRoom() ?? rooms[0] : finishedRooms().some((r) => r.id === room.id) || room.id === checkRoom?.id ? nextRoom() ?? room : room;
    if (fresh || wasPlaying || open.id !== room.id) await show(roomById(open.id));
    audio.music('menue');
    menu.setFilms(filmList());
    menu.setLevels(levelList(), difficulty.id);
    menu.show({ next: textOf(room.id), fresh: !isBooted(), done: finishedRooms().length, total: rooms.length });
    if (wasOwn) menu.openOwn();
  }

  if (seat) {
    enter(await loadLevel(levelPath(seat.room.file)), seat.room.id);
  } else if (probe) {
    enter(parseLevel(probe.json, probe.file));
  } else {
    const first = roomById(wish) ?? (isBooted() ? null : checkRoom) ?? rooms.find((r) => !finishedRooms().includes(r)) ?? rooms[0];
    await show(first);
  }

  startLoop({
    begin(dt) {
      controls = input.read();
      menu.update(dt);
      if (seat) paused = seat.paused;
      if (paused || state === 'duel') return;
      // Laufrichtung relativ zum Blick der Kamera
      const sin = Math.sin(follow.yaw);
      const cos = Math.cos(follow.yaw);
      const turned = (c, before) => ({
        x: c.x * cos + c.y * sin,
        z: -c.x * sin + c.y * cos,
        jumpPressed: before.jumpPressed || c.jumpPressed, // bleibt gemerkt, bis ein Rechenschritt ihn sieht
        jumpHeld: c.jumpHeld,
      });
      intent = turned(controls, intent);
      if (room.duo) {
        intent2 = turned(controls.second, intent2);
        // Die Kamera gehört beiden: Jeder darf sie drehen
        const other = controls.second;
        controls = { ...controls, camX: controls.camX + other.camX, camY: controls.camY + other.camY, dragYaw: controls.dragYaw + other.dragYaw, camReset: controls.camReset || other.camReset };
      }
      time += dt;
      if (state === 'playing') played += dt;
      if (state === 'farewell' || state === 'boot') {
        // Klepi steht noch still, Springen überspringt
        intent = { ...NO_INTENT };
        if (controls.jumpPressed) skipPause?.();
      }
      if (state === 'farewell') intro += dt;
      if (state === 'boot' && room.stage) zoom = Math.min(1, zoom + dt / BOOT_ZOOM);
      // Aufbauen gemächlich, zusammenziehen schnell
      const speed = revealGoal > reveal ? 1.5 + reveal * 1.7 : 6 + reveal * 4;
      reveal = revealGoal > reveal ? Math.min(revealGoal, reveal + dt * speed) : Math.max(revealGoal, reveal - dt * speed);
    },
    step() {
      if (paused || film.running || state === 'duel') return;
      const { sim } = room;
      const { player, virusField } = sim;
      const events = sim.step(room.duo ? [intent, intent2] : intent, tuning.values);
      const whose = sim.whose;
      intent.jumpPressed = false;
      intent2.jumpPressed = false;
      if (state !== 'playing') return;
      if (tutorial) {
        const left = tutorial.update(STEP, room.sim, follow.yaw);
        if (left?.check === 'look') follow.center(); // sonst stimmt „nach rechts“ im nächsten Hinweis nicht
      }
      sim.players.forEach((p, i) => {
        const figure = i ? robot2 : robot;
        if (p.events.jumped) {
          figure.jumped();
          audio.jumped();
        }
        if (p.events.landed) {
          figure.landed(p.events.landed);
          audio.landed(p.events.landed);
          if (p.events.landed > 6) effects.burst('dust', i ? shown2 : shown);
        }
      });
      events.forEach((event, i) => handle(event, whose[i] ?? 0));
      const airing = virusField.airing > 0;
      if (wasAiring && !airing && state === 'playing' && !events.includes('virus')) ui.toast(texts.meldungen.vorbei);
      wasAiring = airing;
    },
    render(dt, alpha) {
      // Hinter Startmenü und Film ist vom Raum nichts zu sehen
      if (film.running || state === 'duel' || !document.getElementById('menu').hidden) return;
      if (paused) return renderer.render(scene, follow.camera);
      frame = dt;
      const { player, virusField, tasks, machines, power, faxes, water, crates, light, belts, heart, cold, shredders, boss } = room.sim;
      shown.set(
        THREE.MathUtils.lerp(player.prev.x, player.pos.x, alpha),
        THREE.MathUtils.lerp(player.prev.y, player.pos.y, alpha),
        THREE.MathUtils.lerp(player.prev.z, player.pos.z, alpha),
      );
      const second = room.duo ? room.sim.players[1] : null;
      if (second) shown2.set(
        THREE.MathUtils.lerp(second.prev.x, second.pos.x, alpha),
        THREE.MathUtils.lerp(second.prev.y, second.pos.y, alpha),
        THREE.MathUtils.lerp(second.prev.z, second.pos.z, alpha),
      );
      const center = shown.y;
      if (room.stage) {
        stageCamera();
      } else if (state === 'menu') {
        // Blick in den ganzen Raum, solange der Zettel zu sehen ist
        follow.camera.position.set(-5.5 + Math.sin(time * 0.15) * 0.8, 9.5, 14.5);
        follow.camera.lookAt(-3.6, 0, 0.5);
      } else {
        const [at, who, values] = focus();
        follow.update(dt, at, who, controls, values);
      }
      shown.y -= player.pos.y - player.feetY;
      if (player.grounded) groundY = shown.y;
      robotShadow.value.set(shown.x, shown.y, shown.z, 0.36);
      robot.update(dt, shown, player, tuning.values.tempo);
      if (second) {
        feet2.copy(shown2);
        feet2.y -= second.pos.y - second.feetY;
        if (second.grounded) groundY2 = feet2.y;
        robotShadow2.value.set(feet2.x, feet2.y, feet2.z, 0.36);
        robot2.update(dt, feet2, second, tuning.values.tempo);
      }
      robot.root.visible = state === 'menu' || follow.distance > 1; // sonst steckt die Kamera im Roboter
      room.levelView.update(dt, { time, minutes: minutes(), tasks, machines, power, faxes, water, crates, belts, heart, cold, shredders, boss, robot: shown, groundY, robots: second ? [shown, feet2] : undefined, grounds: second ? [groundY, groundY2] : undefined, intro, reveal, center: reveal < WORLD ? shown : undefined });
      room.virusView.update(time, shown, second && feet2);
      lighting.update(dt, light, player.heading, shown, state === 'menu', second && { heading: second.heading, shown: feet2 });
      effects.update(dt, time, shown);
      shown.y = center;
      if (state === 'playing') {
        ui.setTime(minutes());
        if (tutorial) showCoach();
        ui.setTemperature(cold.temperature, coldSettings, cold.heated);
        ui.setBoss(boss.block && !boss.gone ? boss : null);
        ui.setTimer([
          { left: virusField.airing, total: virusField.airingTotal, label: 'fensterOffen', ending: 'virenKommen', danger: true },
          { left: machines.slowLeft, total: machines.slowTotal, label: 'gebremst', ending: 'gleichSchnell' },
          { left: faxes.jamLeft, total: faxes.jamTotal, label: 'papierstau', ending: 'faxErwacht', danger: true },
          { left: light.left, total: light.total, label: 'licht', ending: 'lichtEndet' },
        ], WARN_TIME);
      }
      if (state === 'farewell') showFarewell();
      lighting.measure(dt); // vor dem Zeichnen: Eine neue Auflösung leert die Zeichenfläche
      renderer.render(scene, follow.camera);
    },
  });

  if (seat) {
    // Ein Platz im Duell: Der Raum steht bereit, los geht es für beide zugleich
    document.getElementById('loading').hidden = true;
    document.body.classList.add('seat');
    seat.ready({ start: play });
  } else if (probe) {
    ui.showStart();
    document.getElementById('pause-toggle').style.display = 'none'; // Esc führt hier zurück in den Editor
    addEventListener('keydown', (event) => { if (event.code === 'Escape') probe.exit(); });
    probe.ready(play);
    play();
  } else if (roomById(wish)) ui.showStart(); // zum Testen gleich auf den Zettel des Raums
  else {
    await toMenu();
    if (new URLSearchParams(location.search).has('eigene')) menu.openOwn(); // so kommt man aus dem Editor zurück
  }
  if (new URLSearchParams(location.search).has('test')) window.spiel = { get sim() { return room.sim; }, tuning, renderer, follow, scene, lighting, audio, film, menu, effects, settings, handle };
}

if (location.protocol !== 'file:') {
  main().catch((error) => {
    showError(error);
    console.error(error);
  });
}
