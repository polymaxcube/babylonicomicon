import {
  AbstractEngine,
  EngineInstrumentation,
  Observer,
  Scene,
  SceneInstrumentation,
} from "@babylonjs/core";

export interface RuntimePerfSnapshot {
  timestampMs: number;
  elapsedSec: number;
  backend: string;
  sceneLabel: string;
  resolution: string;
  fps: number;
  frameDeltaMs: number;
  worstFrameMs: number;
  cpuFrameMs: number;
  cpuRenderMs: number;
  cpuActiveMeshesMs: number;
  cpuPhysicsMs: number;
  cpuAnimationsMs: number;
  cpuParticlesMs: number;
  cpuRenderTargetsMs: number;
  interFrameMs: number;
  gpuFrameMs: number | null;
  shaderCompileCount: number;
  shaderCompileMs: number;
  drawCalls: number;
  activeMeshes: number;
  totalMeshes: number;
  triangles: number;
  activeLights: number;
  globalLights: number;
  maxLightsOnMesh: number;
  totalLights: number;
  materials: number;
  textures: number;
  liveParticles: number;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
}

export interface PerfSpikeEvent {
  elapsedSec: number;
  sceneLabel: string;
  severity: "yellow" | "red";
  peakMs: number;
  cpuFrameMs: number;
  cpuRenderMs: number;
  cpuActiveMeshesMs: number;
  cpuPhysicsMs: number;
  cpuAnimationsMs: number;
  drawCalls: number;
  activeMeshes: number;
  triangles: number;
  shaderCompileCount: number;
  jsHeapUsedMb: number | null;
}

export interface RuntimePerfReport {
  authoredBy: string;
  generatorUrl: string;
  exportedAt: string;
  url: string;
  backend: string;
  userAgent: string;
  devicePixelRatio: number;
  durationSec: number;
  sampleCount: number;
  thresholdsMs: {
    greenMax: number;
    yellowMax: number;
    redAbove: number;
  };
  summary: {
    avgFps: number;
    minFps: number;
    avgFrameMs: number;
    p95FrameMs: number;
    worstFrameMs: number;
    yellowHitchCount: number;
    redSpikeCount: number;
    tabPauseCount: number;
    avgCpuFrameMs: number;
    avgCpuRenderMs: number;
    avgCpuActiveMeshesMs: number;
    avgCpuPhysicsMs: number;
    avgCpuAnimationsMs: number;
    avgGpuFrameMs: number | null;
    peakDrawCalls: number;
    peakActiveMeshes: number;
    peakTriangles: number;
    peakActiveLights: number;
    peakMaxLightsOnMesh: number;
    peakMaterials: number;
    peakTextures: number;
    peakLiveParticles: number;
    peakJsHeapUsedMb: number | null;
  };
  latest: RuntimePerfSnapshot | null;
  spikes: PerfSpikeEvent[];
  sceneInspection: {
    sceneLabel: string;
    activeLights: Array<{
      name: string;
      type: string;
      enabled: boolean;
      intensity: number;
      scopedMeshCount: number;
    }>;
    topActiveMeshesByTriangles: Array<{ name: string; triangles: number; material: string }>;
  } | null;
  timeline: RuntimePerfSnapshot[];
}

const UPDATE_INTERVAL_MS = 250;
const SPARKLINE_SAMPLES = 48;
const TIMELINE_MAX_SAMPLES = 240;
const MAX_SPIKE_EVENTS = 40;
const GREEN_MAX_MS = 18;
const YELLOW_MAX_MS = 34;
const TAB_PAUSE_THRESHOLD_MS = 500;
const WARMUP_FRAMES_ON_BIND = 2;
const PERF_HUD_POS_STORAGE_KEY = "babylonicomicon_perf_hud_pos";
const PERF_HUD_SCALE_STORAGE_KEY = "babylonicomicon_perf_hud_scale";
export const PERF_HUD_SCALE_MIN = 75;
export const PERF_HUD_SCALE_MAX = 300;
export const PERF_HUD_SCALE_DEFAULT = 100;
const PERF_HUD_SCALE_STEP = 20;
const PERF_HUD_BASE_WIDTH = 254;
const SPARKLINE_LOGICAL_W = 226;
const SPARKLINE_LOGICAL_H = 38;
const SPARKLINE_BACKING_SCALE = 3;

interface SavedPerfHudPos {
  x: number;
  y: number;
}

function clampPerfHudScale(percent: number): number {
  if (!Number.isFinite(percent)) return PERF_HUD_SCALE_DEFAULT;
  return Math.max(PERF_HUD_SCALE_MIN, Math.min(PERF_HUD_SCALE_MAX, Math.round(percent)));
}

function loadSavedPerfHudScale(): number {
  try {
    const raw = localStorage.getItem(PERF_HUD_SCALE_STORAGE_KEY);
    if (raw === null) return PERF_HUD_SCALE_DEFAULT;
    return clampPerfHudScale(Number(raw));
  } catch {
    return PERF_HUD_SCALE_DEFAULT;
  }
}

function savePerfHudScale(percent: number): void {
  try {
    localStorage.setItem(PERF_HUD_SCALE_STORAGE_KEY, String(clampPerfHudScale(percent)));
  } catch {
    // ignore storage errors
  }
}

