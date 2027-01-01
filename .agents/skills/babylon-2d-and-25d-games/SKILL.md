---
name: babylon-2d-and-25d-games
description: >-
  Babylon.js 9 architecture for pure 2D and HD-2D / 2.5D web games: orthographic
  aspect-locked cameras, 2.5D perspective parallax depth layers, crisp pixel-art
  SpriteManager/SpritePackedManager and lit billboard quads, 1-draw-call ThinInstance
  tilemaps, tight platformer physics (coyote time, jump buffering, variable jump,
  Z-locked Havok), and WebGPU <=4 light diorama lighting.
---

# Babylon.js 9 Pure 2D & HD-2D / 2.5D Web Game Skill

Use this skill whenever building a **2D** (side-scroller, top-down, roguelike, bullet hell) or **2.5D / HD-2D** (*Octopath Traveler*, *Dead Cells*, *Cult of the Lamb*, *Little Nightmares* style) browser game in Babylon.js 9 + WebGPU/WebGL2.

---

## 1. Choosing 2D Orthographic vs. 2.5D / HD-2D Perspective

| Style | Camera Setup | Best For |
|---|---|---|
| **Pure 2D** | `Camera.ORTHOGRAPHIC_CAMERA` with aspect-locked `orthoLeft/Right/Top/Bottom` updated on every canvas resize | Pixel-crisp platformers, top-down shooters, tactical grids, card/puzzle games |
| **2.5D / HD-2D** | Perspective `FreeCamera` (`fov = 0.50–0.58 rad`, pulled back `Z = -13..-18 m`, subtle pitch down `6°–14°`) | 2D pixel sprites OR 3D characters moving on `X/Y` (`Z = 0`) inside a real 3D lit diorama with foreground/background parallax, shadows, fog, and WebGPU particles |

### Aspect-Locked 2D Orthographic Resize Rule (Mandatory)
Never hardcode fixed `orthoLeft/Right` numbers without updating on resize — otherwise wide/mobile screens stretch sprites:

```ts
export function syncOrthoCamera(camera: Camera, engine: AbstractEngine, halfHeightUnits = 6): void {
  const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.orthoTop = halfHeightUnits;
  camera.orthoBottom = -halfHeightUnits;
  camera.orthoLeft = -halfHeightUnits * aspect;
  camera.orthoRight = halfHeightUnits * aspect;
}
```

---

## 2. Crisp Pixel Art & Lit HD-2D Sprites (WebGPU-Safe)

1. **Zero Blurring on Pixel Art**:
   - Always pass `Texture.NEAREST_SAMPLINGMODE` (and `generateMipMaps = false`) for pixel-art sprite sheets and `DynamicTexture` pixel canvases so pixels stay razor sharp at any DPI.
2. **Batching 2D Sprites (`SpriteManager` / `SpritePackedManager`)**:
   - Use `new SpriteManager(name, url, capacity, { width, height }, scene, 0.01, Texture.NEAREST_SAMPLINGMODE)` to draw hundreds/thousands of animated sprites in **1 GPU draw call**.
3. **Real-Time Lit HD-2D Sprites (When Sprites Must Receive 3D Lights & Fog)**:
   - Babylon's built-in `SpriteManager` is unlit by scene lights. For *Octopath*-style 2D pixel characters that react to 3D torches, moonlight, and fog, render the sprite onto a vertical quad (`MeshBuilder.CreatePlane`) with a `StandardMaterial` or `PBRMaterial`:
     - `diffuseTexture` / `albedoTexture` with `hasAlpha = true`, `useAlphaFromDiffuseTexture = true`, `Texture.NEAREST_SAMPLINGMODE`
     - `transparencyMode = Material.MATERIAL_ALPHATEST` (`alphaCutOff = 0.4`) so depth-write stays enabled and shadow maps + fog sort cleanly!
     - Flip facing cleanly via `mesh.scaling.x = facingDir` (`+1` or `-1`) with `backFaceCulling = false`.

---

## 3. 1-Draw-Call Tilemaps & Multi-Layer 2.5D Parallax

- **Never spawn 500 individual `CreateBox` or `CreatePlane` meshes** for ground/wall tiles — batch identical tiles into **1 `ThinInstance` buffer** (`thinInstanceSetBuffer("matrix", ...)`), or merge static diorama chunks per material (`Mesh.MergeMeshes`) and freeze static matrices (`mesh.freezeWorldMatrix()`).
- **3-Depth-Layer 2.5D Diorama Composition**:
  1. **Background (`Z = +3.5 to +10 m`)**: Towering gothic arches, distant glowing windows, mountains, silhouettes, and ambient dust/ember particles.
  2. **Playable Midground (`Z = 0`)**: Beveled 3D platforms, hazards, moving platforms, collectibles, enemies, and the player strictly constrained to `Z = 0`.
  3. **Foreground Framing (`Z = -2.2 to -3.2 m`)**: Dark silhouetted pillars, hanging chains, or foliage passing softly in front of the camera for natural parallax depth (set `isPickable = false` and never block visibility of the player's core lane).

---

## 4. Tight 2D / 2.5D Platformer Feel (Mandatory Game-Feel Rules)

Raw rigid-body physics feels floaty and frustrating in 2D/2.5D platformers. Whether you use a custom swept AABB solver on `X/Y` or Z-locked Havok (`velocity.z = 0`, position `z = 0`), always implement these 5 feel mechanics:
1. **Coyote Time (`0.10–0.13 s`)**: Allow jumping briefly after walking off a ledge.
2. **Jump Buffering (`0.10–0.13 s`)**: Pressing `Space` right before landing triggers a jump immediately on touchdown.
3. **Variable Jump Height + Heavier Fall Gravity**: Cut upward velocity (`vy *= 0.48`) if the jump key is released early, and apply `1.45x–1.7x` gravity while falling so arcs feel snappy instead of moon-floaty.
4. **Dash With Brief Invulnerability / Afterimage Trail**: Crisp horizontal burst (`0.14 s`) with cooldown (`0.55 s`) and fading ghost sprites.
5. **Look-Ahead Damped Camera + Micro Screen Shake**: Smoothly lead the camera `1.6–2.4 m` in the player's facing direction (`lerp` with frame-rate-independent `1 - Math.exp(-k * dt)`) and trigger subtle `0.06–0.14 m` impulse shake on landing, dashes, or pickups.

---

## 5. WebGPU Lighting & VFX Budget for 2.5D Dioramas

- Strictly enforce **`maxLightsOnMesh <= 4`** (e.g., 1 cool moonlight `HemisphericLight`, 1 directional key light casting static baked shadows, plus up to 2 pooled dynamic torch/lantern `PointLight`s following the player/nearest sconces).
- Represent distant background torches, glowing runes, lava, and portals with **emissive PBR materials + `GlowLayer` (fixed `mainTextureFixedSize: 512`, tightly scoped via `addIncludedOnlyMesh`)** and **additive `GPUParticleSystem` embers** instead of extra scene lights.

---

## 6. Verification Gate

1. Run `npm run build` (`tsc --noEmit && vite build`) with zero errors.
2. Resize the browser window (desktop 16:9 + narrow portrait) and confirm zero sprite stretching and clean visibility of the player lane.
3. Open `[F3]` RuntimePerfHud (`?mode=25d&perf=1`) and confirm **60 FPS**, **`maxLightsOnMesh <= 4`**, and low draw calls (`< 120` for a diorama level).
