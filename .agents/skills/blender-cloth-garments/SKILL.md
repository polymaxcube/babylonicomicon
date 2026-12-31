---
name: blender-cloth-garments
description: >-
  Real 3D fabric garment modeling, cloth sewing and draping physics, physical hem
  thickness, skin-weight transfer, and woven PBR cloth shading in Blender 5.1 for
  skinned Babylon.js characters. Use whenever creating or fixing coats, shirts,
  skirts, pants, jackets, hoodies, or shoes.
---

# Real 3D Fabric Garment Pipeline in Blender 5.1 (Babylon.js)

Follow this pipeline whenever modeling clothing or modular outfits for a skinned base character. **Never create clothes by inflating/offsetting bare skin vertices ("painted body").**

## 1. Hard Ban on Shrink-Wrapped "Body-Paint" Shells
- **NEVER** duplicate the bare skin mesh and push vertices out `3–12 mm` along normals to fake shirts, coats, trousers, or footwear.
- Build every garment as an **independent 3D tailored mesh** with real air clearance, clean silhouette lines (hanging coat panels, flared/straight trousers, loose sleeves, sculpted shoe lasts), and even quad topology suitable for cloth draping.
- Hide/cull covered inner skin faces beneath opaque garments so bare skin never pokes through during movement.

## 2. Scale-Safe Cloth Simulation & Single-Walled Proxy Colliders
1. **Human-Scale Simulation (`1 BU = 1 m`)**:
   - Blender's `ClothModifier` collision margins are in meters. If the base character is shorter than human height (e.g., `~1.2 m`), temporarily scale mannequin + garment up to `~1.75 m` during simulation and scale back after baking — OR tighten `distance_min` (`0.004–0.005 m`) and `thickness_outer` (`0.004 m`) proportionally so fabric never balloons.
2. **Clean Single-Walled Proxy Colliders (Anti-Spike Rule)**:
   - **NEVER** collide cloth against a double-walled `Solidify`-ed inner layer or detailed raw skin mesh — interior normals trap cloth vertices and shoot them into giant needle spikes.
   - Generate a **clean, single-walled, watertight smooth proxy hull** with strictly outward normals (plus single-walled limb capsules) carrying `COLLISION` (`thickness_outer = 0.0045–0.006`, `thickness_inner = 0.006`, `cloth_friction = 14.0`, `damping = 0.30`).
   - Print max single-vertex displacement after every bake (`< 45 mm` healthy drape; spikes stand out immediately).
3. **Tailored Quad Patterns, Domed Sleeves & Pin Groups**:
   - Use even quad loops (`1.2–2.2 cm` edge length at human scale).
   - **Domed Shoulder Sleeves**: Start A-pose sleeves with 4 rounded hemispherical deltoid cap rings curving into the clavicle seam — never flat open cylinders (prevents pointy shoulder "horns").
   - Assign a smooth-falloff `Pin` vertex group at anchor seams (collar/shoulders for coats & shirts, waistband for skirts/trousers), configure `ClothModifier` (`quality = 8–10`, `mass = 0.25–0.45`, `tension_stiffness = 12–20`, `bending_stiffness = 0.4–1.5`, `use_collision = True`), step frames `1..32`, and bake via `depsgraph`.

## 3. Physical Thickness & Pre-Solidify Trim Sampling
1. **Real Edge Thickness (`SolidifyModifier`)**:
   - Apply `SOLIDIFY` (`thickness = 0.0025–0.0045 m`, `offset = 1.0`, `use_rim = True`, **`use_even_offset = False`**) on coats, lapels, skirts, cuffs, and collars so open hems never read as zero-thickness paper planes and acute lapel corners never explode miter vertices.
   - Delete deeply hidden interior backfaces inside sleeves/torso for triangle savings while strictly preserving the outer shell, thick rim loop, and a `2–3 cm` inner cuff/hem return lining.
2. **Pre-Solidify Parametric Surface Sampling**:
   - Capture the draped quad grid `(uf, vf)` and outward normals **BEFORE** applying `SOLIDIFY`. Place patch pockets, lapels, plackets, buttons, badges, and waist belts by bilinearly sampling `(uf, vf) + nrm * standoff` — never use raw `BVHTree.find_nearest` on a solidified open-front coat.
3. **Real Footwear**: Sculpt shoes/boots from a proper **shoe last + raised outsole + heel block + ankle collar opening**.

## 4. Armature Weight Transfer (`DataTransferModifier`)
- Bind each finished garment to the character's exact armature, transfer `VGROUP_WEIGHTS` with `DATA_TRANSFER` (`vert_mapping = 'POLYINTERP_NEAREST'`), smooth weights (`factor = 0.5`, `repeat = 3–6`) across hems and armpits, and normalize to glTF's 4-bone limit (`limit_total = 4`).

## 5. Woven Fabric PBR Materials
- Author `512x512`–`1024x1024` fine-weave procedural PBR maps (`100–120` weave cycles/tile, gentle normal strength `0.22–0.32`, matte textile roughness `0.82–0.94`, leather `0.42–0.58`, metal buckles `0.25–0.38`).

## 6. Mandatory Visual & Validation QA Gate
1. Render **Front, 3/4 Close-Up, Side, Back**, plus **Walk** and **Seated** poses in headless EEVEE (`scripts/blender/qa_turnaround_render.py`).
2. Confirm visible loose fabric folds, physical hem thickness, and zero skin poke-through.
3. Run `node scripts/optimize-glb.mjs` and `node scripts/validate-glb.mjs --strict`.
