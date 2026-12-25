// Zeichnet, was sich im Serverraum bewegt: Kabel, Stromplatten und Faxgeräte.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { SHAPES, signColor, signTurn } from './tube-kinds.js';
import { cableKind } from './cable-kinds.js';
import { sign } from './lab-view.js';

const HALF = Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0);
const LINK = 0.3;        // Länge eines Kabelstücks
const MAX_LINKS = 300;
const SHEETS = 10;       // so viele Blätter je Fax werden höchstens gezeichnet

/** Schaltschrank mit Buchse, dahinter das Schild in der Kabelfarbe. */
export function drawSocket(b, params) {
  const kind = cableKind(params.kind);
  b.soft(0.9, 1, 0.42, COLORS.robot, 0, 0.5, -0.02, null, 0.04).box(0.92, 0.1, 0.44, COLORS.robotDark, 0, 0.05, -0.02);
  b.box(0.6, 0.6, 0.03, kind.farbe, 0, 0.58, 0.2);
  b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 20).rotateX(HALF), COLORS.ink, 0, 0.58, 0.21);
  for (const x of [-0.07, 0.07]) b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8).rotateX(HALF), COLORS.metal, x, 0.58, 0.24);
  b.box(0.07, 0.5, 0.05, COLORS.metal, 0, 1.1, -0.18);
  b.soft(0.86, 0.7, 0.07, kind.farbe, 0, 1.55, -0.18, null, 0.03);
  for (const z of [-0.14, -0.22]) sign(b, kind.zeichen, 0.24, signColor(kind.farbe), 0, 1.55, z, true);
}

/** Stromplatte: dunkler Boden mit dem Zeichen des Kabels, das sie abschaltet. */
export function drawPowerFloor(b, cs, params) {
  b.add(new THREE.PlaneGeometry(cs, cs).rotateX(-HALF), '#4c5a72');
  b.add(new THREE.PlaneGeometry(cs * 0.92, cs * 0.92).rotateX(-HALF), '#5b6a84', 0, 0.004, 0);
  if (!params.kind) return;
  const kind = cableKind(params.kind);
  b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.008, SHAPES[kind.zeichen]).rotateY(signTurn(kind.zeichen)), kind.farbe, 0, 0.008, 0);
}

export function createPowerView(level, group) {
  const cs = level.cellSize;
  const views = new Map();
  const bolt = new ShapeBuilder();
  for (const [x, z, turn] of [[-0.2, -0.05, 0.7], [0, 0, -0.9], [0.2, 0.05, 0.7]]) bolt.box(0.28, 0.03, 0.05, '#ff5fae', x, 0, z, [0, turn, 0]);
  const boltGeometry = bolt.build();
  const cells = level.blocks.filter((o) => o.type === 'powerFloor');
  const keyOf = (p) => `${p.kind}|${p.pulse}|${p.phase}`;
  for (const key of new Set(cells.map((c) => keyOf(c.params)))) {
    const own = cells.filter((c) => keyOf(c.params) === key);
    const glow = new ShapeBuilder();
    for (const c of own) glow.place(c.x, c.y1 + 0.014, c.z).add(new THREE.PlaneGeometry(cs, cs).rotateX(-HALF), COLORS.virus);
    const glowMesh = glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false }));
    const bolts = new THREE.InstancedMesh(boltGeometry.clone(), new THREE.MeshBasicMaterial({ vertexColors: true }), own.length * 2);
    bolts.frustumCulled = false;
    group.add(glowMesh, bolts);
    views.set(key, { own, glowMesh, bolts, next: 0 });
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  return (dt, state) => {
    for (const [key, v] of views) {
      const g = state.power?.groups.find((o) => keyOf(o.cells[0].params) === key);
      const live = g?.live ?? true;
      v.bolts.visible = live;
      v.glowMesh.visible = live || !!g?.warn;
      v.glowMesh.material.opacity = live ? 0.42 + Math.sin(state.time * 9) * 0.06 : 0.12 + 0.12 * Math.sin(state.time * 40);
      if (!live || state.time < v.next) continue;
      v.next = state.time + 0.09; // Blitze springen in kleinen Rucken
      v.own.forEach((c, i) => {
        for (const k of [0, 1]) {
          const n = Math.abs(Math.sin((i * 2 + k + 1) * 12.9 + Math.floor(state.time * 11) * 78.2) * 437.5) % 1;
          pos.set(c.x + (n - 0.5) * 0.5 * cs, c.y1 + 0.05 + n * 0.1, c.z + (((n * 7) % 1) - 0.5) * 0.6 * cs);
          q.setFromAxisAngle(UP, n * 21);
          v.bolts.setMatrixAt(i * 2 + k, m.compose(pos, q, scale.setScalar(0.7 + n * 0.5)));
        }
      });
      v.bolts.instanceMatrix.needsUpdate = true;
    }
  };
}

