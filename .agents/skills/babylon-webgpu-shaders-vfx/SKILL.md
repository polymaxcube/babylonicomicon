---
name: babylon-webgpu-shaders-vfx
description: >-
  Babylon.js 9 WebGPU-safe shaders and VFX: dual-backend GLSL ShaderMaterial,
  native WGSL ShadersStoreWGSL + UBOs, NodeMaterial loading, volumetric/Fresnel
  beams, GPUParticleSystem with CPU fallback (maxActiveParticleCount), scoped
  GlowLayer, and sharp GUI over BlurPostProcess. Use whenever authoring custom
  shaders, particles, volumetric lights, shields, glow, or post-process VFX.
---

# Babylon.js 9 WebGPU Shaders & VFX Skill

Use this skill whenever writing custom shaders, volumetric beams, particles, glow effects, or post-processing in Babylon.js 9. Everything here is designed to run cleanly on **both WebGPU and WebGL2** without shader compile crashes or FPS drops.

## 0. Verification Rule

1. For advanced WGSL compute shaders, custom `MaterialPluginBase`, or `RenderGraph` / `NodeMaterial` blocks, query Context7 (`/websites/doc_babylonjs`, `language: "TypeScript"`).
2. Confirm exact option types in `node_modules/@babylonjs/core/Materials/` and `node_modules/@babylonjs/core/Particles/`.

---

## 1. Choosing the Right Shader Path

| Approach | Runs on WebGL2 + WebGPU? | When to Use |
|---|---|---|
| **GLSL `ShaderMaterial` (`ShaderStore.ShadersStore`)** | **Yes** (Babylon auto-compiles GLSL → WGSL on WebGPU) | **Default choice** for beams, shields, floor halos, dissolves, holograms |
| **Native WGSL `ShaderMaterial` (`ShaderLanguage.WGSL` + `ShadersStoreWGSL`)** | **WebGPU only** (must branch to GLSL on WebGL2) | Storage buffers, compute-shader consumers, WebGPU-exclusive effects |
| **`NodeMaterial` (`ParseFromFileAsync`)** | **Yes** (auto-targets active backend) | Complex PBR/stylized shaders authored in NME; ship `.json` locally rather than remote snippet IDs |

---

## 2. Dual-Backend WebGPU-Safe `ShaderMaterial` (Fresnel Beams & Shields)

Write clean `precision highp float` GLSL with explicit `attribute`, `uniform`, and `varying` declarations so Babylon's WebGPU transpiler converts it cleanly with zero errors:

```ts
import { Constants, Scene, ShaderMaterial, ShaderStore, Vector3 } from "@babylonjs/core";

const SHADER_ID = "fresnelBeacon";

function ensureFresnelShader(): void {
    if (!ShaderStore.ShadersStore[`${SHADER_ID}VertexShader`]) {
        ShaderStore.ShadersStore[`${SHADER_ID}VertexShader`] = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main(void) {
    vUv = uv;
    vec4 wp = world * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize((world * vec4(normal, 0.0)).xyz);
    gl_Position = viewProjection * wp;
}`;
    }

    if (!ShaderStore.ShadersStore[`${SHADER_ID}FragmentShader`]) {
        ShaderStore.ShadersStore[`${SHADER_ID}FragmentShader`] = `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
uniform vec3 uCameraPos;
uniform float uTime;
uniform float uAlpha;
void main(void) {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(uCameraPos - vWorldPos);
    // Inverse-Fresnel: soft bright core, zero hard cylinder silhouette at grazing angles
    float softCore = pow(abs(dot(N, V)), 2.2);
    float heightFade = pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.08, vUv.y);
    float shimmer = 0.85 + 0.15 * sin(vUv.y * 18.0 - uTime * 4.5);
    float a = softCore * heightFade * shimmer * uAlpha;
    vec3 col = mix(vec3(0.10, 0.96, 0.55), vec3(0.52, 1.0, 0.82), 1.0 - vUv.y);
    gl_FragColor = vec4(col * a, a);
}`;
    }
}

