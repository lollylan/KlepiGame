// Touch-Steuerung für Handy und Tablet: links ein Stick zum Laufen, rechts ein Knopf zum Springen, Wischen daneben dreht die Kamera.
// Meldet sich bei input.js als weitere Quelle an. Tastatur, Maus und Gamepad bleiben, wie sie sind.
// Die Bedienelemente erscheinen erst nach der ersten Berührung des Bildschirms und nur, solange gespielt wird.
const RADIUS = 56;      // so weit lässt sich der Stick auslenken, in Pixeln
const DEADZONE = 0.16;
const STICK_SIDE = 0.45; // linker Teil des Bildes, in dem eine Berührung den Stick setzt
const TURN = 0.0075;    // Kameradrehung je Pixel
const TILT = 0.005;
const COACH_TIME = 7;   // Sekunden, die ein Hinweis im Systemcheck stehen bleibt
const CARD_TIME = 10;   // so lange bleiben Brief und Wunschzettel auf kleinen Bildschirmen aufgeklappt

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const icon = (path) => {
  const holder = el('span');
  holder.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  return holder.firstChild;
};

/** Hält die Berührung fest, auch wenn der Finger das Element verlässt. */
const capture = (node, event) => { try { node.setPointerCapture(event.pointerId); } catch { /* Berührung schon wieder vorbei */ } };

