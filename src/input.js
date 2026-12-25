// Eingabe: sammelt Tastatur, Gamepad und Maus zu EINEM Zustand je Klepi.
// Die Touch-Steuerung (touch.js) meldet sich mit addSource() an.
const SOLO = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', KeyQ: 'camLeft', KeyE: 'camRight', KeyC: 'camReset',
};
// Zu zweit an einer Tastatur: links WASD, rechts die Pfeile. Gesprungen wird rechts mit der Eingabetaste, nicht mit Strg:
// Strg+W schlösse das Fenster, sobald der andere gerade nach vorn läuft, und fünfmal Umschalt ruft unter Windows die Einrastfunktion.
const SEATS = [
  { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'jump', KeyQ: 'camLeft', KeyE: 'camRight', KeyC: 'camReset' },
  { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'jump', NumpadEnter: 'jump', Numpad0: 'jump', Comma: 'camLeft', Period: 'camRight', Slash: 'camReset' },
];
/** Welche Tasten gelten: allein alle für einen, zu zweit je eine Hälfte, im Duell (seat0, seat1) nur die eigene Hälfte. */
const MODES = { solo: [SOLO], duo: SEATS, seat0: [SEATS[0]], seat1: [SEATS[1]] };
/** Alle Tasten, mit denen zu zweit gespielt wird. Das Duell reicht sie an beide Bildhälften weiter. */
export const DUO_KEYS = new Set(SEATS.flatMap((map) => Object.keys(map)));
const DEADZONE = 0.22;

