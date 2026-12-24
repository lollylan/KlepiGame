// Zeichnet, was im Lager bewegt wird: Kartons, Rollhocker und die Plätze am Boden, auf die sie gehören.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { signColor } from './tube-kinds.js';
import { crateKind } from './crate-kinds.js';
import { sign } from './lab-view.js';

const HALF = Math.PI / 2;
const CARDBOARD = '#c79a63';
const TAPE = '#e0c79b';

/** Karton: Zeichen auf allen Seiten, oben eine blaue Trittfläche, denn man kann darauf stehen. */
function crateMesh(block, material) {
  const { farbe, zeichen } = crateKind(block.params.kind);
  const h = block.def.push;
  const b = new ShapeBuilder().box(0.92, h - 0.08, 0.92, CARDBOARD, 0, (h - 0.08) / 2, 0);
  for (let i = 0; i < 4; i++) {
    b.place(0, 0, 0, i * HALF);
    b.box(0.16, h - 0.1, 0.01, TAPE, 0, (h - 0.08) / 2, 0.462).soft(0.56, 0.4, 0.02, farbe, 0, 0.27, 0.466, null, 0.01);
    sign(b, zeichen, 0.15, signColor(farbe), 0, 0.27, 0.47, true);
  }
  b.place().soft(0.94, 0.1, 0.94, COLORS.chair, 0, h - 0.05, 0, null, 0.04);
  b.box(0.58, 0.012, 0.58, farbe, 0, h, 0);
  return sign(b, zeichen, 0.2, signColor(farbe), 0, h + 0.004, 0).mesh(material);
}

/** Rollhocker, der „Elefantenfuß“ aus jedem Lager. */
export function drawStool(b, h) {
  for (let i = 0; i < 3; i++) b.add(new THREE.SphereGeometry(0.07, 8, 6), COLORS.ink, Math.cos(i * 2.1) * 0.32, 0.07, Math.sin(i * 2.1) * 0.32);
  b.add(new THREE.CylinderGeometry(0.42, 0.47, 0.1, 20), COLORS.ink, 0, 0.11, 0);
  b.add(new THREE.CylinderGeometry(0.35, 0.44, h - 0.2, 20), COLORS.robot, 0, 0.14 + (h - 0.2) / 2, 0);
  return b.add(new THREE.CylinderGeometry(0.45, 0.43, 0.1, 20), COLORS.chair, 0, h - 0.05, 0).add(new THREE.TorusGeometry(0.3, 0.018, 4, 24).rotateX(HALF), '#4b8ade', 0, h, 0);
}

/** Aufgemalter Platz: Rahmen in der Farbe der Ware, in der Mitte ihr Zeichen. */
function drawSpot(b, params) {
  const { farbe, zeichen } = crateKind(params.kind);
  b.box(0.98, 0.012, 0.98, farbe, 0, 0.006, 0).box(0.8, 0.012, 0.8, COLORS.paper, 0, 0.011, 0);
  sign(b, zeichen, 0.29, farbe, 0, 0.013, 0);
}

export function createStoreViews(level, group, material) {
  const spots = level.blocks.filter((o) => o.type === 'stockSpot');
  if (spots.length) {
    const b = new ShapeBuilder();
    for (const o of spots) drawSpot(b.place(o.x, o.y0, o.z), o.params);
    group.add(b.mesh(material));
  }
  const views = level.blocks.filter((o) => o.def.push).map((block) => {
    const root = new THREE.Group();
    root.userData.moves = true;
    root.position.set(block.x, block.y0, block.z);
    root.scale.setScalar(level.cellSize);
    root.add(block.type === 'crate' ? crateMesh(block, material) : drawStool(new ShapeBuilder(), block.def.push).mesh(material));
    // Haken, sobald er an seinem Platz steht
    const h = block.def.push;
    const tick = new ShapeBuilder().add(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 24), COLORS.leaf, 0, 0, 0)
      .box(0.07, 0.03, 0.17, COLORS.paper, -0.09, 0.03, 0.04, [0, 0.75, 0]).box(0.07, 0.03, 0.32, COLORS.paper, 0.055, 0.03, -0.015, [0, -0.65, 0]).mesh(material);
    tick.position.y = h + 0.03;
    tick.visible = false;
    root.add(tick);
    group.add(root);
    return { block, root, tick, pop: 0, trips: 0, flight: 1, from: new THREE.Vector3() };
  });
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: COLORS.action, emissive: '#6a4a00' }));
  arrow.userData.moves = true;
  arrow.visible = false;
  group.add(arrow);
  const goal = new THREE.Vector3();
  return (dt, { time, crates }) => {
    if (!crates) return; // im Editor steht alles still
    for (const v of views) {
      const c = crates.list.find((o) => o.block === v.block);
      if (c.trips !== v.trips) {
        if (c.trips) { v.from.copy(v.root.position); v.flight = 0; }
        v.trips = c.trips;
      }
      v.flight = Math.min(1, v.flight + dt * 1.6);
      goal.set(c.x, v.block.y0, c.z);
      v.root.position.copy(goal);
      if (v.flight < 1) {
        v.root.position.lerpVectors(v.from, goal, 1 - (1 - v.flight) ** 3);
        v.root.position.y += Math.sin(v.flight * Math.PI) * 1.6;
      }
      const sorted = c.state === 'sorted';
      v.pop = sorted ? Math.min(1, v.pop + dt * 3) : 0;
      v.tick.visible = sorted;
      v.tick.scale.setScalar(0.01 + 1 - (1 - v.pop) ** 3);
      const bump = Math.sin(v.pop * Math.PI) * 0.08;
      v.root.scale.set(1 + bump, 1 - bump, 1 + bump).multiplyScalar(level.cellSize);
    }
    // Der Pfeil zeigt den Platz des Kartons, den Klepi gerade schiebt
    const active = crates.active;
    const spot = active?.kind && active.state !== 'sorted' ? spots.find((s) => s.params.kind === active.kind && !crates.goods.some((c) => c.rack === s)) : null;
    arrow.visible = !!spot;
    if (spot) arrow.position.set(spot.x, spot.y0 + 1.25 + Math.sin(time * 4) * 0.1, spot.z);
  };
}