export function createBeaconMaterial(scene: Scene): ShaderMaterial {
    ensureFresnelShader();
    const mat = new ShaderMaterial(
        "beaconMat",
        scene,
        { vertex: SHADER_ID, fragment: SHADER_ID },
        {
            attributes: ["position", "normal", "uv"],
            uniforms: ["world", "viewProjection", "uCameraPos", "uTime", "uAlpha"],
            needAlphaBlending: true,
        }
    );
    mat.alphaMode = Constants.ALPHA_ADD;
    mat.backFaceCulling = true;
    mat.disableDepthWrite = true; // Mandatory for additive volumetric beams/holograms
    mat.setVector3("uCameraPos", Vector3.Zero());
    mat.setFloat("uTime", 0);
    mat.setFloat("uAlpha", 0.35);
    return mat;
}
```

### Volumetric & Shield Polish Tips
- **Volumetric light cones / beacons:** Use **inverse Fresnel** (`pow(abs(dot(N, V)), 2.2)`) + top/bottom `smoothstep` fade so cylinder/cone edges vanish softly. Fade `uAlpha` down smoothly as the hero approaches so beams never slice harshly through the player silhouette.
- **Force fields / energy shields:** Flip to **rim Fresnel** (`pow(1.0 - abs(dot(N, V)), 2.5)`) so edges glow crisply while the center remains transparent.
- Always guard `ShaderStore.ShadersStore[...]` registration with `if (!...)` so scene restarts remain idempotent.

---

## 3. Native WGSL `ShaderMaterial` (WebGPU-Only Path)

When writing native WGSL (check `scene.getEngine().isWebGPU` first and provide a GLSL fallback for WebGL2):
1. Store shaders in **`ShaderStore.ShadersStoreWGSL`** (not `ShadersStore`).
2. Pass **`shaderLanguage: ShaderLanguage.WGSL`** and **`uniformBuffers: ["Scene", "Mesh"]`**.
3. Include `#include<sceneUboDeclaration>` and `#include<meshUboDeclaration>` to access `scene.viewProjection` and `mesh.world`.
4. **Trap:** Do **not** include `"color"` in `attributes` if you use vertex colors in WGSL — Babylon injects it automatically and duplicating it causes an error.

```ts
import { Scene, ShaderLanguage, ShaderMaterial, ShaderStore } from "@babylonjs/core";

ShaderStore.ShadersStoreWGSL["myWgslVertexShader"] = `
#include<sceneUboDeclaration>
#include<meshUboDeclaration>
attribute position : vec3<f32>;
attribute uv : vec2<f32>;
varying vUV : vec2<f32>;

@vertex
fn main(input : VertexInputs) -> FragmentInputs {
    vertexOutputs.position = scene.viewProjection * mesh.world * vec4<f32>(vertexInputs.position, 1.0);
    vertexOutputs.vUV = vertexInputs.uv;
}
`;

ShaderStore.ShadersStoreWGSL["myWgslFragmentShader"] = `
varying vUV : vec2<f32>;

@fragment
fn main(input : FragmentInputs) -> FragmentOutputs {
    fragmentOutputs.color = vec4<f32>(fragmentInputs.vUV, 0.6, 1.0);
}
`;

export function createNativeWgslMaterial(scene: Scene): ShaderMaterial {
    return new ShaderMaterial(
        "wgslMat",
        scene,
        { vertex: "myWgsl", fragment: "myWgsl" },
        {
            attributes: ["position", "uv"],
            uniformBuffers: ["Scene", "Mesh"],
            shaderLanguage: ShaderLanguage.WGSL,
        }
    );
}
```

---

## 4. `NodeMaterial` Production Loading

- In production games, export NME graphs to `public/shaders/*.json` and load via `NodeMaterial.ParseFromFileAsync(name, url, scene)` rather than relying on external `ParseFromSnippetAsync` network calls.
- Guard async resolution with `if (scene.isDisposed) { mat.dispose(); return null; }`.

---

## 5. `GPUParticleSystem` with Automatic CPU Fallback

Use `GPUParticleSystem` for dense ambient dust, sparks, fire, or rain (thousands of particles at near-zero CPU cost), falling back to `ParticleSystem` when unsupported:

