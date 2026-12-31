---
name: babylon-aaa-3d-menu
description: >-
  Cinematography, portrait prime-lens FOV framing, asymmetric 3-column UI layout,
  hero 3/4 stance with cursor lookAt, color-separated rim lighting (0 extra global
  lights), and safe offscreen thumbnail rendering for Babylon.js 3D main menus.
---

# AAA 3D Main Menu Cinematography & Layout (Babylon.js)

## 1. Asymmetric 3-Column + Background Vista Grid (16:9 / `1600x900`)
Avoid dead floor holes and cluttered centers by dividing the 16:9 canvas into four clean horizontal zones:
1. **Column 1 — Brand & Navigation (`x: 9%-36%`)**: Transparent RGBA title mark above the primary vertical action stack (`PLAY` hero CTA + secondary buttons).
2. **Background Environmental Landmark (`screenX: ~43%-47%`)**: Frame your signature world landmark (gate, spaceship, fortress, portal) in the clean negative space between Left Navigation and the Hero's right shoulder.
3. **Column 2 — 3D Hero Stage (`screenX: ~57%-60%`)**: Place the hero on the right-center Rule-of-Thirds line with `>= 90 px` of air before any right-hand panel (accounting for held weapons).
4. **Column 3 — Optional Vertically Centered Live-Ops / Info Rail (`x: 75%-98%`)**: Center cards around screen midline (`y_mid ~ 50%`) to visually balance Left Navigation while leaving clean space for top-right account controls and bottom-right links.

## 2. Portrait Prime Lens & Heroic Framing
- **45mm–50mm Portrait FOV (`camera.fov = 0.54–0.58 rad` / `31°–33°` vFOV)**: Never leave Babylon's default `0.80 rad` wide-angle lens on character menus; wide lenses distort floor tiles and shrink characters.
- **Chest/Shoulder Elevation (`lookDownDeg: -1° to +2°`)**: Never shoot down from above ("CCTV angle"). Keep the camera near chest height so the hero looks grounded and imposing.
- **Vertical Fill (`height: 0.78–0.83`, `topY: 0.10–0.12`)**: Leave `10–12%` headroom and ground boots near `90–93%` screen height.

## 3. 3/4 Stance, Color-Separated Rim Light & Micro-Motion
- **3/4 Turn (`18°–22°`) Toward Primary CTA + Cursor Head Tracking**: Rotate the hero slightly toward the Left Navigation stack so the torso shows 3D depth, sightlines point toward `PLAY`, and horizontal weapons foreshorten cleanly away from right-side panels.
- **Color-Separated Character Lighting (`0` Extra Global Lights)**: Scope a cool-neutral key light (`Color3(0.90, 0.94, 1.0)`) and a strong warm rim light (`Color3(1.0, 0.44, 0.24)`, intensity `1.25–1.45`) using `includedOnlyMeshes` on character meshes so the silhouette pops cleanly out of dark fog while keeping `maxLightsOnMesh <= 4`.
- **Living Camera Breath**: Add subtle sine-wave idle breathing (`±0.008 m` vertical) + damped cursor parallax (`±0.03 m`).

## 4. Safe Offscreen Inventory / Avatar Thumbnails
- **NEVER** call `Tools.CreateScreenshotUsingRenderTarget*` while live Babylon GUI is running — it mutates `engine.getRenderWidth()` and fires resize events that break UI scaling.
- Use `snapshotModelUrl(...)` in `src/core/snapshots.ts` (virtual throwaway `Scene` + dedicated `RenderTargetTexture`).

## 5. Verification Gate
Verify menu framing at `16:9` and mobile/narrow aspect ratios, and check `[F3]` confirms `maxLightsOnMesh <= 4`.
