// Aufgaben: Knöpfe, Fenster, Röhrchen, Kabel und der Teil der Abrechnungsdatei. Reine Logik, keine Grafik.
const GRAB = 0.7;     // so nah kommt man an ein Röhrchen heran, um es mitzunehmen
const DELIVER = 0.95; // so nah muss der Ständer sein; bloßes Vorbeilaufen zählt nicht

export function createTasks(level, virusField, machines) {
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
  };
  const buttons = level.buttons.map((b) => ({
    id: b.params.id, target: b.params.target, action: b.params.action ?? 'ventilate',
    duration: b.params.duration ?? 12, x: b.x, z: b.z, top: b.y1, block: b, pressed: false,
  }));

  // Röhrchen und Kabel: Nahe herangehen nimmt eins mit, nahe am passenden Ständer (Buchse) steckt es sich von selbst ein.
  const item = (family, places) => (b) => ({ block: b, family, places, kind: b.params.kind, state: 'lying', rack: null, slot: 0 });
  const tubes = level.tubes.map(item('tube', level.racks));
  const cables = level.cables.map(item('cable', level.sockets));
  const items = [...tubes, ...cables];
  let atRack = null;   // Ständer, an dem gerade abgelehnt wurde: erst weggehen, dann gibt es wieder einen Hinweis
  let atGoal = false;

  function updateItems(player, events) {
    const cs = level.cellSize;
    const near = (b, reach, low, high) => Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < reach * cs
      && player.feetY > b.y0 + low * cs && player.feetY < b.y0 + high * cs;
    if (!tasks.carried) {
      tasks.carried = items.find((t) => t.state === 'lying' && near(t.block, GRAB, -0.5, 0.8)) ?? null;
      if (tasks.carried) {
        tasks.carried.state = 'carried';
        events.push('pickup');
        return; // Einstecken frühestens im nächsten Schritt, damit beide Meldungen stimmen
      }
    }
    if (!tasks.carried) return;
    const rack = tasks.carried.places.filter((r) => near(r, DELIVER, -0.3, 1.4))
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
    buttons, tubes, items,
    carried: null,
    lastSorted: null,
    /** Die Glashaube über dem Dateiteil geht erst auf, wenn alle Röhrchen stecken. */
    get goalOpen() { return items.every((t) => t.state === 'sorted'); },
    /** Stecken alle Kabel dieser Sorte? Dann ist ihr Strom aus. */
    isPlugged: (kind) => cables.some((c) => c.kind === kind) && cables.every((c) => c.kind !== kind || c.state === 'sorted'),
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
      for (const b of buttons) b.pressed = false;
      for (const t of items) Object.assign(t, { state: 'lying', rack: null, slot: 0 });
      tasks.carried = tasks.lastSorted = atRack = null;
      atGoal = false;
    },
    isOpen: (windowId) => virusField.airing > 0 && buttons.some((b) => b.action === 'ventilate' && b.target === windowId),
    /** Wirkt der Knopf gerade noch? */
    isBusy: (button) => (button.action === 'slow' ? machines.slowLeft > 0 : tasks.isOpen(button.target)),
    /** Liefert Ereignisse dieses Schritts, z. B. ['ventilate'] oder ['goal']. */
    update(player) {
      const events = [];
      for (const b of buttons) {
        const reach = 0.5 * level.cellSize;
        const on = player.grounded && Math.abs(player.pos.x - b.x) < reach && Math.abs(player.pos.z - b.z) < reach
          && Math.abs(player.feetY - b.top) < 0.12;
        if (on && !b.pressed) events.push(actions[b.action](b));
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
