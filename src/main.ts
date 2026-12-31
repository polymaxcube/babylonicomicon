import "./style.css";
import "@babylonjs/loaders/glTF";
import { Engine, WebGPUEngine, type AbstractEngine } from "@babylonjs/core";
import { GameBoard } from "@/core/GameBoard";
import { createStarterScene } from "@/models/scenes/StarterScene";

async function createBestEngine(canvas: HTMLCanvasElement): Promise<AbstractEngine> {
  try {
    if (await WebGPUEngine.IsSupportedAsync) {
      const webgpu = new WebGPUEngine(canvas, {
        antialias: true,
        adaptToDeviceRatio: true,
        powerPreference: "high-performance",
      });
      await webgpu.initAsync();
      return webgpu;
    }
  } catch (err) {
    console.warn("[Babylonicomicon] WebGPU init failed, falling back to WebGL2:", err);
  }

  return new Engine(canvas, true, {
    preserveDrawingBuffer: false,
    stencil: true,
    adaptToDeviceRatio: true,
    powerPreference: "high-performance",
  });
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement | null;
  if (!canvas) throw new Error("Missing #renderCanvas element");

  const engine = await createBestEngine(canvas);
  const board = new GameBoard(engine, canvas);
  await board.switchScene((eng, cvs) => createStarterScene(eng, cvs));
  board.start();

  window.addEventListener("beforeunload", () => {
    board.dispose();
  });
}

void bootstrap();
