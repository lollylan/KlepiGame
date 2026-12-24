// Förderbänder: Wer darauf steht, wird mitgenommen. Ein Knopf mit action „belt“ dreht sie um. Reine Logik, keine Grafik.
export const beltSpeed = (params) => params.speed ?? 4; // Felder je Sekunde
const STILL = { x: 0, z: 0 };

export function createBelts(level) {
  const names = new Set(level.blocks.filter((b) => b.type === 'belt').map((b) => b.params.id));
  const turned = new Set(); // Namen der Bänder, die gerade rückwärts laufen
  return {
    turned,
    /** Ohne Namen drehen sich alle um. */
    flip(target) {
      for (const id of names) if (!target || id === target) turned.has(id) ? turned.delete(id) : turned.add(id);
    },
    /** Geschwindigkeit des Bands unter den Füßen. */
    flow({ pos, feetY, grounded }) {
      const block = grounded ? level.blockUnder(pos.x, feetY, pos.z) : null;
      if (block?.type !== 'belt') return STILL;
      const speed = beltSpeed(block.params) * level.cellSize * (turned.has(block.params.id) ? -1 : 1);
      const angle = (block.facing * Math.PI) / 2;
      return { x: Math.round(Math.sin(angle)) * speed, z: Math.round(Math.cos(angle)) * speed };
    },
    restart() { turned.clear(); },
  };
}
