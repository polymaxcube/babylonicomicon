---
name: babylon-perf-and-glb-opt
description: >-
  Measure-first performance optimization for Babylon.js + WebGPU games using the
  built-in [F3] RuntimePerfHud JSON telemetry loop, lossless-geometry GLB compression
  (WebP + KHR_mesh_quantization), Babylon tree-shaking, and 3-tier skeletal LOD.
---

# Babylon.js WebGPU Performance & Lossless GLB Optimization

**Rule #1: Never guess optimizations or blindly decimate hero geometry.** Measure first with `[F3]`, fix the real bottleneck, then lock the win with validation checks.

## 1. The `[F3]` Telemetry -> AI Surgical Fix Loop
The starter includes `src/core/RuntimePerfHud.ts`:
- **Zero overhead when hidden**: `SceneInstrumentation` and `EngineInstrumentation` are created only while visible and disposed immediately when closed.
- Open in-game with **`F3`** (or launch with `?perf=1`), play through heavy areas, and click **`EXPORT JSON`** (or press **`Shift+F3`** while pointer-locked).
- Feed that JSON report into your analysis and diagnose in priority order:
  1. `summary.peakMaxLightsOnMesh > 4` -> **CRITICAL WebGPU risk**. Scope accent lights via `includedOnlyMeshes`, bake static bounce into emissives/lightmaps, and assert `0` lights inside `.glb` files.
  2. `summary.peakDrawCalls > 350` -> Merge static meshes sharing a material, use `createInstance` / thin instances for foliage/props, freeze static world matrices (`mesh.freezeWorldMatrix()`), and freeze static materials (`mat.freeze()`).
  3. `summary.avgCpuAnimationsMs` high -> Apply **3-tier skeletal animation LOD** by distance to camera: `< 16 m` = 60 Hz, `16–32 m` = 30 Hz, `> 32 m` = 15 Hz (and pause offscreen animation groups).
  4. `sceneInspection.topActiveMeshesByTriangles` -> Inspect exact heavy meshes before touching topology.
  5. `spikes` with `shaderCompileCount > 0` -> Pre-warm materials/shaders during scene load rather than spawning new materials mid-combat.

## 2. Lossless-Geometry GLB Optimization (60%–98% Smaller, 0 Triangles Lost)
Run the built-in optimizer on any `.glb` file or folder:
```bash
node scripts/optimize-glb.mjs public/models --max-tex 1024 --webp-q 84
```
What it does without losing a single triangle, bone, or animation track:
- Strips `KHR_materials_transmission` (eliminates hidden full-scene opaque refraction render passes) and `KHR_materials_clearcoat`.
- Prunes strictly-unused `TEXCOORD_*` vertex attributes.
- Applies GPU-native **`KHR_mesh_quantization`** (`I8` normals, `U16` unit UVs, `U8` bone weights, `U16` indices) with **0 ms WASM decode cost**.
- Re-encodes embedded PNG / large JPEG textures into `EXT_texture_webp` (via `ffmpeg` when installed) and compacts orphaned `bufferViews`.

## 3. Initial Boot JS Budget
- Keep `scripts/babylonTreeShakePlugin.mjs` enabled in `vite.config.ts`.
- Dynamically `import(...)` optional heavy dependencies (multiplayer SDKs, auth/database clients, analytics, archive data) only after the first interactive frame renders.
- Keep `vite-plugin-compression` generating `.br` and `.gz` assets for static hosts.

## 4. Verification Gate
1. Run `node scripts/validate-glb.mjs public/models --strict` (when `.glb` models exist).
2. Run `npm run build` and check `dist/assets/` bundle sizes.
3. Capture a post-fix `[F3]` JSON report confirming improved `p95FrameMs`, `peakDrawCalls`, and `peakMaxLightsOnMesh <= 4`.
