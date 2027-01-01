---
name: babylon-havok-physics
description: >-
  Babylon.js 9 Havok Physics V2 patterns: lazy WASM init, PhysicsCharacterController
  (slopes, stairs, moving platforms), PhysicsAggregate vs shared PhysicsBody/Shape,
  ANIMATED doors/platforms, collision/trigger observables, bitmask filters, and
  raycast/shapeCast queries. Use whenever building or debugging Havok physics,
  player movement colliders, triggers, projectiles, or spatial queries in Babylon.js 9.
---

# Babylon.js 9 Havok Physics V2 Skill

Use this skill for all Havok Physics V2 gameplay code in Babylon.js 9 + TypeScript + Vite. Never fall back to deprecated Physics V1 APIs (`AmmoJSPlugin`, `CannonJSPlugin`, `OimoJSPlugin`, `PhysicsImpostor`).

## 0. Verification Rule

1. For advanced constraints (`SixDofConstraint`, motors, ragdolls, regional gravity), query Context7 (`/websites/doc_babylonjs`, `language: "TypeScript"`).
2. Always confirm exact option fields in `node_modules/@babylonjs/core/Physics/v2/` before guessing parameter signatures.

---

## 1. Legacy V1 → Havok V2 Migration Map

| Avoid (Deprecated / Trap) | Use in Babylon.js 9 + Havok V2 |
|---|---|
| `AmmoJSPlugin` / `CannonJSPlugin` / `OimoJSPlugin` | `HavokPlugin(true, await HavokPhysics())` |
| `new PhysicsImpostor(...)` | `PhysicsAggregate` (quick) or `PhysicsBody` + shared `PhysicsShape` (production) |
| Hand-rolled slippery dynamic capsule for player movement | `PhysicsCharacterController` (`checkSupport` → `calculateMovement` → `setVelocity` → `integrate`) |
| Setting `mesh.position = ...` on an active body while `disablePreStep` is `true` | Use `body.setTargetTransform(pos, rot)` for `ANIMATED` bodies, or temporarily toggle `disablePreStep = false` for one-shot teleports |
| Expecting `onCollisionObservable` to fire automatically | Enable per body via `body.setCollisionCallbackEnabled(true)` (and `setCollisionEndedCallbackEnabled(true)` for end events) |

---

## 2. Vite Setup & Lazy Havok Initialization

- In `vite.config.ts`, exclude Havok from Vite's pre-bundler and allow `.wasm` assets so dev/prod builds locate `HavokPhysics.wasm` cleanly:
  ```ts
  assetsInclude: ["**/*.wasm"],
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  ```
- **Lazy-load Havok** inside gameplay scene init (never on the static front menu) so menu boot stays fast:

```ts
import { HavokPlugin, Scene, Vector3 } from "@babylonjs/core";

export async function enableHavokPhysics(scene: Scene, gravityY = -9.81): Promise<HavokPlugin> {
    const havokMod = await import("@babylonjs/havok");
    const HavokPhysics =
        (havokMod as { default?: () => Promise<unknown> }).default ??
        (havokMod as unknown as () => Promise<unknown>);
    const havokInstance = await HavokPhysics();
    const plugin = new HavokPlugin(true, havokInstance);
    scene.enablePhysics(new Vector3(0, gravityY, 0), plugin);
    return plugin;
}
```

---

## 3. Bodies, Shared Shapes & Motion Types

### Choosing Motion Types (`PhysicsMotionType`)
- `PhysicsMotionType.STATIC` (`mass: 0`): Floors, walls, static props. Zero movement cost.
- `PhysicsMotionType.DYNAMIC` (`mass > 0`): Crates, debris, projectiles affected by gravity and impulses.
- `PhysicsMotionType.ANIMATED`: Moving platforms, elevators, sliding gates/doors. Unaffected by collisions, yet pushes dynamic bodies and imparts real surface velocity to `PhysicsCharacterController`.

### Quick Setup (`PhysicsAggregate`) vs Reusable Shapes (`PhysicsBody` + `PhysicsShape`)
- Use `PhysicsAggregate` for unique/hero objects:
  ```ts
  const crateAgg = new PhysicsAggregate(
      crateMesh,
      PhysicsShapeType.BOX,
      { mass: 12, friction: 0.6, restitution: 0.1 },
      scene
  );
  ```
