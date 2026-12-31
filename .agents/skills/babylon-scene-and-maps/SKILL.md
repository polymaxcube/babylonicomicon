---
name: babylon-scene-and-maps
description: >-
  Data-driven JSON map architecture, Havok static colliders, wall thickness and
  inner-face decal placement, sliding gates, unified [E] interactables, and local
  Vite dev map studio save workflows for Babylon.js 3D games.
---

# Babylon.js Data-Driven Scenes, Maps & Interactables

## 1. JSON-First Level Architecture
- Never hardcode room geometry, gates, loot spawns, or monster positions directly inside a monolithic scene class.
- Start simple with an **ASCII tile grid JSON** (`src/data/maps/*.json`, e.g. `1 tile = 2.0–2.5 m`) during greyboxing, then expand to a structured room/object JSON bundle (`rooms/*.json`, `connections.json`, `assets.json`, `npcs.json`) when levels grow complex.
- Keep **single-player and multiplayer reading from the exact same authored map JSON** (bake a lightweight server JSON if you add multiplayer later).

## 2. Wall Thickness & Inner-Face Decal Placement
- Real 3D room walls have physical thickness (`0.30–0.35 m` on solid walls; `0.15–0.16 m` inward inset on doorway split walls).
- Always clamp wall posters, decals, keypads, and panels to the **visible inner room face** (offset inward by `halfWallThickness + 0.015 m`) rather than the raw wall centerline — otherwise decals get buried inside geometry or z-fight.
- For transparent decals in dark fog scenes using `StandardMaterial`, set `diffuseTexture` + `useAlphaFromDiffuseTexture = true` + modest `emissiveColor`, and avoid duplicating the texture into `emissiveTexture` (prevents washed-out glow).

## 3. Room Resizing & Sliding Gate Alignment
- When resizing rooms in a connected layout, shift downstream rooms by **physical world axis (Z/X)** rather than array index order so reordered rooms never push shared gates inside neighbors.
- Lock sliding gates to their wall plane so they can slide along the wall axis cleanly without drifting off-axis, and keep doorway wall cutouts + Havok static collision boxes synced to the gate's exact coordinates.

## 4. Unified `[E]` Interaction Pattern
- Represent every interactive object (gates, cabinets, keycards, switches, loot) through a single `InteractableTarget` contract (`position`, `radius`, `getPrompt()`, `interact()`).
- Each frame, highlight only the closest valid target in range and show one clean contextual HUD prompt.

## 5. Optional Human-in-the-Loop Vite Dev Studio Pattern
- When visual level editing speeds up iteration, add a dev-only Vite middleware (`apply: "serve"`) accepting `POST /__studio/map` to write clean JSON back to `src/data/maps/`.
- Never ship internal dev studio pages in the public production `dist/` build.

## 6. Verification Gate
- Verify every solid wall and closed gate has a Havok static `PhysicsAggregate` (`mass: 0`), open gates clear collision cleanly, and `maxLightsOnMesh <= 4`.
- Run `npm run build`.
