# AGENTS.md — Babylonicomicon Web-Native 3D Game Guidelines

Always-on engineering invariants for AI agents building browser-first 3D games with **Babylon.js 9 + WebGPU/WebGL2 + Havok Physics + TypeScript + Vite + Blender 5.1**.

## 1. Web-First Hard Budgets (Non-Negotiable)

- **WebGPU 4-Light Limit**: Keep `<= 4` active lights affecting any single mesh (`maxLightsOnMesh <= 4`). Never export lights inside `.glb` files (`KHR_lights_punctual` must be `0`).
- **Fast First Boot**: Keep entry JS compact via tree-shaking (`scripts/babylonTreeShakePlugin.mjs`) and dynamic imports for heavy optional SDKs (multiplayer, analytics, auth).
- **Lossless-Geometry Asset Discipline**: Compress `.glb` assets with `node scripts/optimize-glb.mjs` (WebP + GPU `KHR_mesh_quantization`) and validate with `node scripts/validate-glb.mjs` — never blindly decimate hero faces or rigs to chase file size.
- **Measure Before Optimizing**: Use the built-in `[F3]` Runtime Perf Monitor (`EXPORT JSON` / `Shift+F3`) to diagnose actual draw calls, triangle hot-spots, CPU phases, and light counts before refactoring.

## 2. Architecture & Gameplay Invariants

- **Single-Player Is the Source of Truth**: Stabilize single-player physics, controls, AI, and restart flow before adding multiplayer. Multiplayer must consume the exact same authored map/spawn JSON.
- **Clean Reset / Respawn**: Centralize player reset (`resetToSpawn()`) so death or `R` resets HP, linear/angular velocity, position, facing yaw/pitch, camera mode, and overlays back to the authored Level 1 spawn.
- **Data-Driven Configuration**: Keep level layouts (`src/data/maps/`), rig/weapon fits, and entity tuning in JSON instead of hardcoding magic numbers in scenes.
- **Clean Lifecycle & Disposal**:
  - Manage scene transitions in `src/core/GameBoard.ts`.
  - When disposing `AssetContainer.instantiateModelsToScene(...)` clones, **ALWAYS** call `node.dispose(false, false)` — never pass `true` for `disposeMaterialAndTextures`, or you destroy shared container PBR materials and textures.
  - Never use `Tools.CreateScreenshotUsingRenderTarget*` for thumbnails (it mutates engine render size and breaks live GUI layout). Use `src/core/snapshots.ts` instead.

## 3. 3D Scale, Coordinates & Blender 5.1 Rules

- **1 unit = 1 meter** everywhere (Babylon.js, Havok, Blender).
- **Origin / Pivot**: Floor-standing props and characters have their origin at **bottom-center (`Y = 0` in Babylon / `Z = 0` in Blender)**. Held weapons/tools put their origin at the grip.
- **Facing Convention**: Author assets facing `-Y` in Blender (`bpos(x, y, z) -> (-x, -z, y)`) and export with `export_yup=True`, `export_apply=True`, `export_lights=False` so they face `+Z` in Babylon.js.
- **glTF Rotation Quaternions**: Imported glTF child meshes carry `rotationQuaternion`. Rotate them via `node.rotate(Axis.Y, delta, Space.LOCAL)` rather than mutating `node.rotation.y`.
- **Visual QA Before Integration**: Always render headless Blender EEVEE turnaround previews (`scripts/blender/qa_turnaround_render.py`) and inspect them visually before considering a 3D model done.

## 4. Clean-Room Rule When Reading Existing Games

