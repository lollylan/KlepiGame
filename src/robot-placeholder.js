// Platzhalter-Roboter aus Grundformen. Blickt nach +Z, Füße bei y = 0, etwa 0,95 hoch.
// Erscheint nur, wenn assets/robot.glb fehlt.
import * as THREE from 'three';
import { ShapeBuilder, COLORS } from './shapes.js';

export function createPlaceholderRobot() {
  const b = new ShapeBuilder();
  for (const x of [-0.14, 0.14]) b.soft(0.19, 0.12, 0.28, COLORS.robotDark, x, 0.06, 0.03, null, 0.05).box(0.08, 0.1, 0.08, COLORS.metal, x, 0.15, 0);
  b.soft(0.46, 0.34, 0.36, COLORS.robot, 0, 0.35, 0, null, 0.11);
  b.soft(0.2, 0.13, 0.04, COLORS.action, 0, 0.37, 0.175, null, 0.02);
  b.box(0.13, 0.02, 0.05, COLORS.ink, 0, 0.39, 0.18).box(0.09, 0.02, 0.05, COLORS.ink, -0.02, 0.35, 0.18);
  for (const x of [-1, 1]) {
    b.soft(0.1, 0.24, 0.13, COLORS.robotDark, x * 0.28, 0.35, 0.02, [0, 0, x * 0.22], 0.045);
    b.add(new THREE.IcosahedronGeometry(0.07, 1), COLORS.action, x * 0.31, 0.22, 0.03);
  }
  b.soft(0.56, 0.36, 0.42, COLORS.robot, 0, 0.7, 0, null, 0.13);
  b.soft(0.45, 0.24, 0.06, COLORS.screen, 0, 0.69, 0.2, null, 0.03);
  for (const x of [-0.1, 0.1]) b.soft(0.075, 0.12, 0.03, COLORS.glow, x, 0.71, 0.23, null, 0.015);
  b.box(0.09, 0.02, 0.02, COLORS.glow, 0, 0.61, 0.232);
  b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6), COLORS.metal, 0, 0.92, 0);
  b.add(new THREE.IcosahedronGeometry(0.045, 1), COLORS.virus, 0, 0.99, 0);
  const mesh = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }));
  mesh.name = 'Roboter-Platzhalter';
  return mesh;
}
