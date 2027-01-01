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

---

## Option D — Evidence-Backed Web / Shipped Game Analysis With REA (`morluto/rea`)
For authorized shipped web bundles, recorded web sessions, or packaged game builds where you want exact behavioral evidence (speed curves, state machines, camera FOV, trigger loops), install the optional companion tool **[REA (`morluto/rea`)](https://github.com/morluto/rea)** once from a trusted folder outside your target:

```bash
npx rea-agents setup
```

Then prompt your agent:
> **English:**
> Use `game-dna-web-reforger` together with REA (`morluto/rea`) to analyze the authorized web game build / capture at `<PATH_OR_CAPTURE>`.
> 1. Gather evidence on the core update loop, movement speeds, camera FOV, trigger zones, and AI state transitions (separating observations, inferences, and unknowns inside `game-dna.json`).
> 2. Show me the `game-dna.json` summary first so I can approve an original clean-room theme and art direction.
> 3. Build a 60 FPS Babylon.js + WebGPU + Havok greybox vertical slice first, then generate brand-new original Blender 5.1 assets (never copy third-party art, audio, or lore).

> **Thai:**
> ใช้สกิล `game-dna-web-reforger` ร่วมกับ REA (`morluto/rea`) วิเคราะห์พฤติกรรมเกมเว็บที่ได้รับอนุญาตที่ `<PATH_OR_CAPTURE>`
> 1. เก็บหลักฐานการทำงานของลูปเกม, ความเร็วตัวละคร, มุมกล้อง FOV, จุด Trigger และ State ของ AI แยกชัดระหว่างข้อเท็จจริงที่พบ / ข้อสันนิษฐาน / สิ่งที่ยังไม่รู้ แล้วเขียนลง `game-dna.json`
> 2. สรุป `game-dna.json` ให้ผมตรวจสอบและเลือกธีมใหม่ก่อนเริ่มสร้าง
> 3. สร้างเวอร์ชัน Greybox ที่เล่นได้จริง 60 FPS ด้วย Babylon.js + WebGPU + Havok แล้วค่อยสร้างโมเดล 3D ต้นฉบับใหม่ทั้งหมดใน Blender 5.1 (ไม่ก๊อปปี้ Asset, เสียง หรือเนื้อเรื่องที่มีลิขสิทธิ์)