- For dozens/hundreds of identical static/dynamic props, create **one** `PhysicsShapeBox` / `PhysicsShapeConvexHull` and attach it to multiple `PhysicsBody` instances to save Havok WASM memory.
- **Avoid parented physics nodes:** For best performance and clean world transforms, physics `TransformNode`s should have `parent = null`.

### Moving `ANIMATED` Doors / Platforms Correctly
Use `setTargetTransform(targetPos, targetQuat)` instead of teleporting `mesh.position` so Havok computes smooth velocity and pushes players/crates cleanly:

```ts
gateBody.setMotionType(PhysicsMotionType.ANIMATED);
// Each frame while sliding:
gateBody.setTargetTransform(nextPos, gateQuat);
```

### Teleporting / Respawning a `PhysicsBody` Safely
`body.disablePreStep` defaults to `true` for performance (meaning direct `mesh.position` edits are ignored by Havok). When teleporting a dynamic body back to spawn:

```ts
body.disablePreStep = false;
mesh.position.copyFrom(spawnPos);
mesh.rotationQuaternion = Quaternion.FromEulerAngles(0, spawnYaw, 0);
body.setLinearVelocity(Vector3.Zero());
body.setAngularVelocity(Vector3.Zero());
scene.onAfterPhysicsObservable.addOnce(() => {
    if (!body.isDisposed) body.disablePreStep = true;
});
```

---

## 4. `PhysicsCharacterController` (Slopes, Stairs, Moving Platforms)

Babylon.js 9 includes a built-in Havok-backed `PhysicsCharacterController` that handles slope clamping (`maxSlopeCosine`), wall sliding, dynamic platform velocity, and trigger detection without fighting rigid-body tipping or friction jitter.

```ts
import {
    CharacterSupportedState,
    PhysicsCharacterController,
    Quaternion,
    Scene,
    Vector3,
} from "@babylonjs/core";

const down = new Vector3(0, -1, 0);
const upWorld = new Vector3(0, 1, 0);
const characterGravity = new Vector3(0, -18, 0);

const controller = new PhysicsCharacterController(
    spawnPos.clone(),
    { capsuleHeight: 1.8, capsuleRadius: 0.35 },
    scene
);
controller.maxSlopeCosine = Math.cos((50 * Math.PI) / 180); // climb up to 50°
controller.characterMass = 70;
controller.characterStrength = 1e4; // avoid blasting props with default 1e38

// Per-frame update (clamp dt <= 0.05s to survive tab switches)
export function stepCharacter(
    dt: number,
    forwardWorld: Vector3,
    desiredHorizVel: Vector3,
    wantJump: boolean,
    jumpSpeed = 6.8
): Vector3 {
    const safeDt = Math.min(0.05, Math.max(1e-4, dt));
    const support = controller.checkSupport(safeDt, down);
    const currentVel = controller.getVelocity();

    let nextVel: Vector3;
    if (support.supportedState === CharacterSupportedState.SUPPORTED) {
        // Carry moving-platform velocity & conform along slopes cleanly
        nextVel = controller.calculateMovement(
            safeDt,
            forwardWorld,
            support.averageSurfaceNormal,
            currentVel,
            support.averageSurfaceVelocity,
            desiredHorizVel,
            upWorld
        );
        if (wantJump) {
            nextVel.y = jumpSpeed;
        }
    } else {
        // Mid-air or steep sliding: preserve vertical velocity and blend air control
        nextVel = controller.calculateMovement(
            safeDt,
            forwardWorld,
            support.supportedState === CharacterSupportedState.SLIDING
                ? support.averageSurfaceNormal
                : upWorld,
            currentVel,
            support.averageSurfaceVelocity,
            desiredHorizVel,
            upWorld
        );
        nextVel.y = currentVel.y;
    }

    controller.setVelocity(nextVel);
    controller.integrate(safeDt, support, characterGravity);
    return controller.getPosition();
}
```

### Character Controller Rules
- **Always pass `deltaTime` in seconds** (`engine.getDeltaTime() / 1000`, clamped to `<= 0.05`).
- **Zero-allocation hot path:** In performance-critical loops, reuse `CharacterSurfaceInfo` and output `Vector3` with `checkSupportToRef(...)` and `calculateMovementToRef(...)`.
- **Respawn / reset:** Call `controller.setPosition(spawnPos)` and `controller.setVelocity(Vector3.Zero())`.
- **Cleanup:** Call `controller.dispose()` on scene teardown.