export function createTouch(input, canvas, labels = {}) {
  const knob = el('i');
  const stick = el('div', { id: 't-stick' }, knob);
  const jump = el('button', { id: 't-jump', type: 'button', ariaLabel: labels.springen ?? 'Springen' }, icon('<path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/>'));
  const center = el('button', { id: 't-center', type: 'button', ariaLabel: labels.kameraMitte ?? 'Kamera zurücksetzen' }, icon('<circle cx="12" cy="12" r="3.500"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>'));
  const root = el('div', { id: 'touch', hidden: true }, stick, center, jump);
  // Vollbild: auf dem Handy nimmt die Adressleiste sonst ein gutes Stück vom Bild. iPhones erlauben es Webseiten nicht, dort fehlt der Knopf
  const page = document.documentElement;
  const enterFull = page.requestFullscreen ?? page.webkitRequestFullscreen;
  const leaveFull = document.exitFullscreen ?? document.webkitExitFullscreen;
  const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
  const full = el('button', { id: 't-full', type: 'button', hidden: true, ariaLabel: labels.vollbild ?? 'Vollbild' },
    icon('<path class="open" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path class="close" d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'));
  full.addEventListener('click', () => {
    full.blur();
    if (isFull()) return void leaveFull.call(document);
    Promise.resolve(enterFull.call(page)).then(() => screen.orientation?.lock?.('landscape')).catch(() => { /* nicht erlaubt: dann eben ohne */ });
  });
  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => full.classList.toggle('on', isFull()));
  document.body.append(root, full);

  // Hinweise sollen auf dem kleinen Bildschirm nicht im Weg bleiben: Sie gehen von selbst und auf Antippen.
  const coach = document.getElementById('coach');
  const toast = document.getElementById('toast');
  let coachTimer = 0;
  const showCoach = () => {
    coach.classList.remove('away');
    clearTimeout(coachTimer);
    coachTimer = setTimeout(() => coach.classList.add('away'), COACH_TIME * 1000);
  };
  new MutationObserver(showCoach).observe(document.getElementById('coach-text'), { childList: true, characterData: true, subtree: true });
  coach.addEventListener('click', () => coach.classList.add('away'));
  document.getElementById('check').addEventListener('click', showCoach); // die Übungsliste holt den Hinweis zurück
  toast.addEventListener('click', () => toast.classList.remove('show'));
  // Brief und Wunschzettel klappen nach einer Weile zu, ein Tipp auf die Überschrift klappt sie auf und zu
  for (const [id, watch] of [['brief', 'brief-text'], ['roster', 'roster-list']]) {
    const card = document.getElementById(id);
    let timer = 0;
    const open = () => {
      card.classList.remove('folded');
      clearTimeout(timer);
      timer = setTimeout(() => { if (matchMedia('(max-height: 620px), (max-width: 640px)').matches) card.classList.add('folded'); }, CARD_TIME * 1000);
    };
    new MutationObserver(open).observe(document.getElementById(watch), { childList: true, characterData: true, subtree: true });
    card.querySelector('h2').addEventListener('click', () => (card.classList.contains('folded') ? open() : card.classList.add('folded')));
  }

  let seen = false;
  const move = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const look = { id: null, x: 0, y: 0 };
  let dragYaw = 0;
  let dragPitch = 0;
  let jumpHeld = false;
  let jumpQueued = false;
  let resetQueued = false;

  // Schon die erste Berührung irgendwo zählt, auch im Menü: Dann stehen die Knöpfe bereit, sobald es losgeht
  addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    input.use('touch'); // ab jetzt nennen die Hinweise Stick und Knöpfe statt Tasten, bis wieder eine Taste gedrückt wird
    if (seen) return;
    seen = true;
    document.body.classList.add('touch-on');
    full.hidden = !enterFull || !(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);
  }, true);

  function placeStick(x, y) {
    stick.style.left = `${x}px`;
    stick.style.top = `${y}px`;
    stick.classList.add('held');
  }
  function releaseStick() {
    Object.assign(move, { id: null, x: 0, y: 0 });
    stick.classList.remove('held');
    stick.style.left = stick.style.top = '';
    knob.style.transform = '';
  }
  function releaseAll() {
    releaseStick();
    look.id = null;
    jumpHeld = jumpQueued = resetQueued = false;
    dragYaw = dragPitch = 0;
    jump.classList.remove('held');
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !input.enabled) return;
    capture(canvas, event);
    if (move.id === null && event.clientX < innerWidth * STICK_SIDE) {
      Object.assign(move, { id: event.pointerId, ox: event.clientX, oy: event.clientY, x: 0, y: 0 });
      placeStick(event.clientX, event.clientY);
    } else if (look.id === null) {
      Object.assign(look, { id: event.pointerId, x: event.clientX, y: event.clientY });
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === move.id) {
      let dx = event.clientX - move.ox;
      let dy = event.clientY - move.oy;
      const length = Math.hypot(dx, dy);
      if (length > RADIUS) { dx *= RADIUS / length; dy *= RADIUS / length; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const share = Math.min(1, length / RADIUS);
      const strength = share < DEADZONE ? 0 : (share - DEADZONE) / (1 - DEADZONE);
      move.x = length ? (dx / Math.min(length, RADIUS)) * strength : 0;
      move.y = length ? (dy / Math.min(length, RADIUS)) * strength : 0;
    } else if (event.pointerId === look.id) {
      dragYaw -= (event.clientX - look.x) * TURN;
      dragPitch += (event.clientY - look.y) * TILT;
      look.x = event.clientX;
      look.y = event.clientY;
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (event) => {
      if (event.pointerId === move.id) releaseStick();
      if (event.pointerId === look.id) look.id = null;
    });
  }

  jump.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    capture(jump, event);
    jumpHeld = jumpQueued = true;
    jump.classList.add('held');
  });
  for (const type of ['pointerup', 'pointercancel']) jump.addEventListener(type, () => { jumpHeld = false; jump.classList.remove('held'); });
  center.addEventListener('pointerdown', (event) => { event.preventDefault(); resetQueued = true; });
  // Langes Drücken soll kein Menü des Browsers öffnen
  root.addEventListener('contextmenu', (event) => event.preventDefault());
  addEventListener('blur', releaseAll);

  input.addSource(() => {
    const show = seen && input.enabled;
    if (root.hidden === show) {
      root.hidden = !show;
      if (!show) releaseAll();
    }
    if (!show) return null;
    const state = { touch: true, x: move.x, y: move.y, jumpHeld, jumpPressed: jumpQueued, camReset: resetQueued, dragYaw, dragPitch };
    jumpQueued = resetQueued = false;
    dragYaw = dragPitch = 0;
    return state;
  });

  return { get seen() { return seen; } };
}
