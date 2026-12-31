---
name: blender-stylized-characters
description: >-
  Production workflow for authoring and revising stylized 3D characters and
  companions in Blender 5.1 for Babylon.js (GLB): organic silhouettes, gap-free
  deltoid joints, 3-tier ribbon anime hair, procedural PBR textures, and mandatory
  headless EEVEE 4-panel + pose stress-test QA.
---

# Stylized 3D Character Pipeline in Blender 5.1 (Babylon.js)

Follow this workflow whenever building or fixing a stylized character/companion `.glb` in Blender (`bpy` / `bmesh`).

## 1. Silhouette & Proportions First
- Never assemble a character from disconnected flat-capped cylinders or cones.
- Build major anatomical volumes (**torso/coat, head/jaw, sleeves, pants, hat, cape**) as **multi-ring organic lofts or subdivision-smoothed forms** (`SUBSURF` level 1–2 with intentional edge loops).
- Maintain readable silhouettes at `3–8 m` game camera distance: clear clavicle slope, layered clothing overlaps, and strong visual read from behind (3rd-person view).

## 2. Seamless Articulated Joints (Zero Gaps at Any Pose)
Every movable pivot (`*_Arm_L/R`, `*_Leg_L/R`, `*_Head`, `*_Body`) MUST stay gap-free from rest pose through full motion (`±35°` walk swing, `-75°` seated hips, `-115°` overhead reach):
1. **Ball-and-Socket Deltoid Overlap (Shoulders)**:
   - Taper the upper torso smoothly into rounded shoulder contours (`clavicle -> deltoid`).
   - Embed each shoulder pivot **inside** the torso silhouette by at least `25–35%` of upper-arm radius (never floating outside).
   - Start every upper arm with a **hemispherical/ellipsoidal deltoid cap** centered on the shoulder pivot so arm rotation never exposes a hollow lid or air gap.
2. **Multi-Segment Curved Limbs**:
   - Arms: `deltoid -> upper arm -> slight elbow bend -> forearm -> cuff -> sculpted hand with thumb`.
   - Legs: `hip ball cap -> thigh -> knee taper -> boot cuff -> shaped sole/toe`.
3. **Continuous Neck Column**: Bridge the skull base deeply inside the collar so head pitch/yaw never detaches the head.

## 3. Sculpted Facial Features & Stylized Anime Hair
- **Never use a smooth cylinder/lathe helmet or raw flat-capped cones for hair or beards.**
- Sculpt organic facial planes (cranium, brow ridge, recessed eye sockets, cheekbones, tapered jaw/chin).
- For anime hair, follow [references/anime-hair.md](./references/anime-hair.md):
  - Keep any scalp under-cap recessed strictly inside outer strands (`<= 92%` radius).
  - Construct locks as **curved multi-ring beveled ribbons** with a **6-point crescent-diamond cross-section** tapering to sharp pointed tips.
  - Layer **3 tiers** (including **2 stacked rear/nape tiers** so 3rd-person back views look sharp and dynamic) with explicit longitudinal `(U, V)` strand UVs.

## 4. Procedural PBR Textures (WebGPU-Safe)
- Generate directional `512x512`–`1024x1024` procedural maps using multi-octave fBm noise, cloth weave, vertical grime gradients near hems/boots, seam darkening, and realistic roughness separation (matte cloth `0.78–0.92`, worn leather `0.48–0.62`, weathered brass `metallic 0.80, roughness 0.32–0.42`).
- Use smooth cylindrical/spherical UVs on organic volumes (avoid harsh box-projection seams).
- Never export scene lights (`export_lights=False`).

## 5. Mandatory Pre-Export Visual & Structural QA Gate
1. Render **Front, 3/4, Side, and Back** views (plus an arm-raised / seated pose check) in headless EEVEE (`scripts/blender/qa_turnaround_render.py`).
2. Visually inspect every PNG and verify zero shoulder/neck/wrist gaps, layered tapered hair from all 4 angles, and clean material shading.
3. Export `.glb` (`export_yup=True`, `export_apply=True`, `export_lights=False`), then run:
   ```bash
   node scripts/optimize-glb.mjs public/models/<character>.glb
   node scripts/validate-glb.mjs public/models/<character>.glb --strict
   ```

## 6. Babylon.js Shared-Container Disposal Invariant
When spawning instances via `AssetContainer.instantiateModelsToScene(...)`, **ALWAYS** dispose instances with `node.dispose(false, false)` — never pass `true` for `disposeMaterialAndTextures`, or shared PBR materials will be destroyed across all live and future clones.
