// Hilfen zum Bauen von Low-Poly-Objekten: viele Einzelteile werden zu EINEM Netz mit Eckfarben
// verschmolzen. Das spart Zeichenaufrufe und hält das Spiel auf Bürolaptops flüssig.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Farbregel: Blau = sicher zum Draufhüpfen, Magenta = Gefahr, Gelb = damit kann man etwas tun.
export const COLORS = {
  floorA: '#e6ebe3', floorB: '#d8e1da', wall: '#62b3a4', wallTop: '#3d8578', skirting: '#f4f1e6',
  chair: '#2f6fc4', chairDark: '#234f8f', metal: '#8b98a5', table: '#c98d54', tableDark: '#9c683a',
  virus: '#cf2f7f', virusDark: '#8c1758', slime: '#e58bb6', action: '#ffc531', actionDark: '#c98a08',
  ink: '#16324f', paper: '#fffdf4', leaf: '#3f9a58', leafDark: '#2c7443', pot: '#d9673f',
  robot: '#f3f6f8', robotDark: '#55708a', screen: '#122a42', glow: '#6ff0e0',
};

// Wände und Boden je Raum. „theme“ im Level wählt aus.
export const LOOKS = {
  wartezimmer: { wall: COLORS.wall, wallTop: COLORS.wallTop, wallLow: '#8fcabd', floorA: COLORS.floorA, floorB: COLORS.floorB },
  labor: { wall: '#e0b094', wallTop: '#b57a5c', wallLow: '#e8c4ae', floorA: '#eef1f0', floorB: '#dbe3e6' },
  serverraum: { wall: '#93a3ae', wallTop: '#5f7280', wallLow: '#b9c4cb', floorA: '#eceae2', floorB: '#dcdad0' },
  toilette: { wall: '#a9c3a0', wallTop: '#6d8c69', wallLow: '#c6d8c0', floorA: '#f0ede4', floorB: '#d9d8cd' },
  lager: { wall: '#cbb994', wallTop: '#8d7a55', wallLow: '#ddcfb2', floorA: '#e4e1d9', floorB: '#d5d1c7' },
  arztzimmer: { wall: '#a9a3c4', wallTop: '#6b6390', wallLow: '#c8c3da', floorA: '#eee8df', floorB: '#dfd7cb' },
  buero: { wall: '#b5b78c', wallTop: '#757a4b', wallLow: '#d0d2b0', floorA: '#ede8dc', floorB: '#ddd6c6' },
  ekg: { wall: '#d3a3a8', wallTop: '#96626b', wallLow: '#e2c3c6', floorA: '#efebe6', floorB: '#e0d9d3' },
  impfzimmer: { wall: '#8fb8c9', wallTop: '#537f93', wallLow: '#b5d0dc', floorA: '#eef2f1', floorB: '#dce6e6' },
  aufbereitung: { wall: '#93c4b2', wallTop: '#558573', wallLow: '#bcdacf', floorA: '#edeee8', floorB: '#dadfd6' },
  keller: { dark: true, wall: '#7d7771', wallTop: '#4d4843', wallLow: '#8d8780', floorA: '#a39c92', floorB: '#968f85' },
  abrechnung: { wall: '#6f7fa6', wallTop: '#3d4a6e', wallLow: '#98a5c4', floorA: '#e4e4ea', floorB: '#d2d4de' },
  // Im Inneren von Klepis Rechner, gezeichnet in digital-view.js
  digital: { digital: true, wall: '#0d3b45', wallTop: '#19b9b4', wallLow: '#0d3b45', floorA: '#062430', floorB: '#082b38' },
};

export class ShapeBuilder {
  constructor() {
    this.parts = [];
    this.base = new THREE.Matrix4();
  }

  /** Setzt die Grundposition für die nächsten Teile. */
  place(x = 0, y = 0, z = 0, turn = 0) {
    this.base.makeRotationY(turn).setPosition(x, y, z);
    return this;
  }

