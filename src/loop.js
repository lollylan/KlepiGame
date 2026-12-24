// Spielschleife: feste Rechenschritte für die Physik, freie Bildrate für die Anzeige.
import { STEP } from './physics.js';

const MAX_STEPS = 6; // bei sehr langsamen Rechnern lieber Zeitlupe als Sprünge

export function startLoop({ begin, step, render }) {
  let last = performance.now();
  let rest = 0;
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); // nach Tabwechsel keine Riesenschritte
    last = now;
    rest += dt;
    begin(dt); // Eingaben genau einmal pro Bild lesen
    let count = 0;
    while (rest >= STEP && count < MAX_STEPS) {
      step();
      rest -= STEP;
      count++;
    }
    if (count === MAX_STEPS) rest = 0;
    render(dt, Math.min(1, rest / STEP));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
