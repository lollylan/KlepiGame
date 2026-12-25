// Zeichnet die Abrechnung: den Fehlerteufel in seinem Bildschirm, Stempel, Tintenwellen, Fehlermeldungen und die Stationen zum Beheben.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';
import { createSheetViews } from './desk-view.js';
import { createBoard, drawCounter } from './office-view.js';
import { repairKinds } from './room-kinds.js';
import { STAMP_REACH } from './boss.js';
import { canvasPlane } from './ekg-view.js';

const HALF = Math.PI / 2;
const RED = '#c22f3c';
const RED_DARK = '#7d1a2b';
const STAMPS = 3;

export const drawRepair = (b, params) => drawCounter(b, repairKinds.get(params.kind).farbe, true);

/** Fehlermeldung: gezacktes Blatt mit Ausrufezeichen, für alle Sorten gleich. */
function claimMesh(material) {
  const b = new ShapeBuilder().box(0.56, 0.74, 0.03, COLORS.paper, 0, 0, 0);
  for (const s of [1, -1]) {
    b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 3).rotateX(HALF), RED, 0, 0.14, s * 0.014, [0, 0, Math.PI]);
    b.box(0.035, 0.12, 0.012, COLORS.paper, 0, 0.16, s * 0.022).box(0.035, 0.035, 0.012, COLORS.paper, 0, 0.07, s * 0.022);
    for (const y of [-0.12, -0.2, -0.28]) b.box(y < -0.25 ? 0.24 : 0.4, 0.025, 0.01, COLORS.robotDark, 0, y, s * 0.015);
  }
  return b.mesh(material);
}

