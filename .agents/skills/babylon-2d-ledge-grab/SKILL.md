---
name: babylon-2d-ledge-grab
description: >-
  Reusable 2D & 2.5D (HD-2D) ledge-grab, hang, mantle climb, controlled drop,
  and ledge-vault jump animation & physics skill for Babylon.js 9. Covers
  dedicated 4x4 ledge spritesheet design, 2-bone IK pose blueprints, per-frame
  hand-anchor locking to platform edges (both directions), and a shared Pure 2D /
  2.5D LedgeController that preserves all existing locomotion animations.
---

# Babylon.js 9 — 2D & 2.5D Ledge Grab & Mantling Skill

Use this skill whenever adding **ledge grabbing, hanging, mantling (climbing up), controlled dropping, and ledge vault jumping** to a 2D Orthographic or 2.5D / HD-2D platformer in Babylon.js 9.

Reference implementation in this repo:
- Dedicated ledge atlas: `public/textures/schoolgirl_ledge_spritesheet.png` (`1024×1024`, 4×4 cells of `256×256`)
- Per-frame hand-anchor metadata: `src/data/characters/schoolgirlLedgeSheet.json`
- Reusable physics + anchor controller: `src/models/2d/LedgeController.ts`
- Shared Pure 2D + 2.5D scene integration: `src/models/scenes/Sample25DScene.ts`

---

## 1. Golden Architectural Rules (Non-Negotiable)

1. **Dedicated Ledge Spritesheet:** Always create a **separate dedicated spritesheet PNG** for ledge states instead of cramming ledge frames into the base locomotion sheet or reusing Jump/Fall sprites as substitutes. Keep all existing base animations (`Idle`, `Run`, `Jump`, `Fall`, `Dash`, `Land`, `Victory`) 100% untouched.
2. **Original Frames for All 5 Ledge States (4×4 = 16 Frames, All Facing Right):**
   - **Row 0:** `LedgeGrab` (`[0,0]` impact catch, `[1,0]` weight absorb) + `LedgeDrop` (`[2,0]` release push-off, `[3,0]` controlled drop tuck).
   - **Row 1:** `LedgeHang` (`[0,1]..[3,1]`, 4-frame smooth looping hang with breathing, subtle knee/foot sway, and ponytail/clothing motion).
   - **Row 2:** `LedgeClimb` (`[0,2]` pull-up elbows bent, `[1,2]` palm press-up & lead knee lift, `[2,2]` mantle crouch with palms bracing at foot level, `[3,2]` stand-up recovery on top of platform).
   - **Row 3:** `LedgeJump` (`[0,3]` coiled anticipation, `[1,3]` explosive palm push-off, `[2,3]` upward vault rise, `[3,3]` vault apex).
3. **Exact Character & Scale Continuity:** Match the base Idle sprite's exact head/torso proportions, outfit, eye color, line weight, and standing height (`Climb-3` stand-up height === base `Idle` height in pixels, with matching `PAD_BOTTOM` foot baseline) so transitioning `LedgeClimb → Idle/Run` has **zero size pop**.
4. **Symmetric Horizontal Flipping:** Author all 16 frames facing **RIGHT** (gripping an invisible ledge corner to the right). Flip via `pivot.scaling.x = facing` (`+1` for left platform edges, `-1` for right platform edges).
5. **Shared Controller Across Pure 2D & 2.5D:** Both Pure 2D Orthographic (`Camera.ORTHOGRAPHIC_CAMERA`) and 2.5D Perspective share the **exact same** spritesheet texture, `LedgeSheetConfig` JSON, `LedgeController`, and `StandardMaterial` texture swap (`heroMat.diffuseTexture = ledge.texture`).

---

## 2. Pose-Blueprint Generation & Visual Hand-Anchor QA Pipeline

Never generate 16 complex mantling poses with text-only prompts — AI generators drift in hand elevation, bend elbows backward, or draw fake platform bars into the sprite.

1. **Generate a 2-Bone IK Mannequin Pose Blueprint (`4×4`, `1024×1024`):**
   - Draw near limbs in bright red and far limbs in dark blue with a temporary cyan ledge-edge guide block showing exactly where the palms grip (`Grab`/`Hang`/`Pull-Up`) or press flat down (`Press-Up`/`Mantle`/`Push-Off`).
   - Pass **only a single standing Idle frame** as Image 1 (character identity) + the 4×4 pose blueprint as Image 2, explicitly instructing the generator to **remove all cyan ledge blocks/grid lines** and output on flat solid `#00FF00` chroma-key green.
