// Das Innere von Klepis Rechner: dunkle Flächen mit leuchtenden Kanten, dahinter Regen aus Zeichen.
// Gilt für Räume mit "theme": "digital". Gezeichnet wird, was fest ist: Jeder Baustein leuchtet in der
// Farbe der Farbregel (Blau = draufstellen, Magenta = Gefahr, Gelb = damit kann man etwas tun).
import * as THREE from 'three';
import { isClimbable } from './block-types.js';
import { robotShadow } from './shapes.js';

const HALF = Math.PI / 2;
const NEON = { floor: '#19b9b4', wall: '#7df7ea', stand: '#4f9bff', danger: '#ff4fa3', action: '#ffc531' };
export const VOID = '#03131c'; // Farbe des leeren Raums
const FACES = [ // Normale, Richtung u, Richtung v
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
];

/** Sammelt Kästen. Jede Fläche kennt ihre Größe in Feldern, damit die Kante überall gleich breit leuchtet. */
class NeonBuilder {
  positions = [];
  faces = [];
  neons = [];

  /** x, y, z ist die Mitte der Unterseite. power: Helligkeit, fill: wie stark die Oberseite gefüllt ist. */
  box(w, h, d, x, y, z, color, { power = 1, fill = 0.12, topOnly = false } = {}) {
    const c = new THREE.Color(color);
    const size = [w, h, d];
    const along = (v) => Math.abs(v[0]) * w + Math.abs(v[1]) * h + Math.abs(v[2]) * d;
    for (const [n, u, v] of topOnly ? FACES.slice(0, 1) : FACES) {
      const [lu, lv] = [along(u), along(v)];
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const at = (i) => n[i] * size[i] / 2 + u[i] * (a - 0.5) * lu + v[i] * (b - 0.5) * lv;
        this.positions.push(x + at(0), y + h / 2 + at(1), z + at(2));
        this.faces.push(a * lu, b * lv, lu, lv);
        this.neons.push(c.r * power, c.g * power, c.b * power, n[1] ? fill : fill * 0.35);
      }
    }
    return this;
  }

  mesh(material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('face', new THREE.Float32BufferAttribute(this.faces, 4));
    geo.setAttribute('neon', new THREE.Float32BufferAttribute(this.neons, 4));
    return new THREE.Mesh(geo, material);
  }
}

