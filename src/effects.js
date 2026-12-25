// Kleine Effekte: Funkeln beim Aufheben, Staub beim Landen, Konfetti am Ziel und Staubkörner in der Luft.
// Alles steckt in zwei Netzen, kostet also nur zwei Zeichenaufrufe.
import * as THREE from 'three';

const MAX = 220;
const GRAVITY = 7;
const BURSTS = {
  spark: { count: 14, colors: ['#ffc531', '#fff0b8', '#ffffff'], speed: 2.4, up: 2.6, size: 0.09, life: 0.7 },
  done: { count: 26, colors: ['#8fe0a4', '#ffc531', '#ffffff'], speed: 2.8, up: 3.4, size: 0.1, life: 0.95 },
  dust: { count: 8, colors: ['#ffffff', '#dfe7ea'], speed: 1.5, up: 0.7, size: 0.1, life: 0.4, low: true },
  hit: { count: 20, colors: ['#e0559b', '#ffd0e4', '#ffffff'], speed: 3.2, up: 2.6, size: 0.11, life: 0.6 },
  shock: { count: 22, colors: ['#9cf5ff', '#ffffff', '#ffe066'], speed: 4, up: 2.4, size: 0.08, life: 0.45 },
  splash: { count: 26, colors: ['#5cc6d8', '#c8f4fb', '#ffffff'], speed: 2.4, up: 4.2, size: 0.1, life: 0.8, low: true },
  confetti: { count: 110, colors: ['#ffc531', '#2f86d8', '#e0559b', '#36b27c', '#ff7a3d'], speed: 3.6, up: 6.2, size: 0.13, life: 2.6, drag: 1.6 },
};
const BURST_OF = {
  pickup: 'spark', form: 'spark', magazine: 'spark', lastMagazine: 'done', swapped: 'spark', takenDown: 'spark', cooled: 'spark',
  sorted: 'done', placed: 'done', allSorted: 'done', sent: 'done', station: 'spark', goal: 'confetti',
  virus: 'hit', fax: 'hit', faxCable: 'hit', faxForm: 'hit', faxCard: 'hit', stamp: 'hit', ink: 'hit', shock: 'shock', splash: 'splash',
};

export function createEffects(scene) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), MAX);
  mesh.frustumCulled = false;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  mesh.count = 0;
  const parts = [];
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const at = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();

  // Staubkörner, die im Lampenlicht schweben
  const MOTES = 70;
  const motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#fff3d0', size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }));
  const spots = new Float32Array(MOTES * 3);
  const seeds = Array.from({ length: MOTES }, (_, i) => [Math.sin(i * 12.9) * 9, 0.4 + ((i * 0.618) % 1) * 3.2, Math.sin(i * 7.7) * 7, i]);
  motes.geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  motes.frustumCulled = false;
  scene.add(mesh, motes);

  function burst(name, position) {
    const b = BURSTS[name];
    const count = calm.matches ? Math.ceil(b.count / 4) : b.count;
    for (let i = 0; i < count; i++) {
      if (parts.length >= MAX) parts.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = b.speed * (0.35 + Math.random() * 0.65);
      parts.push({
        x: position.x, y: position.y + (b.low ? 0.08 : 0.7), z: position.z,
        vx: Math.cos(angle) * speed, vy: b.up * (0.4 + Math.random() * 0.7), vz: Math.sin(angle) * speed,
        spin: 3 + Math.random() * 8, phase: Math.random() * 6, age: 0, life: b.life * (0.7 + Math.random() * 0.5),
        size: b.size * (0.6 + Math.random() * 0.7), color: b.colors[i % b.colors.length], drag: b.drag ?? 0.6,
      });
    }
  }

  return {
    burst,
    event(event, position) { if (BURST_OF[event]) burst(BURST_OF[event], position); },
    setMotes(on) { motes.visible = on && !calm.matches; },
    clear() { parts.length = 0; },
    update(dt, time, center) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.age += dt;
        if (p.age >= p.life) { parts.splice(i, 1); continue; }
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vz *= slow;
        p.vy = p.vy * slow - GRAVITY * dt * (p.drag > 1 ? 0.55 : 1);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      mesh.count = parts.length;
      mesh.visible = parts.length > 0;
      parts.forEach((p, i) => {
        const left = 1 - p.age / p.life;
        turn.setFromEuler(euler.set(p.phase + p.age * p.spin, p.phase * 2 + p.age * p.spin * 0.7, p.phase));
        matrix.compose(at.set(p.x, p.y, p.z), turn, scale.setScalar(p.size * Math.min(1, left * 3)));
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.set(p.color));
      });
      if (parts.length) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      if (!motes.visible) return;
      seeds.forEach(([x, y, z, i], n) => {
        spots[n * 3] = center.x + x + Math.sin(time * 0.13 + i) * 0.9;
        spots[n * 3 + 1] = y + Math.sin(time * 0.21 + i * 2) * 0.35;
        spots[n * 3 + 2] = center.z + z + Math.cos(time * 0.11 + i * 1.7) * 0.9;
      });
      motes.geometry.attributes.position.needsUpdate = true;
    },
  };
}
