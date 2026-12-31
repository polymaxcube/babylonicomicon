---
name: blender-procedural-props
description: >-
  Author procedural or scripted 3D props, architectural set pieces, and weapons
  in Blender 5.1 (bpy/bmesh) and export clean, WebGPU-safe GLB assets for
  Babylon.js with mandatory headless EEVEE visual QA.
---

# Blender 5.1 Procedural Prop Pipeline (Babylon.js GLB)

## 1. Scale, Coordinate Mapping & Pivot Discipline
- **Scale**: `1 Blender unit = 1 meter`.
- **Coordinate Mapping**: Author meshes facing **`-Y` in Blender** (`bpos(x, y, z) -> (-x, -z, y)`) and export with `export_yup=True` so props face `+Z` in Babylon.js.
- **Origin / Pivot**:
  - Floor-standing props (doors, crates, cabinets, terminals, trees): bottom-center at `(0, 0, 0)` with `min Z = 0`.
  - Handheld tools/weapons: grip center at `(0, 0, 0)`.
- **Apply Transforms**: Run `bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)` before export, and recalculate normals outward (`bmesh.ops.recalc_face_normals`).

## 2. Clean Topology & PBR Materials (WebGPU-Safe)
- Use **Principled BSDF** PBR materials (`Base Color`, `Roughness`, `Metallic`, normal map) and pack procedural textures cleanly (`512x512`–`1024x1024`).
- **Avoid expensive extensions**: Never enable Transmission or Clearcoat on ordinary props (Transmission triggers a hidden full-scene refraction pass in Babylon.js).
- **Never export scene lights**: Pass `export_lights=False` to `bpy.ops.export_scene.gltf(...)` so `KHR_lights_punctual` is absent and the WebGPU `<= 4` light budget stays intact. Use restrained emissive materials for indicator LEDs, screens, and glowing trim.

## 3. glTF Export & Babylon.js Runtime Trap
Export cleanly:
```python
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_normals=True,
    export_texcoords=True,
    export_lights=False,
)
```
- **Babylon.js animation trap**: Imported glTF child nodes carry `rotationQuaternion`. Always animate rotating parts via `node.rotate(Axis.Y, delta, Space.LOCAL)` instead of mutating `node.rotation.y`.

## 4. Mandatory Visual & Structural QA Gate
1. Render a headless 4-angle EEVEE turnaround:
   ```bash
   blender --background --python scripts/blender/qa_turnaround_render.py -- \
       --input public/models/<prop>.glb --output-dir qa-preview/<prop>
   ```
2. Visually inspect all 4 PNGs (`01_front.png` .. `04_back.png`) for inverted normals, floating parts, and flat plastic materials.
3. Optimize & validate:
   ```bash
   node scripts/optimize-glb.mjs public/models/<prop>.glb
   node scripts/validate-glb.mjs public/models/<prop>.glb --strict
   ```
