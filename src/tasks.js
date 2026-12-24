// Aufgaben: Knöpfe, Fenster und der Teil der Abrechnungsdatei. Reine Logik, keine Grafik.
export function createTasks(level, virusField) {
  // Was ein Knopf auslösen kann. Neue Rätsel bekommen hier einen Eintrag.
  const actions = {
    ventilate(button) {
      virusField.air(button.duration);
      return 'ventilate';
    },
  };
  const buttons = level.buttons.map((b) => ({
    id: b.params.id, target: b.params.target, action: b.params.action ?? 'ventilate',
    duration: b.params.duration ?? 12, x: b.x, z: b.z, top: b.y1, block: b, pressed: false,
  }));

  const tasks = {
    buttons,
    goal: level.goal,
    done: false,
    restart() {
      tasks.done = false;
      for (const b of buttons) b.pressed = false;
    },
    isOpen: (windowId) => virusField.airing > 0 && buttons.some((b) => b.target === windowId),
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
      const near = Math.hypot(player.pos.x - tasks.goal.x, player.pos.z - tasks.goal.z) < 0.75;
      if (!tasks.done && near && Math.abs(player.feetY - tasks.goal.y) < 1.2) {
        tasks.done = true;
        events.push('goal');
      }
      return events;
    },
  };
  for (const b of buttons) {
    if (!actions[b.action]) throw new Error(`Knopf „${b.id}“: unbekannte action „${b.action}“. Erlaubt: ${Object.keys(actions).join(', ')}`);
  }
  return tasks;
}
