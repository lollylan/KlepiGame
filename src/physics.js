// Physik: kapselt Rapier. Alle anderen Module kennen nur diese Funktionen.
import RAPIER from '@dimforge/rapier3d-compat';

// Kollisionsgruppen: Der Spieler stößt an SOLID, die Kamera nur an CAMERA_WALL.
const PLAYER = 1;
const SOLID = 2;
const CAMERA = 4;
const CAMERA_WALL = 8;
const groups = (member, filter) => (member << 16) | filter;

export const STEP = 1 / 60;
const ROUNDING = 0.06; // Kantenrundung der Spielerform
const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };

export async function initPhysics() {
  await RAPIER.init();
}

export function createPhysics(level) {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 }); // Schwerkraft rechnet der Spieler selbst (einstellbar)
  world.timestep = STEP;

  const addBox = (b, group) => world.createCollider(
    RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.x, b.y, b.z).setCollisionGroups(group),
  );
  const gates = []; // Schleusentüren: verschwinden aus der Physik, sobald sie offen sind
  for (const box of level.solids) {
    const collider = addBox(box, groups(SOLID, PLAYER));
    if (box.gate) gates.push({ id: box.gate, collider });
  }
  for (const box of level.cameraWalls) addBox(box, groups(CAMERA_WALL, CAMERA));

  const cameraBall = new RAPIER.Ball(0.22);
  const cameraGroups = groups(CAMERA, CAMERA_WALL);
  world.step(); // baut die Suchstruktur auf, erst danach finden Abfragen etwas

  return {
    step: () => world.step(),
    dispose: () => world.free(),
    /** Kasten, der sich versetzen lässt, z. B. ein Karton zum Schieben. */
    createMover({ hx, hy, hz }) {
      const collider = addBox({ x: 0, y: -50, z: 0, hx, hy, hz }, groups(SOLID, PLAYER));
      return { set: (p) => collider.setTranslation(p) };
    },
    /** ids: Menge der offenen Schleusentüren. */
    setOpenGates(ids) {
      for (const { id, collider } of gates) if (collider.isEnabled() === ids.has(id)) collider.setEnabled(!ids.has(id));
    },

    createCharacter({ radius, height, position }) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, position.z));
      const collider = world.createCollider(
        // Zylinder mit runder Kante statt Kapsel: Auf einer Halbkugel bleibt man an Stuhlkanten hängen.
        RAPIER.ColliderDesc.roundCylinder(height / 2 - ROUNDING, radius - ROUNDING, ROUNDING).setCollisionGroups(groups(PLAYER, SOLID)), body,
      );
      const controller = world.createCharacterController(0.02);
      controller.setUp({ x: 0, y: 1, z: 0 });
      controller.setSlideEnabled(true);
      controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
      controller.setMinSlopeSlideAngle((50 * Math.PI) / 180);
      controller.setApplyImpulsesToDynamicBodies(false);
      world.step();
      const filter = groups(PLAYER, SOLID);
      return {
        /** Verschiebt so weit wie möglich und liefert die tatsächliche Bewegung. */
        move(delta) {
          controller.computeColliderMovement(collider, delta, undefined, filter);
          const m = controller.computedMovement();
          return { x: m.x, y: m.y, z: m.z, grounded: controller.computedGrounded() };
        },
        setNext: (p) => body.setNextKinematicTranslation(p),
        teleport(p) {
          body.setTranslation(p, true);
          body.setNextKinematicTranslation(p);
          world.propagateModifiedBodyPositionsToColliders();
        },
      };
    },

    /** Freie Strecke ab from in Richtung dir (Länge 1), höchstens max. */
    cameraClearance(from, dir, max) {
      const hit = world.castShape(from, NO_ROTATION, dir, cameraBall, 0, max, true, undefined, cameraGroups);
      return hit ? hit.time_of_impact : max;
    },
  };
}
