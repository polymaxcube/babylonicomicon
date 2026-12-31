# Prompt Cookbook 02 — Read an Existing Game & Forge a Web-Native Version

Use these prompts with the flagship `game-dna-web-reforger` skill to turn an **existing game repo**, **gameplay video**, or **screenshots** into an original, instant-loading 60 FPS Babylon.js browser game.

---

## Option A — From an Existing Game Project Folder (Unity / Godot / Three.js / PlayCanvas)
> **English:**
> Use `game-dna-web-reforger` to inspect the existing game at `<PATH_TO_EXISTING_GAME>`.
> 1. Extract its mechanics, camera feel, movement speeds, physics, AI states, and room flow into `game-dna.json`.
> 2. Show me the `game-dna.json` summary first so I can confirm the theme and controls.
> 3. Then build a web-native Babylon.js + Havok greybox vertical slice that runs at 60 FPS on desktop and mobile browsers (strictly `<= 4` lights/mesh). Do not copy copyrighted third-party assets.

> **Thai:**
> ใช้สกิล `game-dna-web-reforger` อ่านโปรเจกต์เกมที่ `<PATH_TO_EXISTING_GAME>`
> 1. สกัดระบบการเล่น, มุมกล้อง, ความเร็วตัวละคร, ฟิสิกส์, AI มอนสเตอร์ และโครงสร้างด่านออกมาเป็นไฟล์ `game-dna.json`
> 2. สรุป `game-dna.json` ให้ผมตรวจสอบและปรับธีมก่อนเริ่มโค้ด
> 3. จากนั้นสร้างเกมเวอร์ชัน Web-Native ด้วย Babylon.js + Havok แบบ Greybox ที่เล่นได้จริง 60 FPS (คุมไฟไม่เกิน 4 ดวง/Mesh) โดยไม่ก๊อปปี้โมเดลหรือ Asset ที่มีลิขสิทธิ์

---

## Option B — From a Gameplay Video Clip (No Source Code Needed)
Drop a short clip (e.g. `reference/gameplay.mp4`) into your project folder, then prompt:
> **English:**
> Use `game-dna-web-reforger` to watch `reference/gameplay.mp4`.
> Extract its Game DNA (camera angle & FOV, core loop, movement pace, combat/interaction feel, lighting/fog mood, and HUD layout) into `game-dna.json`.
> Propose an original clean-room theme, then build Stage 3 (a playable greybox vertical slice in Babylon.js + Havok) before generating original Blender 5.1 models.

---

## Option C — From Reference Screenshots
Drop 3–5 screenshots into `reference/` (`shot1.png`, `shot2.png`, ...), then prompt:
> **English:**
> Use `game-dna-web-reforger` to analyze the screenshots in `reference/`.
> Write `game-dna.json` capturing the camera framing, atmosphere, UI layout, and implied gameplay loop, then scaffold a playable Babylon.js + Havok vertical slice with a fresh original visual identity.
