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

## Option D — Live Web Game URL / Shipped Build Analysis With REA (`morluto/rea`)
For your own web games, open-source web games, or authorized URLs/builds where you want exact behavioral evidence (engine type, speed curves, state machines, camera FOV, trigger loops), install the optional companion tool **[REA (`morluto/rea`)](https://github.com/morluto/rea)** once from a trusted folder outside your target:

```bash
npx rea-agents setup
```

Then prompt your agent:
> **English:**
> Use `game-dna-web-reforger` together with REA (`morluto/rea`) to inspect the authorized web game URL or local build at `<URL_OR_PATH>`.
> 1. Use `inspect_web_page` / `capture_web_screenshot` (and `analyze_javascript_application` if it is a JS/TS web build; or runtime visual capture if it is Unity/Godot WASM) to gather evidence on the core loop, movement feel, camera FOV, trigger zones, and AI states.
> 2. Write `game-dna.json` separating verified observations, inferences, and unknowns, and show me the summary first so I can pick an original clean-room theme.
> 3. Build a 60 FPS Babylon.js + WebGPU + Havok greybox vertical slice first, then generate 100% original Blender 5.1 models (never copy copyrighted art, audio, code, or story).

> **Thai:**
> ใช้สกิล `game-dna-web-reforger` ร่วมกับ REA (`morluto/rea`) วิเคราะห์เกมเว็บที่ได้รับอนุญาตหรือไฟล์บิลด์ที่ `<URL_OR_PATH>`
> 1. ใช้ `inspect_web_page` / `capture_web_screenshot` (และใช้ `analyze_javascript_application` หากเป็นเกม JS/TS หรือเก็บภาพ/พฤติกรรมหน้าจอหากเป็น Unity/Godot WASM) เพื่อสกัดลูปเกม, ความเร็วตัวละคร, มุมกล้อง FOV, จุด Trigger และ State ของ AI
> 2. เขียนลง `game-dna.json` โดยแยกชัดระหว่างข้อเท็จจริงที่พบ / ข้อสันนิษฐาน / สิ่งที่ยังไม่รู้ แล้วสรุปให้ผมตรวจสอบและเลือกธีมใหม่ก่อนเริ่มสร้าง
> 3. สร้างเวอร์ชัน Greybox ที่เล่นได้จริง 60 FPS ด้วย Babylon.js + WebGPU + Havok แล้วค่อยสร้างโมเดล 3D ต้นฉบับใหม่ทั้งหมดใน Blender 5.1 (ไม่ก๊อปปี้โค้ด, Asset, เสียง หรือเนื้อเรื่องที่มีลิขสิทธิ์)
