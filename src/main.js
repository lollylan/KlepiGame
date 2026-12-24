// Einstieg: lädt Inhalte und verbindet die Module. Spielregeln stehen in simulation.js.
import * as THREE from 'three';
import { initPhysics } from './physics.js';
import { loadLevel, parseLevel } from './level-loader.js';
import { createSimulation } from './simulation.js';
import { createLevelView } from './level-view.js';
import { createVirusView } from './enemies-view.js';
import { createRobotView } from './robot-view.js';
import { createFollowCamera } from './camera.js';
import { createInput } from './input.js';
import { createUi, showError } from './ui.js';
import { createTuning, progress } from './storage.js';
import { startLoop } from './loop.js';
import { robotShadow } from './shapes.js';
import { WARN_TIME } from './enemies.js';
import { cableKind, loadCableKinds } from './cable-kinds.js';
import { loadTubeKinds, tubeKind } from './tube-kinds.js';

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
  const ui = createUi(texts, learning, game, tuning);
  const input = createInput(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1f3d57');
  scene.add(new THREE.HemisphereLight('#fff6e6', '#8fa9bd', 2.1));
  const lamp = new THREE.DirectionalLight('#fff1d8', 1.7);
  lamp.position.set(-4, 9, 6);
  scene.add(lamp, robot.root);

  // ---------- Räume ----------
  const rooms = index.rooms.map((file) => ({ file, id: file.replace(/\.json$/, '') }));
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
    ui.setRoom(textOf(level.id));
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
  /** Wer schon etwas gerettet hat, darf alle fertigen Räume und den nächsten wählen. */
  function offerRooms() {
    const count = finishedRooms().length;
    const unlocked = rooms.filter((r, i) => finishedRooms().includes(r) || i === 0 || finishedRooms().includes(rooms[i - 1]));
    ui.setRoomChoice(count ? unlocked.map((r) => ({ name: textOf(r.id).name, choose: () => open(r) })) : []);
    if (room) ui.setRoom(textOf(room.id));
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
  let intent = NO_INTENT;
  const shown = new THREE.Vector3(); // Position zwischen zwei Rechenschritten, für ruckelfreie Anzeige
  const minutes = () => Math.min(clockEnd, clockStart + played * game.spielminutenProSekunde);

  const partsBefore = () => finishedRooms().filter((r) => r.id !== room.id).length;
  const showTubes = () => ui.setTubes(room.sim.tasks.items);
  const kindOf = (item) => (item.family === 'cable' ? cableKind : tubeKind)(item.kind);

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
    ui.showGame(probe ? 0 : partsBefore());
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
      ui.setParts(1);
      return probe.finished({ seconds: played, virusHits });
    }
    const parts = partsBefore() + 1;
    ui.setParts(parts);
    progress.add(room.id);
    const next = nextRoom();
    const result = { roomId: room.id, room: textOf(room.id), next: next && textOf(next.id), minutes: minutes(), virusHits, parts };
    setTimeout(() => ui.showEnd(result), 900);
  }
  const nextRoom = () => rooms[rooms.findIndex((r) => r.id === room.id) + 1] ?? null;

  function handle(event) {
    if (event === 'ventilate') ui.toast(texts.meldungen.lueften);
    const say = texts.meldungen;
    if (event === 'slow') ui.toast(say.bremsen);
    const { tasks } = room.sim;
    if (event === 'pickup') ui.toast(tasks.carried.family === 'cable' ? say.kabelGenommen : say.mitgenommen, 4, { name: kindOf(tasks.carried).name });
    if (event === 'wrongRack') {
      const list = tasks.carried?.family === 'cable' ? say.falscheBuchse : say.falscherStaender;
      ui.toast(list[wrongRacks++ % list.length]);
    }
    if (event === 'sorted') {
      const { wofuer } = kindOf(tasks.lastSorted);
      const list = tasks.lastSorted.family === 'cable' ? say.eingesteckt : say.einsortiert;
      const fact = wofuer && !wofuer.startsWith('[PLATZHALTER') ? ` ${wofuer}` : '';
      ui.toast(list[sortedCount++ % list.length] + fact, fact ? 7 : 3);
    }
    const hasCables = tasks.items.some((t) => t.family === 'cable');
    if (event === 'allSorted') ui.toast(hasCables ? say.alleEingesteckt : say.alleEinsortiert, 5);
    if (event === 'locked') ui.toast(hasCables ? say.kabelFehlen : say.verschlossen, 4, { zahl: tasks.items.filter((t) => t.state !== 'sorted').length });
    if (event === 'jam') ui.toast(say.papierstau, 3.5);
    if (['pickup', 'sorted', 'allSorted', 'faxCable'].includes(event)) showTubes();
    if (event === 'fell') ui.toast(texts.meldungen.gefallen);
    if (event === 'goal') finish();
    const hit = { virus: say.virus, shock: say.strom, fax: say.fax, faxCable: say.faxKabel }[event];
    if (hit) {
      ui.toast(hit[virusHits % hit.length], 3.5);
      virusHits++;
    }
    if (hit || event === 'fell') robot.reset();
  }

  ui.onPlay(play);
  ui.onAgain(play);
  ui.onNext(() => { const next = nextRoom(); if (next) open(next, play); });
  ui.onClear(() => { progress.clear(); offerRooms(); open(rooms[0]); });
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
    const wish = new URLSearchParams(location.search).get('raum'); // z. B. index.html?raum=labor zum Testen
    const first = rooms.find((r) => r.id === wish) ?? rooms.find((r) => !finishedRooms().includes(r)) ?? rooms[0];
    enter(await loadLevel(first.file));
    offerRooms();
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
    },
    step() {
      const { player, virusField } = room.sim;
      const events = room.sim.step(intent, tuning.values);
      intent.jumpPressed = false;
      if (state !== 'playing') return;
      if (player.events.jumped) robot.jumped();
      if (player.events.landed) robot.landed(player.events.landed);
      events.forEach(handle);
      const airing = virusField.airing > 0;
      if (wasAiring && !airing && state === 'playing' && !events.includes('virus')) ui.toast(texts.meldungen.vorbei);
      wasAiring = airing;
    },
    render(dt, alpha) {
      const { player, virusField, tasks, machines, power, faxes } = room.sim;
      shown.set(
        THREE.MathUtils.lerp(player.prev.x, player.pos.x, alpha),
        THREE.MathUtils.lerp(player.prev.y, player.pos.y, alpha),
        THREE.MathUtils.lerp(player.prev.z, player.pos.z, alpha),
      );
      const center = shown.y;
      if (state === 'menu') {
        // Blick in den ganzen Raum, solange der Zettel zu sehen ist
        follow.camera.position.set(-5.5 + Math.sin(time * 0.15) * 0.8, 9.5, 14.5);
        follow.camera.lookAt(-3.6, 0, 0.5);
      } else {
        follow.update(dt, shown, player, controls, tuning.values);
      }
      shown.y -= player.pos.y - player.feetY;
      if (player.grounded) groundY = shown.y;
      robotShadow.value.set(shown.x, shown.y, shown.z, 0.36);
      robot.update(dt, shown, player, tuning.values.tempo);
      robot.root.visible = state === 'menu' || follow.distance > 1; // sonst steckt die Kamera im Roboter
      room.levelView.update(dt, { time, minutes: minutes(), tasks, machines, power, faxes, robot: shown, groundY });
      room.virusView.update(time, shown);
      shown.y = center;
      if (state === 'playing') {
        ui.setTime(minutes());
        ui.setTimer([
          { left: virusField.airing, total: virusField.airingTotal, label: 'fensterOffen', ending: 'virenKommen', danger: true },
          { left: machines.slowLeft, total: machines.slowTotal, label: 'gebremst', ending: 'gleichSchnell' },
          { left: faxes.jamLeft, total: faxes.jamTotal, label: 'papierstau', ending: 'faxErwacht', danger: true },
        ], WARN_TIME);
      }
      renderer.render(scene, follow.camera);
      quality(dt);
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
