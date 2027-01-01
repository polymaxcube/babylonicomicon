---
name: babylon-9-core-and-webgpu
description: >-
  Babylon.js 9 modern APIs, WebGPU initialization/fallback, Audio Engine V2,
  LoadAssetContainerAsync lifecycle, ThinInstance GPU buffers, lighting budgets,
  and performance rules. Use whenever writing, migrating, debugging, or optimizing
  Babylon.js 9 scenes, loaders, shaders, audio, or WebGPU rendering.
---

# Babylon.js 9 Core & WebGPU Engineering Skill

Use this skill for all Babylon.js 9 TypeScript/Vite game code. It prevents outdated v5–v8 habits and WebGPU runtime traps.

## 0. Documentation & Type Verification (Mandatory)

1. **Query Context7 first** when using unfamiliar, version-sensitive, or newly added Babylon.js 9 APIs (WebGPU, Audio V2, Havok, WebXR, NodeMaterial, Compute Shaders):
   - Library ID: `/websites/doc_babylonjs` (official docs) or `/babylonjs/documentation`.
   - Keep each `query-docs` call focused on **one concept** with `language: "TypeScript"`.
2. **Verify exact signatures in `node_modules/@babylonjs/`**:
   - Before guessing parameter order or option names, check the installed `.d.ts` files (`@babylonjs/core`, `@babylonjs/gui`, `@babylonjs/havok`, `@babylonjs/loaders`).
3. **Never guess deprecated v5–v8 signatures** when a v9 API exists.

---

## 1. Legacy v5–v8 → Babylon.js 9 Quick Migration Map

| Avoid (Legacy / Trap) | Use in Babylon.js 9 |
|---|---|
| `SceneLoader.ImportMeshAsync("", root, file, scene)` | `ImportMeshAsync(url, scene, options)` or `LoadAssetContainerAsync(url, scene, options)` |
| `SceneLoader.LoadAssetContainerAsync("", root, file, scene)` | `LoadAssetContainerAsync(url, scene, options)` |
| `new Sound(...)` (Audio V1) | `CreateAudioEngineAsync()` → `await audioEngine.unlockAsync()` → `CreateSoundAsync` / `CreateStreamingSoundAsync` |
| `new WebGPUEngine(canvas)` without `initAsync()` | Check `await WebGPUEngine.IsSupportedAsync`, call `await engine.initAsync()`, fall back to `new Engine(canvas, true)` |
| Mutating `mesh.rotation` on a glTF mesh while `rotationQuaternion` is set | Set `mesh.rotationQuaternion = null` first, or rotate via quaternions |
| Calling `CreateScreenshotUsingRenderTarget*` during live gameplay | Render into an isolated offscreen scene/RTT; Babylon screenshot helpers fake render size and can shrink live GUI |
| Sharing one baked GLB geometry across multiple `ThinInstance` prototypes | Call `mesh.makeGeometryUnique()` **before** `bakeCurrentTransformIntoVertices()` |

---

## 2. WebGPU Engine Initialization & Fallback

Always size the canvas before creating the GPU context (a `0×0` buffer can remain black). Babylon.js cannot swap an existing engine/scene between WebGPU and WebGL at runtime — choose the backend once before constructing scenes.

```ts
import { AbstractEngine, Engine, WebGPUEngine } from "@babylonjs/core";

function isMobilePhoneGpu(): boolean {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    return /Android|iPhone|iPad|iPod/i.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export async function createBabylonEngine(
    canvas: HTMLCanvasElement,
    opts?: { forceWebGL?: boolean; xrCompatible?: boolean }
): Promise<AbstractEngine> {
    const canTryWebGPU =
        !opts?.forceWebGL &&
        !isMobilePhoneGpu() &&
        (await WebGPUEngine.IsSupportedAsync);

    if (canTryWebGPU) {
        const webgpu = new WebGPUEngine(canvas, {
            doNotHandleContextLost: true,
            stencil: true,
            powerPreference: "high-performance",
            xrCompatible: Boolean(opts?.xrCompatible),
        });
        try {
            await webgpu.initAsync();
            return webgpu;
        } catch (err) {
            webgpu.dispose();
            console.warn("[Engine] WebGPU init failed; falling back to WebGL2:", err);
        }
    }

    return new Engine(canvas, true, { stencil: true }, true);
}
```

- **WebXR note:** On WebGPU XR, also verify `WebXRSessionManager.IsSessionSupportedAsync("immersive-vr")` and `WebXRSessionManager.IsWebGPUXRSupported`, or support a `?forceWebGL=1` / `?webxr=1` fallback flag.
- **Mobile note:** Many mobile browsers advertise WebGPU while stalling on complex shaders — defaulting phones to WebGL2 avoids black-screen freezes.

---

## 3. Asset Loading, Instancing & Zero-Leak Disposal

Import `@babylonjs/loaders/glTF` once at application startup so `.glb` / `.gltf` loaders register.

```ts
import "@babylonjs/loaders/glTF";
import { LoadAssetContainerAsync, Scene } from "@babylonjs/core";

export async function loadReusableModel(url: string, scene: Scene) {
    const container = await LoadAssetContainerAsync(url, scene, {
        pluginOptions: {
            gltf: { skipMaterials: false },
        },
    });

    // Guard against async loads resolving after a fast scene switch
    if (scene.isDisposed) {
        container.dispose();
        return null;
    }

    scene.onDisposeObservable.addOnce(() => container.dispose());
    return container;
}
```