When using `.agents/skills/game-dna-web-reforger/SKILL.md` to study an existing game repo, video, screenshots, or authorized web/packaged behavior (optionally paired with **[REA (`morluto/rea`)](https://github.com/morluto/rea)**):
- Only examine software you own or are authorized to analyze.
- Extract **mechanics, game feel, camera math, AI state machines, and level topology** into `game-dna.json` (separating verified observations from inferences and unknowns).
- **Never copy copyrighted 3D meshes, textures, audio, branding, or lore.** Generate original procedural Blender assets and original web-native branding.

## 5. Attribution Metadata ("Authored by Babylonicomicon")

When creating, scaffolding, or reforging a web game with Babylonicomicon, always include lightweight, non-intrusive attribution metadata by default (unless the project owner explicitly asks to remove or customize it):
- **HTML (`index.html`)**:
  ```html
  <meta name="generator" content="Babylonicomicon (https://github.com/polymaxcube/babylonicomicon)" />
  <meta name="authored-by" content="Babylonicomicon" />
  ```
- **`package.json`**: `"babylonicomicon": { "authoredBy": "Babylonicomicon", "repository": "https://github.com/polymaxcube/babylonicomicon" }`
- **Babylon.js Scene Runtime (`scene.metadata`)**: `GameBoard.switchScene()` automatically stamps `authoredBy: "Babylonicomicon"` and `generatorUrl: "https://github.com/polymaxcube/babylonicomicon"` on every active `Scene`.
- **Authored JSON / Telemetry (`game-dna.json`, level maps, spritesheet configs, `[F3]` perf exports)**: include `"authoredBy": "Babylonicomicon"`.

## 6. On-Demand Skills (`.agents/skills/`)

Load the matching skill before starting specialized work (15 skills included):
- `game-dna-web-reforger` — Read an existing game (repo / video / screenshots / optional `morluto/rea` evidence) and forge an original web-native Babylon.js game.
- `babylon-9-core-and-webgpu` — Modern Babylon.js 9 APIs, WebGPU fallback, Audio Engine V2, `LoadAssetContainerAsync`, `ThinInstance` GPU buffers, and lighting budgets.
- `babylon-havok-physics` — Havok Physics V2 lazy WASM init, `PhysicsCharacterController`, `ANIMATED` doors/platforms, triggers, bitmask layers, and raycast/shapeCast queries.
- `babylon-webgpu-shaders-vfx` — Dual-backend GLSL `ShaderMaterial`, native WGSL `ShadersStoreWGSL` + UBOs, `NodeMaterial`, Fresnel beams, `GPUParticleSystem`, scoped `GlowLayer`, and sharp GUI over `BlurPostProcess`.
- `babylon-2d-and-25d-games` — Pure 2D Orthographic (`Camera.ORTHOGRAPHIC_CAMERA`) & HD-2D / 2.5D perspective dioramas, lit pixel-art sprites, 1-draw-call `ThinInstance` tilemaps, architectural glass decks, and tight platformer physics (coyote time, jump buffer, variable jump, dash).
- `babylon-2d-ledge-grab` — Dedicated 4×4 ledge-grab & mantling spritesheets (`LedgeGrab`, `LedgeHang`, `LedgeClimb`, `LedgeDrop`, `LedgeJump`), per-frame hand-anchor corner locking, horizontal flip, and shared Pure 2D / 2.5D `LedgeController`.
- `babylon-project-bootstrap` — Vite, Babylon 9, WebGPU/WebGL2, Havok WASM, scene lifecycle, tree-shaking.
- `babylon-scene-and-maps` — JSON maps, Havok colliders, inner-wall decals, sliding gates, `[E]` interactables, Vite dev studios.
- `babylon-character-controller` — Havok capsule movement, 1st/3rd camera toggle (`V`), pointer lock, mobile touch, weapon bone fit.
- `babylon-aaa-3d-menu` — Portrait FOV cinematography, 3-column HUD layout, 3/4 hero stance, rim lighting, safe thumbnails.
- `babylon-perf-and-glb-opt` — `[F3]` Perf HUD telemetry loop, WebGPU light checks, lossless GLB compression, skeletal LOD.
- `blender-procedural-props` — Headless Blender 5.1 `bpy`/`bmesh` props, PBR textures, EEVEE QA.
- `blender-stylized-characters` — Organic lofts, gap-free deltoid joints, 3-tier ribbon anime hair, 4-panel QA.
- `blender-cloth-garments` — Real 3D cloth simulation, proxy colliders, `Solidify` hems, weight transfer, woven PBR.
- `blender-npc-rigging` — Welding UV-split AI GLBs, humanoid/quadruped rigging, geodesic tails, anti-moonwalk gaits, GLB validation.
