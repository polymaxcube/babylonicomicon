# Stylized Anime Hair Modeling in Blender (`bpy` / `bmesh`)

Reference recipe for building crisp, layered stylized anime hair procedurally in Blender for Babylon.js `.glb` characters.

## 1. Core Invariant — No Helmet Silhouettes, No Puffy Tubes
- **Recessed Under-Cap Only**: Keep any dark inner scalp shell strictly `<= 92%` of the outer strand radius so it blocks skin peek-through without ever defining the outer silhouette.
- **Crescent / Diamond Ribbon Cross-Section**: Sweep a **6-point crescent/diamond profile** (proud central specular ridge, crisp feathered edges, concave underside hugging the skull) along a smooth 3D Catmull-Rom guide curve (`6–9` rings).
- **Skull-Tangent Orientation**: At each station, compute radial outward vector `out` from the head center perpendicular to strand tangent `T`, then `side = out x T`. Align ribbon thickness along `out` and width along `side`.
- **Root Tuck & Crisp Tip Flick**:
  - `t = 0.0`: tuck cleanly inside the scalp or hat brim (`width ~ 0.65x`).
  - `t = 0.25..0.55`: full sculpted width (`1.0x`) arching cleanly over cranium/forehead.
  - `t = 0.85..1.0`: taper smoothly to a sharp pointed spike (`width -> 0.03x`, `thickness -> 0.03x`) with a subtle outward/diagonal tip flick.

## 2. 6-Point Crescent-Diamond Profile Coordinates
```python
ANIME_PROFILE = [
    (-1.00, -0.10),  # 0: crisp left feathered edge
    (-0.46,  0.58),  # 1: left upper bevel
    ( 0.00,  1.00),  # 2: central proud anime specular ridge
    ( 0.46,  0.58),  # 3: right upper bevel
    ( 1.00, -0.10),  # 4: crisp right feathered edge
    ( 0.00, -0.45),  # 5: concave inner keel hugging skull
]
```
- Assign explicit longitudinal UVs on every quad loop: `U = si / 6.0`, `V = ri / (n_rings - 1)` (root `0.0` -> tip `1.0`).
- Apply smooth shading (`f.smooth = True`), recalculate outward normals, and close tips with a sharp pole vertex.

## 3. 3-Tier 360° Layering (Optimized for 3rd-Person Rear Views)
1. **Front Bangs (Asymmetrical Sweep)**: `4–6` primary overlapping bangs + `2–3` thinner accent wisps hovering cleanly clear of eyes/brows.
2. **Side / Temple Framing Locks**: `2–3` cheek/temple locks per side with gentle J-hook tips.
3. **Rear / Back Hair (2 Stacked Tiers)**:
   - **Upper Crown Tier (`7–9` staggered ribbons)** draping to mid-neck with outward flare to catch rim light.
   - **Lower Nape Spike Tier (`7–9` sharp pointed locks)** flaring outward/sideways over the collar to break the round silhouette from every rear angle.
4. **Wild Accent Wisps**: `4–6` slender wisps near ears, temples, and nape corners.

## 4. Procedural Hair Texture (`512x512`)
Avoid crushed pure black RGB `(0.03, 0.03, 0.04)`:
- Use rich deep base tones (e.g. midnight-indigo / slate-charcoal) so ribbon ridges catch directional key & rim lighting.
- Layer fine vertical combed-strand streaks along `V`, darkened ambient-occlusion roots (`V = 0.0..0.22`), softly lifted tips (`V = 0.78..1.0`), and a wavy **anime "angel ring" highlight band** around `V = 0.36..0.48` (`roughness = 0.38–0.46`).