```ts
import {
    Color4,
    GPUParticleSystem,
    type IParticleSystem,
    ParticleSystem,
    Scene,
    Texture,
    Vector3,
} from "@babylonjs/core";

export function createVfxParticles(
    name: string,
    scene: Scene,
    textureUrl: string,
    capacity = 600
): IParticleSystem {
    const ps: IParticleSystem = GPUParticleSystem.IsSupported
        ? new GPUParticleSystem(
              name,
              { capacity, randomTextureSize: 1024, emitRateControl: true },
              scene
          )
        : new ParticleSystem(name, Math.min(capacity, 250), scene);

    if (ps instanceof GPUParticleSystem) {
        // Babylon 9: use maxActiveParticleCount (activeParticleCount is deprecated)
        ps.maxActiveParticleCount = capacity;
    }

    ps.particleTexture = new Texture(textureUrl, scene);
    ps.emitter = Vector3.Zero();
    ps.minLifeTime = 0.4;
    ps.maxLifeTime = 1.1;
    ps.emitRate = 120;
    ps.color1 = new Color4(1.0, 0.78, 0.35, 0.9);
    ps.color2 = new Color4(1.0, 0.42, 0.12, 0.8);
    ps.colorDead = new Color4(0.2, 0.05, 0.0, 0.0);
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    return ps;
}
```

### Particle Best Practices
- **Pool bursts** (muzzle flashes, impacts, crate splinters) instead of constructing and disposing a new particle system on every hit.
- Always pass `disposeTexture` carefully on teardown (`ps.dispose(false)` if multiple pooled systems share one cached `Texture`; `ps.dispose(true)` if owned exclusively).
- Use `emitRateControl: true` on `GPUParticleSystem` when you want particle density to match `emitRate * maxLifeTime` cleanly like CPU particles.

---

## 6. `GlowLayer` & Post-Process Hygiene

### Scoping `GlowLayer` (Avoid Full-Scene Overdraw & Bleed)
- Never leave `GlowLayer` unrestricted across a large scene unless intended — scope it tightly with `addIncludedOnlyMesh(mesh)` (or exclude foreground heroes with `addExcludedMesh(mesh)`):
  ```ts
  const glow = new GlowLayer("vfxGlow", scene, {
      mainTextureFixedSize: 512, // Fixed size keeps blur cost stable on 4K/HiDPI screens
      blurKernelSize: 32,
  });
  glow.intensity = 0.65;
  glow.addIncludedOnlyMesh(reactorCoreMesh);
  ```
- **Depth-bleed warning:** `GlowLayer` bloom can bleed over foreground characters in front of bright beacons. For walkable floor portals or close-range beacons, prefer a depth-tested additive Fresnel `ShaderMaterial` over `GlowLayer`.

### Frosted-Glass `BlurPostProcess` Behind Pause / Modal UI
To blur the live 3D scene behind a pause menu while keeping text razor-sharp:
1. Create a dedicated `AdvancedDynamicTexture` for the modal and set **`ui.layer.applyPostProcess = false`**.
2. Attach separable H/V `BlurPostProcess` passes to `scene.activeCamera` only while the menu is open, and **dispose every pass** immediately on close and on scene teardown so zero post-process cost remains during gameplay.

---

## 7. Pre-Completion Verification Checklist

1. `npx tsc --noEmit` passes with zero errors.
2. Every custom shader works on both WebGPU and WebGL2 (either via clean GLSL `ShadersStore` or explicit `engine.isWebGPU` WGSL/GLSL branching).
3. Additive beams/particles set `disableDepthWrite = true` and `isPickable = false` so they never block raycasts or depth-occlude geometry behind them.
4. `GPUParticleSystem` uses `maxActiveParticleCount` (not deprecated `activeParticleCount`), checks `GPUParticleSystem.IsSupported`, and disposes cleanly on scene teardown.
5. `GlowLayer` uses fixed texture sizing (`mainTextureFixedSize`) and explicit inclusion/exclusion lists; temporary `BlurPostProcess` passes are disposed when closed.
