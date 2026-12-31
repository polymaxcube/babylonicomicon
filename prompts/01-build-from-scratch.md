# Prompt Cookbook 01 — Build a Web-Native 3D Game From Scratch

Copy-paste these prompts **one phase at a time** into your AI coding agent (Antigravity, Cursor, Claude Code, Codex) after opening this repository. Never ask AI to build an entire 3D game in a single mega-prompt.

---

## Phase 1 — Core World & Level Map
> **English:**
> Extend `src/data/maps/starterLevel.json` and `src/models/world/MapRuntime.ts` into a 3-room sci-fi escape level with 2 locked sliding gates, 2 keycards, a hiding locker (`C`), and ambient warning beacons. Keep `<= 4` lights affecting any mesh for WebGPU.

> **Thai:**
> ช่วยขยาย `src/data/maps/starterLevel.json` และ `src/models/world/MapRuntime.ts` เป็นด่านหนีภัยไซไฟ 3 ห้อง มีประตูเลื่อนล็อก 2 บาน, Keycard 2 ใบ, ตู้ซ่อน (`C`) และไฟสัญญาณ โดยคุมจำนวนไฟไม่เกิน 4 ดวงต่อ Mesh เพื่อรองรับ WebGPU

---

## Phase 2 — Enemy AI & Core Loop
> **English:**
> Add an enemy controller (`src/models/enemies/PatrolMonster.ts`) with states `Idle -> Patrol -> Chase -> Attack`. When the player enters line-of-sight inside 12 m, chase and attack to reduce player HP. Add a clean health bar HUD and reset the player cleanly back to Level 1 spawn when HP hits 0.

> **Thai:**
> สร้างคลาส AI มอนสเตอร์ (`src/models/enemies/PatrolMonster.ts`) ที่มี State: `Idle -> Patrol -> Chase -> Attack` เมื่อเห็นผู้เล่นในระยะ 12 เมตรให้วิ่งไล่และโจมตีลดเลือด พร้อมแถบเลือดบน HUD และรีเซ็ตผู้เล่นกลับจุดเกิด Level 1 เมื่อเลือดหมด

---

## Phase 3 — Original Blender 5.1 Props & Characters (Replace Greyboxes)
> **English:**
> Using `blender-procedural-props` and `blender-stylized-characters`, write Blender 5.1 Python scripts to generate a stylized sci-fi scout player (`public/models/player_scout.glb`) and an industrial sliding bulkhead gate (`public/models/security_gate.glb`). Render headless EEVEE 4-panel QA previews, inspect them, optimize with `scripts/optimize-glb.mjs`, validate with `scripts/validate-glb.mjs`, then wire them into the scene.

> **Thai:**
> ใช้สกิล `blender-procedural-props` และ `blender-stylized-characters` เขียนสคริปต์ Python สำหรับ Blender 5.1 เพื่อสร้างตัวละครผู้เล่น (`public/models/player_scout.glb`) และประตูเลื่อนนิรภัย (`public/models/security_gate.glb`) เรนเดอร์ภาพ QA 4 มุมด้วย EEVEE เพื่อตรวจความเรียบร้อย บีบอัดด้วย `scripts/optimize-glb.mjs` ตรวจด้วย `scripts/validate-glb.mjs` แล้วนำมาแทนกล่องสีเทาในเกม

---

## Phase 4 — AAA 3D Main Menu
> **English:**
> Using `babylon-aaa-3d-menu`, build `src/models/scenes/MenuScene.ts` with a 45–50mm portrait camera FOV, asymmetric 3-column layout, 3/4 hero stance with mouse look-at tracking, cool key + warm rim character lighting (`0` extra global lights), and a `PLAY` button that transitions cleanly via `GameBoard`.

---

## Phase 5 — Measure `[F3]` & Optimize to 60 FPS
Play the game in Chrome, press **`F3`**, click **`EXPORT JSON`** (or press `Shift+F3` during Pointer Lock), and send the JSON file to your AI:
> **English:**
> Using `babylon-perf-and-glb-opt`, analyze this `[F3]` RuntimePerfHud JSON report. Identify the top bottlenecks (draw calls, triangle hotspots, light budget, or CPU spikes), apply surgical fixes without breaking visuals, and verify `npm run build`.