  add(geometry, color, x = 0, y = 0, z = 0, rotation = null, scale = null) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    geo.clearGroups();
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation ?? [0, 0, 0]))),
      new THREE.Vector3(...(scale ?? [1, 1, 1])),
    );
    geo.applyMatrix4(local.premultiply(this.base));
    const c = new THREE.Color(color);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(geo);
    return this;
  }

  box(w, h, d, color, x, y, z, rotation) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rotation);
  }

  soft(w, h, d, color, x, y, z, rotation, radius = 0.06) {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2)), color, x, y, z, rotation);
  }

  build() {
    if (!this.parts.length) return new THREE.BufferGeometry(); // z. B. ein Raum ohne Viren
    const merged = mergeGeometries(this.parts);
    this.parts = [];
    return merged;
  }

  mesh(material) {
    return new THREE.Mesh(this.build(), material);
  }
}

/** Flacher Blitz, etwa 1 hoch, blickt nach +z. */
export function boltGeometry() {
  const points = [[0.12, 0.5], [-0.3, -0.08], [-0.03, -0.08], [-0.12, -0.5], [0.3, 0.1], [0.03, 0.1]];
  return new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.04, bevelEnabled: false });
}

// fine: weicher Glanz und Spiegelung (Grafik „hoch“), sonst das sparsame Material. Der Editor bleibt sparsam.
export const rendering = { fine: false };

// Gemeinsame Werte für den Schatten unter dem Roboter: x, Fußhöhe, z, Radius.
export const robotShadow = { value: new THREE.Vector4(0, 0, 0, 0.36) };
// Der zweite Klepi, wenn zu zweit gespielt wird. Radius -1: kein Schatten.
export const robotShadow2 = { value: new THREE.Vector4(0, 0, 0, -1) };

/**
 * Low-Poly-Material, das den runden Schatten direkt unter dem Roboter mitzeichnet.
 * Der Schatten wird im Shader auf alles gelegt, was senkrecht unter ihm liegt. So knickt er
 * sauber über Stuhlkanten, statt wie eine Scheibe in der Luft zu hängen.
 */
export function worldMaterial(options = {}) {
  const material = rendering.fine
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, ...options })
    : new THREE.MeshLambertMaterial({ vertexColors: true, ...options });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.robotShadow = robotShadow;
    shader.uniforms.robotShadow2 = robotShadow2;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShadowPos;\nvarying float vUpness;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 shadowPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          shadowPos = instanceMatrix * shadowPos;
        #endif
        vShadowPos = (modelMatrix * shadowPos).xyz;
        vUpness = normalize(mat3(modelMatrix) * objectNormal).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShadowPos;\nvarying float vUpness;\nuniform vec4 robotShadow;\nuniform vec4 robotShadow2;')
      .replace('#include <opaque_fragment>', `
        float shadowDist = distance(vShadowPos.xz, robotShadow.xz);
        float shadowBelow = step(vShadowPos.y, robotShadow.y + 0.06);
        float shadowEdge = 1.0 - smoothstep(robotShadow.w - 0.03, robotShadow.w + 0.03, shadowDist);
        outgoingLight *= 1.0 - 0.62 * shadowEdge * shadowBelow;
        float shadowEdge2 = 1.0 - smoothstep(robotShadow2.w - 0.03, robotShadow2.w + 0.03, distance(vShadowPos.xz, robotShadow2.xz));
        outgoingLight *= 1.0 - 0.62 * shadowEdge2 * step(vShadowPos.y, robotShadow2.y + 0.06) * step(0.0, robotShadow2.w);
        // Dicht über dem Boden kommt weniger Licht an: Seitenflächen laufen unten weich ins Dunkle
        outgoingLight *= 1.0 - 0.24 * (1.0 - smoothstep(0.0, 0.7, vShadowPos.y)) * (1.0 - smoothstep(0.2, 0.7, vUpness)) * step(-0.05, vShadowPos.y);
        #include <opaque_fragment>`);
  };
  return material;
}
