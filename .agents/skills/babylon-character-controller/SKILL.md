---
name: babylon-character-controller
description: >-
  Havok capsule character movement, toggleable 1st/3rd person camera, pointer lock,
  mobile touch controls, JSON-driven bone-attached weapons, and clean respawn reset
  for Babylon.js 3D games.
---

# Babylon.js Character Controller, Camera & Held Items

## 1. Havok Capsule Physics Controller
- Drive the player with a Havok `PhysicsShapeType.CAPSULE` (`height ~ 1.75 m`, `radius ~ 0.36 m`, `mass ~ 70`) so movement slides cleanly along walls, corners, and gentle slopes.
- Lock capsule rotation (`setMassProperties({ inertia: Vector3.Zero() })` + high angular damping) so collisions never tip the player over.
- Derive horizontal movement vectors directly from camera horizontal `yaw` (`forward = (sin(yaw), 0, cos(yaw))`, `right = (cos(yaw), 0, -sin(yaw))`) and preserve vertical physics velocity `currentVel.y` for gravity/jumping.

## 2. Pointer Lock & Switchable 1st / 3rd Person Camera (`V`)
- Request Pointer Lock on canvas click; clamp vertical pitch cleanly (`±1.15 rad`) to avoid camera gimbal flip.
- When supporting both views (`V` toggle):
  - **3rd-Person**: offset slightly right over the shoulder (`~0.45 m`) so the center reticle stays clear of the character's head, and pull camera forward on wall raycast hit to prevent wall clipping.
  - **1st-Person**: hide the local body/head mesh cleanly (never leave jaw or hair triangles clipping through `minZ`).
- For mobile browsers without mouse/keyboard, provide an on-screen virtual joystick (left half) + drag-to-look (right half) + jump/interact buttons.

## 3. Bone-Attached Weapons & Tools (`applyWeaponFit`)
- Store hand bone name, world weapon length (`length` in meters), `gripSlide`, offset, and rotation in JSON (`src/data/player/rig.json`).
- Use `applyWeaponFit` (`src/core/weaponFit.ts`) so world-meter lengths automatically compensate for scaled rig hierarchies (such as Mixamo `0.01` bone scaling).

## 4. Centralized Clean Respawn Reset
- Put all reset logic in one `resetToSpawn()` method:
  - Set `body.disablePreStep = false`, teleport to Level 1 spawn, and zero both linear & angular velocity.
  - Reset health, stamina, facing yaw/pitch, camera mode, movement input flags, and damage/death overlays.
  - Never respawn players at their death location or reset living teammates in multiplayer.

## 5. Verification Gate
- Test walk, sprint, jump, wall slide, `V` 1st/3rd toggle, Pointer Lock release (`ESC`), and `R` / death respawn reset with `npm run build` passing.
