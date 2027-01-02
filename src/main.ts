import "./style.css";
import "@/core/babylonSideEffects";
import "@babylonjs/loaders/glTF";
import { Engine, WebGPUEngine, type AbstractEngine } from "@babylonjs/core";
import { GameBoard } from "@/core/GameBoard";
import { createStarterScene } from "@/models/scenes/StarterScene";
import { createSample25DScene } from "@/models/scenes/Sample25DScene";

type DemoMode = "3d" | "25d";

function showBootError(message: string): void {
  const prompt = document.getElementById("interactPrompt");
  if (prompt) {
    prompt.textContent = `Render Error: ${message}`;
    prompt.classList.remove("hidden");
  }
  console.error("[Babylonicomicon]", message);
}

function isMobilePhoneGpu(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /Android|iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

async function createBestEngine(canvas: HTMLCanvasElement, forceWebGL: boolean): Promise<AbstractEngine> {
  // Always size the canvas before creating WebGPU/WebGL contexts so buffers never init at 0x0
  canvas.width = Math.max(1, canvas.clientWidth || window.innerWidth);
  canvas.height = Math.max(1, canvas.clientHeight || window.innerHeight);

  if (!forceWebGL && !isMobilePhoneGpu()) {
    try {
      if (await WebGPUEngine.IsSupportedAsync) {
        const webgpu = new WebGPUEngine(canvas, {
          antialias: true,
          stencil: true,
          adaptToDeviceRatio: true,
          doNotHandleContextLost: true,
          powerPreference: "high-performance",
        });
        await webgpu.initAsync();
        return webgpu;
      }
    } catch (err) {
      console.warn("[Babylonicomicon] WebGPU init failed, falling back to WebGL2:", err);
    }
  }

  return new Engine(canvas, true, {
    preserveDrawingBuffer: false,
    stencil: true,
    adaptToDeviceRatio: true,
    powerPreference: "high-performance",
  });
}

function updateHudChrome(mode: DemoMode): void {
  const crosshair = document.getElementById("crosshair");
  const hint = document.getElementById("controlsHint");
  const btn3d = document.getElementById("modeBtn3d");
  const btn25d = document.getElementById("modeBtn25d");

  if (crosshair) crosshair.style.display = mode === "3d" ? "block" : "none";
  btn3d?.classList.toggle("active", mode === "3d");
  btn25d?.classList.toggle("active", mode === "25d");

  if (hint) {
    hint.innerHTML =
      mode === "3d"
        ? `Click canvas to lock mouse · <b>WASD</b> Move · <b>Shift</b> Sprint · <b>Space</b> Jump · <b>V</b> 1st/3rd · <b>E</b> Interact · <b>R</b> Respawn · <b>F3</b> Perf`
        : `<b>A/D</b> Move · <b>Space/W</b> Jump &amp; Climb Ledge · <b>S</b> Ledge Drop · <b>Shift</b> Dash · <b>O</b> 2.5D / Pure 2D · <b>R</b> Reset · <b>F3</b> Perf`;
  }
}

async function bootstrap(): Promise<void> {
  try {
    const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement | null;
    if (!canvas) throw new Error("Missing #renderCanvas element");

    const params = new URLSearchParams(window.location.search);
    const forceWebGL = params.get("forceWebGL") === "1";
    const engine = await createBestEngine(canvas, forceWebGL);
    const board = new GameBoard(engine, canvas);

    let activeMode: DemoMode = params.get("mode")?.toLowerCase() === "25d" ? "25d" : "3d";
    let switching = false;

    const loadMode = async (mode: DemoMode) => {
      if (switching) return;
      switching = true;
      try {
        activeMode = mode;
        updateHudChrome(mode);
        await board.switchScene((eng, cvs) =>
          mode === "25d" ? createSample25DScene(eng, cvs) : createStarterScene(eng, cvs)
        );
      } catch (err) {
        showBootError(err instanceof Error ? err.message : String(err));
      } finally {
        switching = false;
      }
    };

    document.getElementById("modeBtn3d")?.addEventListener("click", () => {
      if (activeMode !== "3d") void loadMode("3d");
    });
    document.getElementById("modeBtn25d")?.addEventListener("click", () => {
      if (activeMode !== "25d") void loadMode("25d");
    });
    document.getElementById("perfToggleBtn")?.addEventListener("click", () => {
      board.perfHud.toggle();
    });

    await loadMode(activeMode);
    board.start();

    window.addEventListener("beforeunload", () => {
      board.dispose();
    });
  } catch (err) {
    showBootError(err instanceof Error ? err.message : String(err));
  }
}

void bootstrap();
