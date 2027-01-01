# Babylonicomicon — AiPASS / Single-Skill `.zip` Bundle

This dedicated folder holds the **all-in-one single-skill `.zip` package** (`babylonicomicon-aipass-skill.zip`) formatted for **AiPASS** (and other AI platforms such as Claude / ChatGPT Custom Skills that accept a single skill `.zip` upload).

---

## Direct Download

- **Download `.zip` directly (1 click):**  
  [babylonicomicon-aipass-skill.zip](https://github.com/polymaxcube/babylonicomicon/releases/download/v0.2.0/babylonicomicon-aipass-skill.zip)  
  *(or raw file in this folder: [./babylonicomicon-aipass-skill.zip](./babylonicomicon-aipass-skill.zip))*

---

## How to Upload (English)

1. Download **`babylonicomicon-aipass-skill.zip`**.
2. Open **AiPASS** (or your AI platform's **Custom Skills → Upload Skill `.zip`** page).
3. Upload **`babylonicomicon-aipass-skill.zip`** directly *(do not unzip first)*.
4. Start asking for **Babylon.js 9, WebGPU, Havok V2, WGSL shaders, 3D menus, Game DNA reforging, or Blender 5.x character/cloth/rigging scripts** — the skill automatically routes to the right handbook under `references/`.

## วิธีใช้งานบน AiPASS (ภาษาไทย)

1. ดาวน์โหลดไฟล์ **`babylonicomicon-aipass-skill.zip`** ด้านบน
2. เปิดหน้าอัปโหลด **Skill (`.zip`)** ใน **AiPASS** (หรือแพลตฟอร์ม AI ที่รองรับการอัปโหลด `SKILL.md` แบบ `.zip`)
3. อัปโหลดไฟล์ **`babylonicomicon-aipass-skill.zip`** เข้าไปได้เลย *(ไม่ต้องแตกไฟล์)*
4. เริ่มสั่งสร้างเกม 3D **Babylon.js 9 + WebGPU + Havok + Blender 5.x** ได้ทันที

---

## What's Inside the ZIP

```text
babylonicomicon/
├── SKILL.md                                 # Master skill router & Babylon.js 9 golden rules
└── references/
    ├── babylon-9-core-and-webgpu.md         # Modern Babylon 9 APIs, WebGPU fallback, Audio V2, ThinInstances
    ├── babylon-havok-physics.md             # Havok V2, PhysicsCharacterController, triggers, raycasts
    ├── babylon-webgpu-shaders-vfx.md        # GLSL/WGSL shaders, Fresnel beams, GPU particles, GlowLayer
    ├── babylon-aaa-3d-menu.md               # 45–50mm portrait FOV, 3-column UI, 3/4 stance, rim lighting
    ├── babylon-perf-and-glb-opt.md          # [F3] JSON Perf HUD loop & lossless GLB compression
    ├── game-dna-web-reforger.md             # Read existing games -> game-dna.json -> web-native Babylon.js
    ├── blender-procedural-props.md          # Blender 5.x props, +Z orientation, PBR & EEVEE QA
    ├── blender-stylized-characters.md       # Organic lofts, gap-free joints, 4-panel QA
    ├── blender-anime-hair.md                # 6-point crescent-diamond 3-tier anime hair ribbons
    ├── blender-cloth-garments.md            # Real 3D draped cloth simulation, Solidify hems, weight transfer
    └── blender-npc-rigging.md               # Welding UV-split AI GLBs, geodesic tails, anti-moonwalk gaits
```

## Rebuilding the ZIP After Editing `.agents/skills/`

```bash
node scripts/build-aipass-zip.mjs
```
