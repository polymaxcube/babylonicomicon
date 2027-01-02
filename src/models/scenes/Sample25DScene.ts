import {
  AbstractEngine,
  Camera,
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  FreeCamera,
  GlowLayer,
  GPUParticleSystem,
  HemisphericLight,
  Material,
  Matrix,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PBRMaterial,
  PointLight,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import levelData from "@/data/maps/sample25dLevel.json";
import ledgeSheetData from "@/data/characters/schoolgirlLedgeSheet.json";
import { SpriteSheetAnimator } from "@/models/2d/SpriteSheetAnimator";
import { buildGlassPlatformSystem } from "@/models/2d/GlassPlatformBuilder";
import {
  LedgeController,
  type LedgeInput,
  type LedgePhysicsIO,
  type LedgeSheetConfig,
} from "@/models/2d/LedgeController";

interface BoxPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  vx?: number;
  vy?: number;
}

interface MovingPlatformRuntime extends BoxPlatform {
  root: TransformNode;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
  phase: number;
}

interface EnemyRuntime {
  mesh: Mesh;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: number;
  alive: boolean;
}

interface ShardRuntime {
  mesh: Mesh;
  baseY: number;
  x: number;
  collected: boolean;
}

interface GhostTrail {
  mesh: Mesh;
  mat: StandardMaterial;
  tex: Texture;
  life: number;
}

type HeroAnimClip =
  | "idle"
  | "run"
  | "jumpRise"
  | "jumpApex"
  | "fall"
  | "dashStart"
  | "dashBurst"
  | "land"
  | "victory";

const SCHOOLGIRL_CLIPS = {
  idle: { frames: [[0, 0], [1, 0], [2, 0], [3, 0]], fps: 4.5, loop: true },
  // True 8-frame alternating left/right Richard Williams run cycle (Row 1 = Step R, Row 2 = Step L)
  run: {
    frames: [
      [0, 1], [1, 1], [2, 1], [3, 1],
      [0, 2], [1, 2], [2, 2], [3, 2],
    ],
    fps: 12.5,
    loop: true,
  },
  jumpRise: { frames: [[0, 3]], fps: 1, loop: false },
  jumpApex: { frames: [[1, 3]], fps: 1, loop: false },
  fall: { frames: [[2, 3], [3, 3]], fps: 6.5, loop: true },
  dashStart: { frames: [[0, 4]], fps: 1, loop: false },
  dashBurst: { frames: [[1, 4]], fps: 1, loop: false },
  land: { frames: [[2, 4]], fps: 1, loop: false },
  victory: { frames: [[3, 4]], fps: 1, loop: false },
} as const;

/**
 * Soft radial ground-contact shadow texture to anchor the 2D sprite onto 3D platforms.
 */
function createContactShadowTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("heroContactShadowTex", 64, scene, false);
  tex.hasAlpha = true;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 64, 64);
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, "rgba(4, 6, 12, 0.72)");
  grad.addColorStop(0.55, "rgba(4, 6, 12, 0.34)");
  grad.addColorStop(1, "rgba(4, 6, 12, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  tex.update(true);
  return tex;
}

function createSoftParticleTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("emberParticleTex", 32, scene, false);
  const ctx = tex.getContext();
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,220,160,0.65)");
  grad.addColorStop(1, "rgba(255,120,60,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  tex.update(true);
  return tex;
}

function syncOrthoBounds(camera: FreeCamera, engine: AbstractEngine, halfH = 6.2): void {
  const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
  camera.orthoTop = halfH;
  camera.orthoBottom = -halfH;
  camera.orthoLeft = -halfH * aspect;
  camera.orthoRight = halfH * aspect;
}

/**
 * Playable HD-2D / 2.5D showcase ("Grimoire Crypt") demonstrating:
 * - Lit pixel-art sprite hero on a real 3D WebGPU dungeon diorama
 * - 1-draw-call ThinInstance stone platforms, arches, and foreground parallax pillars
 * - Tight platformer game feel: Coyote Time, Jump Buffering, Variable Jump, Double Jump, Dash
 * - Live [O] camera toggle between 2.5D Perspective and Pure 2D Orthographic
 * - Strictly <= 4 active lights per mesh (WebGPU safe) + scoped GlowLayer + GPUParticleSystem
 */