function plugMesh(kind, material) {
  const b = new ShapeBuilder();
  b.add(new THREE.CylinderGeometry(0.15, 0.12, 0.26, 14), kind.farbe, 0, 0.16, 0);
  b.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), COLORS.ink, 0, 0.3, 0);
  for (const x of [-0.07, 0.07]) b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), COLORS.metal, x, 0.4, 0);
  sign(b, kind.zeichen, 0.07, signColor(kind.farbe), 0, 0.16, 0.145, true);
  return b.mesh(material);
}

export function createCableViews(level, group, material) {
  const views = level.blocks.filter((o) => o.type === 'cable').map((block) => {
    const kind = cableKind(block.params.kind);
    const reel = new ShapeBuilder();
    for (const y of [0.04, 0.26]) reel.add(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 18), COLORS.robotDark, 0, y, 0);
    reel.add(new THREE.CylinderGeometry(0.25, 0.25, 0.2, 18), kind.farbe, 0, 0.15, 0);
    const base = reel.mesh(material);
    base.position.set(block.x, block.y0, block.z);
    const plug = new THREE.Group();
    plug.userData.moves = true;
    plug.add(plugMesh(kind, material));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 28).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.action, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.position.set(block.x, block.y0 + 0.03, block.z);
    const rope = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), new THREE.MeshLambertMaterial({ color: kind.farbe }), MAX_LINKS);
    rope.count = 0;
    rope.frustumCulled = false;
    group.add(base, plug, ring, rope);
    plug.position.set(block.x, block.y0 + 0.4, block.z);
    return { block, plug, ring, rope, trail: [new THREE.Vector3(block.x, block.y0 + 0.15, block.z)], last: 'lying' };
  });
  const goal = new THREE.Vector3();
  const here = new THREE.Vector3();
  const from = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();

  /** Kabel liegt dort, wo Klepi gelaufen ist. Läuft er zurück, wickelt es sich wieder auf. */
  function follow(trail, robot, groundY) {
    here.set(robot.x, (groundY ?? robot.y) + 0.05, robot.z);
    for (let i = 0; i < trail.length - 4; i++) if (trail[i].distanceTo(here) < LINK) { trail.length = i + 1; break; }
    if (trail.at(-1).distanceTo(here) > LINK && trail.length < MAX_LINKS - 1) trail.push(here.clone());
  }

  return (dt, { time, tasks, robotOf, groundOf }) => {
    for (const v of views) {
      const item = tasks.items?.find((t) => t.block === v.block);
      const state = item?.state ?? 'lying';
      const robot = robotOf(item);
      const groundY = groundOf(item);
      v.ring.visible = state === 'lying';
      v.plug.rotation.set(0, 0, 0);
      if (state === 'lying') {
        // nach einem Faxtreffer schnurrt das Kabel zurück
        if (v.last !== 'lying') v.trail.length = Math.max(1, v.trail.length - Math.max(1, Math.round(dt * 160)));
        if (v.trail.length === 1) v.last = 'lying';
        goal.set(v.block.x, v.block.y0 + 0.42 + Math.sin(time * 2.4 + v.block.col) * 0.05, v.block.z);
        if (v.trail.length > 1) goal.copy(v.trail.at(-1));
        v.plug.rotation.y = time * 0.9;
      } else if (state === 'carried' && robot) {
        v.last = state;
        follow(v.trail, robot, groundY);
        goal.set(robot.x, robot.y + 1.42 + Math.sin(time * 5) * 0.025, robot.z);
      } else if (state === 'sorted') {
        v.last = state;
        const turn = item.rack.facing * HALF;
        goal.set(item.rack.x + Math.sin(turn) * 0.62, item.rack.y0 + 0.58, item.rack.z + Math.cos(turn) * 0.62);
        v.plug.rotation.set(-HALF, turn, 0, 'YXZ'); // Stifte zur Buchse
      }
      v.plug.position.lerp(goal, 1 - Math.exp(-dt * 16));
      let n = 0;
      if (v.last !== 'lying') {
        for (let i = 0; i < v.trail.length; i++) {
          from.copy(v.trail[i]);
          dir.copy(v.trail[i + 1] ?? v.plug.position).sub(from);
          const length = dir.length();
          if (length < 0.01) continue;
          q.setFromUnitVectors(UP, dir.divideScalar(length));
          v.rope.setMatrixAt(n++, m.compose(from.addScaledVector(dir, length / 2), q, scale.set(1, length + 0.03, 1)));
        }
        v.rope.instanceMatrix.needsUpdate = true;
      }
      v.rope.count = n;
    }
  };
}

