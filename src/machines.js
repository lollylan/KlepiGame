// Bewegliche Geräte. Bisher: Zentrifugen als Karussell, links- oder rechtsherum, per Knopf zu bremsen. Reine Rechnung, keine Grafik.
//
// Die Becher sind Plattformen, auf denen man von oben landet und mitfährt. Sie stehen nicht in der Physik:
// Von der Seite und von unten geht man hindurch, dadurch kann kein Becher den Roboter einklemmen.
const SLOW = 0.4;      // gebremst drehen sie mit diesem Anteil ihres Tempos
const EASE = 1.6;      // so zügig wechselt das Tempo
export const CUPS = 4;
export const CUP_RADIUS = 0.58;
export const centrifugeSize = (params) => ({ radius: params.radius ?? 2.5, seconds: params.seconds ?? 11, height: params.height ?? 0.75, turn: params.turn === 'right' ? -1 : 1 });

export function createMachines(level) {
  const cs = level.cellSize;
  const centrifuges = level.blocks.filter((b) => b.type === 'centrifuge').map((block) => {
    const { radius, seconds, height, turn } = centrifugeSize(block.params);
    return {
      block, angle: 0, speed: (turn * Math.PI * 2) / seconds, radius: radius * cs,
      cups: Array.from({ length: CUPS }, () => ({ x: 0, z: 0, dx: 0, dz: 0, top: block.y0 + height * cs, reach: CUP_RADIUS * cs })),
    };
  });
  const place = (c) => c.cups.forEach((cup, i) => {
    const a = c.angle + (i / CUPS) * Math.PI * 2;
    const x = c.block.x + Math.cos(a) * c.radius;
    const z = c.block.z - Math.sin(a) * c.radius;
    cup.dx = x - cup.x;
    cup.dz = z - cup.z;
    cup.x = x;
    cup.z = z;
  });
  let pace = 1;
  const machines = {
    slowLeft: 0, // Restzeit der Bremse in Sekunden
    slowTotal: 1,
    slow(seconds) { machines.slowLeft = machines.slowTotal = seconds; },
    centrifuges,
    platforms: centrifuges.flatMap((c) => c.cups),
    update(dt) {
      pace += ((machines.slowLeft > 0 ? SLOW : 1) - pace) * (1 - Math.exp(-dt * EASE));
      machines.slowLeft = Math.max(0, machines.slowLeft - dt);
      for (const c of centrifuges) {
        c.angle = (c.angle + c.speed * pace * dt) % (Math.PI * 2);
        place(c);
      }
    },
    restart() {
      pace = 1;
      machines.slowLeft = 0;
      for (const c of centrifuges) { c.angle = 0; place(c); }
      for (const cup of machines.platforms) cup.dx = cup.dz = 0;
    },
  };
  machines.restart();
  return machines;
}
