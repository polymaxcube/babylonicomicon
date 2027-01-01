import {
  AbstractEngine,
  Color3,
  Color4,
  DirectionalLight,
  HavokPlugin,
  HemisphericLight,
  Scene,
  Vector3,
} from "@babylonjs/core";
import starterLevel from "@/data/maps/starterLevel.json";
import { StarterCharacter } from "@/models/characters/StarterCharacter";
import { buildAsciiMap, type InteractableTarget } from "@/models/world/MapRuntime";

/**
 * Playable starter chamber proving WebGPU-safe lighting (<= 4 lights),
 * lazy-loaded Havok Physics V2, JSON-driven maps, 1st/3rd camera toggle, and [E] interaction.
 */
export async function createStarterScene(
  engine: AbstractEngine,
  canvas: HTMLCanvasElement
): Promise<Scene> {
  const scene = new Scene(engine);
  scene.metadata = { type: "StarterChamber_3D" };
  scene.clearColor = new Color4(0.04, 0.06, 0.09, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.028;
  scene.fogColor = new Color3(0.04, 0.06, 0.09);

  // Lazy-load Havok Physics WASM only when entering 3D physics scenes
  const havokMod = await import("@babylonjs/havok");
  const HavokPhysics = havokMod.default;
  const havok = await HavokPhysics();
  scene.enablePhysics(new Vector3(0, -18, 0), new HavokPlugin(true, havok));

  // WebGPU-safe 2-light rig (strictly <= 4 lights per mesh)
  const hemi = new HemisphericLight("ambientFill", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.65;
  hemi.diffuse = new Color3(0.84, 0.9, 1.0);
  hemi.groundColor = new Color3(0.12, 0.14, 0.18);

  const key = new DirectionalLight("keyLight", new Vector3(-0.45, -1, 0.35), scene);
  key.intensity = 1.25;
  key.diffuse = new Color3(1.0, 0.95, 0.88);

  const map = buildAsciiMap(scene, starterLevel);
  const player = new StarterCharacter(scene, canvas, {
    walkSpeed: 4.8,
    sprintSpeed: 7.8,
    jumpImpulse: 460,
    spawn: map.playerSpawn,
  });

  const promptEl = document.getElementById("interactPrompt");
  let activeTarget: InteractableTarget | null = null;

  const onInteractKey = (e: KeyboardEvent) => {
    if (e.code === "KeyE" && !e.repeat && activeTarget) {
      activeTarget.interact();
    }
  };
  window.addEventListener("keydown", onInteractKey);

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
    player.update();
    map.update(dt);

    // Find closest contextual [E] interactable
    let best: InteractableTarget | null = null;
    let bestDist = Infinity;
    for (const item of map.interactables) {
      const prompt = item.getPrompt();
      if (!prompt) continue;
      const d = Vector3.Distance(player.position, item.position);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    activeTarget = best;

    if (promptEl) {
      const text = activeTarget?.getPrompt() ?? null;
      if (text) {
        promptEl.textContent = text;
        promptEl.classList.remove("hidden");
      } else {
        promptEl.classList.add("hidden");
      }
    }
  });

  scene.onDisposeObservable.add(() => {
    window.removeEventListener("keydown", onInteractKey);
    player.dispose();
    map.dispose();
  });

  return scene;
}
