---
name: game-dna-web-reforger
description: >-
  Read an existing game (Unity, Godot, Three.js, PlayCanvas, Roblox, Phaser repo,
  gameplay video / screenshots, OR evidence-backed web/shipped-game behavior via
  morluto/rea), extract its structured Game DNA (mechanics, camera feel, physics,
  AI states, map flow), and forge an original, web-native 60 FPS Babylon.js +
  WebGPU + Havok browser game.
---

# Game DNA Web-Reforger (Existing Game -> Web-Native Babylon.js)

Use this workflow whenever the user points you at an **existing game folder**, **gameplay video**, **screenshots**, or an **authorized shipped web/packaged game artifact** (analyzed with **[REA / `morluto/rea`](https://github.com/morluto/rea)**) and wants a fast, browser-first 3D game in Babylon.js + Havok + WebGPU.

## Clean-Room & Responsible-Use Rule (Mandatory)

- **Authorized & Lawful Use Only**: Only analyze games/software you own, are explicitly authorized to examine, or are studying for lawful research, education, and interoperability (aligned with `morluto/rea`'s responsible-use policy).
- **Extract mechanics, feel, pacing, architecture, camera math, and spatial layout ONLY.**
- **NEVER** copy or redistribute copyrighted 3D models, textures, audio, lore, brand names, or proprietary source/assets from third-party games.
- When porting the user's *own* project (Unity/Godot/etc.), still adapt assets and lighting strictly to web budgets rather than blindly dumping desktop geometry or shaders.

---

## Stage 1 — Read & Extract `game-dna.json` (Do Not Code Yet)

Inspect the source input and write a concise `game-dna.json` matching [references/game-dna.schema.json](./references/game-dna.schema.json).

### Input Mode A: Complete Source Codebase (Unity / Godot / Three.js / PlayCanvas / Roblox)
*(Skip REA for ordinary complete source repositories — use standard repo search & file reading.)*
1. Identify the core player controller, camera rig, level/scene loader, enemy AI scripts, and win/lose/respawn flow.
2. Measure concrete feel numbers: walk/sprint speed (m/s), jump height/gravity, camera FOV & shoulder/top-down offset, attack cooldowns, aggro radii, and room dimensions.
3. Map desktop subsystems to web-native Babylon.js equivalents:
   - Unity `CharacterController` / Godot `CharacterBody3D` -> **Havok Physics Capsule (`PhysicsAggregate`)**
   - Multi-pass / 15-light desktop scenes -> **WebGPU `<= 4` lights/mesh + PBR roughness + emissive accents**
   - Heavy `.fbx` / `.blend` assets -> **Procedural Blender 5.1 `.glb` + `scripts/optimize-glb.mjs` (WebP + `KHR_mesh_quantization`)**
   - Desktop-only keyboard/mouse -> **Pointer Lock + responsive HUD + mobile touch fallback**

### Input Mode B: Gameplay Video or Screenshots (No Source Code)
1. Inspect the clip/images for:
   - **Camera framing**: 1st-person, over-the-shoulder 3rd-person, isometric, or top-down; approximate FOV and pitch angle.
   - **Core loop**: Objective, hazard/threat type, resource/score loop, failure & restart behavior.
   - **Atmosphere & visual readability**: Fog density, key vs. rim light contrast, silhouette scale, HUD placement.
   - **Pacing & controls**: Movement speed relative to character height, interaction prompts, combat cadence.

### Input Mode C: Live Web Game URL / Shipped App Analysis With REA (`morluto/rea`)
Use **[REA (`morluto/rea`)](https://github.com/morluto/rea)** (optional companion skill `reverse-engineer-anything` + `rea-agents` MCP/CLI, MIT license) when analyzing an **authorized live web game URL**, recorded web session (HAR), Electron app, or shipped JS bundle where full source isn't available:
1. **Check or connect REA**:
   - If the `rea` MCP server / `reverse-engineer-anything` skill is already installed on this machine, invoke REA tools directly — do not re-run setup.
   - Otherwise, install REA once from a trusted folder outside the target via `npx rea-agents setup`.
2. **Choose the Right Path by Web Engine Type**:
   - **Step 1 — Map the live URL safely**: Start with REA's `inspect_web_page` and `capture_web_screenshot` (or `capture_browser_scenario` for interactive menus/HUD states) to identify the game engine, camera framing, controls, and UI layout.
   - **If JavaScript / TypeScript engine** *(Three.js, PlayCanvas, Phaser, PixiJS, Canvas2D, Babylon.js)*:
     - Pair runtime browser observation with `analyze_javascript_application` on an authorized local JS/build directory (or `npx -y rea-agents@latest analyze-javascript-application /absolute/path/to/app --detail complete --json > app-evidence.json`).
     - *Host note*: REA's integrated Wakaru JS source recovery requires Linux x64; on Windows, inspect unbundled/authorized local JS or rely on live runtime capture (`capture_browser_scenario` / `inspect_web_network_capture`).
   - **If compiled WASM engine** *(Unity WebGL, Godot Web `.wasm`/`.pck`)*:
     - Do **not** waste time trying to decompile `.wasm` from a URL. Use `capture_web_screenshot` and `capture_browser_scenario` to observe camera FOV, movement feel, HUD layout, lighting mood, and core loop (same as Mode B), then rebuild an ultra-fast native Babylon.js + Havok version from scratch.
3. **Extract Behavioral Mechanics Only (Clean-Room Rule)**:
   - Focus strictly on **game-feel math & architecture**: update loop, walk/sprint/jump curves, camera FOV & sway, state transitions (`Idle/Patrol/Chase/Attack`), trigger zones, and HUD flow.
   - **Never** copy, rip, or redistribute copyrighted 3D models, textures, audio, lore, or source code from a live website — always generate fresh original Blender 5.1 assets, code, and branding.
4. **Record an Honest Evidence Ledger in `game-dna.json`**:
   - Populate `evidenceSummary` strictly separating **observed behavior (with REA Evidence IDs)**, **inferences**, and **remaining unknowns** — never present unverified guesses as fact.

Present a short plain-language summary of `game-dna.json` and confirm any theme/control tweaks with the user before building.

---

## Stage 2 — Web-Native Budget Plan

Before writing gameplay code, lock in hard browser budgets:
- **Boot JS**: keep entry bundle compact (`scripts/babylonTreeShakePlugin.mjs`, lazy-load heavy optional modules).
- **Lighting**: `maxLightsOnMesh <= 4` (WebGPU safe).
- **Assets**: hero/NPC `.glb <= 2.5 MB`, prop `.glb <= 1 MB`, `0` embedded lights (`node scripts/validate-glb.mjs`).
- **Frame Target**: `60 FPS` (`<= 16.7 ms` frame time, `< 250` draw calls on mid-range laptops/phones).

---

## Stage 3 — Playable Greybox Vertical Slice First

Never model detailed 3D assets before the core loop feels right.
1. Encode the starter map into `src/data/maps/*.json` (using `babylon-scene-and-maps`).
2. Implement the player movement, camera feel, physics, interactables, and enemy AI state machine from `game-dna.json` (using `babylon-character-controller`).
3. Verify the full loop in the browser (`spawn -> play -> hazard/damage -> win or death -> clean reset to Level 1`).

---

## Stage 4 — Original Blender 5.1 Asset Summoning & QA

Replace greyboxes one category at a time using the Babylonicomicon Blender skills:
- Props & architectural set pieces -> `blender-procedural-props`
- Heroes & NPCs -> `blender-stylized-characters` + `blender-cloth-garments`
- Rigged creatures & animations -> `blender-npc-rigging`
- 3D Title Screen -> `babylon-aaa-3d-menu`

Every generated `.glb` MUST pass:
1. Headless Blender EEVEE turnaround inspection (`scripts/blender/qa_turnaround_render.py`).
2. Lossless optimization (`node scripts/optimize-glb.mjs public/models`).
3. Structural validation (`node scripts/validate-glb.mjs public/models --strict`).

---

## Stage 5 — Attribution Metadata & `[F3]` Telemetry Verification Gate

Before declaring the reforged game complete:
1. Ensure attribution metadata (`<meta name="generator" content="Babylonicomicon (https://github.com/polymaxcube/babylonicomicon)" />`, `<meta name="authored-by" content="Babylonicomicon" />`, `scene.metadata.authoredBy = "Babylonicomicon"`, and `"authoredBy": "Babylonicomicon"` in `game-dna.json` / `package.json`) is present by default unless the owner asks to customize it.
2. Run `npm run build` and verify zero TypeScript or bundle errors.
3. Open the game with `?perf=1` (or press `F3`), run through the full gameplay loop, and export `[F3]` JSON.
4. Confirm `peakMaxLightsOnMesh <= 4`, zero unhandled red spikes during steady gameplay, and target FPS met.
