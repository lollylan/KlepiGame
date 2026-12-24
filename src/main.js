// Einstieg: lädt Inhalte und verbindet die Module. Spielregeln stehen in simulation.js.
import * as THREE from 'three';
import { initPhysics, STEP } from './physics.js';
import { loadLevel, parseLevel } from './level-loader.js';
import { createSimulation } from './simulation.js';
import { createLevelView } from './level-view.js';
import { createVirusView } from './enemies-view.js';
import { createRobotView } from './robot-view.js';
import { createFollowCamera } from './camera.js';
import { createInput } from './input.js';
import { createUi, showError } from './ui.js';
import { createTutorial } from './tutorial.js';
import { farewellLength, speakerAt } from './front-view.js';
import { createTuning, progress } from './storage.js';
import { startLoop } from './loop.js';
import { robotShadow } from './shapes.js';
import { WARN_TIME } from './enemies.js';
import { cableKind, loadCableKinds } from './cable-kinds.js';
import { loadTubeKinds, tubeKind } from './tube-kinds.js';

// Je Aufgabenart die passenden Einträge aus texte.json, Abschnitt „meldungen“
const LINES = {
  tube: { take: 'mitgenommen', put: 'einsortiert', wrong: 'falscherStaender', all: 'alleEinsortiert', open: 'verschlossen', kind: tubeKind },
  cable: { take: 'kabelGenommen', put: 'eingesteckt', wrong: 'falscheBuchse', all: 'alleEingesteckt', open: 'kabelFehlen', kind: cableKind },
  plunger: { take: 'poempelGenommen', put: 'freigepoempelt', all: 'alleFrei', open: 'kloVerstopft' },
  powerCell: { take: 'akkuGenommen', put: 'akkuLaedt', all: 'alleAkkus', open: 'akkuFehlt' },
  magazine: { put: 'zeitschriftenAbgelegt', all: 'alleZeitschriften', open: 'zeitschriftenFehlen' },
};
const NO_INTENT = { x: 0, z: 0, jumpPressed: false, jumpHeld: false };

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

/** Senkt die Auflösung, wenn der Rechner nicht hinterherkommt. */
function createQuality(renderer) {
  let ratio = Math.min(devicePixelRatio, 1.5);
  let sum = 0;
  let count = 0;
  renderer.setPixelRatio(ratio);
  return (dt) => {
    if (dt >= 0.1) return;
    sum += dt;
    if (++count < 60) return;
    if (sum / count > 0.022 && ratio > 0.6) {
      ratio = Math.max(0.6, ratio * 0.82);
      renderer.setPixelRatio(ratio);
    }
    sum = count = 0;
  };
}

/** Probespiel: Der Editor zeigt das Spiel in einem Rahmen und reicht den Raum direkt herein. */
function findProbe() {
  if (window.parent === window || !new URLSearchParams(location.search).has('probe')) return null;
  return window.parent.editorProbe ?? null;
}

