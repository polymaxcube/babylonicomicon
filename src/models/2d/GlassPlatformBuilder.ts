import {
  Color3,
  Constants,
  GlowLayer,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShaderMaterial,
  ShaderStore,
  TransformNode,
  Vector3,
} from "@babylonjs/core";

export interface GlassPlatformSpec {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GlassPlatformSystem {
  /** Shared dual-backend GLSL glass ShaderMaterial (call update() each frame). */
  glassMaterial: ShaderMaterial;
  /** Call once per frame with camera pos, hero foot pos, nearest torch pos, and elapsed time. */
  update: (cameraPos: Vector3, heroFootPos: Vector3, torchPos: Vector3, timeSec: number) => void;
  /** Build a moving floating glass deck root (moves as a single TransformNode). */
  createMovingDeck: (name: string, w: number, h: number) => TransformNode;
  dispose: () => void;
}

const SHADER_ID = "babylonArchitecturalGlass";

function ensureGlassShader(): void {
  if (!ShaderStore.ShadersStore[`${SHADER_ID}VertexShader`]) {
    ShaderStore.ShadersStore[`${SHADER_ID}VertexShader`] = `
precision highp float;

attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;

uniform mat4 world;
uniform mat4 viewProjection;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec2 vUv;

void main(void) {
  vLocalPos = position;
  vUv = uv;
  vec4 wp = world * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize((world * vec4(normal, 0.0)).xyz);
  gl_Position = viewProjection * wp;
}
`;
  }

  if (!ShaderStore.ShadersStore[`${SHADER_ID}FragmentShader`]) {
    ShaderStore.ShadersStore[`${SHADER_ID}FragmentShader`] = `
precision highp float;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec2 vUv;

uniform vec3 uCameraPos;
uniform vec3 uHeroPos;
uniform vec3 uTorchPos;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;

// Lightweight procedural micro-frost grain (WebGPU & WebGL2 safe)
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main(void) {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Schlick Fresnel (IOR ~ 1.52 tempered architectural glass)
  float fresnel = 0.045 + 0.955 * pow(1.0 - ndv, 3.6);
  float isTop = step(0.55, N.y);

  // Core thick emerald float-glass palette
  vec3 deepJade = vec3(0.04, 0.24, 0.22);
  vec3 brightEmerald = vec3(0.16, 0.72, 0.62);
  vec3 crystalRim = vec3(0.58, 1.0, 0.88);
  vec3 moonSpec = vec3(0.76, 0.94, 1.0);
  vec3 torchWarm = vec3(1.0, 0.64, 0.28);

  vec3 col = deepJade;
  float alpha = 0.36;

  if (isTop > 0.5) {
    // --- TOP TEMPERED GLASS DECK FACE ---
    // Modular 1.5m world-space glass panel seams (matches internal steel ribs underneath!)
    float panelCoord = fract((vWorldPos.x + 0.75) / 1.5);
    float seamDist = min(panelCoord, 1.0 - panelCoord);
    float seamDark = 1.0 - smoothstep(0.0, 0.012, seamDist);
    float seamBevel = smoothstep(0.010, 0.022, seamDist) * (1.0 - smoothstep(0.022, 0.045, seamDist));

    // Perimeter top chamfer bevel highlight (local box spans -0.5..+0.5)
    float edgeX = max(0.0, abs(vLocalPos.x) - 0.475) / 0.025;
    float edgeZ = max(0.0, abs(vLocalPos.z) - 0.452) / 0.048;
    float borderBevel = clamp(max(edgeX, edgeZ), 0.0, 1.0);

    // View-dependent diagonal architectural glass reflection streaks
    vec3 R = reflect(-V, N);
    float diagPhase = vWorldPos.x * 0.48 + vWorldPos.z * 0.72 + R.x * 2.4;
    float streakA = pow(max(0.0, sin(diagPhase * 1.45)), 8.0);
    float streakB = pow(max(0.0, sin(diagPhase * 3.1 + 1.2)), 14.0) * 0.55;
    float skyBand = (streakA * 0.34 + streakB * 0.22) * (0.45 + 0.55 * fresnel);

    // Subtle etched micro-frost texture
    float frost = (hash21(floor(vWorldPos.xz * 26.0)) - 0.5) * 0.045;

    // Real-time directional moon specular reflection
    vec3 Lmoon = normalize(vec3(0.35, 0.85, -0.55));
    vec3 Hmoon = normalize(Lmoon + V);
    float specMoon = pow(max(0.0, dot(N, Hmoon)), 44.0) * 0.55;

    // Dynamic flickering torch reflection shimmer on the glossy glass surface
    vec3 toTorch = uTorchPos - vWorldPos;
    float torchDist = length(toTorch);
    float torchAtten = 1.0 / (1.0 + 0.075 * torchDist * torchDist);
    vec3 Htorch = normalize(normalize(toTorch) + V);
    float torchSpec = pow(max(0.0, dot(N, Htorch)), 26.0) * torchAtten * 1.25;
    float torchGlow = torchAtten * 0.22;

    // Subtle emerald resonance pool right beneath the heroine's shoes on the glass!
    vec2 heroDelta = vec2(vWorldPos.x - uHeroPos.x, (vWorldPos.z - uHeroPos.z) * 1.35);
    float heroDist = length(heroDelta);
    float heroHeightGap = abs(vWorldPos.y - uHeroPos.y);
    float heroOnDeck = exp(-heroHeightGap * 2.4);
    float heroPulse = 0.88 + 0.12 * sin(uTime * 3.6);
    float heroPool = exp(-heroDist * heroDist * 0.85) * heroOnDeck * heroPulse * 0.36;

    // Combine translucent body + grazing Fresnel + reflections + etched bevels
    col = mix(deepJade, brightEmerald, fresnel * 0.82 + borderBevel * 0.45);
    col += moonSpec * (skyBand + specMoon);
    col += crystalRim * (seamBevel * 0.26 + borderBevel * 0.36 + heroPool);
    col += torchWarm * (torchSpec + torchGlow);
    col += frost;
    col *= (1.0 - seamDark * 0.35);

    // Clearer when looking down through the deck so internal steel ribs & crypt depth show clearly,
    // crisper & more reflective at edges, panel seams, and specular streaks
    alpha = clamp(
      0.30 + fresnel * 0.46 + borderBevel * 0.34 + seamBevel * 0.14 + skyBand * 0.26 + torchSpec * 0.22,
      0.28,
      0.88
    );
  } else {
    // --- THICK CUT VERTICAL GLASS EDGE (Total Internal Reflection Cross-Section!) ---
    // Normalized vertical height across the laminated glass thickness (0 = bottom, 1 = top)
    float hNorm = clamp(vLocalPos.y + 0.5, 0.0, 1.0);

    // Laminated multi-ply glass strata: bright upper chamfer, deep jade core, bright inner lamina
    float topRim = smoothstep(0.76, 0.98, hNorm);
    float midPly = exp(-pow((hNorm - 0.52) * 10.0, 2.0)) * 0.34;
    float botRim = smoothstep(0.20, 0.0, hNorm) * 0.45;

    // Vertical panel joint notches along the front edge every 1.5m
    float panelCoord = fract((vWorldPos.x + 0.75) / 1.5);
    float seamDist = min(panelCoord, 1.0 - panelCoord);
    float edgeJoint = 1.0 - smoothstep(0.0, 0.015, seamDist);

    // Gliding specular highlight across the polished vertical glass edge
    float edgeGlint = pow(max(0.0, sin(vWorldPos.x * 0.9 - uCameraPos.x * 0.25 + hNorm * 2.2)), 10.0) * 0.28;

    // Torch rim catchlight along the thick cut edge
    float torchDist = length(uTorchPos - vWorldPos);
    float torchCatch = (1.0 / (1.0 + 0.09 * torchDist * torchDist)) * 0.35;

    // Hero proximity shimmer along the glass edge right beneath her feet
    float heroEdge = exp(-pow(vWorldPos.x - uHeroPos.x, 2.0) * 0.55) * exp(-abs(vWorldPos.y - uHeroPos.y) * 1.8) * 0.32;

    col = mix(vec3(0.05, 0.36, 0.32), brightEmerald, 0.42 + hNorm * 0.36);
    col += crystalRim * (topRim * 0.58 + midPly + botRim * 0.25 + heroEdge);
    col += moonSpec * edgeGlint;
    col += torchWarm * torchCatch;
    col *= (1.0 - edgeJoint * 0.38);

    // Thick cut edges of real glass trap light via TIR -> much brighter and denser than top face
    alpha = clamp(0.68 + topRim * 0.24 + fresnel * 0.16, 0.66, 0.94);
  }

  // Match Babylon EXP2 scene fog so distant glass platforms blend cleanly into the crypt
  float camDist = length(uCameraPos - vWorldPos);
  float fogFactor = exp(-pow(camDist * uFogDensity, 2.0));
  col = mix(uFogColor, col, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(col, alpha);
}
`;
  }
}

/**
 * Builds AAA 5-layer Architectural Tempered Emerald Glass platforms:
 * 1) Recessed dark slate/gunmetal plinth base (creates hollow deck cavity)
 * 2) Visible internal metallic I-beams & 1.5m cross-rib mullions (seen THROUGH the glass!)
 * 3) Thick tempered emerald glass deck via dual-backend GLSL ShaderMaterial (WebGPU + WebGL2)
 * 4) Razor-thin luminous jade front cut-glass chamfer highlight (scoped GlowLayer)
 * 5) Matching floating glass sky-bridges for moving platforms
 */
export function buildGlassPlatformSystem(
  scene: Scene,
  staticPlatforms: readonly GlassPlatformSpec[],
  glow: GlowLayer
): GlassPlatformSystem {
  ensureGlassShader();

  const glassMat = new ShaderMaterial(
    "architecturalGlassMat",
    scene,
    { vertex: SHADER_ID, fragment: SHADER_ID },
    {
      attributes: ["position", "normal", "uv"],
      uniforms: [
        "world",
        "viewProjection",
        "uCameraPos",
        "uHeroPos",
        "uTorchPos",
        "uFogColor",
        "uFogDensity",
        "uTime",
      ],
      needAlphaBlending: true,
    }
  );
  glassMat.alphaMode = Constants.ALPHA_COMBINE;
  glassMat.backFaceCulling = true;
  glassMat.disableDepthWrite = true; // Lets internal steel ribs & background depth show cleanly through glass
  glassMat.setVector3("uCameraPos", new Vector3(0, 3, -15));
  glassMat.setVector3("uHeroPos", Vector3.Zero());
  glassMat.setVector3("uTorchPos", Vector3.Zero());
  glassMat.setVector3("uFogColor", new Vector3(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b));
  glassMat.setFloat("uFogDensity", scene.fogDensity);
  glassMat.setFloat("uTime", 0);

  // Layer 1 material: Recessed dark slate architectural plinth
  const plinthMat = new PBRMaterial("glassPlinthMat", scene);
  plinthMat.albedoColor = new Color3(0.14, 0.17, 0.23);
  plinthMat.roughness = 0.78;
  plinthMat.metallic = 0.22;
  plinthMat.maxSimultaneousLights = 4;

  // Layer 2 material: Brushed dark-titanium internal steel truss ribs (glints underneath glass!)
  const steelMat = new PBRMaterial("glassInternalSteelMat", scene);
  steelMat.albedoColor = new Color3(0.28, 0.35, 0.42);
  steelMat.roughness = 0.36;
  steelMat.metallic = 0.72;
  steelMat.maxSimultaneousLights = 4;

  // Layer 4 material: Subtle luminous jade cut-glass chamfer highlight (total internal reflection lip)
  const rimGlowMat = new PBRMaterial("glassEdgeTirMat", scene);
  rimGlowMat.albedoColor = new Color3(0.32, 0.96, 0.80);
  rimGlowMat.emissiveColor = new Color3(0.22, 0.82, 0.68);
  rimGlowMat.roughness = 0.18;
  rimGlowMat.metallic = 0.1;
  rimGlowMat.maxSimultaneousLights = 4;

  const GLASS_THICKNESS = 0.24;
  const GLASS_DEPTH = 2.74;
  const TOP_SURFACE_EXTRA = 0.12; // Matches original collision & moss-trim top height!

  const plinthMatrices: Matrix[] = [];
  const steelMatrices: Matrix[] = [];
  const rimMatrices: Matrix[] = [];
  const glassMeshes: Mesh[] = [];

  for (let i = 0; i < staticPlatforms.length; i++) {
    const p = staticPlatforms[i];
    const topY = p.y + p.h * 0.5 + TOP_SURFACE_EXTRA;
    const glassCenterY = topY - GLASS_THICKNESS * 0.5;
    const glassBottomY = topY - GLASS_THICKNESS;
    const baseBottomY = p.y - p.h * 0.5;

    // 1. Recessed lower plinth (sits cleanly below the glass slab so the glass deck overhangs cleanly)
    const plinthH = Math.max(0.28, glassBottomY - baseBottomY - 0.04);
    const plinthCenterY = baseBottomY + plinthH * 0.5;
    plinthMatrices.push(
      Matrix.Scaling(Math.max(0.4, p.w - 0.22), plinthH, 2.18).multiply(
        Matrix.Translation(p.x, plinthCenterY, 0)
      )
    );

    // 2. Visible internal steel truss frame right inside/underneath the translucent emerald glass!
    const railY = glassBottomY - 0.01;
    // Front & back longitudinal steel support beams
    steelMatrices.push(
      Matrix.Scaling(p.w - 0.06, 0.09, 0.13).multiply(Matrix.Translation(p.x, railY, -1.10)),
      Matrix.Scaling(p.w - 0.06, 0.09, 0.13).multiply(Matrix.Translation(p.x, railY, 1.10))
    );
    // Left & right machined end-cap clamps gripping the thick glass edge
    steelMatrices.push(
      Matrix.Scaling(0.11, GLASS_THICKNESS + 0.04, GLASS_DEPTH + 0.04).multiply(
        Matrix.Translation(p.x - p.w * 0.5 - 0.01, glassCenterY - 0.01, 0)
      ),
      Matrix.Scaling(0.11, GLASS_THICKNESS + 0.04, GLASS_DEPTH + 0.04).multiply(
        Matrix.Translation(p.x + p.w * 0.5 + 0.01, glassCenterY - 0.01, 0)
      )
    );

    // Transverse steel cross-ribs aligned to the world-space 1.5m glass pane seams!
    const firstRib = Math.ceil((p.x - p.w * 0.5 + 0.35 + 0.75) / 1.5) * 1.5 - 0.75;
    for (let rx = firstRib; rx <= p.x + p.w * 0.5 - 0.35; rx += 1.5) {
      steelMatrices.push(
        Matrix.Scaling(0.08, 0.085, 2.28).multiply(Matrix.Translation(rx, railY + 0.015, 0))
      );
    }

    // 3. Thick tempered emerald glass slab (uses world-space GLSL glass shader!)
    const slab = MeshBuilder.CreateBox(
      `glassDeck_${i}`,
      { width: 1, height: 1, depth: 1 },
      scene
    );
    slab.scaling.set(p.w + 0.06, GLASS_THICKNESS, GLASS_DEPTH);
    slab.position.set(p.x, glassCenterY, 0);
    slab.material = glassMat;
    slab.alphaIndex = 1;
    slab.freezeWorldMatrix();
    glassMeshes.push(slab);

    // 4. Razor-sharp glowing cut-glass front chamfer highlight (top lip + subtle lower edge)
    rimMatrices.push(
      Matrix.Scaling(p.w - 0.08, 0.026, 0.032).multiply(
        Matrix.Translation(p.x, topY - 0.013, -GLASS_DEPTH * 0.5 - 0.004)
      ),
      Matrix.Scaling(p.w - 0.14, 0.018, 0.024).multiply(
        Matrix.Translation(p.x, glassBottomY + 0.014, -GLASS_DEPTH * 0.5 - 0.002)
      )
    );
  }

  const packThin = (name: string, mat: PBRMaterial, mats: Matrix[]): Mesh => {
    const proto = MeshBuilder.CreateBox(name, { size: 1 }, scene);
    proto.material = mat;
    const buf = new Float32Array(mats.length * 16);
    for (let i = 0; i < mats.length; i++) {
      mats[i].copyToArray(buf, i * 16);
    }
    proto.thinInstanceSetBuffer("matrix", buf, 16, true);
    proto.freezeWorldMatrix();
    return proto;
  };

  const plinthProto = packThin("glassPlinthProto", plinthMat, plinthMatrices);
  const steelProto = packThin("glassSteelTrussProto", steelMat, steelMatrices);
  const rimProto = packThin("glassEdgeRimProto", rimGlowMat, rimMatrices);
  glow.addIncludedOnlyMesh(rimProto);

  const extraNodes: TransformNode[] = [];

  const createMovingDeck = (name: string, w: number, h: number): TransformNode => {
    const root = new TransformNode(name, scene);
    extraNodes.push(root);

    const topLocalY = h * 0.5 + 0.06;
    const glassThick = Math.min(0.22, h * 0.42);
    const deckDepth = 2.38;

    // Hovering dark-steel thruster chassis under the glass
    const chassis = MeshBuilder.CreateBox(
      `${name}_chassis`,
      { width: Math.max(0.5, w - 0.24), height: Math.max(0.18, h - glassThick), depth: 1.85 },
      scene
    );
    chassis.position.y = topLocalY - glassThick - Math.max(0.18, h - glassThick) * 0.5 - 0.02;
    chassis.material = steelMat;
    chassis.parent = root;

    // Side end-clamps
    for (const side of [-1, 1]) {
      const cap = MeshBuilder.CreateBox(
        `${name}_cap_${side}`,
        { width: 0.1, height: glassThick + 0.04, depth: deckDepth + 0.04 },
        scene
      );
      cap.position.set(side * (w * 0.5 + 0.01), topLocalY - glassThick * 0.5, 0);
      cap.material = steelMat;
      cap.parent = root;
    }

    // Translucent emerald glass slab on top of the hovering frame
    const glass = MeshBuilder.CreateBox(`${name}_glass`, { size: 1 }, scene);
    glass.scaling.set(w + 0.04, glassThick, deckDepth);
    glass.position.y = topLocalY - glassThick * 0.5;
    glass.material = glassMat;
    glass.alphaIndex = 1;
    glass.parent = root;

    // Glowing front cut-glass rim strip
    const rim = MeshBuilder.CreateBox(
      `${name}_rim`,
      { width: w - 0.1, height: 0.026, depth: 0.032 },
      scene
    );
    rim.position.set(0, topLocalY - 0.014, -deckDepth * 0.5 - 0.004);
    rim.material = rimGlowMat;
    rim.parent = root;
    glow.addIncludedOnlyMesh(rim);

    return root;
  };

  return {
    glassMaterial: glassMat,
    update: (cameraPos, heroFootPos, torchPos, timeSec) => {
      glassMat.setVector3("uCameraPos", cameraPos);
      glassMat.setVector3("uHeroPos", heroFootPos);
      glassMat.setVector3("uTorchPos", torchPos);
      glassMat.setFloat("uTime", timeSec);
    },
    createMovingDeck,
    dispose: () => {
      plinthProto.dispose();
      steelProto.dispose();
      rimProto.dispose();
      for (const m of glassMeshes) m.dispose();
      for (const n of extraNodes) n.dispose();
      glassMat.dispose();
      plinthMat.dispose();
      steelMat.dispose();
      rimGlowMat.dispose();
    },
  };
}
