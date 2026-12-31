import {
  AbstractEngine,
  AbstractMesh,
  ArcRotateCamera,
  Camera,
  Color3,
  Color4,
  DirectionalLight,
  HemisphericLight,
  LoadAssetContainerAsync,
  Node,
  RenderTargetTexture,
  Scene,
  Texture,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { DumpDataAsync } from "@babylonjs/core/Misc/dumpTools";

const READY_TIMEOUT_MS = 10_000;

export type SnapshotView = { alpha: number; beta: number };

const DEFAULT_THREE_QUARTER: SnapshotView = {
  alpha: Math.PI / 2 - 0.35,
  beta: Math.PI / 2 - 0.1,
};

function refreshWorldMatrices(root: Node): void {
  (root as TransformNode).computeWorldMatrix?.(true);
  for (const node of root.getDescendants(false)) {
    (node as TransformNode).computeWorldMatrix?.(true);
  }
}

function worldBounds(meshes: AbstractMesh[]): { center: Vector3; radius: number } | undefined {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const mesh of meshes) {
    if (mesh.getTotalVertices() === 0) continue;
    const box = mesh.getBoundingInfo().boundingBox;
    min.minimizeInPlace(box.minimumWorld);
    max.maximizeInPlace(box.maximumWorld);
  }
  if (!Number.isFinite(min.x)) return undefined;
  return { center: min.add(max).scale(0.5), radius: max.subtract(min).length() / 2 };
}

async function waitUntil(ready: () => boolean): Promise<boolean> {
  const start = performance.now();
  while (!ready()) {
    if (performance.now() - start > READY_TIMEOUT_MS) return false;
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  return true;
}

/**
 * Renders a throwaway virtual scene into its own RenderTargetTexture and returns a PNG data URL.
 * Unlike Babylon's `CreateScreenshotUsingRenderTarget*`, this never mutates `engine.getRenderWidth()`
 * or fires resize events, so live game GUI layouts stay intact.
 */
async function renderToDataUrl(scene: Scene, camera: Camera, size: number): Promise<string | undefined> {
  const engine = scene.getEngine();
  const target = new RenderTargetTexture(
    "snapshotTarget",
    { width: size, height: size },
    scene,
    false,
    false,
    0,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    undefined,
    false,
    undefined,
    undefined,
    undefined,
    4
  );
  target.renderList = scene.meshes.slice();
  target.activeCamera = camera;
  try {
    const isReady = await waitUntil(
      () => target.isReadyForRendering() && camera.isReady(true) && scene.isReady()
    );
    if (!isReady) return undefined;
    scene.incrementRenderId();
    scene.resetCachedMaterial();
    scene.activeCamera = camera;
    camera.outputRenderTarget = target;
    try {
      scene.render();
    } finally {
      camera.outputRenderTarget = null;
    }
    await new Promise<void>((resolve) => engine.onEndFrameObservable.addOnce(() => resolve()));
    const pixels = await target.readPixels(undefined, undefined, undefined, false);
    if (!pixels) return undefined;
    const url = await DumpDataAsync(size, size, pixels, "image/png", undefined, true);
    return typeof url === "string" ? url : undefined;
  } finally {
    target.dispose();
  }
}

let snapshotQueue: Promise<unknown> = Promise.resolve();

/**
 * Queues a transparent PNG thumbnail render for any `.glb` asset URL without disturbing the active scene.
 */
export function snapshotModelUrl(
  engine: AbstractEngine,
  modelUrl: string,
  size = 256,
  options?: { fill?: number; view?: SnapshotView }
): Promise<string | undefined> {
  const run = snapshotQueue.then(() => snapshotModelNow(engine, modelUrl, size, options));
  snapshotQueue = run.catch(() => undefined);
  return run;
}

async function snapshotModelNow(
  engine: AbstractEngine,
  modelUrl: string,
  size: number,
  options?: { fill?: number; view?: SnapshotView }
): Promise<string | undefined> {
  const scene = new Scene(engine, { virtual: true });
  scene.clearColor = new Color4(0, 0, 0, 0);
  try {
    new HemisphericLight("snapshotFill", new Vector3(0, 1, 0.4), scene).intensity = 0.9;
    const key = new DirectionalLight("snapshotKey", new Vector3(-0.4, -0.6, -1), scene);
    key.intensity = 1.1;
    key.specular = new Color3(0.3, 0.3, 0.3);

    const container = await LoadAssetContainerAsync(modelUrl, scene);
    const inst = container.instantiateModelsToScene();
    for (const root of inst.rootNodes) refreshWorldMatrices(root);

    const meshes = scene.meshes.filter((m) => m.getTotalVertices() > 0);
    const bounds = worldBounds(meshes);
    if (!bounds) return undefined;

    const view = options?.view ?? DEFAULT_THREE_QUARTER;
    const fill = options?.fill ?? 0.78;
    const camera = new ArcRotateCamera("snapshotCam", view.alpha, view.beta, 4, bounds.center, scene);
    camera.fov = 0.56;
    camera.minZ = 0.05;
    camera.radius = (bounds.radius / Math.tan(camera.fov * 0.5)) / Math.max(0.2, fill);

    return await renderToDataUrl(scene, camera, size);
  } catch (err) {
    console.warn("[snapshots] Failed to render thumbnail:", modelUrl, err);
    return undefined;
  } finally {
    scene.dispose();
  }
}
