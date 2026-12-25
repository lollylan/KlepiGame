// Eingabe: sammelt Tastatur, Gamepad und Maus zu EINEM Zustand.
// Die Touch-Steuerung (touch.js) meldet sich mit addSource() an.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', KeyQ: 'camLeft', KeyE: 'camRight', KeyC: 'camReset',
};
const DEADZONE = 0.22;

export function createInput(canvas) {
  const held = new Set();
  const sources = [];
  const listeners = { tuning: [], confirm: [] };
  let enabled = false;
  let jumpQueued = false;
  let resetQueued = false;
  let drag = null;
  let dragYaw = 0;
  let dragPitch = 0;
  let padBefore = {};
  let device = 'keys'; // womit zuletzt gespielt wurde: 'keys', 'pad' oder 'touch'

  const inField = (target) => target instanceof Element && target.closest('input, select, textarea');
  const emit = (name) => listeners[name].forEach((fn) => fn());

  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyT' && !event.repeat) return emit('tuning');
    const action = KEYS[event.code];
    if (!action || !enabled || inField(event.target)) return;
    event.preventDefault(); // Pfeile und Leertaste sollen die Seite nicht scrollen
    if (event.repeat) return;
    held.add(event.code);
    device = 'keys';
    if (action === 'jump') jumpQueued = true;
    if (action === 'camReset') resetQueued = true;
  });
  addEventListener('keyup', (event) => held.delete(event.code));
  const release = () => { held.clear(); drag = null; };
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

  const on = (action) => Object.keys(KEYS).some((code) => KEYS[code] === action && held.has(code));

  function readGamepad() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) return null;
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
    const pressed = (name) => now[name] && !padBefore[name];
    const result = {
      x: x + (button(15) ? 1 : 0) - (button(14) ? 1 : 0),
      y: y + (button(13) ? 1 : 0) - (button(12) ? 1 : 0),
      camX, camY, jumpHeld: now.jump, jumpPressed: pressed('jump'), camReset: pressed('reset'),
      confirm: pressed('jump') || pressed('start'),
    };
    padBefore = now;
    return result;
  }
  sources.push(readGamepad);

  return {
    /** Quelle: Funktion, die {x, y, jumpHeld, jumpPressed, camX, camY, dragYaw, dragPitch, camReset, confirm, touch} oder null liefert. */
    get device() { return device; },
    get enabled() { return enabled; },
    /** Die Touch-Steuerung meldet, dass gerade mit dem Finger gespielt wird. */
    use(name) { device = name; },
    addSource: (source) => sources.push(source),
    onToggleTuning: (fn) => listeners.tuning.push(fn),
    onConfirm: (fn) => listeners.confirm.push(fn),
    setEnabled(value) {
      enabled = value;
      jumpQueued = resetQueued = false;
      release();
    },
    /** Einmal pro Bild aufrufen. x: rechts positiv, y: unten positiv. */
    read() {
      const state = {
        x: (on('right') ? 1 : 0) - (on('left') ? 1 : 0),
        y: (on('down') ? 1 : 0) - (on('up') ? 1 : 0),
        camX: (on('camRight') ? 1 : 0) - (on('camLeft') ? 1 : 0),
        camY: 0, dragYaw, dragPitch,
        jumpHeld: on('jump'), jumpPressed: jumpQueued, camReset: resetQueued,
      };
      for (const source of sources) {
        const s = source();
        if (!s) continue;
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
      }
      dragYaw = dragPitch = 0;
      jumpQueued = resetQueued = false;
      const length = Math.hypot(state.x, state.y);
      if (length > 1) { state.x /= length; state.y /= length; }
      if (!enabled) Object.assign(state, { x: 0, y: 0, jumpHeld: false, jumpPressed: false, camX: 0, camY: 0, dragYaw: 0, dragPitch: 0, camReset: false });
      return state;
    },
  };
}
