// Zeichnet, was sich im Empfang bewegt: Praxistür, Kolleginnen und Kollegen, Schleusentüren, Akku und Ladestation.
import * as THREE from 'three';
import { ShapeBuilder, COLORS, boltGeometry } from './shapes.js';

const HALF = Math.PI / 2;
const STAY = 3.3;      // so lange spricht jede Person, dann geht sie los
const WALK_SPEED = 1.9;
const PEOPLE = [
  { top: '#d9673f', trousers: '#f4f1e6', skin: '#e9b690', hair: '#5a3a26', bun: true, bag: '#3f9a58' },
  { top: '#3f9a58', trousers: '#f4f1e6', skin: '#a8714c', hair: '#2a2024', bun: false, bag: '#e2574c' },
  { top: '#fffdf4', trousers: '#55708a', skin: '#f0c7a4', hair: '#9aa0a5', bun: false, bag: '#9c683a' },
];

/** Der Abschied: Wer spricht wann? Ganz am Ende sind alle zur Tür hinaus. */
export const farewellLength = (count) => count * STAY + 2.6;
export const speakerAt = (time, count) => (time < count * STAY ? Math.floor(time / STAY) : -1);

function createPerson(look, material) {
  const root = new THREE.Group();
  root.userData.moves = true;
  const body = new ShapeBuilder()
    .soft(0.46, 0.62, 0.3, look.top, 0, 1.08, 0, null, 0.12)
    .add(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 10), look.skin, 0, 1.42, 0)
    .add(new THREE.SphereGeometry(0.21, 16, 12), look.skin, 0, 1.64, 0, null, [0.94, 1.08, 0.96])
    .add(new THREE.SphereGeometry(0.225, 16, 10, 0, Math.PI * 2, 0, HALF * 1.05), look.hair, 0, 1.68, -0.035, [-0.35, 0, 0], [1, 1.02, 1]);
  if (look.bun) body.add(new THREE.SphereGeometry(0.1, 12, 8), look.hair, 0, 1.84, -0.17);
  for (const x of [-0.075, 0.075]) body.add(new THREE.SphereGeometry(0.026, 8, 6), COLORS.ink, x, 1.64, 0.19);
  body.soft(0.1, 0.022, 0.03, '#8a4a38', 0, 1.555, 0.185, null, 0.01);
  body.soft(0.12, 0.3, 0.34, look.bag, -0.3, 0.86, 0, null, 0.04).box(0.04, 0.72, 0.03, look.bag, -0.08, 1.16, 0.16, [0, 0, -0.62]);
  const upper = body.mesh(material);
  const limb = (x, y, build) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(build(new ShapeBuilder()).mesh(material));
    root.add(pivot);
    return pivot;
  };
  const leg = (b) => b.soft(0.18, 0.76, 0.2, look.trousers, 0, -0.38, 0, null, 0.06).soft(0.18, 0.1, 0.3, COLORS.ink, 0, -0.75, 0.05, null, 0.04);
  const arm = (b) => b.soft(0.13, 0.34, 0.15, look.top, 0, -0.14, 0, null, 0.05).soft(0.1, 0.34, 0.1, look.skin, 0, -0.42, 0, null, 0.045);
  root.add(upper);
  return { root, upper, legs: [limb(-0.11, 0.8, leg), limb(0.11, 0.8, leg)], arms: [limb(-0.26, 1.3, arm), limb(0.26, 1.3, arm)] };
}