/** Das Faxgerät: beiger Kasten auf Rollwagen mit bösem Blick, Hörer und Papierschlitz. */
export function createFaxViews(level, group, material) {
  const cs = level.cellSize;
  const views = level.blocks.filter((o) => o.type === 'fax').map((block) => {
    const height = 0.75;
    const root = new THREE.Group();
    root.userData.moves = true;
    root.position.set(block.x, block.y0, block.z);
    root.rotation.y = block.facing * HALF;
    root.scale.setScalar(cs);
    const b = new ShapeBuilder();
    for (const x of [-0.32, 0.32]) for (const z of [-0.3, 0.3]) b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10).rotateZ(HALF), COLORS.ink, x, 0.08, z);
    b.soft(0.92, 0.54, 0.84, '#d9cfb8', 0, 0.4, 0, null, 0.08);
    b.soft(0.9, 0.1, 0.9, COLORS.chair, 0, height - 0.05, 0, null, 0.04);
    b.box(0.62, 0.06, 0.04, COLORS.ink, 0, 0.21, 0.42).box(0.5, 0.02, 0.14, COLORS.paper, 0, 0.21, 0.47); // Papierschlitz als Mund
    for (const s of [-1, 1]) {
      b.box(0.2, 0.17, 0.03, COLORS.paper, s * 0.19, 0.44, 0.42).box(0.08, 0.1, 0.02, COLORS.ink, s * 0.16, 0.42, 0.445);
      b.box(0.28, 0.06, 0.05, COLORS.virusDark, s * 0.2, 0.56, 0.43, [0, 0, s * 0.35]);
    }
    b.soft(0.14, 0.12, 0.74, COLORS.ink, -0.52, 0.56, 0, null, 0.05); // Hörer
    for (const z of [-0.3, 0.3]) b.soft(0.17, 0.17, 0.17, COLORS.ink, -0.52, 0.5, z, null, 0.05);
    root.add(b.mesh(material));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#6b2f49' }));
    lamp.position.set(0.5, 0.6, 0.2);
    // Papierstau: zerknülltes Papier quillt vorn heraus
    const crumple = new ShapeBuilder();
    for (const [x, y, z, r] of [[-0.2, 0.24, 0.55, 0.15], [0.05, 0.28, 0.6, 0.19], [0.24, 0.2, 0.54, 0.13]]) crumple.add(new THREE.IcosahedronGeometry(r, 0), COLORS.paper, x, y, z);
    const jam = crumple.mesh(material);
    root.add(lamp, jam);
    const page = new ShapeBuilder().box(0.56, 0.03, 0.62, COLORS.paper, 0, 0, 0).box(0.58, 0.034, 0.1, COLORS.virus, 0, 0, 0.27);
    for (const z of [-0.18, -0.06, 0.06]) page.box(0.4, 0.036, 0.03, COLORS.robotDark, 0, 0, z);
    const sheets = new THREE.InstancedMesh(page.build(), material, SHEETS);
    sheets.count = 0;
    sheets.frustumCulled = false;
    group.add(root, sheets);
    return { block, root, lamp, jam, sheets };
  });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(cs, cs, cs);
  return (dt, { time, faxes }) => {
    for (const v of views) {
      const f = faxes?.list.find((o) => o.block === v.block);
      const jammed = (f?.jamLeft ?? 0) > 0;
      v.jam.visible = jammed;
      v.lamp.material.color.set(f?.ringing && Math.sin(time * 40) > 0 ? '#ff3d95' : '#6b2f49');
      if (!f) continue;
      const turn = Math.atan2(Math.sin(f.turn - v.root.rotation.y), Math.cos(f.turn - v.root.rotation.y));
      v.root.rotation.y += turn * (1 - Math.exp(-dt * 12));
      v.root.rotation.z = f.ringing ? Math.sin(time * 55) * 0.05 : jammed ? Math.sin(time * 9) * 0.02 : 0;
      v.root.position.y = v.block.y0 + (f.ringing ? Math.abs(Math.sin(time * 28)) * 0.05 : 0);
      v.sheets.count = Math.min(SHEETS, f.sheets.length);
      f.sheets.slice(0, SHEETS).forEach((s, i) => {
        q.setFromEuler(e.set(Math.sin(s.age * 11) * 0.18, Math.atan2(s.dx, s.dz), Math.sin(s.age * 8) * 0.16, 'YXZ'));
        v.sheets.setMatrixAt(i, m.compose(pos.set(s.x, s.y + 0.24 * cs, s.z), q, scale));
      });
      v.sheets.instanceMatrix.needsUpdate = true;
    }
  };
}
