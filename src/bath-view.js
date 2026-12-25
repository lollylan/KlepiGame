// Zeichnet, was sich in Toilette und Wartezimmer bewegt: Wasser, Fische, Pömpel und lose Zeitschriften.
import * as THREE from 'three';
import { ShapeBuilder, COLORS, rendering } from './shapes.js';
import { WATER_DEPTH } from './enemies.js';
import { fishPath, fishSettings } from './machines.js';

const HALF = Math.PI / 2;
const MURKY = '#7f8a45';   // trüb statt blau: Blau heißt im Spiel „hier darf man stehen“
const COVERS = ['#e2574c', '#3f9a58', '#7a55c7', '#e8833a', '#2f8f9a'];
const PUMPING = 1.6;       // so lange pumpt der Pömpel

/** Fisch mit Blick nach +z, Länge etwa 1 bei size 1. pad: blaue Standfläche auf dem Rücken. */
function fishShape(color, belly, pad) {
  const b = new ShapeBuilder();
  b.add(new THREE.SphereGeometry(0.5, 14, 10), color, 0, 0, 0, null, [0.62, 0.55, 1]);
  b.add(new THREE.SphereGeometry(0.46, 12, 8), belly, 0, -0.06, 0.03, null, [0.6, 0.5, 0.98]);
  for (const s of [-1, 1]) {
    b.add(new THREE.SphereGeometry(0.1, 10, 8), COLORS.paper, s * 0.22, 0.1, 0.34);
    b.add(new THREE.SphereGeometry(0.05, 8, 6), COLORS.ink, s * 0.28, 0.11, 0.39);
    b.box(0.3, 0.03, 0.18, color, s * 0.38, -0.04, 0.02, [0, s * 0.5, s * -0.4]);
  }
  if (!pad) b.add(new THREE.ConeGeometry(0.16, 0.26, 4), color, 0, 0.33, -0.05, null, [0.3, 1, 1.4]);
  return b;
}
function tailShape(color) {
  return new ShapeBuilder().box(0.05, 0.3, 0.34, color, 0, 0.08, -0.16, [0.6, 0, 0]).box(0.05, 0.3, 0.34, color, 0, -0.06, -0.16, [-0.6, 0, 0]);
}
function createFish(material, color, belly, pad = false) {
  const root = new THREE.Group();
  const tail = tailShape(color).mesh(material);
  tail.position.z = -0.44;
  root.add(fishShape(color, belly, pad).mesh(material), tail);
  root.userData.moves = true;
  return { root, tail };
}

/** Zusammenhängende freie Wasserfelder einer Reihe, darin schwimmen die kleinen Fische. */
function freeLanes(level, cells) {
  const busy = new Set();
  for (const f of level.blocks.filter((o) => o.type === 'fish')) {
    for (const c of fishPath(f, level.cellSize).cells) busy.add(`${c.row},${c.col}`);
  }
  if (level.blocks.some((o) => o.type === 'belt')) return []; // im Spülwasser der Aufbereitung schwimmt nichts
  const lanes = [];
  for (const row of new Set(cells.map((c) => c.row))) {
    let run = [];
    const close = () => { if (run.length >= 4) lanes.push(run); run = []; };
    for (const c of cells.filter((o) => o.row === row).sort((a, b) => a.col - b.col)) {
      if (!level.isTop(c) || busy.has(`${row},${c.col}`)) { close(); continue; }
      if (run.length && c.col !== run.at(-1).col + 1) close();
      run.push(c);
    }
    close();
  }
  return lanes;
}