export function createInput(canvas) {
  const held = new Set();
  const struck = new Set(); // seit dem letzten Bild neu gedrückte Tasten
  const sources = [];
  const listeners = { tuning: [], confirm: [] };
  let enabled = false;
  let mode = 'solo';
  let maps = MODES.solo;
  let drag = null;
  let dragYaw = 0;
  let dragPitch = 0;
  const padBefore = new Map(); // je Gamepad: was im letzten Bild gedrückt war
  let device = 'keys'; // womit zuletzt gespielt wurde: 'keys', 'pad' oder 'touch'

  const inField = (target) => target instanceof Element && target.closest('input, select, textarea');
  const emit = (name) => listeners[name].forEach((fn) => fn());

  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyT' && !event.repeat) return emit('tuning');
    const action = maps.map((map) => map[event.code]).find(Boolean);
    if (!action || !enabled || inField(event.target)) return;
    event.preventDefault(); // Pfeile und Leertaste sollen die Seite nicht scrollen
    if (event.repeat) return;
    held.add(event.code);
    struck.add(event.code);
    device = 'keys';
  });
  addEventListener('keyup', (event) => held.delete(event.code));
  const release = () => { held.clear(); struck.clear(); drag = null; };
  addEventListener('blur', release);

  canvas.addEventListener('pointerdown', (event) => {
    if (!enabled || event.pointerType === 'touch') return;
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    dragYaw -= (event.clientX - drag.x) * 0.006;
    dragPitch += (event.clientY - drag.y) * 0.004;
    drag = { x: event.clientX, y: event.clientY };
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });

  const on = (map, action, keys = held) => Object.keys(map).some((code) => map[code] === action && keys.has(code));

  function readGamepad(pad) {
    const button = (i) => pad.buttons[i]?.pressed ?? false;
    const stick = (x, y) => {
      const length = Math.hypot(x, y);
      if (length < DEADZONE) return [0, 0];
      const scaled = Math.min(1, (length - DEADZONE) / (0.95 - DEADZONE)) / length;
      return [x * scaled, y * scaled];
    };
    const [x, y] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    const [camX, camY] = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    const now = { jump: button(0), reset: button(11), start: button(9) };
    const before = padBefore.get(pad.index) ?? {};
    const pressed = (name) => now[name] && !before[name];
    const result = {
      x: x + (button(15) ? 1 : 0) - (button(14) ? 1 : 0),
      y: y + (button(13) ? 1 : 0) - (button(12) ? 1 : 0),
      camX, camY, jumpHeld: now.jump, jumpPressed: pressed('jump'), camReset: pressed('reset'),
      confirm: pressed('jump') || pressed('start'),
    };
    padBefore.set(pad.index, now);
    return result;
  }
  /** Wem welches Gamepad gehört. Zu zweit mit nur einem Gamepad bekommt es der zweite Klepi, der erste hat WASD. */
  function padsBySeat() {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && p.mapping === 'standard');
    if (mode === 'solo') return [pads[0]];
    if (mode === 'duo') return pads.length > 1 ? [pads[0], pads[1]] : [null, pads[0]];
    if (mode === 'seat0') return [pads.length > 1 ? pads[0] : null];
    return [pads.length > 1 ? pads[1] : pads[0]];
  }
  const IDLE = { x: 0, y: 0, jumpHeld: false, jumpPressed: false, camX: 0, camY: 0, dragYaw: 0, dragPitch: 0, camReset: false };

  return {
    /** Quelle: Funktion, die {x, y, jumpHeld, jumpPressed, camX, camY, dragYaw, dragPitch, camReset, confirm, touch} oder null liefert. Sie steuert immer den ersten Klepi. */
    get device() { return device; },
    get enabled() { return enabled; },
    /** 'solo', 'duo' (zwei Klepis) oder im Duell 'seat0' und 'seat1' (nur die eigene Tastaturhälfte und das eigene Gamepad). */
    setMode(name) {
      mode = name;
      maps = MODES[name];
      release();
    },
    /** Die Touch-Steuerung meldet, dass gerade mit dem Finger gespielt wird. */
    use(name) { device = name; },
    addSource: (source) => sources.push(source),
    onToggleTuning: (fn) => listeners.tuning.push(fn),
    onConfirm: (fn) => listeners.confirm.push(fn),
    setEnabled(value) {
      enabled = value;
      release();
    },
    /** Einmal pro Bild aufrufen. x: rechts positiv, y: unten positiv. Zu zweit steht der zweite Klepi unter .second. */
    read() {
      const states = maps.map((map, i) => ({
        x: (on(map, 'right') ? 1 : 0) - (on(map, 'left') ? 1 : 0),
        y: (on(map, 'down') ? 1 : 0) - (on(map, 'up') ? 1 : 0),
        camX: (on(map, 'camRight') ? 1 : 0) - (on(map, 'camLeft') ? 1 : 0),
        camY: 0, dragYaw: i ? 0 : dragYaw, dragPitch: i ? 0 : dragPitch,
        jumpHeld: on(map, 'jump'), jumpPressed: on(map, 'jump', struck), camReset: on(map, 'camReset', struck),
      }));
      const add = (state, s) => {
        if (!s) return;
        if (s.confirm && !enabled) emit('confirm');
        if (s.jumpHeld || Math.hypot(s.x ?? 0, s.y ?? 0, s.camX ?? 0, s.camY ?? 0) > 0.3 || s.dragYaw) device = s.touch ? 'touch' : 'pad';
        state.x += s.x ?? 0;
        state.y += s.y ?? 0;
        state.camX += s.camX ?? 0;
        state.camY += s.camY ?? 0;
        state.dragYaw += s.dragYaw ?? 0;
        state.dragPitch += s.dragPitch ?? 0;
        state.jumpHeld ||= !!s.jumpHeld;
        state.jumpPressed ||= !!s.jumpPressed;
        state.camReset ||= !!s.camReset;
      };
      padsBySeat().forEach((pad, i) => { if (pad) add(states[i], readGamepad(pad)); });
      for (const source of sources) add(states[0], source());
      dragYaw = dragPitch = 0;
      struck.clear();
      for (const state of states) {
        const length = Math.hypot(state.x, state.y);
        if (length > 1) { state.x /= length; state.y /= length; }
        if (!enabled) Object.assign(state, IDLE);
      }
      return Object.assign(states[0], { second: states[1] ?? { ...IDLE } });
    },
  };
}