export async function createSample25DScene(
  engine: AbstractEngine,
  _canvas: HTMLCanvasElement
): Promise<Scene> {
  const scene = new Scene(engine);
  scene.metadata = { type: "GrimoireCrypt_2.5D" };
  scene.clearColor = new Color4(0.03, 0.04, 0.07, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.04, 0.05, 0.09);
  scene.fogDensity = 0.024;

  // Release pointer lock when entering 2.5D mode
  if (typeof document !== "undefined" && document.pointerLockElement) {
    document.exitPointerLock?.();
  }

  // Camera: HD-2D shallow perspective (toggleable live to Pure 2D Orthographic with [O])
  const camera = new FreeCamera("cam25d", new Vector3(levelData.spawn.x, 3.4, -14.8), scene);
  camera.fov = 0.54;
  camera.minZ = 0.2;
  camera.maxZ = 80;
  camera.setTarget(new Vector3(levelData.spawn.x, 1.8, 0));
  scene.activeCamera = camera;

  let isOrtho2D = false;
  const onResize = () => {
    if (isOrtho2D) syncOrthoBounds(camera, engine);
  };
  window.addEventListener("resize", onResize);

  // Strictly 4-light WebGPU-safe lighting rig:
  // 1) Cool moonlit ambient  2) Directional moon key  3) Dynamic torch light  4) Hero staff aura
  const hemi = new HemisphericLight("moonAmbient", new Vector3(0, 1, -0.3), scene);
  hemi.intensity = 0.55;
  hemi.diffuse = new Color3(0.55, 0.68, 0.92);
  hemi.groundColor = new Color3(0.11, 0.09, 0.14);

  const moonDir = new DirectionalLight("moonKey", new Vector3(-0.35, -0.85, 0.55), scene);
  moonDir.intensity = 0.95;
  moonDir.diffuse = new Color3(0.76, 0.85, 1.0);

  const torchLight = new PointLight("nearestTorchLight", new Vector3(levelData.spawn.x, 2.2, -0.8), scene);
  torchLight.diffuse = new Color3(1.0, 0.56, 0.24);
  torchLight.intensity = 2.6;
  torchLight.range = 14;

  const staffLight = new PointLight("heroStaffLight", new Vector3(levelData.spawn.x, 2.0, -0.9), scene);
  staffLight.diffuse = new Color3(0.32, 0.96, 0.72);
  staffLight.intensity = 1.4;
  staffLight.range = 8.5;

  // Tightly scoped GlowLayer (fixed 512 texture so 4K/HiDPI never slows down)
  const glow = new GlowLayer("cryptGlow", scene, {
    mainTextureFixedSize: 512,
    blurKernelSize: 28,
  });
  glow.intensity = 0.72;

  // Shared PBR diorama materials (capped to maxSimultaneousLights = 4)
  const stoneMat = new PBRMaterial("cryptStoneMat", scene);
  stoneMat.albedoColor = new Color3(0.22, 0.25, 0.31);
  stoneMat.roughness = 0.86;
  stoneMat.metallic = 0.08;
  stoneMat.maxSimultaneousLights = 4;

  const bgArchMat = new PBRMaterial("bgArchMat", scene);
  bgArchMat.albedoColor = new Color3(0.13, 0.15, 0.20);
  bgArchMat.roughness = 0.92;
  bgArchMat.metallic = 0.04;
  bgArchMat.maxSimultaneousLights = 4;

  const fgPillarMat = new PBRMaterial("fgPillarMat", scene);
  fgPillarMat.albedoColor = new Color3(0.05, 0.06, 0.09);
  fgPillarMat.roughness = 0.95;
  fgPillarMat.metallic = 0.02;
  fgPillarMat.maxSimultaneousLights = 4;

  const runeRedMat = new PBRMaterial("runeRedMat", scene);
  runeRedMat.albedoColor = new Color3(0.75, 0.16, 0.14);
  runeRedMat.emissiveColor = new Color3(0.88, 0.18, 0.12);
  runeRedMat.roughness = 0.35;
  runeRedMat.maxSimultaneousLights = 4;

  const shardMat = new PBRMaterial("soulShardMat", scene);
  shardMat.albedoColor = new Color3(0.28, 0.98, 0.76);
  shardMat.emissiveColor = new Color3(0.18, 0.88, 0.62);
  shardMat.roughness = 0.25;
  shardMat.metallic = 0.2;
  shardMat.maxSimultaneousLights = 4;

  const padMat = new PBRMaterial("jumpPadMat", scene);
  padMat.albedoColor = new Color3(0.95, 0.72, 0.22);
  padMat.emissiveColor = new Color3(0.65, 0.36, 0.05);
  padMat.roughness = 0.35;
  padMat.maxSimultaneousLights = 4;

  // --- AAA 5-Layer Tempered Emerald Glass Platforms (Recessed Plinth + Steel Ribs + Custom Glass Shader + Rim Glow) ---
  const staticPlatforms: BoxPlatform[] = levelData.platforms.map((p) => ({ ...p }));
  const glassPlatforms = buildGlassPlatformSystem(scene, staticPlatforms, glow);

  // --- Background Layer (Z = +4.2..+7.5 m): Gothic Pillars, Arches & Crimson Moon Windows ---
  const bgWall = MeshBuilder.CreatePlane("cryptBackdrop", { width: 92, height: 26 }, scene);
  bgWall.position.set(12, 3.5, 8.2);
  bgWall.material = bgArchMat;
  bgWall.freezeWorldMatrix();

  const pillarProto = MeshBuilder.CreateBox("bgPillarProto", { width: 1.5, height: 18, depth: 1.6 }, scene);
  pillarProto.material = bgArchMat;
  const bgCount = 12;
  const bgMats = new Float32Array(bgCount * 16);
  for (let i = 0; i < bgCount; i++) {
    const px = -20 + i * 6.4;
    Matrix.Translation(px, 2.5, 4.4 + (i % 2) * 0.9).copyToArray(bgMats, i * 16);
  }
  pillarProto.thinInstanceSetBuffer("matrix", bgMats, 16, true);
  pillarProto.freezeWorldMatrix();

  const roseProto = MeshBuilder.CreateTorus("crimsonMoonWindow", { diameter: 3.1, thickness: 0.24, tessellation: 20 }, scene);
  roseProto.material = runeRedMat;
  const roseCount = 6;
  const roseMats = new Float32Array(roseCount * 16);
  for (let i = 0; i < roseCount; i++) {
    Matrix.RotationX(Math.PI * 0.5)
      .multiply(Matrix.Translation(-13.6 + i * 12.8, 5.2, 6.8))
      .copyToArray(roseMats, i * 16);
  }
  roseProto.thinInstanceSetBuffer("matrix", roseMats, 16, true);
  roseProto.freezeWorldMatrix();
  glow.addIncludedOnlyMesh(roseProto);

  // --- Foreground Parallax Layer (Z = -2.7 m): Silhouetted Framing Columns ---
  const fgProto = MeshBuilder.CreateBox("fgParallaxProto", { width: 0.85, height: 14, depth: 0.85 }, scene);
  fgProto.material = fgPillarMat;
  fgProto.isPickable = false;
  const fgXs = [-16.5, -0.4, 16.8, 31.8, 42.5];
  const fgMats = new Float32Array(fgXs.length * 16);
  fgXs.forEach((fx, i) => {
    Matrix.Translation(fx, -4.6 + (i % 2) * 0.5, -2.7).copyToArray(fgMats, i * 16);
  });
  fgProto.thinInstanceSetBuffer("matrix", fgMats, 16, true);
  fgProto.freezeWorldMatrix();

  // --- Torch Braziers (Visuals + 1 Dynamic Light Tracking Nearest Torch) ---
  const torchFlameMat = new PBRMaterial("torchFlameMat", scene);
  torchFlameMat.albedoColor = new Color3(1.0, 0.65, 0.2);
  torchFlameMat.emissiveColor = new Color3(1.0, 0.48, 0.1);
  torchFlameMat.roughness = 0.2;
  torchFlameMat.maxSimultaneousLights = 4;

  const torchFlames: Mesh[] = [];
  for (let i = 0; i < levelData.torches.length; i++) {
    const t = levelData.torches[i];
    const post = MeshBuilder.CreateCylinder(`torchPost_${i}`, { diameterTop: 0.22, diameterBottom: 0.12, height: 1.5, tessellation: 8 }, scene);
    post.position.set(t.x, t.y - 0.75, 1.35);
    post.material = stoneMat;
    post.freezeWorldMatrix();

    const flame = MeshBuilder.CreateSphere(`torchFlame_${i}`, { diameter: 0.38, segments: 8 }, scene);
    flame.position.set(t.x, t.y + 0.12, 1.35);
    flame.material = torchFlameMat;
    glow.addIncludedOnlyMesh(flame);
    torchFlames.push(flame);
  }

  // --- Moving Floating Tempered Glass Sky-Bridges ---
  const movingPlatforms: MovingPlatformRuntime[] = levelData.movingPlatforms.map((mp, idx) => {
    const root = glassPlatforms.createMovingDeck(`movingGlassPlat_${idx}`, mp.w, mp.h);
    root.position.set(mp.x1, mp.y1, 0);
    return {
      root,
      x: mp.x1,
      y: mp.y1,
      w: mp.w,
      h: mp.h,
      vx: 0,
      vy: 0,
      x1: mp.x1,
      y1: mp.y1,
      x2: mp.x2,
      y2: mp.y2,
      speed: mp.speed,
      phase: idx * 1.4,
    };
  });

  // --- Arcane Jump Pads ---
  const jumpPadMeshes = levelData.jumpPads.map((jp, idx) => {
    const pad = MeshBuilder.CreateBox(`jumpPad_${idx}`, { width: 1.35, height: 0.22, depth: 1.5 }, scene);
    pad.position.set(jp.x, jp.y, 0);
    pad.material = padMat;
    glow.addIncludedOnlyMesh(pad);
    return { mesh: pad, x: jp.x, y: jp.y };
  });

  // --- Emerald Soul Shards (Collectibles) ---
  const shards: ShardRuntime[] = levelData.shards.map((s, idx) => {
    const mesh = MeshBuilder.CreatePolyhedron(`soulShard_${idx}`, { type: 1, size: 0.32 }, scene);
    mesh.position.set(s.x, s.y, 0);
    mesh.material = shardMat;
    glow.addIncludedOnlyMesh(mesh);
    return { mesh, x: s.x, baseY: s.y, collected: false };
  });

  // --- Patrolling Crimson Sentinel Wisps (Stomp from above or dash past!) ---
  const enemies: EnemyRuntime[] = levelData.enemies.map((e, idx) => {
    const mesh = MeshBuilder.CreatePolyhedron(`sentinel_${idx}`, { type: 0, size: 0.48 }, scene);
    mesh.position.set(e.x, e.y, 0);
    mesh.material = runeRedMat;
    glow.addIncludedOnlyMesh(mesh);
    return {
      mesh,
      x: e.x,
      y: e.y,
      minX: e.minX,
      maxX: e.maxX,
      speed: e.speed,
      dir: 1,
      alive: true,
    };
  });

  // --- Ancient Extraction Grimoire Portal ---
  const portalOuter = MeshBuilder.CreateTorus("portalRing", { diameter: 2.6, thickness: 0.22, tessellation: 28 }, scene);
  portalOuter.position.set(levelData.portal.x, levelData.portal.y, 0.2);
  portalOuter.rotation.x = Math.PI * 0.5;
  portalOuter.material = shardMat;
  glow.addIncludedOnlyMesh(portalOuter);

  const portalCore = MeshBuilder.CreateDisc("portalCore", { radius: 1.12, tessellation: 24 }, scene);
  portalCore.position.set(levelData.portal.x, levelData.portal.y, 0.25);
  const portalCoreMat = new StandardMaterial("portalCoreMat", scene);
  portalCoreMat.emissiveColor = new Color3(0.16, 0.72, 0.52);
  portalCoreMat.alpha = 0.52;
  portalCoreMat.backFaceCulling = false;
  portalCore.material = portalCoreMat;
  glow.addIncludedOnlyMesh(portalCore);

  // --- Floating Ambient Crypt Embers (GPUParticleSystem with CPU Fallback) ---
  const particleTex = createSoftParticleTexture(scene);
  const embers: GPUParticleSystem | ParticleSystem = GPUParticleSystem.IsSupported
    ? new GPUParticleSystem("cryptEmbers", { capacity: 320, randomTextureSize: 512, emitRateControl: true }, scene)
    : new ParticleSystem("cryptEmbers", 140, scene);
  if (embers instanceof GPUParticleSystem) {
    embers.maxActiveParticleCount = 320;
  }
  embers.particleTexture = particleTex;
  embers.emitter = new Vector3(12, -1, 1.8);
  embers.minEmitBox = new Vector3(-28, 0, -2);
  embers.maxEmitBox = new Vector3(30, 1, 4);
  embers.minSize = 0.08;
  embers.maxSize = 0.22;
  embers.minLifeTime = 2.4;
  embers.maxLifeTime = 5.0;
  embers.emitRate = 55;
  embers.direction1 = new Vector3(-0.4, 0.9, 0);
  embers.direction2 = new Vector3(0.5, 1.8, 0);
  embers.color1 = new Color4(1.0, 0.52, 0.2, 0.85);
  embers.color2 = new Color4(0.35, 0.98, 0.74, 0.75);
  embers.colorDead = new Color4(0.1, 0.05, 0.05, 0);
  embers.blendMode = ParticleSystem.BLENDMODE_ADD;
  embers.start();

  // --- Lit HD-2D Thai Student Uniform Heroine (4x5 Atlas with 8-Frame Alternating Run Cycle) ---
  const heroSheetTex = new Texture(
    "./textures/schoolgirl_spritesheet.png?v=3",
    scene,
    true, // noMipmap: keeps crisp anime outlines & collar stripes sharp at any zoom
    true, // invertY: Babylon standard (row 0 = top of PNG)
    Texture.BILINEAR_SAMPLINGMODE
  );
  heroSheetTex.hasAlpha = true;
  heroSheetTex.anisotropicFilteringLevel = 4;

  const animator = new SpriteSheetAnimator<HeroAnimClip>(
    heroSheetTex,
    4,
    5,
    SCHOOLGIRL_CLIPS,
    "idle",
    1024,
    1280
  );

  const heroMat = new StandardMaterial("schoolgirlSpriteMat", scene);
  heroMat.diffuseTexture = heroSheetTex;
  heroMat.useAlphaFromDiffuseTexture = true;
  heroMat.transparencyMode = Material.MATERIAL_ALPHATEST;
  heroMat.alphaCutOff = 0.42;
  heroMat.emissiveColor = new Color3(0.24, 0.24, 0.29);
  heroMat.specularColor = new Color3(0.06, 0.06, 0.08);
  heroMat.backFaceCulling = false;
  heroMat.maxSimultaneousLights = 4;

  const heroHalfW = 0.42;
  const heroHalfH = 0.88;
  // Square 1:1 plane matching the 256x256 uniform grid cells (zero aspect distortion)
  const heroPlaneSize = 2.26;
  // Bottom-center pivot locked strictly at shoe contact point (PAD_BOTTOM = 10px / 256px)
  const footAnchorOffsetY = heroPlaneSize * (0.5 - 10 / 256);
  const heroPivot = new TransformNode("schoolgirlHeroPivot", scene);
  const heroMesh = MeshBuilder.CreatePlane(
    "schoolgirlHeroSprite",
    { width: heroPlaneSize, height: heroPlaneSize },
    scene
  );
  heroMesh.parent = heroPivot;
  heroMesh.position.set(0, footAnchorOffsetY, 0);
  heroMesh.material = heroMat;

  // Dedicated 4x4 Ledge Grab & Mantling Spritesheet + Controller (shared across 2.5D & Pure 2D!)
  const ledgeCfg = ledgeSheetData as unknown as LedgeSheetConfig;
  const ledgeSheetTex = new Texture(
    ledgeCfg.texture,
    scene,
    true, // noMipmap for crisp outlines
    true, // invertY standard
    Texture.BILINEAR_SAMPLINGMODE
  );
  ledgeSheetTex.hasAlpha = true;
  ledgeSheetTex.anisotropicFilteringLevel = 4;
  const ledge = new LedgeController(ledgeSheetTex, ledgeCfg, {
    planeSize: heroPlaneSize,
    footAnchorOffsetY,
    heroHalfW,
    heroHalfH,
  });

  // Soft 3D ground contact shadow disc beneath the heroine's feet (HD-2D grounding)
  const contactShadowTex = createContactShadowTexture(scene);
  const contactShadowMat = new StandardMaterial("heroContactShadowMat", scene);
  contactShadowMat.diffuseTexture = contactShadowTex;
  contactShadowMat.useAlphaFromDiffuseTexture = true;
  contactShadowMat.disableLighting = true;
  contactShadowMat.emissiveColor = new Color3(0, 0, 0);
  contactShadowMat.backFaceCulling = false;
  contactShadowMat.zOffset = -1;
  const heroShadow = MeshBuilder.CreateDisc("heroContactShadow", { radius: 0.56, tessellation: 20 }, scene);
  heroShadow.rotation.x = Math.PI * 0.5;
  heroShadow.material = contactShadowMat;
  heroShadow.isPickable = false;

  // Subtle mirrored reflection of the heroine shimmering inside the glossy glass floor!
  const heroReflectMat = new StandardMaterial("heroGlassReflectMat", scene);
  heroReflectMat.diffuseTexture = heroSheetTex;
  heroReflectMat.useAlphaFromDiffuseTexture = true;
  heroReflectMat.emissiveColor = new Color3(0.32, 0.78, 0.72);
  heroReflectMat.disableLighting = true;
  heroReflectMat.backFaceCulling = false;
  heroReflectMat.alpha = 0.22;
  const heroReflectMesh = MeshBuilder.CreatePlane(
    "heroGlassReflection",
    { width: heroPlaneSize, height: heroPlaneSize },
    scene
  );
  heroReflectMesh.material = heroReflectMat;
  heroReflectMesh.isPickable = false;
  heroReflectMesh.alphaIndex = 2;

  // Player state (tight 2D/2.5D platformer physics)
  let px = levelData.spawn.x;
  let py = levelData.spawn.y;
  let vx = 0;
  let vy = 0;
  let facing = 1;
  let grounded = false;
  let coyoteTimer = 0;
  let jumpBufferTimer = 0;
  let airJumpsLeft = 1;
  let dashTimer = 0;
  let dashCooldown = 0;
  let landTimer = 0;
  let squashStretch = 0;
  let shakeAmp = 0;
  let animTime = 0;
  let collectedCount = 0;
  let cleared = false;
  let ledgeJumpQueued = false;
  let ledgeClimbQueued = false;
  let ledgeDropQueued = false;
  const ghosts: GhostTrail[] = [];

  const keys = new Set<string>();
  const promptEl = document.getElementById("interactPrompt");
  const statusBanner = (text: string | null) => {
    if (!promptEl) return;
    if (text) {
      promptEl.textContent = text;
      promptEl.classList.remove("hidden");
    } else {
      promptEl.classList.add("hidden");
    }
  };

  const resetPlayer = () => {
    px = levelData.spawn.x;
    py = levelData.spawn.y;
    vx = 0;
    vy = 0;
    facing = 1;
    grounded = false;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    airJumpsLeft = 1;
    dashTimer = 0;
    dashCooldown = 0;
    landTimer = 0;
    squashStretch = 0;
    cleared = false;
    collectedCount = 0;
    ledgeJumpQueued = false;
    ledgeClimbQueued = false;
    ledgeDropQueued = false;
    ledge.reset();
    heroMat.diffuseTexture = heroSheetTex;
    heroReflectMat.diffuseTexture = heroSheetTex;
    animator.play("idle", true);
    for (const s of shards) {
      s.collected = false;
      s.mesh.setEnabled(true);
    }
    for (const e of enemies) {
      e.alive = true;
      e.mesh.setEnabled(true);
    }
    statusBanner(`2.5D Grimoire Crypt · Shards: 0 / ${shards.length} · Press [O] to toggle 2.5D / Pure 2D`);
  };

  const spawnDashGhost = () => {
    const gm = MeshBuilder.CreatePlane(
      "dashGhost",
      { width: heroPlaneSize, height: heroPlaneSize },
      scene
    );
    const footY = py - heroHalfH + 0.11;
    // Place dash afterimage slightly BEHIND the heroine (+Z away from camera at Z=-14.8)
    gm.position.set(px, footY + footAnchorOffsetY, 0.08);
    gm.scaling.x = facing;

    // Clone shares the underlying GPU texture buffer while freezing this frame's exact UV cell
    const usingLedge = ledge.isUsingLedgeSheet;
    const ghostTex = (usingLedge ? ledge.texture : heroSheetTex).clone();
    const uv = usingLedge ? ledge.getCurrentUvFrame() : animator.getCurrentUvFrame();
    ghostTex.uScale = uv.uScale;
    ghostTex.vScale = uv.vScale;
    ghostTex.uOffset = uv.uOffset;
    ghostTex.vOffset = uv.vOffset;

    const gmat = new StandardMaterial("dashGhostMat", scene);
    gmat.diffuseTexture = ghostTex;
    gmat.useAlphaFromDiffuseTexture = true;
    gmat.emissiveColor = new Color3(0.32, 0.96, 0.78);
    gmat.disableLighting = true;
    gmat.alpha = 0.52;
    gmat.backFaceCulling = false;
    gm.material = gmat;
    ghosts.push({ mesh: gm, mat: gmat, tex: ghostTex, life: 0.22 });
  };

  const triggerJump = () => {
    jumpBufferTimer = 0.13;
  };

  const triggerDash = () => {
    if (dashCooldown > 0 || dashTimer > 0) return;
    dashTimer = 0.15;
    dashCooldown = 0.52;
    vy = 0;
    vx = facing * 17.5;
    shakeAmp = Math.max(shakeAmp, 0.08);
    spawnDashGhost();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code);
    if (ledge.isPhysicsLocked) {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        ledgeJumpQueued = true;
      } else if ((e.code === "KeyW" || e.code === "ArrowUp") && !e.repeat) {
        e.preventDefault();
        ledgeClimbQueued = true;
      } else if ((e.code === "KeyS" || e.code === "ArrowDown") && !e.repeat) {
        e.preventDefault();
        ledgeDropQueued = true;
      } else if (e.code === "KeyR" && !e.repeat) {
        resetPlayer();
      } else if (e.code === "KeyO" && !e.repeat) {
        isOrtho2D = !isOrtho2D;
        if (isOrtho2D) {
          camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
          syncOrthoBounds(camera, engine);
        } else {
          camera.mode = Camera.PERSPECTIVE_CAMERA;
        }
        statusBanner(
          `${isOrtho2D ? "Pure 2D Orthographic" : "2.5D HD-2D Perspective"} · Shards: ${collectedCount} / ${shards.length}`
        );
      }
      return;
    }

    if ((e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp") && !e.repeat) {
      e.preventDefault();
      triggerJump();
    } else if ((e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyK") && !e.repeat) {
      triggerDash();
    } else if (e.code === "KeyR" && !e.repeat) {
      resetPlayer();
    } else if (e.code === "KeyO" && !e.repeat) {
      isOrtho2D = !isOrtho2D;
      if (isOrtho2D) {
        camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
        syncOrthoBounds(camera, engine);
      } else {
        camera.mode = Camera.PERSPECTIVE_CAMERA;
      }
      statusBanner(
        `${isOrtho2D ? "Pure 2D Orthographic" : "2.5D HD-2D Perspective"} · Shards: ${collectedCount} / ${shards.length}`
      );
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    // Variable jump height: releasing jump early snaps hop shorter
    if ((e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp") && vy > 4.5) {
      vy *= 0.52;
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  resetPlayer();

  // Camera smooth tracking state + reusable scratch vectors (zero per-frame GC)
  let camX = px;
  let camY = py + 1.6;
  let ghostSpawnAcc = 0;
  const heroFootVec = new Vector3();
  const camTargetVec = new Vector3();

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.04, Math.max(0.001, engine.getDeltaTime() / 1000));
    animTime += dt;

    // 1. Update moving platforms & record frame velocity for platform carry
    for (const mp of movingPlatforms) {
      const prevX = mp.x;
      const prevY = mp.y;
      const t = 0.5 + 0.5 * Math.sin(animTime * mp.speed + mp.phase);
      mp.x = mp.x1 + (mp.x2 - mp.x1) * t;
      mp.y = mp.y1 + (mp.y2 - mp.y1) * t;
      mp.vx = (mp.x - prevX) / dt;
      mp.vy = (mp.y - prevY) / dt;
      mp.root.position.set(mp.x, mp.y, 0);
    }

    const allPlatforms: BoxPlatform[] = [...staticPlatforms, ...movingPlatforms];

    // 2. Player horizontal movement, Dash, Jump & Ledge-Grab Synchronization
    let moveDir = 0;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) moveDir -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) moveDir += 1;

    const ledgeInput: LedgeInput = {
      moveDir,
      holdUp: keys.has("KeyW") || keys.has("ArrowUp"),
      holdDown: keys.has("KeyS") || keys.has("ArrowDown"),
      jumpPressed: ledgeJumpQueued,
      climbPressed: ledgeClimbQueued,
      dropPressed: ledgeDropQueued,
    };
    ledgeJumpQueued = false;
    ledgeClimbQueued = false;
    ledgeDropQueued = false;

    if (dashCooldown > 0) dashCooldown -= dt;

    if (!ledge.isPhysicsLocked) {
      if (moveDir !== 0 && dashTimer <= 0) facing = moveDir;

      if (dashTimer > 0) {
        dashTimer -= dt;
        ghostSpawnAcc += dt;
        if (ghostSpawnAcc >= 0.045) {
          ghostSpawnAcc = 0;
          spawnDashGhost();
        }
      } else {
        const targetVx = moveDir * 7.4;
        const accel = grounded ? 58 : 34;
        if (vx < targetVx) vx = Math.min(targetVx, vx + accel * dt);
        else if (vx > targetVx) vx = Math.max(targetVx, vx - accel * dt);
      }

      // 3. Coyote Time + Jump Buffer + Double Jump + Crisp Fall Gravity
      coyoteTimer = grounded ? 0.12 : Math.max(0, coyoteTimer - dt);
      jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);

      if (jumpBufferTimer > 0) {
        if (coyoteTimer > 0) {
          vy = 11.4;
          grounded = false;
          coyoteTimer = 0;
          jumpBufferTimer = 0;
          landTimer = 0;
          squashStretch = 0.08;
        } else if (airJumpsLeft > 0) {
          vy = 10.4;
          airJumpsLeft--;
          jumpBufferTimer = 0;
          landTimer = 0;
          squashStretch = 0.09;
          spawnDashGhost();
        }
      }

      if (dashTimer <= 0) {
        const grav = vy < 0 ? -34.0 : -24.0;
        vy = Math.max(-22, vy + grav * dt);
      }

      // 4. Swept 2D AABB Collision Resolution (X then Y)
      px += vx * dt;
      for (const p of allPlatforms) {
        const overlapY = Math.abs(py - p.y) < heroHalfH + p.h * 0.5 - 0.04;
        if (!overlapY) continue;
        const minDx = heroHalfW + p.w * 0.5;
        const dx = px - p.x;
        if (Math.abs(dx) < minDx) {
          px = dx >= 0 ? p.x + minDx : p.x - minDx;
          vx = 0;
        }
      }

      const wasGrounded = grounded;
      grounded = false;
      py += vy * dt;
      for (const p of allPlatforms) {
        const overlapX = Math.abs(px - p.x) < heroHalfW + p.w * 0.5 - 0.06;
        if (!overlapX) continue;
        const minDy = heroHalfH + p.h * 0.5;
        const dy = py - p.y;
        if (Math.abs(dy) < minDy) {
          if (dy >= 0 && vy <= (p.vy ?? 0) + 0.5) {
            py = p.y + minDy;
            if (!wasGrounded && vy < -4.5) {
              landTimer = 0.11;
              squashStretch = -0.08;
            }
            if (!wasGrounded && vy < -10) shakeAmp = Math.max(shakeAmp, 0.07);
            vy = 0;
            grounded = true;
            airJumpsLeft = 1;
            if (p.vx) px += p.vx * dt;
          } else if (dy < 0 && vy > 0) {
            py = p.y - minDy;
            vy = 0;
          }
        }
      }

      // Jump pads
      for (const jp of jumpPadMeshes) {
        if (Math.abs(px - jp.x) < 0.95 && Math.abs(py - heroHalfH - jp.y) < 0.55 && vy <= 1.5) {
          vy = 16.4;
          grounded = false;
          airJumpsLeft = 1;
          shakeAmp = Math.max(shakeAmp, 0.11);
        }
      }

      // Respawn on pit fall
      if (py < levelData.killY) {
        resetPlayer();
        return;
      }
    }

    // 4b. Ledge Grab detection & 5-state hand-anchored ledge controller (shared by 2.5D & Pure 2D!)
    const prevLedgeState = ledge.currentState;
    const physIO: LedgePhysicsIO = { px, py, vx, vy, facing, grounded, airJumpsLeft };
    if (ledge.tryGrab(physIO, allPlatforms, ledgeInput, dashTimer > 0)) {
      shakeAmp = Math.max(shakeAmp, 0.045);
      statusBanner(`Ledge Grab · [W] Climb · [Space] Ledge Jump · [S] Drop · Shards: ${collectedCount} / ${shards.length}`);
    }
    const ledgeVisual = ledge.update(dt, physIO, ledgeInput, (sh, ghost) => {
      shakeAmp = Math.max(shakeAmp, sh);
      if (ghost) spawnDashGhost();
    });
    if (prevLedgeState !== "none" && ledge.currentState === "none" && !cleared) {
      statusBanner(
        `${isOrtho2D ? "Pure 2D Orthographic" : "2.5D HD-2D Perspective"} · Shards: ${collectedCount} / ${shards.length}`
      );
    }
    px = physIO.px;
    py = physIO.py;
    vx = physIO.vx;
    vy = physIO.vy;
    facing = physIO.facing;
    grounded = physIO.grounded;
    airJumpsLeft = physIO.airJumpsLeft;

    // 5. Shards, Patrolling Sentinels, and Extraction Portal
    for (const s of shards) {
      if (s.collected) continue;
      s.mesh.rotation.y += dt * 2.2;
      s.mesh.position.y = s.baseY + Math.sin(animTime * 3.0 + s.x) * 0.14;
      if (Math.hypot(px - s.x, py - s.mesh.position.y) < 1.05) {
        s.collected = true;
        s.mesh.setEnabled(false);
        collectedCount++;
        shakeAmp = Math.max(shakeAmp, 0.05);
        statusBanner(`Soul Shard Collected! (${collectedCount} / ${shards.length})`);
      }
    }

    for (const e of enemies) {
      if (!e.alive) continue;
      e.x += e.dir * e.speed * dt;
      if (e.x >= e.maxX) {
        e.x = e.maxX;
        e.dir = -1;
      } else if (e.x <= e.minX) {
        e.x = e.minX;
        e.dir = 1;
      }
      e.mesh.position.set(e.x, e.y + Math.sin(animTime * 4 + e.x) * 0.08, 0);
      e.mesh.rotation.y += dt * 2.4;

      const dx = Math.abs(px - e.x);
      const dy = py - e.y;
      if (dx < 0.85 && Math.abs(dy) < 1.05) {
        if (vy < -1.0 && dy > 0.25) {
          // Stomp sentinel!
          e.alive = false;
          e.mesh.setEnabled(false);
          vy = 10.6;
          airJumpsLeft = 1;
          shakeAmp = Math.max(shakeAmp, 0.12);
          statusBanner(`Sentinel Banished! · Shards: ${collectedCount} / ${shards.length}`);
        } else if (dashTimer <= 0) {
          shakeAmp = Math.max(shakeAmp, 0.16);
          resetPlayer();
          return;
        }
      }
    }

    portalOuter.rotation.z += dt * 1.4;
    if (!cleared && Math.hypot(px - levelData.portal.x, py - levelData.portal.y) < 1.55) {
      cleared = true;
      shakeAmp = 0.14;
      statusBanner(
        `CRYPT CLEARED! (${collectedCount}/${shards.length} Shards) · Press [R] to Replay or [F3] for WebGPU Perf`
      );
    }

    // 6. Animate heroine (dedicated ledge sheet OR preserved 20-frame base locomotion sheet)
    if (landTimer > 0) landTimer = Math.max(0, landTimer - dt);
    squashStretch *= Math.exp(-14 * dt);

    const footY = py - heroHalfH + 0.11;
    let syScale = 1;
    let sxScale = 1;

    if (ledgeVisual.useLedgeSheet) {
      if (heroMat.diffuseTexture !== ledge.texture) {
        heroMat.diffuseTexture = ledge.texture;
        heroReflectMat.diffuseTexture = ledge.texture;
      }
      heroPivot.position.set(ledgeVisual.pivotX, ledgeVisual.pivotY, 0);
      heroPivot.scaling.set(ledgeVisual.facing, 1, 1);
    } else {
      if (heroMat.diffuseTexture !== heroSheetTex) {
        heroMat.diffuseTexture = heroSheetTex;
        heroReflectMat.diffuseTexture = heroSheetTex;
      }
      let nextClip: HeroAnimClip = "idle";
      if (dashTimer > 0) {
        nextClip = dashTimer > 0.11 ? "dashStart" : "dashBurst";
      } else if (!grounded) {
        if (vy > 2.8) nextClip = "jumpRise";
        else if (vy >= -2.4) nextClip = "jumpApex";
        else nextClip = "fall";
      } else if (cleared && Math.abs(vx) < 0.6) {
        nextClip = "victory";
      } else if (landTimer > 0 && Math.abs(vx) < 2.2) {
        nextClip = "land";
      } else if (Math.abs(vx) > 0.55) {
        nextClip = "run";
      }
      animator.play(nextClip);
      // Scale run cycle playback speed smoothly with horizontal velocity to prevent foot-sliding
      const animSpeed = nextClip === "run" ? Math.max(0.55, Math.min(1.15, Math.abs(vx) / 7.4)) : 1;
      animator.update(dt, animSpeed);

      const idleBreath = nextClip === "idle" ? Math.sin(animTime * 3.1) * 0.012 : 0;
      syScale = 1 + squashStretch + idleBreath;
      sxScale = 1 - squashStretch * 0.65 - idleBreath * 0.4;
      heroPivot.position.set(px, footY, 0);
      heroPivot.scaling.set(facing * sxScale, syScale, 1);
    }

    // Project soft contact shadow + glossy glass floor reflection onto the highest platform below
    let shadowGroundY = -Infinity;
    let shadowEdgeMargin = 0;
    for (const p of allPlatforms) {
      const distFromEdge = p.w * 0.5 - Math.abs(px - p.x);
      if (distFromEdge >= -0.15) {
        const surfY = p.y + p.h * 0.5 + 0.135;
        if (surfY <= footY + 0.2 && surfY > shadowGroundY) {
          shadowGroundY = surfY;
          shadowEdgeMargin = distFromEdge;
        }
      }
    }
    if (shadowGroundY > -Infinity && ledgeVisual.shadowFactor > 0.05) {
      const hAbove = Math.max(0, footY - shadowGroundY);
      const sScale = Math.max(0.32, 1 - hAbove * 0.13);
      heroShadow.setEnabled(true);
      heroShadow.position.set(px, shadowGroundY, 0);
      heroShadow.scaling.set(sScale * 1.15, sScale * 0.55, 1);
      contactShadowMat.alpha = Math.max(0.14, 0.72 - hAbove * 0.14) * ledgeVisual.shadowFactor;

      // Show subtle upside-down mirror reflection inside the glass top when standing/running safely over deck
      const edgeFade = Math.max(0, Math.min(1, shadowEdgeMargin / 0.55));
      const heightFade = Math.max(0, 1 - hAbove * 0.65);
      const reflectAlpha =
        (isOrtho2D || ledgeVisual.suppressTopReflection ? 0 : 0.26) * edgeFade * heightFade;
      if (reflectAlpha > 0.02) {
        heroReflectMesh.setEnabled(true);
        const reflectScaleY = 0.48;
        heroReflectMesh.position.set(
          px,
          shadowGroundY - footAnchorOffsetY * reflectScaleY - hAbove * 0.42 - 0.02,
          0.03
        );
        heroReflectMesh.scaling.set(facing * sxScale, -reflectScaleY * syScale, 1);
        heroReflectMat.alpha = reflectAlpha;
      } else {
        heroReflectMesh.setEnabled(false);
      }
    } else {
      heroShadow.setEnabled(false);
      heroReflectMesh.setEnabled(false);
    }

    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i];
      g.life -= dt;
      if (g.life <= 0) {
        g.mesh.dispose();
        g.mat.dispose();
        g.tex.dispose();
        ghosts.splice(i, 1);
      } else {
        g.mat.alpha = (g.life / 0.22) * 0.48;
      }
    }

    // 7. Dynamic pooled torch light + staff light + flickering flames (strictly 4 lights total!)
    let nearestTorch = levelData.torches[0];
    let nearestDist = Infinity;
    for (let i = 0; i < levelData.torches.length; i++) {
      const t = levelData.torches[i];
      const f = torchFlames[i];
      const flick = 0.92 + Math.sin(animTime * 11 + i * 2.1) * 0.12;
      f.scaling.set(flick, flick * 1.18, flick);
      const d = Math.abs(px - t.x);
      if (d < nearestDist) {
        nearestDist = d;
        nearestTorch = t;
      }
    }
    torchLight.position.set(nearestTorch.x, nearestTorch.y + 0.2, -0.5);
    torchLight.intensity = 2.45 + Math.sin(animTime * 13) * 0.28;
    staffLight.position.set(px + facing * 0.45, py + 0.35, -0.85);

    // 8. Smooth Look-Ahead HD-2D Camera + Micro Screen Shake
    const lookAheadX = px + facing * 2.0;
    const targetCamY = Math.max(1.2, py + 1.55);
    const smooth = 1 - Math.exp(-6.5 * dt);
    camX += (lookAheadX - camX) * smooth;
    camY += (targetCamY - camY) * smooth;

    let sx = 0;
    let sy = 0;
    if (shakeAmp > 0.002) {
      sx = (Math.random() * 2 - 1) * shakeAmp;
      sy = (Math.random() * 2 - 1) * shakeAmp;
      shakeAmp *= Math.exp(-12 * dt);
    }

    const camZ = isOrtho2D ? -18.0 : -14.8;
    camera.position.set(camX + sx, camY + (isOrtho2D ? 0 : 1.15) + sy, camZ);
    camTargetVec.set(camX + sx * 0.35, camY - 0.15 + sy * 0.35, 0);
    camera.setTarget(camTargetVec);

    // Update glass shader dynamic reflections (camera angle, heroine foot halo, torch shimmer)
    heroFootVec.set(px, footY, 0);
    glassPlatforms.update(camera.position, heroFootVec, torchLight.position, animTime);
  });

  scene.onDisposeObservable.add(() => {
    window.removeEventListener("resize", onResize);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    for (const g of ghosts) {
      g.mesh.dispose();
      g.mat.dispose();
      g.tex.dispose();
    }
    glassPlatforms.dispose();
    ledge.dispose();
    heroReflectMesh.dispose();
    heroReflectMat.dispose();
    embers.dispose();
    particleTex.dispose();
    heroSheetTex.dispose();
    contactShadowTex.dispose();
    glow.dispose();
  });

  return scene;
}
