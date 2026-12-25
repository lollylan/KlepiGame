// Was Klepi schiebt: Kartons und der Rollhocker. Reine Rechnung, keine Grafik.
//
// Alles rückt feldweise. Auf gewischtem Boden rutscht ein Karton weiter, bis ihn etwas aufhält. Auf dem Platz seiner
// Sorte rastet er ein und bleibt. Weil man sich dabei festfahren kann, holt ein Knopf alles Übrige an den Anfang zurück.
const PUSH_SPEED = 2.8;  // Felder je Sekunde
const SLIDE_SPEED = 5.5;
const PUSH_DELAY = 0.14; // so lange drücken, bis er sich bewegt: Anstoßen allein zählt nicht
const TELL_DELAY = 0.6;  // so lange vergeblich drücken, dann kommt ein Hinweis
const BODY = 0.28;       // Radius des Spielers
const REACH = 0.5 + BODY + 0.12;
const WIDTH = 0.94;
const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]]; // Zeile, Spalte
const PASSABLE = new Set(['stockSpot', 'robotStart', 'crate', 'rollStool', 'colleague']); // Markierungen, über die er rücken darf

export function createCrates(level, physics = null) {
  const cs = level.cellSize;
  const toX = (col) => (col - (level.width - 1) / 2) * cs;
  const toZ = (row) => (row - (level.depth - 1) / 2) * cs;
  const cells = new Map();
  for (const b of level.blocks) {
    const key = `${b.row},${b.col}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(b);
  }
  const list = level.blocks.filter((b) => b.def.push).map((block) => {
    const height = block.def.push * cs;
    return {
      block, family: 'crate', kind: block.params.kind, height, row: block.row, col: block.col, x: block.x, z: block.z,
      state: 'lying', dir: null, way: 0, sliding: false, trips: 0, rack: null, slot: 0,
      body: physics?.createMover({ hx: (WIDTH * cs) / 2, hy: height / 2, hz: (WIDTH * cs) / 2 }),
    };
  });
  let openGates = new Set();
  let pushes = []; // je Klepi: was er gerade drückt
  let slid = false;

  const at = (row, col) => cells.get(`${row},${col}`) ?? [];
  /** Ebener Boden, auf dem nichts Festes steht? Mit gates zählen auch geschlossene Türen als offen. */
  const isGround = (c, row, col, gates) => at(row, col).some((b) => b.def.fillsCell && Math.abs(b.y1 - c.block.y0) < 0.01)
    && at(row, col).every((b) => b.def.marker || b.y1 < c.block.y0 + 0.01 || (b.def.gate && (gates || openGates.has(b.params.id))));
  const isRoom = (c, row, col, gates) => isGround(c, row, col, gates) && at(row, col).every((b) => !b.def.marker || PASSABLE.has(b.type));
  const taken = (c, row, col) => list.some((o) => o !== c && ((o.row === row && o.col === col) || (o.dir && o.row + o.dir[0] === row && o.col + o.dir[1] === col)));
  const isFree = (c, row, col) => isRoom(c, row, col) && !taken(c, row, col);
  const isSlick = (row, col) => at(row, col).some((b) => b.def.slick);
  const spotAt = (c, row, col) => (c.kind ? at(row, col).find((b) => b.type === 'stockSpot' && b.params.kind === c.kind) : null);

  /** Findet er von hier noch zu seinem Platz? Andere lose Kartons zählen nicht, die lassen sich wegschieben. */
  function canArrive(c) {
    const fixed = (row, col) => list.some((o) => o !== c && o.state === 'sorted' && o.row === row && o.col === col);
    const room = (row, col) => isRoom(c, row, col, true) && !fixed(row, col);
    const seen = new Set([`${c.row},${c.col}`]);
    const open = [[c.row, c.col]];
    if (spotAt(c, c.row, c.col)) return true;
    while (open.length) {
      const [row, col] = open.pop();
      for (const [dr, dc] of DIRS) {
        let [r, k] = [row + dr, col + dc];
        if (!room(r, k) || !isGround(c, row - dr, col - dc, true) || fixed(row - dr, col - dc)) continue;
        while (!spotAt(c, r, k) && isSlick(r, k) && room(r + dr, k + dc)) { r += dr; k += dc; }
        if (spotAt(c, r, k)) return true;
        if (seen.has(`${r},${k}`)) continue;
        seen.add(`${r},${k}`);
        open.push([r, k]);
      }
    }
    return false;
  }

  function place(c) {
    c.x = toX(c.col) + (c.dir ? c.dir[1] * c.way * cs : 0);
    c.z = toZ(c.row) + (c.dir ? c.dir[0] * c.way * cs : 0);
    c.body?.set({ x: c.x, y: c.block.y0 + c.height / 2, z: c.z });
  }
  /** Steht Klepi dem Karton vor der Nase? */
  function inWay(c, player, step) {
    if (player.feetY > c.block.y0 + c.height - 0.05 || player.feetY < c.block.y0 - cs) return false;
    const dx = player.pos.x - c.x;
    const dz = player.pos.z - c.z;
    const ahead = dx * c.dir[1] + dz * c.dir[0];
    const aside = Math.abs(dx * c.dir[0]) + Math.abs(dz * c.dir[1]);
    return ahead > 0 && ahead < (WIDTH / 2 + step + 0.03) * cs + BODY && aside < (WIDTH / 2) * cs + BODY;
  }

  function advance(c, dt, players, events) {
    const step = (c.sliding ? SLIDE_SPEED : PUSH_SPEED) * dt;
    if (players.some((player) => inWay(c, player, step))) return;
    c.way += step;
    if (c.way >= 1) {
      c.row += c.dir[0];
      c.col += c.dir[1];
      const spot = spotAt(c, c.row, c.col);
      if (!spot && isSlick(c.row, c.col) && isFree(c, c.row + c.dir[0], c.col + c.dir[1])) {
        c.way -= 1;
        c.sliding = true;
        if (!slid) { slid = true; events.push({ type: 'slide' }); }
      } else {
        c.dir = null;
        c.way = 0;
        c.sliding = false;
        if (spot) {
          c.state = 'sorted';
          c.rack = spot;
          events.push({ type: 'stored', crate: c });
        }
        const wasLost = api.lost;
        judge();
        if (api.lost && !wasLost) events.push({ type: 'crateLost' });
      }
    }
    place(c);
  }

  /** Welchen Karton drückt Klepi gerade, und wohin? */
  function pushedBy(player, intent) {
    const [ax, az] = [Math.abs(intent.x), Math.abs(intent.z)];
    if (!player.grounded || Math.max(ax, az) < 0.4 || Math.min(ax, az) > 0.6 * Math.max(ax, az)) return null;
    const dir = ax > az ? [0, Math.sign(intent.x)] : [Math.sign(intent.z), 0];
    let best = null;
    for (const crate of list) {
      if (crate.state === 'sorted' || Math.abs(player.feetY - crate.block.y0) > 0.15) continue;
      const dx = crate.x - player.pos.x;
      const dz = crate.z - player.pos.z;
      const ahead = dx * dir[1] + dz * dir[0];
      const aside = Math.abs(dx * dir[0]) + Math.abs(dz * dir[1]);
      if (ahead > 0 && ahead < REACH * cs && aside < 0.5 * cs && (!best || aside < best.aside)) best = { crate, dir, aside };
    }
    return best;
  }

  const judge = () => { api.lost = list.some((c) => c.kind && c.state !== 'sorted' && !c.dir && !canArrive(c)); };
  const home = (c) => {
    Object.assign(c, { row: c.block.row, col: c.block.col, dir: null, way: 0, sliding: false });
    place(c);
  };

  const api = {
    list,
    goods: list.filter((c) => c.kind).sort((a, b) => (a.kind < b.kind ? -1 : 1)), // der Rollhocker gehört nirgendwohin
    lost: false,  // true: Mindestens ein Karton erreicht seinen Platz nicht mehr
    active: null, // zuletzt geschobener Karton, zu ihm zeigt die Anzeige den Platz
    canArrive,
    /** Liefert Ereignisse: { type: 'stored', crate }, 'slide' (nur beim ersten Mal), 'crateBlocked' und 'crateLost'. */
    update(dt, player, intent, gates) {
      const events = [];
      if (!list.length) return events;
      openGates = gates;
      const players = [].concat(player); // zu zweit kommen hier zwei Klepis und zwei Richtungen an
      const intents = [].concat(intent);
      for (const c of list) if (c.dir) advance(c, dt, players, events);
      players.forEach((p, i) => {
        const now = pushedBy(p, intents[i] ?? { x: 0, z: 0 });
        let push = pushes[i];
        if (!push || !now || now.crate !== push.crate || String(now.dir) !== String(push.dir)) push = { crate: now?.crate ?? null, dir: now?.dir ?? null, time: 0, told: false };
        pushes[i] = push;
        const { crate: c, dir } = push;
        if (!c || c.dir) return;
        push.time += dt;
        if (isFree(c, c.row + dir[0], c.col + dir[1])) {
          if (push.time < PUSH_DELAY) return;
          c.dir = dir;
          c.way = 0;
          api.active = c;
          push.told = true; // wer ihn bis zur Wand geschoben hat, braucht keinen Hinweis
        } else if (push.time > TELL_DELAY && !push.told) {
          push.told = true;
          events.push({ type: 'crateBlocked' });
        }
      });
      return events;
    },
    /** Alles, was noch nicht am Platz ist, fährt an den Anfang zurück. Liefert false, wenn nichts zu holen war. */
    recall() {
      const away = list.filter((c) => c.state !== 'sorted' && (c.dir || c.row !== c.block.row || c.col !== c.block.col));
      for (const c of away) { home(c); c.trips++; }
      pushes = [];
      api.active = null;
      judge();
      return away.length > 0;
    },
    /** Hebt einen Wiederanfangspunkt auf den Karton, der inzwischen dort steht. */
    clear(point) {
      const c = list.find((o) => Math.abs(o.x - point.x) < 0.8 * cs && Math.abs(o.z - point.z) < 0.8 * cs && Math.abs(o.block.y0 - point.y) < 0.1);
      return c ? { x: c.x, y: point.y + c.height, z: c.z } : point;
    },
    restart() {
      openGates = new Set();
      pushes = [];
      slid = false;
      api.active = null;
      for (const c of list) { c.state = 'lying'; c.rack = null; home(c); c.trips = 0; }
      api.lost = false;
    },
  };
  api.restart();
  return api;
}
