// Aufgaben: Knöpfe, Fenster, Röhrchen und der Teil der Abrechnungsdatei. Reine Logik, keine Grafik.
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

  // Röhrchen: Nahe herangehen nimmt eins mit, nahe am passenden Ständer steckt es sich von selbst ein.
  const tubes = level.tubes.map((b) => ({ block: b, kind: b.params.kind, state: 'lying', rack: null, slot: 0 }));
  let atRack = null;   // Ständer, an dem gerade abgelehnt wurde: erst weggehen, dann gibt es wieder einen Hinweis
  let atGoal = false;

  function updateTubes(player, events) {
    const cs = level.cellSize;
    const near = (b, reach, low, high) => Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < reach * cs
      && player.feetY > b.y0 + low * cs && player.feetY < b.y0 + high * cs;
    if (!tasks.carried) {
      tasks.carried = tubes.find((t) => t.state === 'lying' && near(t.block, GRAB, -0.5, 0.8)) ?? null;
      if (tasks.carried) {
        tasks.carried.state = 'carried';
        events.push('pickup');
        return; // Einstecken frühestens im nächsten Schritt, damit beide Meldungen stimmen
      }
    }
    const rack = level.racks.filter((r) => near(r, DELIVER, -0.3, 1.4))
      .sort((a, b) => Math.hypot(player.pos.x - a.x, player.pos.z - a.z) - Math.hypot(player.pos.x - b.x, player.pos.z - b.z))[0] ?? null;
    if (rack !== atRack) atRack = null;
    if (!tasks.carried || !rack || atRack) return;
    if (rack.params.kind !== tasks.carried.kind) {
      atRack = rack;
      events.push('wrongRack');
      return;
    }
    const tube = tasks.carried;
    tube.slot = tubes.filter((t) => t.rack === rack).length;
    tube.rack = rack;
    tube.state = 'sorted';
    tasks.lastSorted = tube;
    tasks.carried = null;
    events.push(tasks.goalOpen ? 'allSorted' : 'sorted');
  }

  const tasks = {
    buttons, tubes,
    carried: null,
    lastSorted: null,
    /** Die Glashaube über dem Dateiteil geht erst auf, wenn alle Röhrchen stecken. */
    get goalOpen() { return tubes.every((t) => t.state === 'sorted'); },
    goal: level.goal,
    done: false,
    restart() {
      tasks.done = false;
      for (const b of buttons) b.pressed = false;
      for (const t of tubes) Object.assign(t, { state: 'lying', rack: null, slot: 0 });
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
      if (tubes.length) updateTubes(player, events);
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
