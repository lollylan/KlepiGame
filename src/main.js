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
    loadJson('content/spielgefuehl.json'), loadJson('levels/index.json'), initPhysics(),
  ]);
  const [level, robot] = await Promise.all([probe ? parseLevel(probe.json, probe.file) : loadLevel(index.rooms[0]), createRobotView(game.figur)]);

  const tuning = createTuning(defaults);
  const ui = createUi(texts, learning, game, tuning);
  const input = createInput(canvas);
  const sim = createSimulation(level);
  const { player, virusField, tasks } = sim;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1f3d57');
  scene.add(new THREE.HemisphereLight('#fff6e6', '#8fa9bd', 2.1));
  const lamp = new THREE.DirectionalLight('#fff1d8', 1.7);
  lamp.position.set(-4, 9, 6);
  scene.add(lamp);
  const levelView = createLevelView(level);
  const virusView = createVirusView(level, virusField);
  scene.add(levelView.group, virusView.group, robot.root);

  const follow = createFollowCamera(sim.physics.cameraClearance);
  const quality = createQuality(renderer);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    follow.resize(innerWidth / innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  const toMinutes = (text) => text.split(':').reduce((h, m) => Number(h) * 60 + Number(m), 0);
  const clockStart = toMinutes(game.uhrStart) || 1080;
  const clockEnd = toMinutes(game.uhrEnde) || 1439;

  let state = 'menu'; // menu, playing, finished
  let played = 0;
  let time = 0;
  let virusHits = 0;
  let wasAiring = false;
  let controls = null;
  let intent = NO_INTENT;
  const shown = new THREE.Vector3(); // Position zwischen zwei Rechenschritten, für ruckelfreie Anzeige
  const minutes = () => Math.min(clockEnd, clockStart + played * game.spielminutenProSekunde);

  function play() {
    sim.restart();
    played = virusHits = 0;
    wasAiring = false;
    state = 'playing';
    shown.copy(player.pos);
    follow.snap(shown, player, tuning.values);
    input.setEnabled(true);
    ui.showGame(0);
    if (!probe) ui.toast(texts.meldungen.auftrag, 6);
  }

  function finish() {
    state = 'finished';
    input.setEnabled(false);
    intent = NO_INTENT;
    ui.setParts(1);
    robot.jumped();
    if (probe) return probe.finished({ seconds: played, virusHits });
    progress.add(level.id);
    const result = { roomId: level.id, minutes: minutes(), virusHits, parts: 1 };
    setTimeout(() => ui.showEnd(result), 900);
  }

  function handle(event) {
    if (event === 'ventilate') ui.toast(texts.meldungen.lueften);
    if (event === 'fell') ui.toast(texts.meldungen.gefallen);
    if (event === 'goal') finish();
    if (event === 'virus') {
      ui.toast(texts.meldungen.virus[virusHits % texts.meldungen.virus.length], 3.5);
      virusHits++;
    }
    if (event === 'virus' || event === 'fell') robot.reset();
  }

  ui.onPlay(play);
  ui.onAgain(play);
  ui.onClear(() => progress.clear());
  ui.onToggle(() => ui.toggleTuning());
  input.onToggleTuning(() => ui.toggleTuning());
  input.onConfirm(() => { if (state === 'menu' || (probe && state === 'finished') || !document.getElementById('end').hidden) play(); });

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
      const events = sim.step(intent, tuning.values);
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
      robotShadow.value.set(shown.x, shown.y, shown.z, 0.36);
      robot.update(dt, shown, player, tuning.values.tempo);
      robot.root.visible = state === 'menu' || follow.distance > 1; // sonst steckt die Kamera im Roboter
      levelView.update(dt, { time, minutes: minutes(), tasks });
      virusView.update(time, shown);
      shown.y = center;
      if (state === 'playing') {
        ui.setTime(minutes());
        ui.setAiring(virusField.airing, virusField.airingTotal, WARN_TIME);
      }
      renderer.render(scene, follow.camera);
      quality(dt);
    },
  });

  ui.showStart(progress.parts().includes(level.id));
  if (probe) {
    addEventListener('keydown', (event) => { if (event.code === 'Escape') probe.exit(); });
    probe.ready(play);
    play();
  }
  if (new URLSearchParams(location.search).has('test')) window.spiel = { sim, tuning, renderer, follow, scene };
}

if (location.protocol !== 'file:') {
  main().catch((error) => {
    showError(error);
    console.error(error);
  });
}
