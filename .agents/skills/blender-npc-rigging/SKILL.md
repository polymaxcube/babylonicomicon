---
name: blender-npc-rigging
description: >-
  Import, weld, rig, animate, and post-process static humanoid or 4-legged
  quadruped + tail GLB assets (including AI-generated meshes) in Blender 5.1 for
  Babylon.js with geodesic anti-bleed weight sanitization, anti-moonwalk gait math,
  and strict GLB validation.
---

# NPC & Creature Rigging Pipeline (Blender 5.1 -> Babylon.js)

Follow this workflow when turning a static unrigged humanoid or quadruped + tail `.glb` (including AI-generated meshes from Tripo, Hunyuan, Meshy, etc.) into a clean, animated Babylon.js NPC asset.

## 1. Static AI Mesh Preparation Invariants
1. **Apply Transforms & Weld UV-Split Islands**: AI-generated `.glb` meshes frequently split vertices along every UV seam into hundreds of disconnected islands, causing Blender heat-weighting failures or tearing limbs. Run:
   - `bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)`
   - `bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)` — Blender preserves UVs on face loops while welding geometry into a watertight manifold.
2. **Feature-Preserving Decimation**: Target `15k–25k` triangles for game NPCs while protecting thin claws, teeth, horns, and tail tips with a lower-weight vertex group. Always re-fetch vertex groups by name (`obj.vertex_groups.get(name)`) after `modifier_apply` (Blender 5.1 invalidates prior references).
3. **Orientation & Grounding**: Face **`-Y` in Blender** (`+Z` in Babylon.js with `export_yup=True`), torso midline on `X = 0`, lowest foot pad at `Z = 0`.

## 2. Quadruped + Geodesic Tail Rigging Invariants
1. **Geodesic Tail Centerline**: AI creatures often curl tails sideways. Extract `Tail_01..Tail_08` via Dijkstra geodesic iso-rings from pelvis to farthest geodesic vertex instead of assuming a straight axis.
2. **Geodesic Anti-Bleed Weight Sanitization**: Immediately after `ARMATURE_AUTO`:
   - Strip leg/torso/head weights from strict-tail vertices (`d_tip < 0.90 * tail_len`).
   - Strip distal tail weights (`Tail_02..N`) from strict-body/leg vertices (`d_tip > 1.03 * tail_len`).
   - Enforce glTF's 4-bone-per-vertex limit (`vertex_group_limit_total(limit=4)` + `vertex_group_normalize_all`).
3. **Uncoil Curled Tails Into Balanced Rest Pose**: Pose `Tail_01..N` straight behind `+Y` (staying slightly above `Z = 0` so floor-grounding snaps on paws, never a dipping tail tip), apply the `ARMATURE` modifier, run `bpy.ops.pose.armature_apply()`, gently smooth interior tail shaft vertices, then re-attach `ARMATURE`.
4. **Connected `EditBone` Shift Guard**: When recentering bones in Edit Mode, **NEVER** shift `b.head` on connected child bones (`if not b.use_connect: b.head += shift; b.tail += shift`). Connected heads alias `b.parent.tail` and double-shift the entire chain.
5. **Monotonic Spine/Neck Ordering**: Ensure `chest.y > neck1.y > neck2.y > head_base.y > head_tip.y` monotonically forward so neck/head pitch never creases backward.

## 3. Biomechanics & Anti-Moonwalk Animation Rules
Export canonical NLA clips (`idle`, `walk`, `run`, `attack`, `hit`, `death`):
- **Roll-Independent Pose Math**: Convert desired armature-space rotations to pose-bone local space via `q_rest.inverted() @ q_arm @ q_rest`.
- **Forward-Gait Phase Invariant (Zero Moonwalking)**: When `lift = max(0, sin(t))` raises the foot during `t in (0, pi)`, forward reach MUST follow `reach = -cos(t)` (swinging forward `-1 -> +1` while airborne, pushing backward `+1 -> -1` while planted on the floor during `t in (pi, 2*pi)`).
- **Diagonal-Couplet Quadruped Gait**: Pair `Front-Left + Back-Right` opposite `Front-Right + Back-Left`, sync lateral S-wave spine undulation, and counter-stabilize `Neck`/`Head` forward.
- **Chained Tail Wave**: Keep per-bone yaw subtle (`3°–10°` with `~0.5 rad` phase lag) and near-zero vertical pitch so 8 chained bones glide smoothly instead of curling upward like a scorpion.
- **Death Collapse**: Settle pelvis onto floor (`ry = 0`, zero floor clipping) and splay upper + lower limbs horizontally outward.

## 4. GLB Export Post-Processing & Mandatory Verification Gate
1. Export with `export_animation_mode="NLA_TRACKS"`, `export_lights=False`, `export_yup=True`.
2. Post-process GLB JSON if needed to detach skinned mesh nodes from the Armature node to the scene root (keeping Babylon CPU bounding info aligned with GPU skinning) and strip `.001` NLA duplicate names.
3. Render headless EEVEE previews (`scripts/blender/qa_turnaround_render.py`) for Rest + key motion poses and inspect visually.
4. Run lossless optimization & strict validation:
   ```bash
   node scripts/optimize-glb.mjs public/models/<npc>.glb
   node scripts/validate-glb.mjs public/models/<npc>.glb --strict
   ```