export function createWaterView(level, group, material) {
  const cs = level.cellSize;
  const cells = level.blocks.filter((o) => o.type === 'waterFloor');
  if (!cells.length) return () => {};
  const surface = new ShapeBuilder();
  for (const c of cells) surface.place(c.x, c.y1, c.z).add(new THREE.PlaneGeometry(cs, cs).rotateX(-HALF), MURKY);
  const water = surface.mesh(new THREE[rendering.fine ? 'MeshStandardMaterial' : 'MeshLambertMaterial']({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, ...(rendering.fine && { roughness: 0.42 }) }));
  water.userData.moves = true;
  // Handtuchrollen halten das Wasser von trockenen Feldern fern
  const wet = new Set(cells.map((c) => `${c.row},${c.col}`));
  const dry = new Set(level.blocks.filter((o) => o.type === 'floor' && o.layer === 0 && level.isTop(o)).map((o) => `${o.row},${o.col}`));
  const towels = new ShapeBuilder();
  for (const c of cells) {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!dry.has(`${c.row + dr},${c.col + dc}`)) continue;
      towels.place(c.x + dc * 0.42 * cs, c.y1 + 0.1, c.z + dr * 0.42 * cs, dr ? HALF : 0)
        .add(new THREE.CylinderGeometry(0.13, 0.13, cs * 0.98, 10).rotateX(HALF), (c.row + c.col) % 2 ? COLORS.paper : '#e9b7a4', 0, 0, 0);
    }
  }
  group.add(water, towels.mesh(material));
  // Wellenringe
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.2, 0.235, 20).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: '#d5dba4', transparent: true, opacity: 0.45, depthWrite: false }), 12);
  rings.frustumCulled = false;
  group.add(rings);
  const lanes = freeLanes(level, cells);
  const step = Math.max(1, Math.floor(lanes.length / 3));
  const small = lanes.filter((_, i) => i % step === 0).slice(0, 3).map((lane, i) => {
    const fish = createFish(material, ['#e8833a', '#f0a24a', '#d9673f'][i], '#f7e3c0');
    group.add(fish.root);
    return { ...fish, x0: lane[0].x, x1: lane.at(-1).x, z: lane[0].z, y: lane[0].y1, speed: 0.5 + i * 0.12 };
  });
  const m = new THREE.Matrix4();
  return (dt, { time, water: state }) => {
    const depth = state?.depth ?? 1;
    water.visible = rings.visible = depth > 0;
    water.position.y = WATER_DEPTH * cs * depth;
    water.material.opacity = 0.8 * Math.min(1, depth * 3);
    for (let i = 0; i < 12; i++) {
      const t = (time * 0.35 + i * 0.618) % 1;
      const c = cells[(i * 37 + Math.floor(time * 0.35 + i * 0.618) * 11) % cells.length];
      const size = 0.4 + t * 1.6;
      m.makeScale(size, 1, size).setPosition(c.x, c.y1 + WATER_DEPTH * cs * depth + 0.01, c.z);
      rings.setMatrixAt(i, m);
    }
    rings.material.opacity = 0.3 * depth;
    rings.instanceMatrix.needsUpdate = true;
    small.forEach((f, i) => {
      const phase = (time * f.speed) / Math.max(1, (f.x1 - f.x0) / 4) + i * 2;
      f.root.visible = depth > 0;
      f.root.position.set(f.x0 + (f.x1 - f.x0) * (0.5 - 0.5 * Math.cos(phase)), f.y + WATER_DEPTH * cs * depth * 0.9, f.z + Math.sin(time * 1.3 + i) * 0.12);
      f.root.rotation.y = Math.sin(phase) >= 0 ? HALF : -HALF;
      f.tail.rotation.y = Math.sin(time * 9 + i) * 0.5;
      f.root.scale.setScalar(0.42 * cs * Math.min(1, depth * 2));
    });
  };
}

/** Der große Fisch, der Klepi mitnimmt. Läuft das Wasser ab, verschwindet er mit ihm. */
export function createFishViews(level, group, material) {
  const cs = level.cellSize;
  const views = level.blocks.filter((o) => o.type === 'fish').map((block) => {
    const fish = createFish(material, '#e8833a', '#f7e3c0', true);
    const { top } = fishSettings(block.params);
    const back = new ShapeBuilder().add(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 20), COLORS.chair, 0, top - 0.035, 0).mesh(material);
    const body = fish.root.children;
    for (const part of body) { part.scale.setScalar(1.55); part.position.multiplyScalar(1.55); part.position.y = 0.02; }
    fish.root.add(back);
    fish.root.scale.setScalar(cs);
    fish.root.position.set(block.x, block.y0, block.z);
    fish.root.rotation.y = block.facing * HALF;
    group.add(fish.root);
    return { ...fish, block, turn: block.facing * HALF };
  });
  return (dt, { time, machines, water }) => {
    const depth = water?.depth ?? 1;
    for (const v of views) {
      const f = machines?.fishes.find((o) => o.block === v.block);
      v.tail.rotation.y = Math.sin(time * 6) * 0.45;
      if (!f) continue;
      v.root.visible = depth > 0;
      v.root.position.set(f.pad.x, v.block.y0 - (1 - depth) * 0.3, f.pad.z);
      v.root.scale.setScalar(Math.max(0.01, cs * Math.min(1, depth * 1.6)));
      v.turn += Math.atan2(Math.sin(f.turn - v.turn), Math.cos(f.turn - v.turn)) * (1 - Math.exp(-dt * 6));
      v.root.rotation.y = v.turn;
    }
  };
}

const pickRing = () => new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 28).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.9, depthWrite: false }));