/** Das Team verabschiedet sich und geht. state.intro: Sekunden seit Beginn, fehlt im Editor. */
export function createColleagueViews(level, group, material) {
  const places = level.blocks.filter((o) => o.type === 'colleague').sort((a, b) => (a.params.order ?? 1) - (b.params.order ?? 1));
  const door = level.blocks.find((o) => o.type === 'wall' && o.params.decor === 'door');
  const start = level.start;
  const people = places.map((block, i) => {
    const person = createPerson(PEOPLE[i % PEOPLE.length], material);
    person.root.scale.setScalar(level.cellSize);
    person.root.position.set(block.x, block.y0, block.z);
    group.add(person.root);
    const turn = start && level.blocks.length > 1 ? Math.atan2(start.x - block.x, start.z - block.z) : 0;
    const path = door ? [[block.x, block.z], [door.x, door.z + 1.5], [door.x, door.z - 0.2]] : null;
    return { ...person, block, turn, path };
  });
  return (dt, { time, intro = 0 }) => {
    people.forEach((p, i) => {
      const speaking = intro >= i * STAY && intro < (i + 1) * STAY;
      let left = Math.max(0, intro - (i + 1) * STAY) * WALK_SPEED;
      const walking = left > 0 && p.path;
      let [x, z] = [p.block.x, p.block.z];
      let turn = p.turn;
      let gone = false;
      if (walking) {
        for (let k = 1; k < p.path.length; k++) {
          const [ax, az] = p.path[k - 1];
          const [bx, bz] = p.path[k];
          const length = Math.hypot(bx - ax, bz - az);
          const share = Math.min(1, left / (length || 1));
          x = ax + (bx - ax) * share;
          z = az + (bz - az) * share;
          if (length) turn = Math.atan2(bx - ax, bz - az);
          left -= length;
          if (left <= 0) break;
          gone = k === p.path.length - 1;
        }
      }
      p.root.visible = !gone;
      if (gone) return;
      p.root.position.set(x, p.block.y0 + (walking ? Math.abs(Math.sin(time * 8)) * 0.04 : 0), z);
      const delta = Math.atan2(Math.sin(turn - p.root.rotation.y), Math.cos(turn - p.root.rotation.y));
      p.root.rotation.y += delta * (dt ? 1 - Math.exp(-dt * 9) : 1);
      const swing = walking ? Math.sin(time * 8 + i) * 0.55 : 0;
      p.legs[0].rotation.x = swing;
      p.legs[1].rotation.x = -swing;
      p.arms[0].rotation.x = -swing * 0.7;
      p.arms[1].rotation.x = swing * 0.7;
      // Wer spricht, winkt
      const wave = speaking ? 2.5 + Math.sin(time * 9) * 0.28 : 0.06;
      p.arms[1].rotation.z += (wave - p.arms[1].rotation.z) * (1 - Math.exp(-dt * 10));
      p.upper.rotation.z = speaking ? Math.sin(time * 4) * 0.02 : 0;
    });
  };
}

/** Gläserne Eingangstür in der Rückwand. Sie geht auf, solange noch jemand hinauswill. */
export function createDoorViews(level, group, material) {
  const cs = level.cellSize;
  const count = level.blocks.filter((o) => o.type === 'colleague').length;
  const doors = level.blocks.filter((o) => o.type === 'wall' && o.params.decor === 'door').map((block) => {
    const root = new THREE.Group();
    const turn = block.facing * HALF;
    root.position.set(block.x + Math.sin(turn) * cs / 2, block.y0, block.z + Math.cos(turn) * cs / 2);
    root.rotation.y = turn;
    root.scale.setScalar(cs);
    root.userData.moves = true;
    // Draußen ist es schon dunkel, eine Laterne brennt
    const night = new ShapeBuilder().box(1.7, 2.2, 0.01, '#24395c', 0, 1.1, 0.012).box(1.7, 0.36, 0.01, '#3a4c66', 0, 0.18, 0.016)
      .box(0.05, 1.3, 0.01, '#10203a', 0.42, 0.95, 0.02).add(new THREE.SphereGeometry(0.13, 12, 8), COLORS.action, 0.42, 1.66, 0.02, null, [1, 1, 0.1]);
    root.add(night.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
    root.add(new ShapeBuilder()
      .box(0.1, 2.3, 0.12, COLORS.ink, -0.9, 1.15, 0.05).box(0.1, 2.3, 0.12, COLORS.ink, 0.9, 1.15, 0.05).box(1.9, 0.14, 0.16, COLORS.ink, 0, 2.29, 0.06)
      .soft(1.5, 0.03, 0.8, COLORS.robotDark, 0, 0.012, 0.5, null, 0.01).mesh(material));
    const glass = new THREE.MeshLambertMaterial({ color: '#bfe6ee', transparent: true, opacity: 0.3, depthWrite: false });
    const wings = [-1, 1].map((side) => {
      const wing = new THREE.Group();
      wing.add(new ShapeBuilder().box(0.05, 2.18, 0.05, COLORS.metal, -0.4, 1.1, 0).box(0.05, 2.18, 0.05, COLORS.metal, 0.4, 1.1, 0)
        .box(0.85, 0.06, 0.05, COLORS.metal, 0, 2.17, 0).box(0.85, 0.1, 0.05, COLORS.metal, 0, 0.06, 0).box(0.8, 0.06, 0.02, COLORS.paper, 0, 1.2, 0).mesh(material));
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.1), glass);
      pane.position.y = 1.1;
      wing.add(pane);
      wing.position.set(side * 0.425, 0, 0.09);
      root.add(wing);
      return { wing, side };
    });
    group.add(root);
    return wings;
  });
  let open = 0;
  return (dt, { intro = 0 }) => {
    const wanted = intro > STAY * 0.9 && intro < farewellLength(count) - 0.3 ? 1 : 0;
    open += (wanted - open) * (1 - Math.exp(-dt * 5));
    for (const wings of doors) for (const { wing, side } of wings) wing.position.x = side * (0.425 + open * 0.8);
  };
}

