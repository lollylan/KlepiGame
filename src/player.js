// Spieler: Laufen und Springen. Rechnet nur, zeichnet nichts.
const RADIUS = 0.28;
const HEIGHT = 0.9;
const CENTER = HEIGHT / 2;           // Abstand Füße bis Körpermitte
const SKIN = 0.02;                   // Luftspalt des Character Controllers
const FALL_FACTOR = 1.35;            // fällt schneller als er steigt: wirkt knackiger
const CUT_FACTOR = 2.6;              // Taste früh losgelassen: kleiner Hüpfer
const MAX_FALL = 18;
const STEP_UP = 0.1;                 // so hohe Kanten nimmt er beim Laufen von selbst

export function createPlayer(physics, start, index = 0) {
  const pos = { x: start.x, y: start.y + CENTER + SKIN, z: start.z };
  const prev = { ...pos };
  const vel = { x: 0, y: 0, z: 0 };
  const character = physics.createCharacter({ radius: RADIUS, height: HEIGHT, position: pos });
  let coyote = 0;
  let buffer = 0;
  let jumping = false;
  let ride = null;             // Plattform, auf der er gerade mitfährt
  let drift = { x: 0, z: 0 };  // Schwung der Plattform, bleibt bis zur Landung
  let blocked = null; // nach dem Zurücksetzen gehaltene Richtung, siehe respawn()

  /** Tritthilfe: knapp auf einer Kante gelandet? Dann anheben, vorwärts, wieder absetzen. */
  function stepUp(want) {
    const from = { ...pos };
    const shift = (delta) => {
      const got = character.move(delta);
      for (const axis of ['x', 'y', 'z']) pos[axis] += got[axis];
      character.teleport(pos);
      return got;
    };
    shift({ x: 0, y: STEP_UP, z: 0 });
    const forward = shift({ x: want.x, y: 0, z: want.z });
    const progress = (forward.x * want.x + forward.z * want.z) / (want.x ** 2 + want.z ** 2);
    if (progress > 0.6) {
      const down = shift({ x: 0, y: -STEP_UP, z: 0 });
      return { x: pos.x - from.x, y: pos.y - from.y, z: pos.z - from.z, grounded: down.grounded };
    }
    Object.assign(pos, from);
    character.teleport(pos);
    return null;
  }

  /** Plattform verlassen: Ihr Schwung wirkt weiter, sonst rutschte sie beim Hochspringen unter ihm weg. */
  function leave(dt) {
    if (!ride) return;
    drift = { x: ride.dx / dt, z: ride.dz / dt };
    // Hebt sich die Platte gerade, trägt ihr Schwung nach oben mit
    vel.y += Math.max(0, Math.min(4, (ride.dy ?? 0) / dt)) * 0.5;
    ride = null;
  }

  const player = {
    pos, prev, vel,
    index, // 0 oder 1: welcher Klepi
    heading: Math.PI, // Blickrichtung, 0 = zur Kamera
    grounded: false,
    groundedTime: 0,
    flow: { x: 0, z: 0 }, // Tempo des Förderbands unter den Füßen, siehe belts.js
    events: { jumped: false, landed: 0 }, // nur für den aktuellen Schritt gültig
    get feetY() { return pos.y - CENTER - SKIN; },

    /** platforms: bewegte Plattformen aus machines.js, auf denen man von oben landet. */
    step(dt, intent, tuning, platforms = []) {
      Object.assign(prev, pos);
      player.events.jumped = false;
      player.events.landed = 0;

      let { x: wishX, z: wishZ } = intent;
      if (blocked) {
        blocked.time -= dt;
        const length = Math.hypot(wishX, wishZ);
        const same = length > 0.2 && (wishX * blocked.x + wishZ * blocked.z) / length > 0.7;
        if (blocked.time <= 0 || !same || intent.jumpPressed) blocked = null;
        else wishX = wishZ = 0;
      }

      // Laufen: Geschwindigkeit zügig, aber nicht schlagartig angleichen
      const accel = tuning.griffigkeit * (player.grounded ? 1 : 0.65) * dt;
      const dx = wishX * tuning.tempo - vel.x;
      const dz = wishZ * tuning.tempo - vel.z;
      const diff = Math.hypot(dx, dz);
      const share = diff > accel ? accel / diff : 1;
      vel.x += dx * share;
      vel.z += dz * share;

      // Springen: Vormerken (buffer) und Kulanz nach der Kante (coyote)
      buffer = intent.jumpPressed ? tuning.vormerkzeit : Math.max(0, buffer - dt);
      if (player.grounded) coyote = tuning.kulanzzeit;
      if (buffer > 0 && (player.grounded || coyote > 0)) {
        vel.y = Math.sqrt(2 * tuning.schwerkraft * tuning.sprunghoehe);
        buffer = coyote = 0;
        jumping = true;
        player.grounded = false;
        player.events.jumped = true;
        if (!ride) drift = { ...player.flow };
        leave(dt);
      }
      if (ride?.fling) {
        // Die R-Zacke schleudert ihn hoch, auch ohne Sprungtaste
        vel.y = ride.fling;
        ride = null;
        drift = { x: 0, z: 0 };
        coyote = 0;
        jumping = false;
        player.grounded = false;
        player.events.jumped = true;
      }

      let moveY;
      if (ride) {
        vel.y = 0;
        moveY = 0; // die Höhe gibt die Plattform vor
      } else if (player.grounded) {
        vel.y = 0;
        moveY = -0.03; // leicht andrücken, damit Boden erkannt wird
      } else {
        const factor = vel.y <= 0 ? FALL_FACTOR : jumping && !intent.jumpHeld ? CUT_FACTOR : 1;
        const g = tuning.schwerkraft * factor;
        moveY = vel.y * dt - 0.5 * g * dt * dt;
        vel.y = Math.max(-MAX_FALL, vel.y - g * dt);
      }

      const fallSpeed = vel.y;
      const flow = player.grounded ? player.flow : drift;
      const carry = ride ? { x: ride.dx, z: ride.dz } : { x: flow.x * dt, z: flow.z * dt };
      const want = { x: vel.x * dt + carry.x, y: moveY, z: vel.z * dt + carry.z };
      let got = character.move(want);
      const wantLength = Math.hypot(want.x, want.z);
      const stuck = player.grounded && !ride && Math.hypot(wishX, wishZ) > 0.2 && wantLength > 0.001
        && Math.hypot(got.x, got.z) < wantLength * 0.4;
      const stepped = stuck ? stepUp(want) : null;
      if (stepped) {
        got = stepped;
      } else {
        pos.x += got.x;
        pos.y += got.y;
        pos.z += got.z;
      }
      character.setNext(pos);

      // Wand oder Decke getroffen: Tempo auf das tatsächlich Mögliche kürzen
      if (Math.abs(got.x) < Math.abs(want.x) * 0.5) vel.x = carry.x ? 0 : got.x / dt;
      if (Math.abs(got.z) < Math.abs(want.z) * 0.5) vel.z = carry.z ? 0 : got.z / dt;
      if (moveY > 0 && got.y < moveY * 0.5) vel.y = Math.min(vel.y, 0);

      const wasGrounded = player.grounded;
      const over = (p, extra) => Math.hypot(pos.x - p.x, pos.z - p.z) <= p.reach + extra;
      if (ride && !over(ride, 0.16)) leave(dt);
      if (!ride && !got.grounded && vel.y <= 0.01) {
        const feet = player.feetY;
        const before = prev.y - CENTER - SKIN;
        ride = platforms.find((p) => before >= p.top - 0.06 && feet <= p.top && over(p, 0.12)) ?? null;
      }
      // Platten im EKG-Raum heben ihn auch dann an, wenn sie unter seinen Füßen hochkommen
      if (!ride && vel.y <= 0.01) ride = platforms.find((p) => p.rises && player.feetY <= p.top + 0.01 && player.feetY >= p.top - 0.42 && over(p, 0)) ?? null;
      if (ride) {
        pos.y = ride.top + CENTER + SKIN;
        character.setNext(pos);
      }
      player.grounded = !!ride || (got.grounded && vel.y <= 0.01);
      if (player.grounded) {
        if (!wasGrounded) player.events.landed = Math.max(0.01, -fallSpeed);
        vel.y = 0;
        jumping = false;
        drift = { x: 0, z: 0 };
        player.groundedTime += dt;
      } else {
        if (wasGrounded && !player.events.jumped && (player.flow.x || player.flow.z)) drift = { ...player.flow }; // vom Band gerollt
        coyote = Math.max(0, coyote - dt);
        player.groundedTime = 0;
      }

      if (Math.hypot(wishX, wishZ) > 0.15) player.heading = Math.atan2(wishX, wishZ);
    },

    /** Sofort an einen sicheren Punkt setzen (point.y = Fußhöhe). */
    respawn(point, intent) {
      pos.x = point.x;
      pos.y = point.y + CENTER + SKIN;
      pos.z = point.z;
      Object.assign(prev, pos);
      vel.x = vel.y = vel.z = 0;
      coyote = buffer = 0;
      jumping = false;
      ride = null;
      drift = { x: 0, z: 0 };
      player.grounded = false;
      character.teleport(pos);
      // Wer die Richtungstaste noch hält, liefe sonst sofort wieder in die Viren.
      const length = intent ? Math.hypot(intent.x, intent.z) : 0;
      blocked = length > 0.2 ? { x: intent.x / length, z: intent.z / length, time: 0.6 } : null;
    },
  };
  return player;
}
