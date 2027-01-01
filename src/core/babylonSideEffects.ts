/**
 * Explicit Babylon.js 9 side-effect registrations required when `@babylonjs/core` barrel
 * imports are rewritten to leaf modules by `scripts/babylonTreeShakePlugin.mjs` in production.
 *
 * Registers WebGL2 & WebGPU engine extensions (dynamic textures, render targets, compute,
 * queries), ThinInstances, GlowLayer / EffectLayer, Particles, Sprites, Havok Physics V2,
 * Shadows, Ray Picking, Collisions, Animations, and Audio without pulling unused heavy
 * subsystems (FlowGraph, FrameGraph, Gizmos, NodeMaterial, etc.).
 */
import "@babylonjs/core/Shaders/ShadersInclude/sceneFragmentDeclaration.js";
import "@babylonjs/core/Engines/Extensions/index.js";
import "@babylonjs/core/Engines/WebGPU/Extensions/index.js";
import "@babylonjs/core/Animations/animatable.js";
import "@babylonjs/core/Collisions/collisionCoordinator.js";
import "@babylonjs/core/Culling/ray.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js";
import "@babylonjs/core/Layers/layerSceneComponent.js";
import "@babylonjs/core/Layers/effectLayerSceneComponent.js";
import "@babylonjs/core/Particles/particleSystemComponent.js";
import "@babylonjs/core/Sprites/spriteSceneComponent.js";
import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent.js";
import "@babylonjs/core/Rendering/boundingBoxRenderer.js";
import "@babylonjs/core/Rendering/depthRendererSceneComponent.js";
import "@babylonjs/core/Rendering/outlineRenderer.js";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader.js";
import "@babylonjs/core/Materials/Textures/Loaders/ddsTextureLoader.js";
import "@babylonjs/core/Materials/Textures/Loaders/ktxTextureLoader.js";
import "@babylonjs/core/Loading/loadingScreen.js";
import "@babylonjs/core/Audio/audioSceneComponent.js";
import "@babylonjs/core/Physics/v2/physicsEngineComponent.js";