export function createPlungerViews(level, group, material) {
  const views = level.blocks.filter((o) => o.type === 'plunger').map((block) => {
    const b = new ShapeBuilder();
    b.add(new THREE.CylinderGeometry(0.13, 0.27, 0.24, 16), '#c8402f', 0, 0.12, 0);
    b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 16), '#9c2c20', 0, 0.025, 0);
    b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 10), COLORS.table, 0, 0.6, 0);
    b.add(new THREE.SphereGeometry(0.075, 10, 8), COLORS.tableDark, 0, 0.98, 0);
    const mesh = b.mesh(material);
    mesh.userData.moves = true;
    const ring = pickRing();
    ring.position.set(block.x, block.y0 + 0.03, block.z);
    mesh.position.set(block.x, block.y0, block.z);
    group.add(mesh, ring);
    return { block, mesh, ring, used: 0 };
  });
  const goal = new THREE.Vector3();
  return (dt, { time, tasks, robotOf }) => {
    for (const v of views) {
      const item = tasks.items?.find((t) => t.block === v.block);
      const state = item?.state ?? 'lying';
      const robot = robotOf(item);
      v.ring.visible = state === 'lying';
      v.used = state === 'sorted' ? v.used + dt : 0;
      if (state === 'carried' && robot) goal.set(robot.x, robot.y + 1.3 + Math.sin(time * 5) * 0.025, robot.z);
      else if (state === 'sorted') goal.set(item.rack.x, item.rack.y0 + 0.42 + (v.used < PUMPING ? Math.abs(Math.sin(v.used * 9)) * 0.4 : 0), item.rack.z + 0.1);
      else goal.set(v.block.x, v.block.y0 + 0.08 + Math.sin(time * 2.4) * 0.05, v.block.z);
      v.mesh.position.lerp(goal, 1 - Math.exp(-dt * 16));
      v.mesh.rotation.z = state === 'lying' ? 0.18 : 0;
    }
  };
}

const SHELF_ROWS = [1.2, 0.77, 0.34]; // Höhe der Fachreihen im Lesezirkel-Regal, siehe furniture.js
const SHELF_SIZE = 0.54;

/** Lose Zeitschriften: Eingesammelte stapeln sich auf Klepis Kopf, am Lesezirkel-Regal fliegen sie in die Fächer. */
export function createMagazineViews(level, group, material) {
  const views = level.blocks.filter((o) => o.type === 'looseMagazine').map((block, i) => {
    const b = new ShapeBuilder();
    b.box(0.5, 0.05, 0.64, COVERS[i % COVERS.length], 0, 0.025, 0);
    b.box(0.36, 0.012, 0.13, COLORS.paper, 0, 0.055, -0.19).box(0.36, 0.012, 0.24, '#f0c39a', 0, 0.055, 0.1);
    const mesh = b.mesh(material);
    mesh.userData.moves = true;
    const ring = pickRing();
    ring.position.set(block.x, block.y0 + 0.03, block.z);
    mesh.position.set(block.x, block.y0 + 0.1, block.z);
    group.add(mesh, ring);
    mesh.rotation.order = 'YXZ';
    return { block, mesh, ring, turn: (block.row * 3 + block.col) % 6 };
  });
  // Gelber Pfeil über dem Regal, solange Klepi etwas zum Ablegen hat
  const arrows = level.blocks.filter((o) => o.type === 'magazineShelf').map((shelf) => {
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: COLORS.action, emissive: '#6a4a00' }));
    arrow.position.set(shelf.x, shelf.y0 + 2.1, shelf.z);
    arrow.visible = false;
    group.add(arrow);
    return { arrow, y: shelf.y0 + 2.1 };
  });
  const goal = new THREE.Vector3();
  return (dt, { time, tasks, robot, robotOf }) => {
    let carrying = false;
    for (const v of views) {
      const item = tasks.items?.find((t) => t.block === v.block);
      const state = robot ? item?.state ?? 'lying' : 'lying';
      v.ring.visible = state === 'lying';
      let size = 1;
      if (state === 'sorted') {
        const { rack: shelf, slot } = item;
        const side = ((slot % 3) - 1) * 0.29;
        const layer = Math.floor(slot / 9); // mehr als neun: hintereinander
        const depth = 0.1 - layer * 0.06;
        const a = shelf.facing * HALF;
        goal.set(shelf.x + Math.cos(a) * side + Math.sin(a) * depth, shelf.y0 + SHELF_ROWS[Math.floor(slot / 3) % 3], shelf.z - Math.sin(a) * side + Math.cos(a) * depth);
        v.mesh.rotation.set(1.3, a, 0);
        size = SHELF_SIZE;
      } else if (state === 'carried') {
        carrying = true;
        const robot = robotOf(item);
        goal.set(robot.x, robot.y + 1.33 + item.slot * 0.065, robot.z);
        v.mesh.rotation.set(0, v.turn * 0.12, 0);
      } else {
        goal.set(v.block.x, v.block.y0 + 0.16 + Math.sin(time * 2.4 + v.turn) * 0.05, v.block.z);
        v.mesh.rotation.set(0.35, time * 0.6 + v.turn, 0);
      }
      // Im Regal nacheinander einsortieren statt alle auf einen Schlag
      v.mesh.position.lerp(goal, 1 - Math.exp(-dt * (state === 'carried' ? 24 : state === 'sorted' ? 9 - (item.slot % 9) * 0.7 : 16)));
      v.mesh.scale.setScalar(v.mesh.scale.x + (size - v.mesh.scale.x) * (1 - Math.exp(-dt * 8)));
    }
    for (const { arrow, y } of arrows) {
      arrow.visible = carrying;
      arrow.position.y = y + Math.sin(time * 4) * 0.1;
      arrow.rotation.y = time * 1.5;
    }
  };
}