2. **Eye-Safe Chroma-Despill & Scale-Locked Packing:**
   - Remove `#00FF00` only on bright green candidates (`G > 95`) so dark eyes/hair interiors never become transparent, despill 2 px boundary rings (`G = min(G, max(R, B))`), and scale uniformly to match the base `Idle` character height.
3. **Measure & Visually Verify Per-Frame `handAnchorPx` Before Integration:**
   - Store `[hx, hy]` (0..255 pixel coordinates inside the cell) + `handLocked: boolean` in a JSON file (`*LedgeSheet.json`):
     ```json
     {
       "col": 1,
       "row": 2,
       "state": "LedgeClimb",
       "handLocked": true,
       "handAnchorPx": [148, 136]
     }
     ```
   - Render a **Ledge-Corner QA Contact Sheet** that places a rendered platform corner at every hand-locked frame's `[hx, hy]` with a crosshair, and inspect it visually before wiring into Babylon.js. Fix any anchor off by more than 3–4 px immediately in the JSON.

---

## 3. Sub-Pixel Hand-to-Ledge Locking Math

Given a platform corner `(ledgeX, ledgeY)` (including visual top slab thickness and side overhang), sprite quad `planeSize`, cell size `cellSize` (`256`), active frame anchor `[hx, hy]`, and `facing` (`+1` right, `-1` left):

```ts
const localHandX = (hx / cellSize - 0.5) * planeSize;
const localHandY = (0.5 - hy / cellSize) * planeSize;
const planeCenterX = ledgeX - facing * localHandX;
const planeCenterY = ledgeY - localHandY;
// Mount bottom-center pivot so the quad center lands at (planeCenterX, planeCenterY):
pivot.position.set(planeCenterX, planeCenterY - footAnchorOffsetY, 0);
pivot.scaling.set(facing, 1, 1);
```

- During **`LedgeGrab`**, **`LedgeHang`**, and **`LedgeClimb` frames 0–2**, her hands stay mathematically glued to `(ledgeX, ledgeY)` even as her torso climbs upward from below the ledge to above it (and while riding a **moving platform**, because `ledgeX/Y` recomputes from `attachedPlatform.x/y` every frame).
- On **`LedgeClimb` frame 3 (Stand-Up Recovery)** (`handLocked: false`), anchor her bottom shoe baseline cleanly onto `(ledgeX + facing * 0.52, ledgeY)` and hand off to grounded `Idle`/`Run` physics at the exact same position.

---

## 4. Physics Synchronization & Controls (`LedgeController.ts`)

| Trigger / Input | Transition | Physics Behavior |
|---|---|---|
| Airborne, `vy <= 2.4`, not holding Down, `cooldown <= 0`, upper-chest near platform corner + headroom clear | `none` → **`LedgeGrab`** | Zero `vx/vy`, refresh `airJumpsLeft = 1`, lock hands to corner, auto-flow into **`LedgeHang`** after `0.165 s` |
| `W` / `↑` (instant) or hold toward ledge (`> 0.22 s`) while hanging | → **`LedgeClimb`** | Lock physics along smooth mantle curve (`~0.35 s`), finish grounded on top surface (`grounded = true`) |
| `Space` while hanging | → **`LedgeJump`** | Launch `vy = 12.2`, `vx = jumpDir * 5.6`, spawn afterimage ghost, set `cooldown = 0.28 s` |
| `S` / `↓` or hold away (`> 0.16 s`) while hanging | → **`LedgeDrop`** | Nudge away from wall (`-facing * 0.20`), `vy = -2.2`, set `cooldown = 0.30 s`, transition into `Fall` |

- Suppress top-surface floor reflections (`suppressTopReflection: true`) and hide ground shadows (`shadowFactor: 0`) while hanging on the side of a platform; restore them smoothly on `LedgeClimb` frames 2–3.

---

## 5. Verification Gate (Mandatory Before Shipping)

1. Run `npm run build` (`tsc --noEmit && vite build`) with zero errors.
2. Visually verify all **5 states** in real Chrome WebGPU + WebGL2:
   - `LedgeGrab` & `LedgeHang` (hands locked cleanly onto platform corner, zero gap/clipping)
   - `LedgeClimb` mid-mantle + seamless stand-up onto top surface
   - `LedgeDrop` & `LedgeJump` (using dedicated original sprites, never base Jump/Fall)
   - **Horizontal flip** on both left-facing (`-1`) and right-facing (`+1`) ledges
   - **Pure 2D Orthographic (`[O]`)** AND **2.5D Perspective** using the shared controller
   - Existing `Idle`, 8-frame `Run`, `Jump`, `Fall`, and `Dash` animations intact with zero console errors.