---

## 5. Collision Events, Trigger Volumes & Bitmask Filtering

### Collision Layers (Bitmasks)
Define explicit power-of-two layers in one constants file. Two shapes collide **only if both** `(A.filterMembershipMask & B.filterCollideMask) !== 0` **and** `(B.filterMembershipMask & A.filterCollideMask) !== 0`.

```ts
export const PHYS_LAYER = {
    WORLD: 1 << 0,
    PLAYER: 1 << 1,
    ENEMY: 1 << 2,
    PROJECTILE: 1 << 3,
    TRIGGER: 1 << 4,
} as const;

projectileShape.filterMembershipMask = PHYS_LAYER.PROJECTILE;
projectileShape.filterCollideMask = PHYS_LAYER.WORLD | PHYS_LAYER.ENEMY;
```

### Body Collisions vs Trigger Zones
- **Physical collisions** (must opt in per body):
  ```ts
  body.setCollisionCallbackEnabled(true);
  body.setCollisionEndedCallbackEnabled(true);
  body.getCollisionObservable().add((ev) => {
      // ev.collider, ev.collidedAgainst, ev.point, ev.normal, ev.impulse, ev.type
  });
  ```
- **Trigger volumes** (non-solid sensors for checkpoints, hazard zones, pickups):
  ```ts
  const zoneAgg = new PhysicsAggregate(
      zoneMesh,
      PhysicsShapeType.BOX,
      { mass: 0, isTriggerShape: true },
      scene
  );
  havokPlugin.onTriggerCollisionObservable.add((ev) => {
      if (ev.type === PhysicsEventType.TRIGGER_ENTERED) { /* entered */ }
      if (ev.type === PhysicsEventType.TRIGGER_EXITED) { /* exited */ }
  });
  // For PhysicsCharacterController triggers, also subscribe to:
  // controller.onTriggerCollisionObservable.add((ev) => { ... });
  ```

---

## 6. Raycasts & ShapeCasts (Zero-Allocation Queries)

Prefer `raycastToRef` with a pre-allocated `PhysicsRaycastResult` over allocating a new result every frame:

```ts
import {
    PhysicsRaycastResult,
    PhysicsShapeSphere,
    Quaternion,
    ShapeCastResult,
    Vector3,
} from "@babylonjs/core";

const rayResult = new PhysicsRaycastResult();

export function castInteractionRay(
    havokPlugin: HavokPlugin,
    from: Vector3,
    to: Vector3,
    ignoreBody?: PhysicsBody
): PhysicsRaycastResult | null {
    rayResult.reset(from, to);
    havokPlugin.raycast(from, to, rayResult, {
        collideWith: PHYS_LAYER.WORLD | PHYS_LAYER.ENEMY,
        shouldHitTriggers: false,
        ignoreBody,
    });
    return rayResult.hasHit ? rayResult : null;
}
```

For thick sweeps (melee cleaves, camera anti-clipping probes, obstacle clearance), use `havokPlugin.shapeCast`:

```ts
const probeShape = new PhysicsShapeSphere(Vector3.Zero(), 0.25, scene);
const inputHit = new ShapeCastResult();
const worldHit = new ShapeCastResult();

havokPlugin.shapeCast(
    {
        shape: probeShape,
        rotation: Quaternion.Identity(),
        startPosition: camPivot,
        endPosition: desiredCamPos,
        shouldHitTriggers: false,
        ignoreBody: playerBody,
    },
    inputHit,
    worldHit
);
if (worldHit.hasHit) {
    // Pull camera cleanly to worldHit.hitPoint
}
```

Dispose persistent query `PhysicsShape`s (like `probeShape`) in `scene.onDisposeObservable`.

---

## 7. Pre-Completion Verification Checklist

1. `npx tsc --noEmit` passes with zero errors.
2. Havok is lazy-loaded via `import("@babylonjs/havok")` and `vite.config.ts` excludes `@babylonjs/havok` from `optimizeDeps`.
3. `dt` passed to `PhysicsCharacterController` is in **seconds** and clamped (`<= 0.05`).
4. Every `PhysicsAggregate`, `PhysicsBody`, standalone `PhysicsShape`, and `PhysicsCharacterController` is disposed cleanly when entities despawn or the scene disposes.
5. Respawn / restart zeroes linear & angular velocity and resets position safely without leaving stale `disablePreStep = false`.