function devil(block, group, material) {
  const root = new THREE.Group();
  root.userData.moves = true;
  root.position.set(block.x, block.y0, block.z);
  root.rotation.y = block.facing * HALF;
  // Alter Röhrenmonitor auf einem Sockel aus Papierstapeln
  const base = new ShapeBuilder();
  for (let i = 0; i < 6; i++) base.box(2.5 - (i % 3) * 0.12, 0.1, 1.3, i % 2 ? '#e6dfcb' : COLORS.paper, (i % 2) * 0.08 - 0.04, 0.05 + i * 0.1, 0, [0, (i % 3) * 0.05 - 0.05, 0]);
  root.add(base.mesh(material));
  const head = new THREE.Group();
  head.position.y = 0.62;
  const shell = new ShapeBuilder()
    .soft(2.8, 2, 1.1, '#cfc6ae', 0, 1.05, 0, null, 0.14).soft(1.7, 1.4, 0.5, '#b3a98f', 0, 1.05, -0.6, null, 0.12)
    .soft(2.4, 1.6, 0.08, COLORS.ink, 0, 1.1, 0.54, null, 0.04).box(0.4, 0.08, 0.04, '#5fd38a', 0.95, 0.16, 0.55);
  for (const s of [-1, 1]) {
    // Hörner
    shell.add(new THREE.CylinderGeometry(0.13, 0.22, 0.34, 12), RED, s * 1, 2.16, 0, [0, 0, -s * 0.5]);
    shell.add(new THREE.ConeGeometry(0.13, 0.46, 12), RED_DARK, s * 1.17, 2.48, 0, [0, 0, -s * 0.12]);
  }
  head.add(shell.mesh(material));
  root.add(head);
  // Gesicht auf dem Bildschirm
  const mood = { look: 0, hit: 0, angry: 0, dizzy: false, time: 0 };
  const face = canvasPlane(2.24, 1.44, 560, 360, (ctx) => {
    ctx.fillStyle = mood.dizzy ? '#33405c' : '#3a0d1c';
    ctx.fillRect(0, 0, 560, 360);
    const ink = mood.dizzy ? '#9fb4d8' : mood.hit > 0 ? '#ffffff' : '#ff4d5e';
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = 16;
    for (const s of [-1, 1]) {
      const x = 280 + s * 115;
      if (mood.dizzy) {
        // Spiralen
        ctx.lineWidth = 11;
        ctx.beginPath();
        for (let a = 0; a < 15; a += 0.3) ctx.lineTo(x + Math.cos(a + mood.time * 4) * a * 3.4, 135 + Math.sin(a + mood.time * 4) * a * 3.4);
        ctx.stroke();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(x - 62, 125 + (s > 0 ? 0 : -45) - 5);
      ctx.lineTo(x + 62, 125 + (s > 0 ? -45 : 0) - 5);
      ctx.quadraticCurveTo(x + 40, 215, x, 208);
      ctx.quadraticCurveTo(x - 40, 215, x - 62, 125 + (s > 0 ? 0 : -45) - 5);
      ctx.fill();
      ctx.fillStyle = '#3a0d1c';
      ctx.beginPath();
      ctx.arc(x + mood.look * 24, 158, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
    }
    // Mund: Zickzack, mit jeder Stufe breiter
    ctx.lineWidth = 14;
    ctx.beginPath();
    if (mood.dizzy) {
      for (let x = 0; x <= 200; x += 8) ctx.lineTo(180 + x, 285 + Math.sin(x * 0.09) * 13);
    } else {
      const wide = 150 + mood.angry * 45;
      for (let i = 0; i <= 8; i++) ctx.lineTo(280 - wide + (i / 8) * wide * 2, 285 + (i % 2 ? 22 : -10) - Math.abs(i - 4) * 7);
    }
    ctx.stroke();
  }, { bright: true });
  face.position.set(0, 1.1, 0.59);
  head.add(face);
  group.add(root);
  return { root, head, face, mood };
}

export function createBossViews(level, group, material) {
  const cs = level.cellSize;
  for (const block of level.blocks) if (block.type === 'repair') createBoard(block, group, repairKinds.get(block.params.kind));
  const sheets = createSheetViews(level, group, {
    type: 'claim', mesh: () => claimMesh(material), carried: 1.4,
    park: (rack, slot, turn, goal, pose) => {
      const out = 0.12 + (slot % 3) * 0.06;
      goal.set(rack.x + Math.sin(turn) * out, rack.y0 + 1.02, rack.z + Math.cos(turn) * out);
      pose.set(0, turn, 0);
    },
  });
  const block = level.blocks.find((b) => b.type === 'boss');
  if (!block) return sheets;
  const view = devil(block, group, material);

  // Stempel mit rotem Ring als Warnung und „ABGELEHNT“ als Abdruck
  const stamps = Array.from({ length: STAMPS }, () => {
    const root = new THREE.Group();
    root.userData.moves = true;
    const r = STAMP_REACH;
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.12, r, 48).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.virus, transparent: true, depthWrite: false }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: COLORS.virus, transparent: true, opacity: 0.3, depthWrite: false }));
    ring.position.y = 0.04;
    disc.position.y = 0.035;
    const print = canvasPlane(r * 1.9, r * 0.8, 380, 160, (ctx) => {
      ctx.strokeStyle = ctx.fillStyle = RED;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 14, 360, 132);
      ctx.font = "800 62px 'Baloo 2', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ABGELEHNT', 190, 86);
    }, { transparent: true });
    print.geometry.rotateX(-HALF);
    print.rotation.y = 0.2;
    print.position.y = 0.045;
    const tool = new ShapeBuilder()
      .add(new THREE.CylinderGeometry(r, r, 0.16, 32), RED, 0, 0.08, 0).add(new THREE.CylinderGeometry(r * 0.96, r, 0.3, 32), COLORS.tableDark, 0, 0.3, 0)
      .add(new THREE.CylinderGeometry(0.2, 0.42, 0.9, 20), COLORS.table, 0, 0.88, 0).add(new THREE.SphereGeometry(0.42, 20, 14), COLORS.table, 0, 1.5, 0).mesh(material);
    root.add(ring, disc, print, tool);
    root.visible = false;
    group.add(root);
    return { root, ring, disc, print, tool };
  });
  const wave = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshLambertMaterial({ color: COLORS.virus }), 260);
  wave.frustumCulled = false;
  group.add(wave);
  const m = new THREE.Matrix4();
  let lastLeft = null;
  let gone = 0;
  let wait = 0;
  return (dt, state) => {
    sheets(dt, state);
    const { boss, time, robot } = state;
    if (!boss) { wave.count = 0; return; }
    const { mood, head, root, face } = view;
    if (lastLeft !== null && boss.left < lastLeft) mood.hit = 0.6;
    lastLeft = boss.left;
    mood.hit = Math.max(0, mood.hit - dt);
    Object.assign(mood, { angry: boss.stage, dizzy: boss.dizzy, time, look: Math.max(-1, Math.min(1, (robot.x - block.x) / 6)) });
    wait -= dt;
    if (wait <= 0) { wait = 1 / 24; face.userData.paint(); }
    // Mit jedem behobenen Fehler schrumpft er, verschickt fliegt er davon
    gone = boss.gone ? Math.min(1, gone + dt * 0.7) : 0;
    const size = (0.72 + 0.28 * (boss.total ? boss.left / boss.total : 1)) * (1 - gone ** 2);
    root.scale.setScalar(Math.max(0.001, size * cs));
    root.position.set(block.x + (mood.hit ? Math.sin(time * 70) * 0.08 : 0), block.y0 + gone ** 2 * 7, block.z);
    root.rotation.y = block.facing * HALF + gone * 14;
    head.rotation.z = boss.dizzy ? Math.sin(time * 2.4) * 0.14 : Math.sin(time * 1.6) * 0.03;
    head.rotation.x = boss.slam ? 0.16 : 0;
    head.position.y = 0.62 + Math.abs(Math.sin(time * (2 + boss.stage))) * 0.07;
    stamps.forEach((v, i) => {
      const s = boss.stamps[i];
      v.root.visible = !!s && s.age >= 0;
      if (!v.root.visible) return;
      const warm = Math.min(1, s.age / boss.warn);
      v.root.position.set(s.x, s.y, s.z);
      v.ring.scale.setScalar(1 + (1 - warm) * 0.5);
      v.ring.material.opacity = 0.5 + 0.5 * Math.abs(Math.sin(time * (6 + warm * 14)));
      v.disc.scale.setScalar(Math.max(0.01, warm));
      v.ring.visible = v.disc.visible = !s.down;
      v.print.visible = s.down;
      const fall = Math.max(0, (s.age - boss.warn + 0.22) / 0.22);
      v.tool.position.y = s.down ? Math.max(0, (s.age - boss.warn - 0.25) * 12) : 6.5 - 6.5 * Math.min(1, fall) ** 2;
    });
    let n = 0;
    for (const w of boss.waves) {
      const count = Math.min(130, Math.round(w.r * 13));
      for (let i = 0; i < count && n < 260; i++) {
        const a = (i / count) * Math.PI * 2;
        const x = w.x + Math.cos(a) * w.r;
        const z = w.z + Math.sin(a) * w.r;
        if (Math.abs(x) > (level.width / 2 - 1) * cs || Math.abs(z) > (level.depth / 2 - 1) * cs) continue;
        wave.setMatrixAt(n++, m.makeScale(1.25, 1.2 + Math.sin(time * 18 + i) * 0.35, 1.25).setPosition(x, block.y0 + 0.12, z));
      }
    }
    wave.count = n;
    wave.instanceMatrix.needsUpdate = true;
  };
}
