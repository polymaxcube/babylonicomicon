"""
Babylonicomicon Headless Blender 5.1 4-Panel QA Turnaround Renderer.

Imports any `.glb` model into a neutral 3-point studio scene and renders
Front, 3/4, Side, and Back verification PNGs using Blender EEVEE so AI agents
can visually inspect silhouettes, joints, hair, cloth thickness, and textures
before integrating the asset into Babylon.js.

Usage:
  blender --background --python scripts/blender/qa_turnaround_render.py -- \
      --input public/models/hero.glb --output-dir qa-preview/hero
"""
import argparse
import math
import os
import sys
import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Render 4-angle EEVEE QA turnaround for a GLB")
    parser.add_argument("--input", required=True, help="Path to .glb asset")
    parser.add_argument("--output-dir", required=True, help="Directory for output PNGs")
    parser.add_argument("--size", type=int, default=768, help="Render width/height in pixels")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def compute_world_bounds(mesh_objects):
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for obj in mesh_objects:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
    center = (mins + maxs) * 0.5
    size = maxs - mins
    radius = max(size.length * 0.5, 0.25)
    return mins, maxs, center, size, radius


def add_area_light(name, location, target, energy, color, size=2.0):
    data = bpy.data.lights.new(name=name, type="AREA")
    data.energy = energy
    data.color = color
    data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    direction = (target - location).normalized()
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return obj


def main():
    args = parse_args()
    os.makedirs(args.output_dir, exist_ok=True)
    clear_scene()

    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.input))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No meshes imported from {args.input}")

    mins, maxs, center, size, radius = compute_world_bounds(meshes)
    print(
        f"[QA] Bounds: W={size.x:.3f}m D={size.y:.3f}m H={size.z:.3f}m | minZ={mins.z:.3f}m maxZ={maxs.z:.3f}m"
    )

    # Neutral dark studio world
    world = bpy.data.worlds.new("QAStudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.05, 0.07, 1.0)
        bg.inputs[1].default_value = 0.65

    # Neutral 3-point lighting (key, cool fill, warm rim)
    d = radius * 3.0
    add_area_light("QA_Key", center + Vector((d * 0.8, -d, d * 0.8)), center, 160 * (radius ** 2), (1.0, 0.97, 0.94), radius * 1.4)
    add_area_light("QA_Fill", center + Vector((-d, -d * 0.6, d * 0.3)), center, 65 * (radius ** 2), (0.82, 0.9, 1.0), radius * 1.8)
    add_area_light("QA_Rim", center + Vector((-d * 0.4, d, d * 0.7)), center, 120 * (radius ** 2), (1.0, 0.62, 0.4), radius * 1.1)

    # Camera setup (50mm portrait prime lens)
    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = args.size
    scene.render.resolution_y = args.size
    scene.render.image_settings.file_format = "PNG"

    cam_dist = radius * 3.35
    views = [
        ("01_front", 0.0, 0.12),
        ("02_three_quarter", math.radians(38), 0.14),
        ("03_side", math.radians(90), 0.10),
        ("04_back", math.radians(180), 0.14),
    ]

    for label, azim, elev in views:
        offset = Vector((
            math.sin(azim) * math.cos(elev),
            -math.cos(azim) * math.cos(elev),
            math.sin(elev),
        )) * cam_dist
        cam_obj.location = center + offset
        cam_obj.rotation_euler = (center - cam_obj.location).normalized().to_track_quat("-Z", "Y").to_euler()
        out_path = os.path.join(args.output_dir, f"{label}.png")
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[QA] Rendered {out_path}")


if __name__ == "__main__":
    main()
