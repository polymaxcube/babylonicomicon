<div align="center">
  <img src="./assets/babylonicomicon-cover.png" alt="Babylonicomicon — Open-Source AI Grimoire for Web-Native 3D Games" width="320" />

  <h1>Babylonicomicon</h1>

  <p><strong>The open-source AI Grimoire for building Web-Native 3D Games</strong><br/>
  with <strong>Babylon.js 9 + WebGPU/WebGL2 + Havok Physics + Blender 5.1</strong></p>

  <p>
    <a href="https://polymaxcube.github.io/babylonicomicon/demo/?mode=25d"><img src="https://img.shields.io/badge/▶_Try_Live-2.5D_HD--2D_Demo-e04d3e?style=flat" alt="Live 2.5D Demo" /></a>
    <a href="https://polymaxcube.github.io/babylonicomicon/"><img src="https://img.shields.io/badge/Docs-GitHub_Pages-8af0c4?style=flat" alt="Documentation Site" /></a>
    <a href="./llms.txt"><img src="https://img.shields.io/badge/AI_Index-llms.txt-b8332a?style=flat" alt="llms.txt" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-72f1b8.svg" alt="License: MIT" /></a>
    <a href="https://www.babylonjs.com/"><img src="https://img.shields.io/badge/Babylon.js-9.x-e0684b.svg" alt="Babylon.js 9" /></a>
    <a href="https://www.w3.org/TR/webgpu/"><img src="https://img.shields.io/badge/WebGPU-Ready-4ea1f3.svg" alt="WebGPU Ready" /></a>
    <a href="https://www.blender.org/"><img src="https://img.shields.io/badge/Blender-5.1%20Headless%20QA-f5792a.svg" alt="Blender 5.1" /></a>
    <a href="https://github.com/polymaxcube/babylonicomicon/stargazers"><img src="https://img.shields.io/github/stars/polymaxcube/babylonicomicon?style=flat&color=f5c542" alt="GitHub Stars" /></a>
    <a href="https://github.com/polymaxcube/babylonicomicon/network/members"><img src="https://img.shields.io/github/forks/polymaxcube/babylonicomicon?style=flat&color=8af0c4" alt="GitHub Forks" /></a>
  </p>
</div>

> Clone one repo, open your AI coding agent (**Antigravity, Claude Code, Codex, or Cursor**), and either **build a 3D browser game from scratch** OR **point AI at an existing game (repo, video, or screenshots)** to extract its *Game DNA* and summon an original, instant-loading 60 FPS web game.

---

## Why Babylonicomicon? (6 Selling Points)

Most "AI game starter prompts" create ugly grey cubes, blow up WebGPU with 12+ lights, ship 300 MB unoptimized `.glb` files, or let AI blindly guess performance fixes. **Babylonicomicon** distills real production Babylon.js + Blender engineering into modular skills, scripts, and hard browser guardrails:

1. **Game DNA Reader → Web-Native Reforger (`game-dna-web-reforger`) + Optional [REA (`morluto/rea`)](https://github.com/morluto/rea) Integration**  
   Feed AI an existing game folder (Unity, Godot, Three.js, PlayCanvas, Roblox), a gameplay `.mp4` clip, screenshots, or **evidence-backed web/app behavior via [REA (`morluto/rea`)](https://github.com/morluto/rea)**. AI extracts a clean `game-dna.json` blueprint (camera, speeds, physics, AI states, room topology) and builds an **original, clean-room, browser-first Babylon.js game** — never a bloated desktop export or stolen assets.
2. **Built-in `[F3]` AI Telemetry HUD (`RuntimePerfHud.ts`)**  
   Stop asking AI to *"make it faster"* blindly. Press **`F3`** in-game (0% overhead when closed!) to inspect real-time FPS, 3× HiDPI spike sparkline, CPU subsystem breakdown, real per-mesh light count (`maxLightsOnMesh / 4`), and click **`EXPORT JSON`** (or `Shift+F3` during Pointer Lock) to hand hard telemetry straight to your AI agent.
3. **Lossless-Geometry GLB Compression (`scripts/optimize-glb.mjs`)**  
   Shrinks `.glb` assets by **60%–98%** with **zero triangles lost** using GPU-native `KHR_mesh_quantization` (I8 normals, U16 UVs, U8 weights, U16 indices), `EXT_texture_webp` (via `ffmpeg`), dead UV slot stripping, and removal of expensive `clearcoat`/`transmission` passes.
4. **Real Blender 5.1 Modeling, Cloth & Rigging + Headless Visual QA**  
   Includes production skills for organic stylized characters, 3-tier ribbon anime hair, real simulated 3D cloth garments (banning shrink-wrapped body-paint), and geodesic quadruped rigging — paired with `scripts/blender/qa_turnaround_render.py` so AI visually inspects 4-angle EEVEE renders before exporting.
5. **Web-First Hard Budgets & Tree-Shaking Built In**  
   Ships `scripts/babylonTreeShakePlugin.mjs` (rewriting `@babylonjs/core` barrel imports to leaf modules at Vite build time), strict `<= 4` lights/mesh validation (`scripts/validate-glb.mjs`), and safe `AssetContainer` disposal rules.
6. **Universal Multi-Agent Design (MIT Licensed)**  
   Uses lean `AGENTS.md` always-on rules + progressive-disclosure `.agents/skills/*/SKILL.md` manuals compatible with **Antigravity, Codex, Claude Code, and Cursor** with zero vendor lock-in.

---

## 60-Second Quickstart

**Option A — Clone the full runnable Babylon.js 9 + Havok starter + all 13 skills:**
```bash
git clone https://github.com/polymaxcube/babylonicomicon.git my-web-game
cd my-web-game
npm install
npm run dev
```

**Option B — Add Babylonicomicon's 15 skills to any existing project via [`skills.sh`](https://skills.sh):**
```bash
npx skills add polymaxcube/babylonicomicon
```

**Option C — Upload All-in-One `.zip` Skill for AiPASS / Claude / ChatGPT Custom Skills:**  
Download [`aipass-skill/babylonicomicon-aipass-skill.zip`](./aipass-skill/README.md) ([1-click download](https://github.com/polymaxcube/babylonicomicon/releases/download/v0.2.0/babylonicomicon-aipass-skill.zip)) and upload it directly without unzipping.

Open `http://localhost:5173` in Chrome/Edge (or try the live hosted demo at **[`polymaxcube.github.io/babylonicomicon/demo/?mode=25d`](https://polymaxcube.github.io/babylonicomicon/demo/?mode=25d)**):
- Use the top-left switcher to jump between **`3D Havok Chamber`** and **`2.5D HD-2D Crypt`** (press **`O`** in 2.5D to toggle live between **2.5D Perspective** and **Pure 2D Orthographic**!).
- Press **`F3`** (or open `?perf=1`) to launch the **Runtime Performance Monitor** and test **`EXPORT JSON`**.

---

## How to Use It (Plain English)

Open the cloned folder inside your AI coding agent (**Antigravity, Cursor, Claude Code, or Codex**). The AI reads `AGENTS.md` and loads `.agents/skills/` automatically whenever you ask for something.

### Mode 1 — Build a New 3D Web Game Step by Step
Talk to the AI one small step at a time (see [prompts/01-build-from-scratch.md](./prompts/01-build-from-scratch.md) for English & Thai copy-paste prompts):
1. **Map & Loop**: *"Expand `starterLevel.json` into a 3-room horror lab with 2 locked gates, a hiding cabinet, and a patrolling monster."*
2. **Blender 3D Models**: *"Generate a stylized scout hero and an industrial sliding gate in Blender 5.1, inspect the 4-panel EEVEE QA renders, optimize and validate the GLBs, and put them in the scene."*
3. **3D Menu**: *"Create a 3D main menu using `babylon-aaa-3d-menu` showing the hero in front of the locked gate."*
4. **Optimize With Real Data**: Play in Chrome → press **`F3`** → click **`EXPORT JSON`** → paste into AI: *"Optimize my scene using this F3 report."*

### Mode 2 — Read an Existing Game & Forge a Web-Native Version
Point AI at an existing game folder OR drop a short clip/screenshots into `reference/` (see [prompts/02-reforge-existing-game.md](./prompts/02-reforge-existing-game.md)):
- **From a Unity / Godot / Three.js folder:**
  > *"Use `game-dna-web-reforger` to read `C:\Games\MyOldProject`. Extract its Game DNA into `game-dna.json`, confirm the checklist with me, then build a 60 FPS web-native Babylon.js version with a fresh original theme."*
- **From a gameplay video or screenshots (no source code):**
  > *"Watch `reference/clip.mp4`. Extract its camera feel, gameplay loop, lighting mood, and HUD into `game-dna.json`, then build an original web-native Babylon.js greybox first before generating original Blender 5.1 models."*
- **Deep Web / Shipped-Game Behavior Analysis (Companion: [REA / `morluto/rea`](https://github.com/morluto/rea)):**  
  Want your agent to inspect how an authorized shipped web game, JS bundle, or recorded session actually works under the hood (exact speed curves, state machines, camera math, trigger logic) before reimagining it in Babylon.js? Pair `game-dna-web-reforger` with **[REA (`morluto/rea`)](https://github.com/morluto/rea)** *(MIT License)*:
  ```bash
  npx rea-agents setup
  ```
  Then ask your agent: *"Use `game-dna-web-reforger` with REA to extract observed mechanics into `game-dna.json`, propose a fresh original theme, and build a 60 FPS Babylon.js + Havok version."*  
  *(Only analyze software you own or are authorized to examine; always generate original models, audio, and branding.)*

---

## The Grimoire Skill Index (15 Skills in `.agents/skills/`)

| Skill | Purpose | Verification Gate |
|---|---|---|
| [`game-dna-web-reforger`](./.agents/skills/game-dna-web-reforger/SKILL.md) | Read an existing game (repo / video / screenshots / optional [`morluto/rea`](https://github.com/morluto/rea) evidence) → `game-dna.json` → original web-native Babylon.js game | Greybox feel check + `[F3]` report |
| [`babylon-2d-and-25d-games`](./.agents/skills/babylon-2d-and-25d-games/SKILL.md) | Pure 2D Orthographic & HD-2D / 2.5D perspective dioramas, 8-frame alternating sprites, 5-layer emerald glass decks, `ThinInstance` tilemaps, coyote time / jump buffer / dash | `npm run build` + resize + `[F3]` check |
| [`babylon-2d-ledge-grab`](./.agents/skills/babylon-2d-ledge-grab/SKILL.md) | Dedicated 4×4 ledge-grab & mantling spritesheets (`LedgeGrab`, `LedgeHang`, `LedgeClimb`, `LedgeDrop`, `LedgeJump`), per-frame hand-anchor corner locking, shared 2D / 2.5D `LedgeController` | All 5 ledge states + flip + 2D/2.5D Chrome QA |
| [`babylon-9-core-and-webgpu`](./.agents/skills/babylon-9-core-and-webgpu/SKILL.md) | Modern Babylon.js 9 APIs, WebGPU init/WebGL2 fallback, Audio Engine V2, `LoadAssetContainerAsync`, `ThinInstance` GPU buffers, and `<= 4` light budgets | `tsc --noEmit` + disposal & light checks |
| [`babylon-havok-physics`](./.agents/skills/babylon-havok-physics/SKILL.md) | Havok Physics V2 lazy WASM init, `PhysicsCharacterController` (slopes, stairs, moving platforms), `ANIMATED` doors, triggers, bitmasks, and raycast/shapeCast | `tsc --noEmit` + clean velocity/respawn check |
| [`babylon-webgpu-shaders-vfx`](./.agents/skills/babylon-webgpu-shaders-vfx/SKILL.md) | Dual-backend GLSL `ShaderMaterial`, native WGSL `ShadersStoreWGSL` + UBOs, `NodeMaterial`, Fresnel beams, `GPUParticleSystem`, scoped `GlowLayer`, sharp GUI over blur | WebGPU + WebGL2 dual-backend check |
| [`babylon-project-bootstrap`](./.agents/skills/babylon-project-bootstrap/SKILL.md) | Vite + Babylon 9 + WebGPU/WebGL2 + Havok WASM + `GameBoard` + tree-shaking | `npm run build` |
| [`babylon-scene-and-maps`](./.agents/skills/babylon-scene-and-maps/SKILL.md) | JSON maps, Havok colliders, inner-wall decals, sliding gates, `[E]` interactables, dev studio saves | Colliders + `<= 4` lights check |
| [`babylon-character-controller`](./.agents/skills/babylon-character-controller/SKILL.md) | Havok capsule movement, 1st/3rd camera toggle (`V`), pointer lock, mobile touch, bone-fitted weapons | Movement + `R` clean reset check |
| [`babylon-aaa-3d-menu`](./.agents/skills/babylon-aaa-3d-menu/SKILL.md) | 45–50mm portrait FOV, 3-column UI grid, 3/4 stance, cool key / warm rim lighting, safe thumbnails | 16:9 + mobile framing + `[F3]` |
| [`babylon-perf-and-glb-opt`](./.agents/skills/babylon-perf-and-glb-opt/SKILL.md) | `[F3]` `EXPORT JSON` AI loop, lossless WebP + `KHR_mesh_quantization` GLB optimizer, skeletal LOD | `validate-glb.mjs` + `[F3]` p95 |
| [`blender-procedural-props`](./.agents/skills/blender-procedural-props/SKILL.md) | Headless Blender 5.1 `bpy`/`bmesh` props, `+Z` orientation, PBR textures, `rotationQuaternion` rule | EEVEE 4-panel + `validate-glb.mjs` |
| [`blender-stylized-characters`](./.agents/skills/blender-stylized-characters/SKILL.md) | Organic lofts, gap-free deltoid joints, 6-point ribbon anime hair, fBm/grime PBR | 4-panel + pose stress-test EEVEE |
| [`blender-cloth-garments`](./.agents/skills/blender-cloth-garments/SKILL.md) | Real simulated 3D garments, single-walled proxy colliders, `Solidify` hems, weight transfer | 4-view + walk/seated EEVEE QA |
| [`blender-npc-rigging`](./.agents/skills/blender-npc-rigging/SKILL.md) | Welding UV-split AI GLBs, humanoid/quadruped rigging, geodesic tails, anti-moonwalk gaits | Pose EEVEE QA + `validate-glb.mjs` |

---

## Included CLI Tools & Core Utilities

```bash
# Lossless-geometry GLB compression (WebP + KHR_mesh_quantization + dead UV strip)
npm run glb:optimize -- public/models --max-tex 1024 --webp-q 84

# Validate GLBs against WebGPU 0-light & triangle/size budgets (zero browser needed)
npm run glb:validate -- public/models --strict

# Render 4-angle Blender 5.1 EEVEE visual QA turnaround PNGs
blender --background --python scripts/blender/qa_turnaround_render.py -- \
  --input public/models/hero.glb --output-dir qa-preview/hero
```

| File | What It Gives You Out of the Box |
|---|---|
| [`src/core/RuntimePerfHud.ts`](./src/core/RuntimePerfHud.ts) | Zero-overhead `[F3]` Perf Monitor (`EXPORT JSON`, `Shift+F3`, draggable, 75%–300% zoom, WebGPU light counter) |
| [`src/core/GameBoard.ts`](./src/core/GameBoard.ts) | Clean scene lifecycle switcher & render loop |
| [`src/core/weaponFit.ts`](./src/core/weaponFit.ts) | Scale-aware hand-bone weapon attachment helper |
| [`src/core/snapshots.ts`](./src/core/snapshots.ts) | Safe offscreen `RenderTargetTexture` thumbnail renderer (never breaks live GUI) |
| [`scripts/babylonTreeShakePlugin.mjs`](./scripts/babylonTreeShakePlugin.mjs) | Automatic `@babylonjs/core` barrel-to-leaf Vite tree-shaker |

---

## Repository Structure

```text
babylonicomicon/
├── AGENTS.md                        # Always-on web-native 3D engineering rules
├── llms.txt                         # Machine-readable AI index (llmstxt.org standard)
├── .agents/skills/                  # 15 modular AI skills (Antigravity / Codex / Claude / Cursor)
├── aipass-skill/                    # Dedicated folder for AiPASS single-skill .zip bundle + guide
├── docs/                            # GitHub Pages documentation site + OpenGraph preview
├── prompts/                         # Copy-paste prompt cookbooks (EN + TH)
├── scripts/
│   ├── babylonTreeShakePlugin.mjs   # Vite build-time Babylon barrel tree-shaker
│   ├── optimize-glb.mjs             # Lossless-geometry WebP + KHR_mesh_quantization optimizer
│   ├── validate-glb.mjs             # Headless WebGPU GLB guardrail validator
│   └── blender/
│       └── qa_turnaround_render.py  # Headless Blender 5.1 EEVEE 4-panel turnaround renderer
└── src/
    ├── main.ts                      # WebGPU -> WebGL2 bootstrap
    ├── core/                        # GameBoard, RuntimePerfHud [F3], weaponFit, snapshots
    ├── data/maps/starterLevel.json  # Editable ASCII JSON level
    └── models/                      # StarterScene, MapRuntime, StarterCharacter (Havok)
```

---

## FAQ — When Should You Use Babylonicomicon?

- **Why use Babylonicomicon instead of a generic Three.js or Unity WebGL template?**  
  Unity WebGL exports often ship 40–100+ MB loading bars and struggle on mobile browsers, while generic AI templates generate outdated v5–v8 Babylon APIs, unoptimized GLBs, and broken lighting. Babylonicomicon pairs modern **Babylon.js 9 + WebGPU + Havok Physics V2** with hard web budgets (`<= 4` lights/mesh, build-time tree-shaking, lossless GLB compression, and `[F3]` AI telemetry).
- **Which AI coding agents work with Babylonicomicon?**  
  Any agent supporting `AGENTS.md` or `.agents/skills/*/SKILL.md`, including **Google Antigravity, Claude Code, OpenAI Codex, and Cursor** — plus direct installation via `npx skills add polymaxcube/babylonicomicon`.
- **How does lossless GLB optimization shrink files 60%–98% without ruining models?**  
  `scripts/optimize-glb.mjs` never decimates polygons. Instead, it strips dead `TEXCOORD_*` slots and expensive `clearcoat`/`transmission` passes, converts textures to `EXT_texture_webp`, and packs normals/UVs/weights/indices with GPU-native `KHR_mesh_quantization` (zero WASM decode cost).
- **Does Babylonicomicon add any analytics or tracking to games I build?**  
  **No.** Zero tracking code ever enters `src/` or your built games. Repo statistics are archived strictly on GitHub's separate `stats` branch.

---

## Built With Babylonicomicon (Showcase)

### Featured Production Game — [CrowbarHunt (`crowbarhunt.online`)](https://crowbarhunt.online)

<p>
  <a href="https://crowbarhunt.online"><img src="https://img.shields.io/badge/▶_Play_Live_in_Browser-crowbarhunt.online-2ea043?style=for-the-badge" alt="Play CrowbarHunt Live" /></a>
  <a href="https://github.com/polymaxcube/babylonicomicon"><img src="https://img.shields.io/badge/Built%20with-Babylonicomicon-b8332a?style=for-the-badge" alt="Built with Babylonicomicon" /></a>
</p>

> The real-world multiplayer 3D WebGPU survival & PvP browser game whose production patterns, Blender 5.1 pipelines, and `[F3]` Perf Monitor became the **Babylonicomicon** grimoire. Zero download — click any image to play live, and press **`F3`** in-game to inspect the live AI telemetry HUD!

<table>
  <tr>
    <td align="center" width="50%">
      <strong>AAA 3D Menu (<code>babylon-aaa-3d-menu</code>)</strong><br/>
      <a href="https://crowbarhunt.online"><img src="./assets/showcase/crowbarhunt-menu.jpg" alt="CrowbarHunt 3D Menu" width="100%" /></a>
    </td>
    <td align="center" width="50%">
      <strong>Story Lab (<code>babylon-scene-and-maps</code> + <code>blender-*</code>)</strong><br/>
      <a href="https://crowbarhunt.online"><img src="./assets/showcase/crowbarhunt-lab.jpg" alt="CrowbarHunt 3D Lab" width="100%" /></a>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>60 FPS WebGPU PvP Arena (<code>babylon-perf-and-glb-opt</code>)</strong><br/>
      <a href="https://crowbarhunt.online"><img src="./assets/showcase/crowbarhunt-pvp.jpg" alt="CrowbarHunt PvP Arena" width="100%" /></a>
    </td>
    <td align="center" width="50%">
      <strong>Live <code>[F3]</code> Perf Monitor (<code>RuntimePerfHud.ts</code>)</strong><br/>
      <a href="https://crowbarhunt.online"><img src="./assets/showcase/crowbarhunt-f3-perf.jpg" alt="CrowbarHunt F3 Perf Monitor" height="250" /></a>
    </td>
  </tr>
</table>

- **Tech proven live:** Babylon.js 9 · WebGPU (**60 FPS · 4.3 ms CPU · 112 draw calls · `2/4` lights/mesh**) · Havok Physics · Blender 5.1 procedural characters & props · Colyseus multiplayer
- **Real optimization wins:** Assets shrunk **563 MB → 184 MB (-67%)** with zero triangles lost using `scripts/optimize-glb.mjs`; first-load boot JS shrunk **875 KB → 486 KB (89.9 KB Brotli)** via `scripts/babylonTreeShakePlugin.mjs`.

---

### Want Your Game Featured Here?

Built a browser 3D game using Babylonicomicon? Share your playable link + screenshot in **[GitHub Discussions](https://github.com/polymaxcube/babylonicomicon/discussions)**!

You can also add this badge to your game's `README.md`:

```markdown
[![Built with Babylonicomicon](https://img.shields.io/badge/Built%20with-Babylonicomicon-b8332a?style=flat-square)](https://github.com/polymaxcube/babylonicomicon)
```

---

## Contributing & License

Pull requests for new Skills ("Spells"), starter templates, and verification scripts are very welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md).

- Lifetime repo growth & traffic logs are automatically archived weekly on the [`stats` branch](https://github.com/polymaxcube/babylonicomicon/tree/stats) without adding any tracking code to your games.

Released under the [MIT License](./LICENSE).