### Instantiating & glTF Transform Rules
- Use `container.instantiateModelsToScene((name) => \`${prefix}_${name}\`, cloneMaterials, { doNotInstantiate })` to spawn repeated characters/props without re-downloading `.glb` files.
- **Disposing a spawned instance:** Stop and dispose its `animationGroups`, skeletons, and root nodes when despawning; dispose the shared `AssetContainer` only on scene teardown.
- **glTF root (`__root__`) gotcha:** Babylon wraps right-handed glTF imports under `__root__` with `rotationQuaternion` and inverted `scaling.z`. Never blindly overwrite `.rotation` without clearing `rotationQuaternion = null`, and be aware of negative Z scale when baking transforms (`overrideMaterialSideOrientation` may be needed after `bakeCurrentTransformIntoVertices()`).

---

## 4. Audio Engine V2 (Babylon.js 9 Standard)

Always use Audio Engine V2 (`@babylonjs/core`) instead of legacy `new Sound(...)`. Browsers suspend WebAudio until user gesture, so **create sounds first and unlock cleanly via `unlockAsync()`**.

```ts
import {
    CreateAudioEngineAsync,
    CreateSoundAsync,
    CreateStreamingSoundAsync,
    AbstractMesh,
} from "@babylonjs/core";

const audioEngine = await CreateAudioEngineAsync();

// Short SFX (buffered in memory)
const swingSfx = await CreateSoundAsync("swing", "sounds/swing.mp3", {
    volume: 0.8,
}, audioEngine);

// Spatial 3D sound — set spatialEnabled: true up front to avoid first-play hitch
const beaconSfx = await CreateSoundAsync("beacon", "sounds/hum.mp3", {
    spatialEnabled: true,
    loop: true,
}, audioEngine);

// Long background music (streamed)
const bgm = await CreateStreamingSoundAsync("bgm", "sounds/ambience.mp3", {
    loop: true,
    volume: 0.35,
}, audioEngine);

export function attachAndStartAudio(targetMesh: AbstractMesh): void {
    beaconSfx.spatial.attach(targetMesh);
    void audioEngine.unlockAsync().then(() => {
        bgm.play();
        beaconSfx.play();
    });
}
```

- Pass the `AudioEngineV2` instance explicitly when managing multiple audio controllers, and dispose sounds/engine cleanly when tearing down audio managers.

---

## 5. WebGPU Lighting, ThinInstances & Shaders

### Lighting Budget (`<= 4` Active Lights per Mesh)
- Keep global active scene lights **≤ 4** and clamp `mat.maxSimultaneousLights = 4` on `PBRMaterial` and `StandardMaterial` to stay within WebGPU uniform/binding limits and keep fragment shaders fast.
- Pool temporary impact/explosion lights (e.g., 1 reusable `PointLight` idling at `intensity = 0`) instead of dynamically spawning lights per hit.

### High-FPS `ThinInstance` Rules (Critical for WebGPU)
- Batch hundreds of static/semi-static meshes (crates, props, foliage) into **1 draw call per material variant** using `ThinInstance`:
  ```ts
  const matrices = new Float32Array(count * 16);
  // Fill each 16-float slice via mat.copyToArray(matrices, i * 16)
  prototype.thinInstanceSetBuffer("matrix", matrices, 16, false);
  // After updating slots in-place:
  prototype.thinInstanceBufferUpdated("matrix");
  ```
- **WebGPU Geometry Collision Trap:** When building multiple material variants from one loaded GLB `AssetContainer`, ALWAYS call **`mesh.makeGeometryUnique()`** BEFORE `mesh.bakeCurrentTransformIntoVertices()` and `Mesh.MergeMeshes(...)`. Mutating shared `Geometry` across variants corrupts `Geometry.uniqueId` thin-instance buffers on WebGPU.
- Hide destroyed thin instances in O(1) by writing a zero-scale matrix (`Matrix.Scaling(0, 0, 0)`) into their 16-float slot and calling `thinInstanceBufferUpdated("matrix")`.

### Shaders & Post-Process Safety
- For additive volumetric beams/holograms (`ShaderMaterial` with `Constants.ALPHA_ADD`), set `disableDepthWrite = true` and compute camera-facing Fresnel fade so beams never clip harshly through characters.
- When applying `BlurPostProcess` behind pause/modal UI, place the sharp overlay on its own `AdvancedDynamicTexture` with `ui.layer.applyPostProcess = false` so the 3D scene blurs while the menu stays razor-sharp.

---

## 6. Performance & Runtime Discipline

- **Shadows:**
  - Static architecture: bake once with `shadowGen.getShadowMap()!.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE`.
  - Dynamic spotlights: gate shadow map size (`512`–`1024`) by graphics quality profile and use `usePercentageCloserFiltering = true` + `ShadowGenerator.QUALITY_LOW`.
- **Skeletal Animation LOD:** Throttle distant animated characters (`<22 m` full rate, `22–38 m` 30 Hz, `>38 m` 15 Hz) to cut skinning CPU load in crowded scenes.
- **Zero-Overhead Telemetry:** Only allocate `SceneInstrumentation` / `EngineInstrumentation` while an in-game perf overlay is open, and `dispose()` them immediately when closed.
- **Lazy Boot:** Dynamically `import()` heavy optional modules (WASM physics/navmesh, multiplayer clients, secondary scenes) only when entering scenes that need them.

---

## 7. Pre-Completion Verification Checklist

Before finishing any Babylon.js 9 feature or refactor:
1. Run `npx tsc --noEmit` — zero TypeScript errors.
2. Confirm no legacy `new Sound(...)` or deprecated 4-arg `SceneLoader.*` calls were introduced.
3. Confirm every new scene/material stays within `<= 4` active lights and disposes its `AssetContainer`s, textures, observers, and DOM listeners on `scene.onDisposeObservable`.
4. Confirm any new `ThinInstance` prototype cloned from a GLB calls `makeGeometryUnique()` before vertex baking.