const neonMaterial = (uniforms) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms, robotShadow, dark: { value: new THREE.Color('#062430') } },
  vertexShader: `
    attribute vec4 face;
    attribute vec4 neon;
    varying vec4 vFace;
    varying vec4 vNeon;
    varying vec3 vWorld;
    void main() {
      vFace = face;
      vNeon = neon;
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }`,
  fragmentShader: `
    uniform float time;
    uniform float reveal;
    uniform vec2 center;
    uniform vec3 dark;
    uniform vec4 robotShadow;
    varying vec4 vFace;
    varying vec4 vNeon;
    varying vec3 vWorld;
    float hash(float n) { return fract(sin(n * 91.17) * 4371.3); }
    void main() {
      // Die Welt entsteht als Kreis um Klepi und verschwindet auch so
      float far = distance(vWorld.xz, center);
      if (far > reveal) discard;
      vec2 edge = min(vFace.xy, vFace.zw - vFace.xy);
      float d = min(edge.x, edge.y);
      float px = max(fwidth(vFace.x), fwidth(vFace.y));
      float width = max(0.022, px * 0.7);
      float line = (1.0 - smoothstep(width, width + px, d)) * min(1.0, 0.03 / width + 0.25);
      float glow = exp(-d * 9.0) * 0.32;
      // Datenpakete, die über die Linien flitzen
      float lane = floor(vWorld.z + 0.5);
      float run = fract(vWorld.x * 0.05 - time * (0.12 + 0.1 * hash(lane)) + hash(lane + 3.0));
      float packet = smoothstep(0.95, 1.0, run) * exp(-edge.y * 22.0) * step(vWorld.y, 0.02);
      vec3 color = dark * (0.35 + vNeon.a) + vNeon.rgb * (line + glow + vNeon.a) + vec3(0.55, 1.0, 0.95) * packet;
      // Leuchtring senkrecht unter Klepi, damit man beim Springen sieht, wo er landet
      float under = distance(vWorld.xz, robotShadow.xz);
      float below = step(vWorld.y, robotShadow.y + 0.06);
      color += vec3(0.5, 0.95, 0.9) * below * (smoothstep(0.07, 0.0, abs(under - robotShadow.w)) + 0.16 * smoothstep(robotShadow.w, 0.0, under));
      color += vec3(0.3, 1.0, 0.9) * smoothstep(reveal - 0.9, reveal, far);
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Zeichen für den Regen, 8 mal 8 auf einem Bild. Die Ziffern und Buchstaben sind die der Diagnoseschlüssel. */
function glyphTexture() {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+%.-/ZRJEKM10';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.font = '700 50px "Baloo 2", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 64; i++) ctx.fillText(chars[i % chars.length], (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 36);
  const texture = new THREE.CanvasTexture(canvas);
  // Verkleinerte Stufen gäben an den Rändern der Zeichen gestrichelte Linien
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function createRain(uniforms) {
  const RADIUS = 34;
  const HEIGHT = 64;
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(RADIUS, RADIUS, HEIGHT, 48, 1, true),
    new THREE.ShaderMaterial({
      uniforms: { time: uniforms.time, glyphs: { value: glyphTexture() }, back: { value: new THREE.Color(VOID) } },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time;
        uniform sampler2D glyphs;
        uniform vec3 back;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
        void main() {
          vec2 grid = vUv * vec2(190.0, 58.0);
          vec2 cell = floor(grid);
          float column = hash(vec2(cell.x, 1.0));
          float fall = fract(cell.y / 34.0 + time * (0.05 + 0.09 * column) + hash(vec2(cell.x, 7.0)));
          float tail = pow(1.0 - fall, 3.0) * step(0.35, column);
          float n = floor(hash(cell + floor(time * (0.4 + hash(cell) * 1.6))) * 64.0);
          vec2 uv = (vec2(mod(n, 8.0), floor(n / 8.0)) + vec2(1.0 - fract(grid.x), fract(grid.y))) / 8.0;
          float glyph = texture2D(glyphs, uv).a;
          float head = step(fall, 0.03);
          gl_FragColor = vec4(back + glyph * (vec3(0.02, 0.42, 0.33) * tail + vec3(0.35, 0.8, 0.7) * head * step(0.35, column)), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.position.y = -6;
  mesh.renderOrder = -1;
  return mesh;
}

/** Zeichnet die festen Teile eines Raums. draws(block) sagt, was hier schon gezeichnet ist und keine Möbel mehr braucht. */
export function createDigitalRoom(level, group) {
  const cs = level.cellSize;
  const start = level.start ?? { x: 0, z: 0 };
  const uniforms = { time: { value: 0 }, reveal: { value: 1000 }, center: { value: new THREE.Vector2(start.x, start.z) } };
  const material = neonMaterial(uniforms);
  const draws = ({ type, def }) => type === 'wall' || type === 'gate' || (def.fillsCell && !def.live && !def.wet) || (isClimbable(def) && type !== 'button');
  const b = new NeonBuilder();
  for (const block of level.blocks) {
    const { type, def, params, x, z, y0, y1 } = block;
    if (!draws(block) || type === 'gate') continue;
    if (def.fillsCell) b.box(cs, y1 - y0, cs, x, y0, z, def.hazard ? NEON.danger : NEON.floor, { power: 0.42, fill: 0.03, topOnly: !block.layer });
    else if (type === 'wall') b.box(cs, def.visibleHeight(params) * cs, cs, x, y0, z, NEON.wall, { power: 0.6, fill: 0.06 });
    else b.box(cs * 0.98, y1 - y0, cs * 0.98, x, y0, z, NEON.stand, { fill: 0.3 });
  }
  const rain = createRain(uniforms);
  group.add(rain, b.mesh(material));

  // Firewall: das Gegenstück zur Schleusentür, versinkt genauso im Boden
  const gates = level.blocks.filter((o) => o.type === 'gate').map((block) => {
    const panel = new NeonBuilder();
    for (let i = 0; i < 4; i++) for (const side of [-0.25, 0.25]) panel.box(0.49, 0.45, 0.18, side, i * 0.47, 0, NEON.action, { fill: 0.1 });
    const mesh = panel.mesh(material);
    mesh.userData.moves = true;
    mesh.position.set(block.x, block.y0, block.z);
    mesh.rotation.y = block.facing * HALF;
    mesh.scale.setScalar(cs);
    group.add(mesh);
    return { mesh, block, down: 0 };
  });

  return {
    draws,
    /** reveal: Radius der sichtbaren Welt um die Stelle center, ohne Angabe ist alles da. */
    update(dt, { time = 0, tasks, reveal, center }) {
      rain.visible = reveal !== undefined; // im Editor stört der Regen
      uniforms.time.value = time;
      uniforms.reveal.value = reveal ?? 1000;
      if (center) uniforms.center.value.set(center.x, center.z);
      for (const g of gates) {
        g.down += ((tasks.openGates?.has(g.block.params.id) ? 1 : 0) - g.down) * (1 - Math.exp(-dt * 3.2));
        g.mesh.position.y = g.block.y0 - g.down * 2;
        g.mesh.visible = g.down < 0.985;
      }
    },
    dispose() { rain.material.uniforms.glyphs.value.dispose(); },
  };
}
