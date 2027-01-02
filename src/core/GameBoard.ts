import type { AbstractEngine, Scene } from "@babylonjs/core";
import { RuntimePerfHud } from "@/core/RuntimePerfHud";

export type SceneFactory = (
  engine: AbstractEngine,
  canvas: HTMLCanvasElement
) => Promise<Scene>;

/**
 * Central scene lifecycle manager. Owns the render loop, window resize,
 * clean scene disposal on transitions, and the zero-overhead `[F3]` Perf HUD.
 */
export class GameBoard {
  public readonly engine: AbstractEngine;
  public readonly canvas: HTMLCanvasElement;
  public readonly perfHud: RuntimePerfHud;

  private _activeScene?: Scene;
  private _disposed = false;
  private readonly _onResize: () => void;

  constructor(engine: AbstractEngine, canvas: HTMLCanvasElement) {
    this.engine = engine;
    this.canvas = canvas;
    this.perfHud = new RuntimePerfHud(engine);
    this._onResize = () => {
      if (!this._disposed) this.engine.resize();
    };
    window.addEventListener("resize", this._onResize);
  }

  public get activeScene(): Scene | undefined {
    return this._activeScene;
  }

  public async switchScene(factory: SceneFactory): Promise<Scene> {
    const previous = this._activeScene;
    this._activeScene = undefined;
    if (previous && !previous.isDisposed) {
      previous.dispose();
    }
    const next = await factory(this.engine, this.canvas);
    // Stamp standard Babylonicomicon runtime attribution metadata on every active scene
    const existingMeta =
      next.metadata && typeof next.metadata === "object"
        ? (next.metadata as Record<string, unknown>)
        : {};
    next.metadata = {
      ...existingMeta,
      authoredBy: existingMeta.authoredBy ?? "Babylonicomicon",
      generatorUrl: existingMeta.generatorUrl ?? "https://github.com/polymaxcube/babylonicomicon",
    };
    this._activeScene = next;
    return next;
  }

  public start(): void {
    let reportedRenderError = false;
    this.engine.runRenderLoop(() => {
      const scene = this._activeScene;
      if (!scene || scene.isDisposed || !scene.activeCamera) return;
      try {
        scene.render();
        this.perfHud.tick(scene);
      } catch (err) {
        if (!reportedRenderError) {
          reportedRenderError = true;
          console.error("[GameBoard] Render loop error:", err);
          const prompt = document.getElementById("interactPrompt");
          if (prompt) {
            prompt.textContent = `Render Error: ${err instanceof Error ? err.message : String(err)}`;
            prompt.classList.remove("hidden");
          }
        }
      }
    });
  }

  public dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    window.removeEventListener("resize", this._onResize);
    this.engine.stopRenderLoop();
    this.perfHud.dispose();
    if (this._activeScene && !this._activeScene.isDisposed) {
      this._activeScene.dispose();
    }
    this._activeScene = undefined;
    this.engine.dispose();
  }
}
