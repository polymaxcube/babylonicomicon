/**
 * Explicit Babylon.js 9 side-effect registrations required when `@babylonjs/core` barrel
 * imports are rewritten to leaf modules by `scripts/babylonTreeShakePlugin.mjs` in production.
 *
 * Registers FileTools, WebGL2 & WebGPU engine extensions (dynamic/raw textures, render targets,
 * compute, queries), ThinInstances, InstancedMesh, GlowLayer / EffectLayer, CPU & GPU Particles
 * (WebGPU ComputeShaderParticleSystem + WebGL2ParticleSystem), Sprites, Havok Physics V2,
 * StandardMaterial, Shadows, Ray Picking, Collisions, Animations, and Audio without pulling
 * unused heavy subsystems (FlowGraph, FrameGraph, Gizmos, NodeMaterial, etc.).
 */
import "@babylonjs/core/Misc/fileTools.js";
import "@babylonjs/core/Misc/dumpTools.js";
import "@babylonjs/core/Shaders/ShadersInclude/sceneFragmentDeclaration.js";
import "@babylonjs/core/Engines/AbstractEngine/index.js";
import "@babylonjs/core/Engines/Extensions/index.js";
import "@babylonjs/core/Engines/WebGPU/Extensions/index.js";
import "@babylonjs/core/Materials/standardMaterial.js";
import "@babylonjs/core/Materials/imageProcessingConfiguration.js";
import "@babylonjs/core/Materials/colorCurves.js";
import "@babylonjs/core/Materials/fresnelParameters.js";
import "@babylonjs/core/Materials/Textures/cubeTexture.js";
import "@babylonjs/core/Materials/Textures/renderTargetTexture.js";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader.js";
import "@babylonjs/core/Materials/Textures/Loaders/ddsTextureLoader.js";
import "@babylonjs/core/Materials/Textures/Loaders/ktxTextureLoader.js";
import "@babylonjs/core/Cameras/universalCamera.js";
import "@babylonjs/core/Animations/animatable.js";
import "@babylonjs/core/Animations/animationRange.js";
import "@babylonjs/core/Collisions/collisionCoordinator.js";
import "@babylonjs/core/Culling/ray.js";
import "@babylonjs/core/Meshes/instancedMesh.js";
import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js";
import "@babylonjs/core/Layers/layerSceneComponent.js";
import "@babylonjs/core/Layers/effectLayerSceneComponent.js";
import "@babylonjs/core/Particles/particleSystemComponent.js";
import "@babylonjs/core/Particles/computeShaderParticleSystem.js";
import "@babylonjs/core/Particles/webgl2ParticleSystem.js";
import "@babylonjs/core/Sprites/spriteSceneComponent.js";
import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent.js";
import "@babylonjs/core/Rendering/boundingBoxRenderer.js";
import "@babylonjs/core/Rendering/depthRendererSceneComponent.js";
import "@babylonjs/core/Rendering/outlineRenderer.js";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent.js";
import "@babylonjs/core/Rendering/subSurfaceSceneComponent.js";
import "@babylonjs/core/Loading/loadingScreen.js";
import "@babylonjs/core/Buffers/buffer.js";
import "@babylonjs/core/Buffers/buffer.align.js";
import "@babylonjs/core/Audio/audioSceneComponent.js";
import "@babylonjs/core/Physics/joinedPhysicsEngineComponent.js";
import "@babylonjs/core/Physics/v2/physicsEngineComponent.js";