function loadSavedPerfHudPos(): SavedPerfHudPos | null {
  try {
    const raw = localStorage.getItem(PERF_HUD_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
    if (
      typeof parsed.x === "number" &&
      Number.isFinite(parsed.x) &&
      typeof parsed.y === "number" &&
      Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {
    // ignore
  }
  return null;
}

function savePerfHudPos(pos: SavedPerfHudPos | null): void {
  try {
    if (!pos) localStorage.removeItem(PERF_HUD_POS_STORAGE_KEY);
    else {
      localStorage.setItem(
        PERF_HUD_POS_STORAGE_KEY,
        JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })
      );
    }
  } catch {
    // ignore
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function detectBackendLabel(engine: AbstractEngine): string {
  const desc = (engine as { description?: string }).description;
  if (typeof desc === "string" && desc.trim().length > 0) {
    if (/webgpu/i.test(desc)) return "WebGPU";
    if (/webgl2/i.test(desc)) return "WebGL2";
    if (/webgl/i.test(desc)) return "WebGL";
    return desc.trim().slice(0, 14);
  }
  const isWebGPU = (engine as { isWebGPU?: boolean }).isWebGPU;
  if (isWebGPU) return "WebGPU";
  const ver = (engine as { webGLVersion?: number }).webGLVersion;
  if (ver === 2) return "WebGL2";
  if (ver === 1) return "WebGL1";
  return "Babylon";
}

function resolveSceneLabel(scene: Scene): string {
  const metaType = (scene.metadata as { type?: unknown } | null)?.type;
  if (typeof metaType === "string" && metaType.trim().length > 0) {
    return metaType.trim();
  }
  if (scene.cameras.length > 0 && scene.activeCamera?.name) {
    return scene.activeCamera.name;
  }
  return `Scene ${scene.uid.slice(0, 6)}`;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function formatRow(label: string, value: string, tone: "normal" | "good" | "warn" | "bad" = "normal"): string {
  const color =
    tone === "good" ? "#72f1b8" :
    tone === "warn" ? "#ffd166" :
    tone === "bad" ? "#ff6b6b" : "#e5eef8";
  return (
    `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;line-height:1.42;">` +
    `<span style="color:#8da2bc;">${label}</span>` +
    `<span style="color:${color};font-weight:600;text-align:right;">${value}</span>` +
    `</div>`
  );
}

function formatSection(title: string): string {
  return (
    `<div style="margin:6px 0 3px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.09);` +
    `font-size:9.5px;letter-spacing:0.08em;text-transform:uppercase;color:#6fdcb0;font-weight:700;">` +
    `${title}</div>`
  );
}

/**
 * Zero-overhead toggleable Babylon.js Runtime Performance Monitor (`F3`).
 *
 * Designed for AI-assisted optimization workflows:
 * - Zero overhead while closed: instrumentation is allocated only while visible and disposed on hide.
 * - 3x HiDPI color-coded spike sparkline (`<=18ms` green / `19-34ms` yellow / `>34ms` red).
 * - Counts real per-mesh lights (`maxLightsOnMesh / 4`) to guard against WebGPU shader limits.
 * - 1-click `EXPORT JSON` (or `Shift+F3` during Pointer Lock) produces AI-readable telemetry with
 *   p95 frame time, CPU subsystem breakdown, spike log, and Top 15 Active Meshes by Triangles.
 */
export class RuntimePerfHud {
  private readonly _engine: AbstractEngine;
  private _visible = false;
  private _disposed = false;
  private _dockSide: "right" | "left" = "right";
  private _customPos: SavedPerfHudPos | null = null;
  private _scalePercent = PERF_HUD_SCALE_DEFAULT;
  private _dragging = false;
  private _resizing = false;

  private _boundScene?: Scene;
  private _sceneInst?: SceneInstrumentation;
  private _sceneDisposeObs?: Observer<Scene>;
  private _engineInst?: EngineInstrumentation;

  private _rootEl?: HTMLDivElement;
  private _headerMetaEl?: HTMLSpanElement;
  private _fpsEl?: HTMLSpanElement;
  private _bodyEl?: HTMLDivElement;
  private _statusEl?: HTMLDivElement;
  private _sparkCanvas?: HTMLCanvasElement;
  private _sparkCtx?: CanvasRenderingContext2D | null;
  private _dockBtn?: HTMLButtonElement;
  private _scalePctBtn?: HTMLButtonElement;
  private _footerRow?: HTMLDivElement;
  private _resizeGrip?: HTMLDivElement;

  private _sessionStartMs = 0;
  private _lastRefreshMs = 0;
  private _windowWorstMs = 0;
  private _sessionWorstMs = 0;
  private _yellowHitches = 0;
  private _redSpikes = 0;
  private _tabPauseCount = 0;
  private _warmupFramesRemaining = 0;
  private _resumeGraceFrames = 0;
  private _sparkHistory: number[] = [];
  private _timeline: RuntimePerfSnapshot[] = [];
  private _spikes: PerfSpikeEvent[] = [];
  private _statusTimer?: number;

  private readonly _onKeyDown: (e: KeyboardEvent) => void;
  private readonly _onVisibilityOrFocus: () => void;
  private readonly _onResize: () => void;
  private readonly _onPointerLockChange: () => void;

  constructor(engine: AbstractEngine, options?: { startVisible?: boolean }) {
    this._engine = engine;
    this._customPos = loadSavedPerfHudPos();
    this._scalePercent = loadSavedPerfHudScale();
    this._onKeyDown = (e: KeyboardEvent) => {
      if (this._disposed || e.code !== "F3" || e.repeat) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      if (e.shiftKey) {
        if (!this._visible) this.setVisible(true);
        this.exportReportFile();
        return;
      }
      this.toggle();
    };
    this._onVisibilityOrFocus = () => {
      if (this._disposed || !this._visible) return;
      this._resumeGraceFrames = 2;
      this._windowWorstMs = 0;
    };
    this._onResize = () => {
      if (this._disposed || !this._rootEl) return;
      this.applyScaleAndPosition();
    };
    this._onPointerLockChange = () => {
      this.syncPointerLockInteractivity();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this._onKeyDown, true);
      window.addEventListener("focus", this._onVisibilityOrFocus);
      window.addEventListener("blur", this._onVisibilityOrFocus);
      window.addEventListener("resize", this._onResize);
      window.addEventListener("orientationchange", this._onResize);
      window.visualViewport?.addEventListener("resize", this._onResize);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityOrFocus);
      document.addEventListener("pointerlockchange", this._onPointerLockChange);
    }
    const urlWantsPerf =
      typeof window !== "undefined" &&
      /(?:\?|&)perf=1(?:&|$)/i.test(window.location.search);
    if (options?.startVisible || urlWantsPerf) {
      this.setVisible(true);
    }
  }

  public get isVisible(): boolean {
    return this._visible;
  }

  public toggle(): void {
    this.setVisible(!this._visible);
  }

  public setVisible(visible: boolean): void {
    if (this._disposed || this._visible === visible) return;
    this._visible = visible;
    if (visible) {
      this.resetSession();
      this.attachEngineInstrumentation();
      this.ensureDom();
      if (this._rootEl) {
        this._rootEl.style.display = "block";
        this.syncPointerLockInteractivity();
        this.applyScaleAndPosition();
      }
    } else {
      this.detachSceneInstrumentation();
      this.detachEngineInstrumentation();
      if (this._rootEl) this._rootEl.style.display = "none";
    }
  }

  public resetSession(): void {
    this._sessionStartMs = performance.now();
    this._lastRefreshMs = 0;
    this._windowWorstMs = 0;
    this._sessionWorstMs = 0;
    this._yellowHitches = 0;
    this._redSpikes = 0;
    this._tabPauseCount = 0;
    this._warmupFramesRemaining = WARMUP_FRAMES_ON_BIND;
    this._resumeGraceFrames = 0;
    this._sparkHistory = [];
    this._timeline = [];
    this._spikes = [];
    this.drawSparkline();
    this.flashStatus("Session reset");
  }

  /** Call once per frame right after `scene.render()`. Fast no-op when hidden. */
  public tick(scene: Scene): void {
    if (!this._visible || this._disposed || scene.isDisposed) return;

    if (this._boundScene !== scene) {
      this.bindScene(scene);
    }

    if (this._warmupFramesRemaining > 0) {
      this._warmupFramesRemaining--;
      this._windowWorstMs = 0;
      this._lastRefreshMs = performance.now();
      return;
    }

    const dt = this._engine.getDeltaTime();
    const tabHidden = typeof document !== "undefined" && document.hidden;
    if (tabHidden || this._resumeGraceFrames > 0 || (Number.isFinite(dt) && dt > TAB_PAUSE_THRESHOLD_MS)) {
      if (Number.isFinite(dt) && dt > TAB_PAUSE_THRESHOLD_MS) {
        this._tabPauseCount++;
      }
      if (this._resumeGraceFrames > 0) this._resumeGraceFrames--;
      this._windowWorstMs = 0;
      this._lastRefreshMs = performance.now();
      return;
    }

    if (Number.isFinite(dt) && dt > 0) {
      if (dt > this._windowWorstMs) this._windowWorstMs = dt;
      if (dt > this._sessionWorstMs) this._sessionWorstMs = dt;
    }

    const now = performance.now();
    if (now - this._lastRefreshMs < UPDATE_INTERVAL_MS) return;
    this._lastRefreshMs = now;

    const snap = this.collectSnapshot(scene, now);
    const barMs = snap.worstFrameMs;
    this._sparkHistory.push(barMs);
    if (this._sparkHistory.length > SPARKLINE_SAMPLES) {
      this._sparkHistory.shift();
    }

    this._timeline.push(snap);
    if (this._timeline.length > TIMELINE_MAX_SAMPLES) {
      this._timeline.shift();
    }

    if (barMs > YELLOW_MAX_MS) {
      this._redSpikes++;
      this.recordSpike("red", snap);
    } else if (barMs > GREEN_MAX_MS) {
      this._yellowHitches++;
      this.recordSpike("yellow", snap);
    }

    this.renderSnapshot(snap);
    this._windowWorstMs = 0;
  }

  public buildReport(): RuntimePerfReport {
    const samples = this._timeline;
    const n = samples.length;
    const latest = n > 0 ? samples[n - 1] : null;
    const fpsVals = samples.map((s) => s.fps).filter((v) => v > 0);
    const frameVals = samples.map((s) => s.worstFrameMs);
    const gpuVals = samples.map((s) => s.gpuFrameMs).filter((v): v is number => v !== null);
    const heapVals = samples.map((s) => s.jsHeapUsedMb).filter((v): v is number => v !== null);

    const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    const maxOf = (arr: number[]) => (arr.length > 0 ? Math.max(...arr) : 0);

    const durationSec =
      this._sessionStartMs > 0 ? round2((performance.now() - this._sessionStartMs) / 1000) : 0;

    return {
      authoredBy: "Babylonicomicon",
      generatorUrl: "https://github.com/polymaxcube/babylonicomicon",
      exportedAt: new Date().toISOString(),
      url: typeof window !== "undefined" ? window.location.href : "",
      backend: detectBackendLabel(this._engine),
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
      devicePixelRatio: typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
      durationSec,
      sampleCount: n,
      thresholdsMs: {
        greenMax: GREEN_MAX_MS,
        yellowMax: YELLOW_MAX_MS,
        redAbove: YELLOW_MAX_MS,
      },
      summary: {
        avgFps: round2(avg(fpsVals)),
        minFps: fpsVals.length > 0 ? round2(Math.min(...fpsVals)) : 0,
        avgFrameMs: round2(avg(samples.map((s) => s.frameDeltaMs))),
        p95FrameMs: round2(percentile(frameVals, 0.95)),
        worstFrameMs: round2(Math.max(this._sessionWorstMs, maxOf(frameVals))),
        yellowHitchCount: this._yellowHitches,
        redSpikeCount: this._redSpikes,
        tabPauseCount: this._tabPauseCount,
        avgCpuFrameMs: round2(avg(samples.map((s) => s.cpuFrameMs))),
        avgCpuRenderMs: round2(avg(samples.map((s) => s.cpuRenderMs))),
        avgCpuActiveMeshesMs: round2(avg(samples.map((s) => s.cpuActiveMeshesMs))),
        avgCpuPhysicsMs: round2(avg(samples.map((s) => s.cpuPhysicsMs))),
        avgCpuAnimationsMs: round2(avg(samples.map((s) => s.cpuAnimationsMs))),
        avgGpuFrameMs: gpuVals.length > 0 ? round2(avg(gpuVals)) : null,
        peakDrawCalls: Math.round(maxOf(samples.map((s) => s.drawCalls))),
        peakActiveMeshes: Math.round(maxOf(samples.map((s) => s.activeMeshes))),
        peakTriangles: Math.round(maxOf(samples.map((s) => s.triangles))),
        peakActiveLights: Math.round(maxOf(samples.map((s) => s.activeLights))),
        peakMaxLightsOnMesh: Math.round(maxOf(samples.map((s) => s.maxLightsOnMesh))),
        peakMaterials: Math.round(maxOf(samples.map((s) => s.materials))),
        peakTextures: Math.round(maxOf(samples.map((s) => s.textures))),
        peakLiveParticles: Math.round(maxOf(samples.map((s) => s.liveParticles))),
        peakJsHeapUsedMb: heapVals.length > 0 ? round2(maxOf(heapVals)) : null,
      },
      latest,
      spikes: [...this._spikes],
      sceneInspection: this.inspectActiveScene(),
      timeline: [...this._timeline],
    };
  }

  public formatTextSummary(report: RuntimePerfReport = this.buildReport()): string {
    const s = report.summary;
    const topMeshes = report.sceneInspection?.topActiveMeshesByTriangles.slice(0, 6) ?? [];
    const lines = [
      `# Babylonicomicon Runtime Perf Report`,
      `Time: ${report.exportedAt} | Backend: ${report.backend} | Scene: ${report.latest?.sceneLabel ?? "unknown"} | Duration: ${report.durationSec}s (${report.sampleCount} samples)`,
      `Resolution: ${report.latest?.resolution ?? "n/a"} | DPR: ${report.devicePixelRatio}`,
      `FPS: avg ${s.avgFps} / min ${s.minFps} | Frame: avg ${s.avgFrameMs} ms / p95 ${s.p95FrameMs} ms / worst ${s.worstFrameMs} ms`,
      `Spikes: ${s.yellowHitchCount} yellow (18-34 ms), ${s.redSpikeCount} red (>34 ms), ${s.tabPauseCount} tab/focus pauses ignored`,
      `CPU (1s avg): Frame ${s.avgCpuFrameMs} ms | Render ${s.avgCpuRenderMs} ms | ActiveEval ${s.avgCpuActiveMeshesMs} ms | Physics ${s.avgCpuPhysicsMs} ms | Anim ${s.avgCpuAnimationsMs} ms | GPU ${s.avgGpuFrameMs ?? "n/a"} ms`,
      `Peaks: DrawCalls ${s.peakDrawCalls} | ActiveMeshes ${s.peakActiveMeshes} | Triangles ${s.peakTriangles.toLocaleString("en-US")} | Lights ${s.peakMaxLightsOnMesh}/4 per-mesh (${s.peakActiveLights} scene) | Mats ${s.peakMaterials} | Tex ${s.peakTextures} | Particles ${s.peakLiveParticles}` +
        (s.peakJsHeapUsedMb !== null ? ` | JS Heap ${s.peakJsHeapUsedMb} MB` : ""),
    ];
    if (report.spikes.length > 0) {
      lines.push(`Recent Spikes (top ${Math.min(5, report.spikes.length)}):`);
      const worstFirst = [...report.spikes].sort((a, b) => b.peakMs - a.peakMs).slice(0, 5);
      for (const sp of worstFirst) {
        lines.push(
          `  - [${sp.severity.toUpperCase()}] @${sp.elapsedSec}s (${sp.sceneLabel}): ${sp.peakMs}ms | CPU ${sp.cpuFrameMs}ms (Render ${sp.cpuRenderMs}, Eval ${sp.cpuActiveMeshesMs}, Phys ${sp.cpuPhysicsMs}, Anim ${sp.cpuAnimationsMs}) | Draws ${sp.drawCalls} | Shaders ${sp.shaderCompileCount}`
        );
      }
    }
    if (topMeshes.length > 0) {
      lines.push(`Top Active Meshes by Triangles:`);
      for (const m of topMeshes) {
        lines.push(`  - ${m.name}: ${m.triangles.toLocaleString("en-US")} tris (${m.material})`);
      }
    }
    return lines.join("\n");
  }

  public exportReportFile(): void {
    if (typeof document === "undefined") return;
    const report = this.buildReport();
    const json = JSON.stringify(report, null, 2);
    const stamp = report.exportedAt.replace(/[:.]/g, "-").slice(0, 19);
    const filename = `babylonicomicon-perf-${stamp}.json`;
    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.flashStatus(`Exported ${filename}`);
    } catch (err) {
      console.warn("[RuntimePerfHud] Export failed:", err);
      this.flashStatus("Export failed (see console)");
    }
  }

  public async copyReportSummary(): Promise<void> {
    const text = this.formatTextSummary();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        this.flashStatus("Summary copied to clipboard!");
        return;
      }
    } catch {
      // fallback below
    }
    console.log(text);
    this.flashStatus("Printed summary to console");
  }

  public dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    this._visible = false;
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this._onKeyDown, true);
      window.removeEventListener("focus", this._onVisibilityOrFocus);
      window.removeEventListener("blur", this._onVisibilityOrFocus);
      window.removeEventListener("resize", this._onResize);
      window.removeEventListener("orientationchange", this._onResize);
      window.visualViewport?.removeEventListener("resize", this._onResize);
      if (this._statusTimer !== undefined) {
        window.clearTimeout(this._statusTimer);
        this._statusTimer = undefined;
      }
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this._onVisibilityOrFocus);
      document.removeEventListener("pointerlockchange", this._onPointerLockChange);
    }
    this.detachSceneInstrumentation();
    this.detachEngineInstrumentation();
    this._dragging = false;
    this._resizing = false;
    if (this._rootEl) {
      this._rootEl.remove();
      this._rootEl = undefined;
      this._headerMetaEl = undefined;
      this._fpsEl = undefined;
      this._bodyEl = undefined;
      this._statusEl = undefined;
      this._sparkCanvas = undefined;
      this._sparkCtx = undefined;
      this._dockBtn = undefined;
      this._scalePctBtn = undefined;
      this._footerRow = undefined;
      this._resizeGrip = undefined;
    }
  }

  private recordSpike(severity: "yellow" | "red", s: RuntimePerfSnapshot): void {
    this._spikes.push({
      elapsedSec: s.elapsedSec,
      sceneLabel: s.sceneLabel,
      severity,
      peakMs: round2(s.worstFrameMs),
      cpuFrameMs: round2(s.cpuFrameMs),
      cpuRenderMs: round2(s.cpuRenderMs),
      cpuActiveMeshesMs: round2(s.cpuActiveMeshesMs),
      cpuPhysicsMs: round2(s.cpuPhysicsMs),
      cpuAnimationsMs: round2(s.cpuAnimationsMs),
      drawCalls: Math.round(s.drawCalls),
      activeMeshes: s.activeMeshes,
      triangles: s.triangles,
      shaderCompileCount: s.shaderCompileCount,
      jsHeapUsedMb: s.jsHeapUsedMb !== null ? round2(s.jsHeapUsedMb) : null,
    });
    if (this._spikes.length > MAX_SPIKE_EVENTS) {
      this._spikes.shift();
    }
  }

  private inspectActiveScene(): RuntimePerfReport["sceneInspection"] {
    const scene = this._boundScene;
    if (!scene || scene.isDisposed) return null;

    const activeLights = scene.lights.map((l) => ({
      name: l.name,
      type: l.getClassName?.() ?? "Light",
      enabled: l.isEnabled(),
      intensity: round2(l.intensity),
      scopedMeshCount: l.includedOnlyMeshes?.length ?? 0,
    }));

    const meshRows: Array<{ name: string; triangles: number; material: string }> = [];
    const active = scene.getActiveMeshes();
    for (let i = 0; i < active.length; i++) {
      const m = active.data[i];
      if (!m || m.isDisposed()) continue;
      const tris = Math.round((m.getTotalIndices?.() ?? 0) / 3);
      if (tris <= 0) continue;
      meshRows.push({
        name: m.name || "(unnamed)",
        triangles: tris,
        material: m.material?.name ?? "(none)",
      });
    }
    meshRows.sort((a, b) => b.triangles - a.triangles);

    return {
      sceneLabel: resolveSceneLabel(scene),
      activeLights,
      topActiveMeshesByTriangles: meshRows.slice(0, 15),
    };
  }

  private attachEngineInstrumentation(): void {
    if (this._engineInst) return;
    try {
      const inst = new EngineInstrumentation(this._engine);
      inst.captureGPUFrameTime = true;
      inst.captureShaderCompilationTime = true;
      this._engineInst = inst;
    } catch (err) {
      console.warn("[RuntimePerfHud] EngineInstrumentation unavailable:", err);
    }
  }

  private detachEngineInstrumentation(): void {
    if (!this._engineInst) return;
    try {
      this._engineInst.captureGPUFrameTime = false;
      this._engineInst.captureShaderCompilationTime = false;
      this._engineInst.dispose();
    } catch {
      // ignore
    }
    this._engineInst = undefined;
  }

  private bindScene(scene: Scene): void {
    this.detachSceneInstrumentation();
    this._boundScene = scene;
    this._warmupFramesRemaining = WARMUP_FRAMES_ON_BIND;
    const inst = new SceneInstrumentation(scene);
    inst.captureFrameTime = true;
    inst.captureRenderTime = true;
    inst.captureActiveMeshesEvaluationTime = true;
    inst.captureRenderTargetsRenderTime = true;
    inst.captureParticlesRenderTime = true;
    inst.captureSpritesRenderTime = true;
    inst.capturePhysicsTime = true;
    inst.captureAnimationsTime = true;
    inst.captureInterFrameTime = true;
    inst.captureCameraRenderTime = true;
    this._sceneInst = inst;
    this._sceneDisposeObs = scene.onDisposeObservable.add(() => {
      if (this._boundScene === scene) {
        this.detachSceneInstrumentation();
      }
    });
  }

  private detachSceneInstrumentation(): void {
    if (this._boundScene && this._sceneDisposeObs) {
      try {
        this._boundScene.onDisposeObservable.remove(this._sceneDisposeObs);
      } catch {
        // ignore
      }
    }
    this._sceneDisposeObs = undefined;
    if (this._sceneInst) {
      try {
        this._sceneInst.captureFrameTime = false;
        this._sceneInst.captureRenderTime = false;
        this._sceneInst.captureActiveMeshesEvaluationTime = false;
        this._sceneInst.captureRenderTargetsRenderTime = false;
        this._sceneInst.captureParticlesRenderTime = false;
        this._sceneInst.captureSpritesRenderTime = false;
        this._sceneInst.capturePhysicsTime = false;
        this._sceneInst.captureAnimationsTime = false;
        this._sceneInst.captureInterFrameTime = false;
        this._sceneInst.captureCameraRenderTime = false;
        this._sceneInst.dispose();
      } catch {
        // ignore
      }
    }
    this._sceneInst = undefined;
    this._boundScene = undefined;
  }

  private collectSnapshot(scene: Scene, nowMs: number): RuntimePerfSnapshot {
    const engine = this._engine;
    const si = this._sceneInst;
    const ei = this._engineInst;

    const fps = engine.getFps();
    const frameDeltaMs = engine.getDeltaTime();
    const worstFrameMs = Math.max(this._windowWorstMs, frameDeltaMs);

    const enabledLights = scene.lights.filter((l) => l.isEnabled());
    const activeLights = enabledLights.length;
    let globalLights = 0;
    for (const l of enabledLights) {
      if ((l.includedOnlyMeshes?.length ?? 0) === 0) globalLights++;
    }

    let maxLightsOnMesh = 0;
    const activeMeshList = scene.getActiveMeshes();
    for (let i = 0; i < activeMeshList.length; i++) {
      const mesh = activeMeshList.data[i];
      if (!mesh || mesh.isDisposed()) continue;
      let hits = 0;
      for (const l of enabledLights) {
        if (l.intensity <= 0.0001) continue;
        if (l.canAffectMesh(mesh)) hits++;
      }
      if (hits > maxLightsOnMesh) maxLightsOnMesh = hits;
    }

    let liveParticles = 0;
    for (const ps of scene.particleSystems) {
      const live = ps as { isStarted?: () => boolean; getActiveCount?: () => number };
      if (live.isStarted?.() && live.getActiveCount) {
        liveParticles += live.getActiveCount();
      }
    }

    let gpuFrameMs: number | null = null;
    if (ei) {
      const hasTimer = Boolean(engine.getCaps().timerQuery) || Boolean((engine as { isWebGPU?: boolean }).isWebGPU);
      const rawGpu = ei.gpuFrameTimeCounter.lastSecAverage || ei.gpuFrameTimeCounter.current;
      if (hasTimer && rawGpu > 0) {
        gpuFrameMs = rawGpu * 0.000001;
      }
    }

    const perfMem = (performance as unknown as {
      memory?: { usedJSHeapSize?: number; jsHeapSizeLimit?: number };
    }).memory;
    const jsHeapUsedMb =
      perfMem && typeof perfMem.usedJSHeapSize === "number"
        ? perfMem.usedJSHeapSize / (1024 * 1024)
        : null;
    const jsHeapLimitMb =
      perfMem && typeof perfMem.jsHeapSizeLimit === "number"
        ? perfMem.jsHeapSizeLimit / (1024 * 1024)
        : null;

    const rw = engine.getRenderWidth();
    const rh = engine.getRenderHeight();
    const scale = engine.getHardwareScalingLevel();

    return {
      timestampMs: Math.round(nowMs),
      elapsedSec: round2(Math.max(0, (nowMs - this._sessionStartMs) / 1000)),
      backend: detectBackendLabel(engine),
      sceneLabel: resolveSceneLabel(scene),
      resolution: `${rw}x${rh} (${(1 / Math.max(0.01, scale)).toFixed(2)}x)`,
      fps: Number.isFinite(fps) ? round2(fps) : 0,
      frameDeltaMs: Number.isFinite(frameDeltaMs) ? round2(frameDeltaMs) : 0,
      worstFrameMs: Number.isFinite(worstFrameMs) ? round2(worstFrameMs) : 0,
      cpuFrameMs: round2(si?.frameTimeCounter.lastSecAverage ?? 0),
      cpuRenderMs: round2(si?.renderTimeCounter.lastSecAverage ?? 0),
      cpuActiveMeshesMs: round2(si?.activeMeshesEvaluationTimeCounter.lastSecAverage ?? 0),
      cpuPhysicsMs: round2(si?.physicsTimeCounter.lastSecAverage ?? 0),
      cpuAnimationsMs: round2(si?.animationsTimeCounter.lastSecAverage ?? 0),
      cpuParticlesMs: round2(si?.particlesRenderTimeCounter.lastSecAverage ?? 0),
      cpuRenderTargetsMs: round2(si?.renderTargetsRenderTimeCounter.lastSecAverage ?? 0),
      interFrameMs: round2(si?.interFrameTimeCounter.lastSecAverage ?? 0),
      gpuFrameMs: gpuFrameMs !== null ? round2(gpuFrameMs) : null,
      shaderCompileCount: ei?.shaderCompilationTimeCounter.count ?? 0,
      shaderCompileMs: round2(ei?.shaderCompilationTimeCounter.total ?? 0),
      drawCalls: Math.round(si?.drawCallsCounter.current ?? 0),
      activeMeshes: scene.getActiveMeshes().length,
      totalMeshes: scene.meshes.length,
      triangles: Math.round(scene.getActiveIndices() / 3),
      activeLights,
      globalLights,
      maxLightsOnMesh,
      totalLights: scene.lights.length,
      materials: scene.materials.length,
      textures: scene.textures.length,
      liveParticles,
      jsHeapUsedMb: jsHeapUsedMb !== null ? round2(jsHeapUsedMb) : null,
      jsHeapLimitMb: jsHeapLimitMb !== null ? round2(jsHeapLimitMb) : null,
    };
  }

  public getScalePercent(): number {
    return this._scalePercent;
  }

  public setScalePercent(percent: number): void {
    const next = clampPerfHudScale(percent);
    this._scalePercent = next;
    savePerfHudScale(next);
    this.applyScaleAndPosition();
    this.flashStatus(`Scale ${next}%`);
  }

  private syncPointerLockInteractivity(): void {
    if (!this._rootEl) return;
    const locked = typeof document !== "undefined" && Boolean(document.pointerLockElement);
    this._rootEl.style.pointerEvents = locked ? "none" : "auto";
    this._rootEl.style.cursor = locked ? "default" : this._dragging ? "grabbing" : "grab";
    if (locked && (this._dragging || this._resizing)) {
      this._dragging = false;
      this._resizing = false;
      this._rootEl.style.borderColor = "rgba(118, 224, 178, 0.34)";
    }
  }

  private applyScaleAndPosition(): void {
    if (!this._rootEl) return;
    const winW = typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1600;
    const winH = typeof window !== "undefined" && window.innerHeight > 0 ? window.innerHeight : 900;
    const requestedScale = this._scalePercent / 100;
    const maxFitScale = Math.max(0.65, (winW - 16) / PERF_HUD_BASE_WIDTH);
    const appliedScale = Math.min(requestedScale, maxFitScale);
    const topClearance = this._customPos ? 24 : this._dockSide === "right" ? 88 : 120;
    const maxVisualH = Math.max(180, winH - topClearance);
    this._rootEl.style.maxHeight = `${Math.floor(maxVisualH / Math.max(0.5, appliedScale))}px`;
    this._rootEl.style.transform = `scale(${appliedScale.toFixed(3)})`;
    if (this._scalePctBtn) {
      this._scalePctBtn.textContent = `${this._scalePercent}%`;
    }
    this.applyDockPosition();
  }

  private syncResizeGripOrientation(): void {
    const rightDocked = !this._customPos && this._dockSide === "right";
    if (this._footerRow) {
      this._footerRow.style.flexDirection = rightDocked ? "row-reverse" : "row";
    }
    if (this._statusEl) {
      this._statusEl.style.textAlign = rightDocked ? "right" : "left";
    }
    if (this._resizeGrip) {
      this._resizeGrip.textContent = rightDocked ? "◣" : "◢";
      this._resizeGrip.style.cursor = rightDocked ? "nesw-resize" : "nwse-resize";
    }
  }

  private applyCustomPosition(): void {
    if (!this._rootEl || !this._customPos) return;
    this._rootEl.style.transformOrigin = "top left";
    const rect = this._rootEl.getBoundingClientRect();
    const winW = typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1600;
    const winH = typeof window !== "undefined" && window.innerHeight > 0 ? window.innerHeight : 900;
    const scale = this._scalePercent / 100;
    const w = rect.width > 0 ? rect.width : PERF_HUD_BASE_WIDTH * scale;
    const h = rect.height > 0 ? rect.height : 320 * scale;
    const clampedX = Math.round(Math.max(6, Math.min(Math.max(6, winW - w - 6), this._customPos.x)));
    const clampedY = Math.round(Math.max(6, Math.min(Math.max(6, winH - h - 6), this._customPos.y)));
    this._customPos = { x: clampedX, y: clampedY };
    this._rootEl.style.right = "auto";
    this._rootEl.style.bottom = "auto";
    this._rootEl.style.left = `${clampedX}px`;
    this._rootEl.style.top = `${clampedY}px`;
    this.syncResizeGripOrientation();
  }

  private applyDockPosition(): void {
    if (!this._rootEl) return;
    if (this._customPos) {
      this.applyCustomPosition();
      if (this._dockBtn) this._dockBtn.title = "Snap back to Left / Right Dock";
      return;
    }
    this._rootEl.style.bottom = "auto";
    if (this._dockSide === "right") {
      this._rootEl.style.transformOrigin = "top right";
      this._rootEl.style.left = "auto";
      this._rootEl.style.right = "12px";
      this._rootEl.style.top = "20px";
      if (this._dockBtn) this._dockBtn.title = "Dock to Left";
    } else {
      this._rootEl.style.transformOrigin = "top left";
      this._rootEl.style.right = "auto";
      this._rootEl.style.left = "12px";
      this._rootEl.style.top = "20px";
      if (this._dockBtn) this._dockBtn.title = "Dock to Right";
    }
    this.syncResizeGripOrientation();
  }

  private flashStatus(msg: string): void {
    if (!this._statusEl) return;
    this._statusEl.textContent = msg;
    this._statusEl.style.opacity = "1";
    if (typeof window !== "undefined") {
      if (this._statusTimer !== undefined) window.clearTimeout(this._statusTimer);
      this._statusTimer = window.setTimeout(() => {
        if (this._statusEl) this._statusEl.style.opacity = "0";
      }, 2400);
    }
  }

  private makeActionButton(label: string, title: string, onClick: () => void, accent = false): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.title = title;
    Object.assign(btn.style, {
      pointerEvents: "auto",
      cursor: "pointer",
      border: accent
        ? "1px solid rgba(114, 241, 184, 0.55)"
        : "1px solid rgba(255, 255, 255, 0.16)",
      background: accent ? "rgba(38, 134, 98, 0.34)" : "rgba(255, 255, 255, 0.06)",
      color: accent ? "#a6ffda" : "#cbd9e8",
      borderRadius: "4px",
      padding: "3px 6px",
      fontFamily: "inherit",
      fontSize: "10px",
      fontWeight: "700",
      letterSpacing: "0.04em",
      lineHeight: "1.2",
    });
    btn.addEventListener("mouseenter", () => {
      btn.style.background = accent ? "rgba(48, 168, 122, 0.48)" : "rgba(255, 255, 255, 0.14)";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.background = accent ? "rgba(38, 134, 98, 0.34)" : "rgba(255, 255, 255, 0.06)";
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  private ensureDom(): void {
    if (this._rootEl || typeof document === "undefined") return;

    const styleId = "babylonicomicon-runtime-perf-hud-style";
    if (!document.getElementById(styleId)) {
      const styleEl = document.createElement("style");
      styleEl.id = styleId;
      styleEl.textContent =
        "#babylonicomicon-runtime-perf-hud::-webkit-scrollbar { display: none; width: 0; height: 0; }";
      document.head?.appendChild(styleEl);
    }

    const root = document.createElement("div");
    root.id = "babylonicomicon-runtime-perf-hud";
    root.title = "Drag anywhere to move · Double-click header to reset dock";
    Object.assign(root.style, {
      position: "fixed",
      width: `${PERF_HUD_BASE_WIDTH}px`,
      maxHeight: "calc(100vh - 96px)",
      overflowX: "hidden",
      overflowY: "auto",
      scrollbarWidth: "none",
      padding: "8px 10px 9px",
      borderRadius: "8px",
      background: "rgba(9, 13, 20, 0.88)",
      border: "1px solid rgba(118, 224, 178, 0.34)",
      boxShadow: "0 10px 26px rgba(0, 0, 0, 0.52)",
      backdropFilter: "blur(6px)",
      color: "#dce8f5",
      fontFamily: "Consolas, 'Cascadia Mono', 'SFMono-Regular', monospace",
      fontSize: "11px",
      fontVariantNumeric: "tabular-nums",
      pointerEvents: "auto",
      touchAction: "none",
      cursor: "grab",
      userSelect: "none",
      zIndex: "2147483000",
      display: "none",
      boxSizing: "border-box",
      transition: "border-color 140ms ease",
    });

    const header = document.createElement("div");
    Object.assign(header.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "6px",
      paddingBottom: "6px",
      marginBottom: "6px",
      borderBottom: "1px solid rgba(255, 255, 255, 0.11)",
    });

    const titleWrap = document.createElement("div");
    Object.assign(titleWrap.style, {
      display: "flex",
      flexDirection: "column",
      gap: "1px",
      minWidth: "0",
    });

    const title = document.createElement("span");
    title.textContent = "⋮⋮ PERF MONITOR [F3]";
    Object.assign(title.style, {
      fontWeight: "700",
      fontSize: "10px",
      letterSpacing: "0.06em",
      color: "#8af0c4",
    });

    const meta = document.createElement("span");
    Object.assign(meta.style, {
      fontSize: "9.5px",
      color: "#95a8bf",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    });
    titleWrap.append(title, meta);

    const rightHeader = document.createElement("div");
    Object.assign(rightHeader.style, {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      flexShrink: "0",
    });

    const fpsBadge = document.createElement("span");
    Object.assign(fpsBadge.style, {
      fontWeight: "700",
      fontSize: "14px",
      lineHeight: "1",
      padding: "3px 6px",
      borderRadius: "5px",
      background: "rgba(255, 255, 255, 0.06)",
    });

    const dockBtn = this.makeActionButton("⇄", "Dock Left / Right", () => {
      if (this._customPos) {
        this._customPos = null;
        savePerfHudPos(null);
      } else {
        this._dockSide = this._dockSide === "right" ? "left" : "right";
      }
      this.applyScaleAndPosition();
    });
    this._dockBtn = dockBtn;

    let activePointerId: number | null = null;
    let dragOffX = 0;
    let dragOffY = 0;
    let dragW = PERF_HUD_BASE_WIDTH;
    let dragH = 320;

    root.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || document.pointerLockElement) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest("button") || targetEl?.dataset.perfResize === "1") return;
      e.preventDefault();
      e.stopPropagation();
      const rect = root.getBoundingClientRect();
      activePointerId = e.pointerId;
      this._dragging = true;
      dragOffX = e.clientX - rect.left;
      dragOffY = e.clientY - rect.top;
      dragW = rect.width;
      dragH = rect.height;
      this._customPos = { x: Math.round(rect.left), y: Math.round(rect.top) };
      root.style.transformOrigin = "top left";
      root.style.right = "auto";
      root.style.bottom = "auto";
      root.style.left = `${this._customPos.x}px`;
      root.style.top = `${this._customPos.y}px`;
      root.style.cursor = "grabbing";
      root.style.borderColor = "rgba(114, 241, 184, 0.85)";
      this.syncResizeGripOrientation();
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });

    root.addEventListener("pointermove", (e) => {
      if (!this._dragging || activePointerId !== e.pointerId) return;
      const winW = window.innerWidth || 1600;
      const winH = window.innerHeight || 900;
      const maxX = Math.max(6, winW - dragW - 6);
      const maxY = Math.max(6, winH - dragH - 6);
      const nextX = Math.round(Math.max(6, Math.min(maxX, e.clientX - dragOffX)));
      const nextY = Math.round(Math.max(6, Math.min(maxY, e.clientY - dragOffY)));
      this._customPos = { x: nextX, y: nextY };
      root.style.left = `${nextX}px`;
      root.style.top = `${nextY}px`;
    });

    const finishDrag = (e: PointerEvent) => {
      if (!this._dragging || activePointerId !== e.pointerId) return;
      this._dragging = false;
      activePointerId = null;
      root.style.cursor = document.pointerLockElement ? "default" : "grab";
      root.style.borderColor = "rgba(118, 224, 178, 0.34)";
      try {
        if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      savePerfHudPos(this._customPos);
    };
    root.addEventListener("pointerup", finishDrag);
    root.addEventListener("pointercancel", finishDrag);

    header.addEventListener("dblclick", (e) => {
      if (document.pointerLockElement) return;
      if ((e.target as HTMLElement | null)?.closest("button")) return;
      e.preventDefault();
      e.stopPropagation();
      this._customPos = null;
      savePerfHudPos(null);
      this.applyScaleAndPosition();
      this.flashStatus("Dock reset");
    });

    rightHeader.append(fpsBadge, dockBtn);
    header.append(titleWrap, rightHeader);

    const spark = document.createElement("canvas");
    spark.width = SPARKLINE_LOGICAL_W * SPARKLINE_BACKING_SCALE;
    spark.height = SPARKLINE_LOGICAL_H * SPARKLINE_BACKING_SCALE;
    Object.assign(spark.style, {
      width: "100%",
      height: `${SPARKLINE_LOGICAL_H}px`,
      display: "block",
      boxSizing: "border-box",
      borderRadius: "4px",
      background: "rgba(0, 0, 0, 0.42)",
      border: "1px solid rgba(255, 255, 255, 0.08)",
    });

    const legend = document.createElement("div");
    Object.assign(legend.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      fontSize: "9px",
      color: "#8ea4be",
      margin: "3px 0 6px",
    });
    legend.innerHTML =
      `<span><span style="color:#72f1b8;">■</span> ≤18ms</span>` +
      `<span><span style="color:#ffd166;">■</span> 19–34ms hitch</span>` +
      `<span><span style="color:#ff6b6b;">■</span> &gt;34ms spike</span>`;

    const body = document.createElement("div");

    const scaleRow = document.createElement("div");
    Object.assign(scaleRow.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "5px",
      marginTop: "7px",
      paddingTop: "6px",
      borderTop: "1px solid rgba(255, 255, 255, 0.09)",
    });

    const scaleLabel = document.createElement("span");
    scaleLabel.textContent = "SIZE";
    Object.assign(scaleLabel.style, {
      fontSize: "9.5px",
      fontWeight: "700",
      letterSpacing: "0.08em",
      color: "#8da2bc",
    });

    const scaleBtns = document.createElement("div");
    Object.assign(scaleBtns.style, {
      display: "flex",
      alignItems: "center",
      gap: "4px",
    });

    const minusBtn = this.makeActionButton("−", "Shrink Perf Monitor", () => {
      this.setScalePercent(this._scalePercent - PERF_HUD_SCALE_STEP);
    });
    minusBtn.style.minWidth = "24px";

    const pctBtn = this.makeActionButton(
      `${this._scalePercent}%`,
      "Reset Perf Monitor size to 100%",
      () => this.setScalePercent(PERF_HUD_SCALE_DEFAULT)
    );
    pctBtn.style.minWidth = "44px";
    this._scalePctBtn = pctBtn;

    const plusBtn = this.makeActionButton("+", "Enlarge Perf Monitor (up to 300%)", () => {
      this.setScalePercent(this._scalePercent + PERF_HUD_SCALE_STEP);
    });
    plusBtn.style.minWidth = "24px";

    const largePresetBtn = this.makeActionButton(
      "2×",
      "Toggle Perf Monitor between 200% and 100%",
      () => this.setScalePercent(this._scalePercent >= 200 ? 100 : 200),
      true
    );

    scaleBtns.append(minusBtn, pctBtn, plusBtn, largePresetBtn);
    scaleRow.append(scaleLabel, scaleBtns);

    const actions = document.createElement("div");
    Object.assign(actions.style, {
      display: "flex",
      gap: "5px",
      marginTop: "6px",
      paddingTop: "6px",
      borderTop: "1px solid rgba(255, 255, 255, 0.08)",
    });

    const exportBtn = this.makeActionButton(
      "EXPORT JSON",
      "Download full perf report (.json) — shortcut: Shift+F3",
      () => this.exportReportFile(),
      true
    );
    exportBtn.style.flex = "1";

    const copyBtn = this.makeActionButton(
      "COPY",
      "Copy compact perf summary to clipboard",
      () => { void this.copyReportSummary(); }
    );

    const resetBtn = this.makeActionButton(
      "RESET",
      "Reset spikes and rolling stats",
      () => this.resetSession()
    );

    actions.append(exportBtn, copyBtn, resetBtn);

    const footerRow = document.createElement("div");
    Object.assign(footerRow.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: "4px",
      minHeight: "14px",
      gap: "6px",
    });

    const status = document.createElement("div");
    Object.assign(status.style, {
      fontSize: "9.5px",
      color: "#8af0c4",
      opacity: "0",
      transition: "opacity 160ms ease",
      textAlign: "left",
      flex: "1",
    });

    const resizeGrip = document.createElement("div");
    resizeGrip.dataset.perfResize = "1";
    resizeGrip.title = "Drag to resize Perf Monitor (75%–300%)";
    resizeGrip.textContent = "◢";
    Object.assign(resizeGrip.style, {
      fontSize: "11px",
      lineHeight: "1",
      color: "rgba(138, 240, 196, 0.72)",
      cursor: "nwse-resize",
      padding: "1px 2px",
      userSelect: "none",
      flexShrink: "0",
    });

    let resizePointerId: number | null = null;
    let resizeStartX = 0;
    let resizeStartY = 0;
    let resizeStartScale = PERF_HUD_SCALE_DEFAULT;

    resizeGrip.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || document.pointerLockElement) return;
      e.preventDefault();
      e.stopPropagation();
      resizePointerId = e.pointerId;
      this._resizing = true;
      resizeStartX = e.clientX;
      resizeStartY = e.clientY;
      resizeStartScale = this._scalePercent;
      root.style.borderColor = "rgba(114, 241, 184, 0.85)";
      try {
        resizeGrip.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });
    resizeGrip.addEventListener("pointermove", (e) => {
      if (!this._resizing || resizePointerId !== e.pointerId) return;
      const signX = !this._customPos && this._dockSide === "right" ? -1 : 1;
      const delta = ((e.clientX - resizeStartX) * signX + (e.clientY - resizeStartY)) * 0.5;
      const nextScale = clampPerfHudScale(resizeStartScale + delta * 0.45);
      if (nextScale !== this._scalePercent) {
        this._scalePercent = nextScale;
        this.applyScaleAndPosition();
        this.flashStatus(`Scale ${nextScale}%`);
      }
    });
    const finishResize = (e: PointerEvent) => {
      if (!this._resizing || resizePointerId !== e.pointerId) return;
      this._resizing = false;
      resizePointerId = null;
      root.style.borderColor = "rgba(118, 224, 178, 0.34)";
      try {
        if (resizeGrip.hasPointerCapture(e.pointerId)) {
          resizeGrip.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      savePerfHudScale(this._scalePercent);
    };
    resizeGrip.addEventListener("pointerup", finishResize);
    resizeGrip.addEventListener("pointercancel", finishResize);

    footerRow.append(status, resizeGrip);

    root.append(header, spark, legend, body, scaleRow, actions, footerRow);
    document.body.appendChild(root);

    this._rootEl = root;
    this._headerMetaEl = meta;
    this._fpsEl = fpsBadge;
    this._sparkCanvas = spark;
    this._sparkCtx = spark.getContext("2d");
    this._bodyEl = body;
    this._statusEl = status;
    this._footerRow = footerRow;
    this._resizeGrip = resizeGrip;

    this.applyScaleAndPosition();
  }

  private renderSnapshot(s: RuntimePerfSnapshot): void {
    if (!this._fpsEl || !this._bodyEl || !this._headerMetaEl) return;

    const fpsColor = s.fps >= 55 ? "#72f1b8" : s.fps >= 30 ? "#ffd166" : "#ff6b6b";
    this._fpsEl.textContent = `${Math.round(s.fps)} FPS`;
    this._fpsEl.style.color = fpsColor;
    this._headerMetaEl.textContent = `${s.backend} · ${s.sceneLabel}`;

    const gpuStr = s.gpuFrameMs !== null ? `${s.gpuFrameMs.toFixed(2)} ms` : "n/a";
    const peakTone = s.worstFrameMs > YELLOW_MAX_MS ? "bad" : s.worstFrameMs > GREEN_MAX_MS ? "warn" : "good";
    const drawTone = s.drawCalls > 600 ? "bad" : s.drawCalls > 350 ? "warn" : "normal";
    const lightTone = s.maxLightsOnMesh > 4 ? "bad" : s.activeLights > 4 ? "warn" : "good";
    const spikeTone = this._redSpikes > 0 ? "bad" : this._yellowHitches > 0 ? "warn" : "good";
    const heapRow =
      s.jsHeapUsedMb !== null
        ? formatRow(
            "JS Heap",
            `${s.jsHeapUsedMb.toFixed(0)} MB` +
              (s.jsHeapLimitMb !== null ? ` / ${s.jsHeapLimitMb.toFixed(0)}` : "")
          )
        : "";

    this._bodyEl.innerHTML =
      formatRow("Resolution", s.resolution) +
      formatRow("Frame / Peak", `${s.frameDeltaMs.toFixed(1)} / ${s.worstFrameMs.toFixed(1)} ms`, peakTone) +
      formatRow("Spikes (Y / R)", `${this._yellowHitches} / ${this._redSpikes} (max ${this._sessionWorstMs.toFixed(0)}ms)`, spikeTone) +
      formatRow("GPU Frame", gpuStr) +
      formatSection("CPU Breakdown (1s avg)") +
      formatRow("Scene Frame", `${s.cpuFrameMs.toFixed(2)} ms`, s.cpuFrameMs > 14 ? "warn" : "normal") +
      formatRow("Render / Eval", `${s.cpuRenderMs.toFixed(2)} / ${s.cpuActiveMeshesMs.toFixed(2)} ms`) +
      formatRow("Physics / Anim", `${s.cpuPhysicsMs.toFixed(2)} / ${s.cpuAnimationsMs.toFixed(2)} ms`) +
      formatRow("Particles / RT", `${s.cpuParticlesMs.toFixed(2)} / ${s.cpuRenderTargetsMs.toFixed(2)} ms`) +
      formatSection("Scene Counters") +
      formatRow("Draw Calls", `${s.drawCalls}`, drawTone) +
      formatRow("Meshes (Act)", `${s.activeMeshes} / ${s.totalMeshes}`) +
      formatRow("Triangles", s.triangles.toLocaleString("en-US")) +
      formatRow(
        "Lights (Mesh)",
        `${s.maxLightsOnMesh}/4${s.maxLightsOnMesh > 4 ? " !" : ""} (${s.activeLights} sc)`,
        lightTone
      ) +
      formatRow("Mats / Tex", `${s.materials} / ${s.textures}`) +
      formatRow("Particles / Shd", `${s.liveParticles} / ${s.shaderCompileCount}`) +
      heapRow;

    this.drawSparkline();
  }

  private drawSparkline(): void {
    const ctx = this._sparkCtx;
    const canvas = this._sparkCanvas;
    if (!ctx || !canvas) return;

    const w = SPARKLINE_LOGICAL_W;
    const h = SPARKLINE_LOGICAL_H;
    ctx.save();
    ctx.setTransform(SPARKLINE_BACKING_SCALE, 0, 0, SPARKLINE_BACKING_SCALE, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const maxMs = 50;
    const y60 = Math.round(h - (16.67 / maxMs) * h) + 0.5;
    const y30 = Math.round(h - (33.33 / maxMs) * h) + 0.5;

    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(114, 241, 184, 0.28)";
    ctx.beginPath();
    ctx.moveTo(0, y60);
    ctx.lineTo(w, y60);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 209, 102, 0.28)";
    ctx.beginPath();
    ctx.moveTo(0, y30);
    ctx.lineTo(w, y30);
    ctx.stroke();
    ctx.setLineDash([]);

    const n = this._sparkHistory.length;
    const barW = w / SPARKLINE_SAMPLES;
    for (let i = 0; i < n; i++) {
      const ms = this._sparkHistory[i];
      const bh = Math.max(2, Math.min(h, (ms / maxMs) * h));
      const x = (SPARKLINE_SAMPLES - n + i) * barW;
      ctx.fillStyle = ms <= GREEN_MAX_MS ? "#72f1b8" : ms <= YELLOW_MAX_MS ? "#ffd166" : "#ff6b6b";
      ctx.fillRect(x + 0.5, h - bh, Math.max(1, barW - 1), bh);
    }

    ctx.font = "9px Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 209, 102, 0.72)";
    ctx.fillText("33ms", w - 3, Math.max(9, y30 - 2));
    ctx.fillStyle = "rgba(114, 241, 184, 0.72)";
    ctx.fillText("16ms", w - 3, Math.max(18, y60 - 2));
    ctx.restore();
  }
}