/** Schleusentür: zu hoch zum Drüberspringen. Ist ihr Knopf gedrückt, versinkt sie im Boden. */
export function createGateViews(level, group, material) {
  const views = level.blocks.filter((o) => o.type === 'gate').map((block) => {
    const root = new THREE.Group();
    root.userData.moves = true;
    root.position.set(block.x, block.y0, block.z);
    root.rotation.y = block.facing * HALF;
    root.scale.setScalar(level.cellSize);
    const b = new ShapeBuilder().box(0.99, 1.8, 0.16, COLORS.robotDark, 0, 0.9, 0).box(0.99, 0.12, 0.2, COLORS.metal, 0, 1.84, 0);
    for (const z of [-0.085, 0.085]) {
      b.box(0.99, 0.3, 0.01, COLORS.ink, 0, 1.5, z);
      for (const x of [-0.375, -0.125, 0.125, 0.375]) b.box(0.1, 0.34, 0.014, COLORS.action, x, 1.5, z, [0, 0, -0.55]);
      for (const y of [0.35, 0.75, 1.15]) b.box(0.99, 0.03, 0.012, COLORS.ink, 0, y, z);
    }
    const panel = b.mesh(material);
    const rail = new ShapeBuilder().box(1, 0.02, 0.3, COLORS.ink, 0, 0.012, 0).mesh(material);
    root.add(panel, rail);
    group.add(root);
    return { panel, id: block.params.id, down: 0 };
  });
  return (dt, { tasks }) => {
    for (const v of views) {
      const open = tasks.openGates?.has(v.id) ? 1 : 0;
      v.down += (open - v.down) * (1 - Math.exp(-dt * 3.2));
      v.panel.position.y = -v.down * 1.95;
      v.panel.visible = v.down < 0.985;
    }
  };
}

/** Akku zum Tragen. In der Ladestation leuchtet er, und der gelbe Pfeil zeigt, wohin er soll. */
export function createPowerCellViews(level, group, material) {
  const cells = level.blocks.filter((o) => o.type === 'powerCell').map((block) => {
    const b = new ShapeBuilder()
      .add(new THREE.CylinderGeometry(0.19, 0.19, 0.46, 18), '#3f9a58', 0, 0.27, 0)
      .add(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18), COLORS.ink, 0, 0.05, 0).add(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18), COLORS.ink, 0, 0.5, 0)
      .add(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), COLORS.metal, 0, 0.57, 0);
    for (const turn of [0, Math.PI]) b.add(boltGeometry(), COLORS.action, 0, 0.27, Math.cos(turn) * 0.17, [0, turn, 0], [0.34, 0.3, 1]);
    const mesh = b.mesh(material);
    mesh.userData.moves = true;
    mesh.position.set(block.x, block.y0, block.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.position.set(block.x, block.y0 + 0.03, block.z);
    group.add(mesh, ring);
    return { block, mesh, ring };
  });
  const docks = level.blocks.filter((o) => o.type === 'chargeDock').map((dock) => {
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: COLORS.action, emissive: '#6a4a00' }));
    arrow.visible = false;
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.03), new THREE.MeshBasicMaterial({ color: COLORS.robotDark }));
    const turn = dock.facing * HALF;
    light.position.set(dock.x + Math.sin(turn) * 0.13, dock.y0 + 0.98, dock.z + Math.cos(turn) * 0.13);
    light.rotation.y = turn;
    arrow.position.set(dock.x, dock.y0 + 2.2, dock.z);
    arrow.userData.moves = true;
    group.add(arrow, light);
    return { dock, arrow, light };
  });
  const goal = new THREE.Vector3();
  const on = new THREE.Color(COLORS.glow);
  const off = new THREE.Color(COLORS.robotDark);
  return (dt, { time, tasks, robotOf }) => {
    let carrying = false;
    for (const v of cells) {
      const item = tasks.items?.find((t) => t.block === v.block);
      const state = item?.state ?? 'lying';
      const robot = robotOf(item);
      v.ring.visible = state === 'lying';
      v.mesh.rotation.y = state === 'lying' ? time * 0.9 : 0;
      if (state === 'carried' && robot) {
        carrying = true;
        goal.set(robot.x, robot.y + 1.4 + Math.sin(time * 5) * 0.025, robot.z);
      } else if (state === 'sorted') {
        const turn = item.rack.facing * HALF;
        goal.set(item.rack.x + Math.sin(turn) * 0.16, item.rack.y0 + 0.3, item.rack.z + Math.cos(turn) * 0.16);
      } else goal.set(v.block.x, v.block.y0 + 0.1 + Math.sin(time * 2.4) * 0.05, v.block.z);
      v.mesh.position.lerp(goal, 1 - Math.exp(-dt * 14));
    }
    for (const { dock, arrow, light } of docks) {
      arrow.visible = carrying;
      arrow.position.y = dock.y0 + 2.2 + Math.sin(time * 4) * 0.1;
      arrow.rotation.y = time * 1.5;
      const charged = cells.some((v) => tasks.items?.find((t) => t.block === v.block)?.rack === dock);
      light.material.color.lerpColors(off, on, charged ? 0.75 + Math.sin(time * 4) * 0.25 : 0);
    }
  };
}
