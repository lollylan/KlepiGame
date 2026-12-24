// Aufgaben: Knöpfe, Fenster, Röhrchen, Kabel, Zeitschriften, Pömpel und die Liste zum Abhaken. Reine Logik, keine Grafik.
const GRAB = 0.7;     // so nah kommt man an ein Röhrchen heran, um es mitzunehmen
const DELIVER = 0.95; // so nah muss der Ständer sein; bloßes Vorbeilaufen zählt nicht
const SHELVE = 1.4;   // Zeitschriften ablegen geht von allen Seiten
const PLUNGE = 1.3;   // Pömpel mit langem Stiel und Akku: Davorstehen genügt

export function createTasks(level, virusField, machines) {
  const openGates = new Set(); // Namen der offenen Schleusentüren
  // Was ein Knopf auslösen kann. Neue Rätsel bekommen hier einen Eintrag.
  const actions = {
    ventilate(button) {
      virusField.air(button.duration);
      return 'ventilate';
    },
    slow(button) {
      machines.slow(button.duration);
      return 'slow';
    },
    open(button) {
      if (openGates.has(button.target)) return null; // bleibt für immer offen
      openGates.add(button.target);
      return 'open';
    },
  };
  const buttons = level.buttons.map((b) => ({
    id: b.params.id, target: b.params.target, action: b.params.action ?? 'ventilate',
    duration: b.params.duration ?? 12, x: b.x, z: b.z, top: b.y1, block: b, pressed: false,
  }));

  // Röhrchen und Kabel: Nahe herangehen nimmt eins mit, nahe am passenden Ständer (Buchse) steckt es sich von selbst ein.
  const item = (family, places) => (b) => ({ block: b, family, places, kind: b.params.kind, state: 'lying', rack: null, slot: 0 });
  const tubes = level.tubes.map(item('tube', level.racks));
  const cables = level.cables.map(item('cable', level.sockets));
  const ofType = (type) => level.blocks.filter((b) => b.type === type);
  const plungers = ofType('plunger').map(item('plunger', ofType('cloggedToilet')));
  const magazines = ofType('looseMagazine').map(item('magazine', ofType('magazineShelf'))); // Klepi trägt beliebig viele auf einmal
  const powerCells = ofType('powerCell').map(item('powerCell', ofType('chargeDock')));
  const items = [...tubes, ...cables, ...plungers, ...powerCells, ...magazines];
  let atRack = null;   // Ständer, an dem gerade abgelehnt wurde: erst weggehen, dann gibt es wieder einen Hinweis
  let atGoal = false;

  function updateItems(player, events) {
    const cs = level.cellSize;
    const near = (b, reach, low, high) => Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < reach * cs
      && player.feetY > b.y0 + low * cs && player.feetY < b.y0 + high * cs;
    for (const m of magazines) {
      if (m.state !== 'lying' || !near(m.block, GRAB, -0.5, 0.8)) continue;
      m.slot = magazines.filter((o) => o.state === 'carried').length; // Platz im Stapel auf dem Kopf
      m.state = 'carried';
      events.push(magazines.some((o) => o.state === 'lying') ? 'magazine' : 'lastMagazine');
    }
    const stack = magazines.filter((m) => m.state === 'carried');
    const shelf = stack.length ? stack[0].places.find((s) => near(s, SHELVE, -0.3, 1.4)) : null;
    if (shelf) {
      for (const m of stack) {
        m.slot = magazines.filter((o) => o.rack === shelf).length; // Fach im Regal
        m.rack = shelf;
        m.state = 'sorted';
        tasks.lastSorted = m;
      }
      events.push(tasks.goalOpen ? 'allSorted' : 'sorted');
    }
    if (!tasks.carried) {
      tasks.carried = items.find((t) => t.family !== 'magazine' && t.state === 'lying' && near(t.block, GRAB, -0.5, 0.8)) ?? null;
      if (tasks.carried) {
        tasks.carried.state = 'carried';
        events.push('pickup');
        return; // Einstecken frühestens im nächsten Schritt, damit beide Meldungen stimmen
      }
    }
    if (!tasks.carried) return;
    const plunging = tasks.carried.family === 'plunger';
    // Welcher Pömpel für welches Klo ist egal, aber jedes braucht nur einen
    const free = plunging ? tasks.carried.places.filter((r) => !plungers.some((p) => p.rack === r)) : tasks.carried.places;
    const rack = free.filter((r) => near(r, plunging || tasks.carried.family === 'powerCell' ? PLUNGE : DELIVER, -0.3, 1.4))
      .sort((a, b) => Math.hypot(player.pos.x - a.x, player.pos.z - a.z) - Math.hypot(player.pos.x - b.x, player.pos.z - b.z))[0] ?? null;
    if (rack !== atRack) atRack = null;
    if (!rack || atRack) return;
    if (rack.params.kind !== tasks.carried.kind) {
      atRack = rack;
      events.push('wrongRack');
      return;
    }
    const tube = tasks.carried;
    tube.slot = items.filter((t) => t.rack === rack).length;
    tube.rack = rack;
    tube.state = 'sorted';
    tasks.lastSorted = tube;
    tasks.carried = null;
    events.push(tasks.goalOpen ? 'allSorted' : 'sorted');
  }

  const tasks = {
    buttons, tubes, items, openGates,
    hold: false, // true: Abhaken gesperrt, solange im Systemcheck noch Übungen fehlen
    carried: null,
    lastSorted: null,
    /** Abhaken geht erst, wenn alles erledigt ist. */
    get goalOpen() { return !tasks.hold && items.every((t) => t.state === 'sorted'); },
    /** Stecken alle Kabel dieser Sorte? Dann ist ihr Strom aus. */
    isPlugged: (kind) => cables.some((c) => c.kind === kind) && cables.every((c) => c.kind !== kind || c.state === 'sorted'),
    /** Ist der Abfluss wieder frei? */
    isDrained: () => plungers.length > 0 && plungers.every((p) => p.state === 'sorted'),
    /** Ein Faxtreffer: Das getragene Kabel schnurrt zurück auf seine Trommel. Röhrchen bleiben in der Hand. */
    dropCable() {
      if (tasks.carried?.family !== 'cable') return false;
      tasks.carried.state = 'lying';
      tasks.carried = null;
      return true;
    },
    goal: level.goal,
    done: false,
    restart() {
      tasks.done = false;
      openGates.clear();
      for (const b of buttons) b.pressed = false;
      for (const t of items) Object.assign(t, { state: 'lying', rack: null, slot: 0 });
      tasks.carried = tasks.lastSorted = atRack = null;
      atGoal = false;
    },
    isOpen: (windowId) => virusField.airing > 0 && buttons.some((b) => b.action === 'ventilate' && b.target === windowId),
    /** Wirkt der Knopf gerade noch? */
    isBusy: (button) => ({ slow: machines.slowLeft > 0, open: openGates.has(button.target) }[button.action] ?? tasks.isOpen(button.target)),
    /** Liefert Ereignisse dieses Schritts, z. B. ['ventilate'] oder ['goal']. */
    update(player) {
      const events = [];
      for (const b of buttons) {
        const reach = 0.5 * level.cellSize;
        const on = player.grounded && Math.abs(player.pos.x - b.x) < reach && Math.abs(player.pos.z - b.z) < reach
          && Math.abs(player.feetY - b.top) < 0.12;
        const event = on && !b.pressed ? actions[b.action](b) : null;
        if (event) events.push(event);
        b.pressed = on;
      }
      if (items.length) updateItems(player, events);
      const near = Math.hypot(player.pos.x - tasks.goal.x, player.pos.z - tasks.goal.z) < 0.75
        && Math.abs(player.feetY - tasks.goal.y) < 1.2;
      if (near && !tasks.goalOpen && !atGoal) events.push('locked');
      atGoal = near;
      if (!tasks.done && near && tasks.goalOpen) {
        tasks.done = true;
        events.push('goal');
      }
      return events;
    },
  };
  return tasks;
}
