// Systemcheck: das Übungslevel. Reine Logik, keine Grafik. Welche Schritte es gibt, steht im Level unter „steps“,
// die Texte dazu in content/texte.json unter „systemcheck“. Erledigt zählt immer, auch wenn jemand vorausläuft.
const WALK = 4;    // Felder, die er für die Laufprobe zurücklegt
const TURN = 0.35; // Drehung der Kamera in Bogenmaß
const PRAISE = 1.5; // Sekunden, die das Lob steht, bevor der nächste Schritt kommt

/** Was ein Schritt verlangt. Neue Übungen bekommen hier einen Eintrag. */
const CHECKS = {
  walk: () => (s) => s.walked >= WALK,
  look: () => (s) => s.turned >= TURN,
  // past: Zeichen aus der Legende. Geschafft, sobald er rechts von allen Bausteinen mit diesem Zeichen steht.
  past: (step, level) => {
    const edge = Math.max(...level.blocks.filter((b) => b.char === step.past).map((b) => b.x)) + level.cellSize / 2;
    return (s, { player }) => player.grounded && player.pos.x > edge;
  },
  open: () => (s, { tasks }) => tasks.openGates.size > 0,
  deliver: () => (s, { tasks }) => tasks.items.length > 0 && tasks.items.every((t) => t.state === 'sorted'),
  finish: () => (s, { tasks }) => tasks.done,
};

export function createTutorial(level) {
  const steps = level.steps.map((step) => ({ ...step, done: false, test: CHECKS[step.check](step, level) }));
  const seen = { walked: 0, turned: 0 };
  let lastYaw = null;
  let praise = 0;
  let shown = 0;
  const tutorial = {
    steps,
    /** Der angezeigte Schritt. praising: Er ist gerade geschafft, der nächste kommt gleich. */
    get current() { return steps[shown]; },
    get praising() { return praise > 0; },
    /** Ein fester Zeitschritt. Liefert den Schritt, der gerade von der Anzeige verschwindet, sonst null. */
    update(dt, sim, yaw) {
      const { player } = sim;
      if (player.grounded) seen.walked += Math.hypot(player.pos.x - player.prev.x, player.pos.z - player.prev.z);
      if (lastYaw !== null) seen.turned += Math.abs(yaw - lastYaw);
      lastYaw = yaw;
      for (const step of steps) step.done ||= step.test(seen, sim);
      // Abhaken lässt sich der Check erst, wenn alles andere geübt ist
      sim.tasks.hold = steps.some((s) => !s.done && s.check !== 'finish');
      if (praise > 0) {
        praise -= dt;
        if (praise > 0) return null;
        const left = steps[shown];
        const next = steps.findIndex((s) => !s.done);
        shown = next < 0 ? steps.length - 1 : next;
        return left;
      }
      if (steps[shown].done) praise = PRAISE;
      return null;
    },
  };
  return tutorial;
}

/** Für die Prüfung im Level-Lader. */
export function stepProblems(steps, legend) {
  if (!Array.isArray(steps) || !steps.length) return ['„steps“ muss eine Liste von Übungen sein.'];
  return steps.flatMap((s, i) => {
    if (!Object.hasOwn(CHECKS, s?.check ?? '')) return [`„steps“, Eintrag ${i + 1}: „check“ muss eines davon sein: ${Object.keys(CHECKS).join(', ')}.`];
    if (s.check === 'past' && !legend.has(s.past)) return [`„steps“, Eintrag ${i + 1}: „past“ muss ein Zeichen aus der Legende sein.`];
    return [];
  });
}