async function main() {
  const probe = findProbe();
  const canvas = document.getElementById('scene');
  const renderer = createRenderer(canvas);
  const [game, texts, learning, defaults, index] = await Promise.all([
    loadJson('content/spiel.json'), loadJson('content/texte.json'), loadJson('content/lernen.json'),
    loadJson('content/spielgefuehl.json'), loadJson('levels/index.json'), initPhysics(), loadTubeKinds(), loadCableKinds(),
  ]);
  const robot = await createRobotView(game.figur);
  const tuning = createTuning(defaults);
  const ui = createUi(texts, learning, tuning);
  const input = createInput(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1f3d57');
  scene.add(new THREE.HemisphereLight('#fff6e6', '#8fa9bd', 2.1));
  const lamp = new THREE.DirectionalLight('#fff1d8', 1.7);
  lamp.position.set(-4, 9, 6);
  scene.add(lamp, robot.root);

  // ---------- Räume ----------
  const rooms = index.rooms.map((file) => ({ file, id: file.replace(/\.json$/, '') }));
  // Der Systemcheck steht oben auf der Liste. Erst danach (oder nach Überspringen) sind die Aufgaben frei.
  const checkRoom = index.tutorial ? { file: index.tutorial, id: index.tutorial.replace(/\.json$/, '') } : null;
  const wish = new URLSearchParams(location.search).get('raum'); // z. B. index.html?raum=labor zum Testen
  const isBooted = () => !checkRoom || !!progress.check() || rooms.some((r) => r.id === wish);
  const textOf = (id) => ({ name: id, ...texts.raeume[id] });
  const finishedRooms = () => rooms.filter((r) => progress.parts().includes(r.id));
  let room = null; // { id, sim, levelView, virusView }

  function enter(level) {
    if (room) {
      scene.remove(room.levelView.group, room.virusView.group);
      room.levelView.dispose();
      room.virusView.dispose();
      room.sim.dispose();
    }
    const sim = createSimulation(level);
    room = { id: level.id, sim, levelView: createLevelView(level), virusView: createVirusView(level, sim.virusField) };
    scene.add(room.levelView.group, room.virusView.group);
    offerRooms();
    clockStart = toMinutes(textOf(level.id).uhrStart ?? '18:00');
    played = 0;
  }
  let loading = false;
  /** Lädt einen Raum; done läuft danach. Ein zweiter Klick währenddessen zählt nicht. */
  async function open(target, done) {
    if (loading) return;
    loading = true;
    try {
      if (room?.id !== target.id) enter(await loadLevel(target.file));
      done?.();
    } catch (error) {
      showError(error);
      console.error(error);
    } finally {
      loading = false;
    }
  }
  /** Die Aufgabenliste: ein Eintrag je Raum, die Reihenfolge ist frei. */
  const listTasks = () => rooms.map((r) => ({ id: r.id, ...textOf(r.id), done: finishedRooms().includes(r) }));
  const listAll = () => [
    ...(checkRoom ? [{ id: checkRoom.id, ...textOf(checkRoom.id), done: progress.check() === 'fertig' }] : []),
    ...listTasks().map((t) => ({ ...t, locked: !isBooted() })),
  ];
  const roomById = (id) => [checkRoom, ...rooms].find((r) => r?.id === id);
  function offerRooms() {
    ui.setRoom(textOf(room.id));
    ui.setTaskList(listAll(), room.id, (id) => open(roomById(id)));
  }

  const follow = createFollowCamera((...args) => room.sim.physics.cameraClearance(...args));
  const quality = createQuality(renderer);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    follow.resize(innerWidth / innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  const toMinutes = (text) => text.split(':').reduce((h, m) => Number(h) * 60 + Number(m), 0);
  const clockEnd = toMinutes(game.uhrEnde) || 1439;
  let clockStart = 1080;

  let state = 'menu'; // menu, playing, finished
  let played = 0;
  let time = 0;
  let virusHits = 0;
  let wrongRacks = 0;
  let sortedCount = 0;
  let wasAiring = false;
  let groundY = 0; // Höhe der letzten Standfläche, dort liegt das Kabel
  let controls = null;
  let tutorial = null;    // nur im Systemcheck
  let coachKey = '';
  let intro = Infinity;   // Sekunden seit Beginn des Abschieds, Infinity heißt: Das Team ist gegangen
  let introEnd = 0;
  let intent = NO_INTENT;
  const shown = new THREE.Vector3(); // Position zwischen zwei Rechenschritten, für ruckelfreie Anzeige
  const minutes = () => Math.min(clockEnd, clockStart + played * game.spielminutenProSekunde);

  const showTubes = () => ui.setTubes(tutorial ? [] : room.sim.tasks.items);

  // ---------- Systemcheck ----------
  const colleagues = () => room.sim.level.blocks.filter((b) => b.type === 'colleague').sort((a, b) => (a.params.order ?? 1) - (b.params.order ?? 1));
  const spot = new THREE.Vector3();
  /** Sprechblase über der Person, die sich gerade verabschiedet. */
  function showFarewell() {
    const people = colleagues();
    const who = state === 'playing' ? speakerAt(intro, people.length) : -1;
    const line = who < 0 ? null : texts.systemcheck.abschied[who];
    if (!line) return ui.speech(null);
    spot.set(people[who].x, people[who].y0 + 2.15, people[who].z).project(follow.camera);
    ui.speech(line, ((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight);
  }
  /** Hinweis und Übungsliste, nur wenn sich etwas geändert hat. */
  function showCoach() {
    const { current, praising } = tutorial;
    const pad = input.device === 'pad';
    const carrying = !!room.sim.tasks.carried;
    const key = [intro < introEnd, current.id, praising, pad, carrying, tutorial.steps.map((s) => s.done)].join();
    if (key === coachKey) return;
    coachKey = key;
    ui.setCheck(tutorial);
    const step = texts.systemcheck.schritte[current.id];
    if (intro < introEnd) ui.coach(texts.systemcheck.abschiedUeberspringen, pad);
    else if (praising) ui.coach({ text: step.lob }, pad, true);
    else ui.coach(carrying && step.unterwegs ? { text: step.unterwegs } : step, pad);
  }

  function play() {
    const { sim } = room;
    const { player } = sim;
    sim.restart();
    robot.reset();
    played = virusHits = wrongRacks = sortedCount = 0;
    wasAiring = false;
    state = 'playing';
    shown.copy(player.pos);
    follow.snap(shown, player, tuning.values);
    input.setEnabled(true);
    ui.showGame();
    tutorial = !probe && room.id === checkRoom?.id && sim.level.steps ? createTutorial(sim.level) : null;
    introEnd = tutorial && colleagues().length ? farewellLength(colleagues().length) : 0;
    intro = tutorial ? 0 : Infinity;
    coachKey = '';
    ui.setCheck(tutorial);
    showDone();
    showTubes();
    ui.hideToast();
    if (!probe && textOf(room.id).auftrag) ui.toast(textOf(room.id).auftrag, 6);
  }

  function finish() {
    state = 'finished';
    input.setEnabled(false);
    intent = NO_INTENT;
    robot.jumped();
    if (probe) {
      ui.setParts([true]);
      return probe.finished({ seconds: played, virusHits });
    }
    if (tutorial) showCoach();
    if (room.id === checkRoom?.id) progress.setCheck('fertig');
    else progress.add(room.id);
    showDone();
    const next = nextRoom();
    const result = { roomId: room.id, room: textOf(room.id), next: next && textOf(next.id), minutes: minutes(), virusHits, tasks: listAll(), choose: (id) => open(roomById(id), play) };
    setTimeout(() => ui.showEnd(result), 900);
  }
  /** Die nächste offene Aufgabe auf der Liste, nach dem Ende geht es oben weiter. */
  function nextRoom() {
    const here = rooms.findIndex((r) => r.id === room.id);
    return [...rooms.slice(here + 1), ...rooms.slice(0, here)].find((r) => !finishedRooms().includes(r)) ?? null;
  }
  const showDone = () => ui.setParts(probe ? [false] : listTasks().map((t) => t.done));

  function handle(event) {
    if (tutorial) {
      // Hier spricht nur der Hinweis unten, Meldungen lägen darüber
      if (event === 'goal') finish();
      if (event === 'fell') robot.reset();
      return;
    }
    if (event === 'ventilate') ui.toast(texts.meldungen.lueften);
    const say = texts.meldungen;
    if (event === 'open') ui.toast(say.tuerOffen);
    if (event === 'slow') ui.toast(say.bremsen);
    const { tasks } = room.sim;
    const missing = tasks.items.filter((t) => t.state !== 'sorted');
    if (event === 'pickup') {
      const { take, kind } = LINES[tasks.carried.family];
      ui.toast(say[take], 4, { name: kind?.(tasks.carried.kind).name });
    }
    if (event === 'magazine') ui.toast(say.zeitschrift[sortedCount++ % say.zeitschrift.length]);
    if (event === 'lastMagazine') ui.toast(say.alleGefunden, 5);
    if (event === 'wrongRack') {
      const list = say[LINES[tasks.carried.family].wrong];
      ui.toast(list[wrongRacks++ % list.length]);
    }
    if (event === 'sorted') {
      const { put, kind } = LINES[tasks.lastSorted.family];
      const wofuer = kind?.(tasks.lastSorted.kind).wofuer;
      const fact = wofuer && !wofuer.startsWith('[PLATZHALTER') ? ` ${wofuer}` : '';
      ui.toast(say[put][sortedCount++ % say[put].length] + fact, fact ? 7 : 3);
    }
    if (event === 'allSorted') ui.toast(say[LINES[tasks.lastSorted.family].all], 5);
    if (event === 'locked') {
      const same = missing.filter((t) => t.family === missing[0].family);
      const lying = same.filter((t) => t.state === 'lying').length;
      // Alle eingesammelt, aber noch auf dem Kopf: dann fehlt nur der Weg zum Regal
      if (missing[0].family === 'magazine') ui.toast(lying ? say.zeitschriftenFehlen : say.nochAblegen, 4, { zahl: lying });
      else ui.toast(say[LINES[missing[0].family].open], 4, { zahl: same.length });
    }
    if (event === 'jam') ui.toast(say.papierstau, 3.5);
    if (['pickup', 'magazine', 'lastMagazine', 'sorted', 'allSorted', 'faxCable'].includes(event)) showTubes();
    if (event === 'fell') ui.toast(texts.meldungen.gefallen);
    if (event === 'goal') finish();
    const hit = { virus: say.virus, shock: say.strom, fax: say.fax, faxCable: say.faxKabel, splash: say.wasser }[event];
    if (hit) {
      ui.toast(hit[virusHits % hit.length], 3.5);
      virusHits++;
    }
    if (hit || event === 'fell') robot.reset();
  }

  ui.onPlay(play);
  ui.onAgain(play);
  ui.onNext(() => { const next = nextRoom(); if (next) open(next, play); });
  ui.onClear(() => { progress.clear(); open(checkRoom ?? rooms[0], offerRooms); });
  ui.onSkip(() => { progress.setCheck('uebersprungen'); open(rooms[0], offerRooms); });
  ui.onToggle(() => ui.toggleTuning());
  input.onToggleTuning(() => ui.toggleTuning());
  input.onConfirm(() => {
    if (state === 'menu' || (probe && state === 'finished')) return play();
    if (document.getElementById('end').hidden) return;
    const next = nextRoom();
    if (next) open(next, play);
    else play();
  });

  if (probe) {
    enter(parseLevel(probe.json, probe.file));
  } else {
    const first = roomById(wish) ?? (isBooted() ? null : checkRoom) ?? rooms.find((r) => !finishedRooms().includes(r)) ?? rooms[0];
    enter(await loadLevel(first.file));
  }

  startLoop({
    begin(dt) {
      controls = input.read();
      // Laufrichtung relativ zum Blick der Kamera
      const sin = Math.sin(follow.yaw);
      const cos = Math.cos(follow.yaw);
      intent = {
        x: controls.x * cos + controls.y * sin,
        z: -controls.x * sin + controls.y * cos,
        jumpPressed: intent.jumpPressed || controls.jumpPressed, // bleibt gemerkt, bis ein Rechenschritt ihn sieht
        jumpHeld: controls.jumpHeld,
      };
      time += dt;
      if (state === 'playing') played += dt;
      if (state === 'playing' && intro < introEnd) {
        // Während des Abschieds steht Klepi noch still, Springen überspringt ihn
        intro = controls.jumpPressed ? introEnd : intro + dt;
        intent = NO_INTENT;
        if (intro >= introEnd) { intro = Infinity; robot.jumped(); }
      }
    },
    step() {
      const { player, virusField } = room.sim;
      const events = room.sim.step(intent, tuning.values);
      intent.jumpPressed = false;
      if (state !== 'playing') return;
      if (tutorial && intro >= introEnd) {
        const left = tutorial.update(STEP, room.sim, follow.yaw);
        if (left?.check === 'look') follow.center(); // sonst stimmt „nach rechts“ im nächsten Hinweis nicht
      }
      if (player.events.jumped) robot.jumped();
      if (player.events.landed) robot.landed(player.events.landed);
      events.forEach(handle);
      const airing = virusField.airing > 0;
      if (wasAiring && !airing && state === 'playing' && !events.includes('virus')) ui.toast(texts.meldungen.vorbei);
      wasAiring = airing;
    },
    render(dt, alpha) {
      const { player, virusField, tasks, machines, power, faxes, water } = room.sim;
      shown.set(
        THREE.MathUtils.lerp(player.prev.x, player.pos.x, alpha),
        THREE.MathUtils.lerp(player.prev.y, player.pos.y, alpha),
        THREE.MathUtils.lerp(player.prev.z, player.pos.z, alpha),
      );
      const center = shown.y;
      if (state === 'menu') {
        // Blick in den ganzen Raum, solange der Zettel zu sehen ist
        const { start } = room.sim.level;
        if (room.id === checkRoom?.id) {
          // Klepi und das Team rechts neben dem Zettel
          follow.camera.position.set(start.x - 1.4 + Math.sin(time * 0.15) * 0.5, 7.4, 9.8);
          follow.camera.lookAt(start.x - 0.6, 0.2, 0.2);
        } else {
          follow.camera.position.set(-5.5 + Math.sin(time * 0.15) * 0.8, 9.5, 14.5);
          follow.camera.lookAt(-3.6, 0, 0.5);
        }
      } else {
        follow.update(dt, shown, player, controls, tuning.values);
      }
      shown.y -= player.pos.y - player.feetY;
      if (player.grounded) groundY = shown.y;
      robotShadow.value.set(shown.x, shown.y, shown.z, 0.36);
      robot.update(dt, shown, player, tuning.values.tempo);
      robot.root.visible = state === 'menu' || follow.distance > 1; // sonst steckt die Kamera im Roboter
      room.levelView.update(dt, { time, minutes: minutes(), tasks, machines, power, faxes, water, robot: shown, groundY, intro: state === 'menu' ? 0 : intro });
      room.virusView.update(time, shown);
      shown.y = center;
      if (state === 'playing') {
        ui.setTime(minutes());
        if (tutorial) { showCoach(); showFarewell(); }
        ui.setTimer([
          { left: virusField.airing, total: virusField.airingTotal, label: 'fensterOffen', ending: 'virenKommen', danger: true },
          { left: machines.slowLeft, total: machines.slowTotal, label: 'gebremst', ending: 'gleichSchnell' },
          { left: faxes.jamLeft, total: faxes.jamTotal, label: 'papierstau', ending: 'faxErwacht', danger: true },
        ], WARN_TIME);
      }
      quality(dt); // vor dem Zeichnen: Eine neue Auflösung leert die Zeichenfläche
      renderer.render(scene, follow.camera);
    },
  });

  ui.showStart();
  if (probe) {
    addEventListener('keydown', (event) => { if (event.code === 'Escape') probe.exit(); });
    probe.ready(play);
    play();
  }
  if (new URLSearchParams(location.search).has('test')) window.spiel = { get sim() { return room.sim; }, tuning, renderer, follow, scene };
}

if (location.protocol !== 'file:') {
  main().catch((error) => {
    showError(error);
    console.error(error);
  });
}
