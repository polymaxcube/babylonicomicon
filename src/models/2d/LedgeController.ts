import { Texture } from "@babylonjs/core";
import { SpriteSheetAnimator, type SpriteClipDef, type SpriteUvFrame } from "@/models/2d/SpriteSheetAnimator";

export type LedgeState =
  | "none"
  | "LedgeGrab"
  | "LedgeHang"
  | "LedgeClimb"
  | "LedgeDrop"
  | "LedgeJump";

export type LedgeClipName = Exclude<LedgeState, "none">;

export interface LedgePlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  vx?: number;
  vy?: number;
}

export interface LedgeFrameAnchorMeta {
  col: number;
  row: number;
  state: string;
  handLocked: boolean;
  handAnchorPx: readonly [number, number];
}

export interface LedgeSheetConfig {
  texture: string;
  cols: number;
  rows: number;
  cellSize: number;
  texWidth: number;
  texHeight: number;
  footBaselinePadBottomPx: number;
  clips: Record<LedgeClipName, { frames: readonly (readonly [number, number])[]; fps: number; loop: boolean }>;
  frames: Record<string, LedgeFrameAnchorMeta>;
}

export interface LedgePhysicsIO {
  px: number;
  py: number;
  vx: number;
  vy: number;
  facing: number;
  grounded: boolean;
  airJumpsLeft: number;
}

export interface LedgeInput {
  moveDir: number;
  holdUp: boolean;
  holdDown: boolean;
  jumpPressed: boolean;
  climbPressed: boolean;
  dropPressed: boolean;
}

export interface LedgeVisualPlacement {
  /** True when the dedicated ledge spritesheet should drive the character quad. */
  useLedgeSheet: boolean;
  /** World X/Y for the bottom-center character pivot (foot anchor). */
  pivotX: number;
  pivotY: number;
  facing: number;
  /** True while hanging/climbing on the ledge side (hides top-surface floor reflection). */
  suppressTopReflection: boolean;
  /** 0..1 visibility multiplier for ground shadow while climbing onto top surface. */
  shadowFactor: number;
}

const LEDGE_TOP_VISUAL_EXTRA = 0.12; // Visual glass deck top sits +0.12m above AABB top
const LEDGE_SIDE_VISUAL_EXTRA = 0.03; // Glass slab overhangs +0.03m past AABB side

/**
 * Reusable 2D / 2.5D Ledge Grab & Mantling Controller for Babylon.js 9.
 *
 * Manages:
 * - Static & moving platform ledge-corner detection (with headroom clearance check)
 * - Full 5-state machine: LedgeGrab -> LedgeHang -> LedgeClimb / LedgeDrop / LedgeJump
 * - Exact per-frame hand-anchor locking onto `(ledgeX, ledgeY)` for both left & right facing
 * - Shared identically across Pure 2D Orthographic and 2.5D Perspective modes
 */
export class LedgeController {
  public readonly texture: Texture;
  public readonly animator: SpriteSheetAnimator<LedgeClipName>;
  private readonly cfg: LedgeSheetConfig;
  private readonly planeSize: number;
  private readonly footAnchorOffsetY: number;
  private readonly heroHalfW: number;
  private readonly heroHalfH: number;

  private state: LedgeState = "none";
  private stateTime = 0;
  private cooldown = 0;
  private attachedPlatform: LedgePlatformRect | null = null;
  private ledgeSide: "left" | "right" = "left";
  private ledgeFacing = 1;
  private lastLedgeX = 0;
  private lastLedgeY = 0;
  private currentCol = 0;
  private currentRow = 0;

  constructor(
    texture: Texture,
    cfg: LedgeSheetConfig,
    opts: { planeSize: number; footAnchorOffsetY: number; heroHalfW: number; heroHalfH: number }
  ) {
    this.texture = texture;
    this.cfg = cfg;
    this.planeSize = opts.planeSize;
    this.footAnchorOffsetY = opts.footAnchorOffsetY;
    this.heroHalfW = opts.heroHalfW;
    this.heroHalfH = opts.heroHalfH;

    const clips = cfg.clips as Record<LedgeClipName, SpriteClipDef>;
    this.animator = new SpriteSheetAnimator<LedgeClipName>(
      texture,
      cfg.cols,
      cfg.rows,
      clips,
      "LedgeGrab",
      cfg.texWidth,
      cfg.texHeight
    );
  }

  public get currentState(): LedgeState {
    return this.state;
  }

  /** True when the controller owns player physics (Grab / Hang / Climb). */
  public get isPhysicsLocked(): boolean {
    return this.state === "LedgeGrab" || this.state === "LedgeHang" || this.state === "LedgeClimb";
  }

  /** True whenever any of the 5 dedicated ledge animations is actively rendering. */
  public get isUsingLedgeSheet(): boolean {
    return this.state !== "none";
  }

  public reset(): void {
    this.state = "none";
    this.stateTime = 0;
    this.cooldown = 0;
    this.attachedPlatform = null;
  }

  public getCurrentUvFrame(): SpriteUvFrame {
    return this.animator.getCurrentUvFrame();
  }

  /** Recomputes live world coordinates of the grabbed platform corner (tracks moving platforms!). */
  private getLedgeCorner(): { x: number; y: number } {
    if (this.attachedPlatform) {
      const p = this.attachedPlatform;
      this.lastLedgeX =
        this.ledgeSide === "left"
          ? p.x - p.w * 0.5 - LEDGE_SIDE_VISUAL_EXTRA
          : p.x + p.w * 0.5 + LEDGE_SIDE_VISUAL_EXTRA;
      this.lastLedgeY = p.y + p.h * 0.5 + LEDGE_TOP_VISUAL_EXTRA;
    }
    return { x: this.lastLedgeX, y: this.lastLedgeY };
  }

  /**
   * Attempts to catch a nearby platform ledge while airborne.
   * Returns true if a ledge was grabbed this frame.
   */
  public tryGrab(
    phys: LedgePhysicsIO,
    platforms: readonly LedgePlatformRect[],
    input: LedgeInput,
    dashActive: boolean
  ): boolean {
    if (this.state !== "none" || this.cooldown > 0 || phys.grounded || dashActive) return false;
    if (input.holdDown || phys.vy > 2.4) return false;

    // Upper chest / reach height in world space
    const reachY = phys.py + this.heroHalfH * 0.62;

    for (const p of platforms) {
      const topY = p.y + p.h * 0.5 + LEDGE_TOP_VISUAL_EXTRA;
      const dy = reachY - topY;
      // Generous, crisp vertical grab window around the ledge lip
      if (dy < -0.68 || dy > 0.36) continue;

      const leftEdgeX = p.x - p.w * 0.5 - LEDGE_SIDE_VISUAL_EXTRA;
      const rightEdgeX = p.x + p.w * 0.5 + LEDGE_SIDE_VISUAL_EXTRA;

      // Left edge of platform -> heroine approaches from left facing RIGHT (+1)
      if (
        (phys.facing === 1 || input.moveDir === 1) &&
        phys.px >= leftEdgeX - this.heroHalfW - 0.38 &&
        phys.px <= leftEdgeX + 0.14 &&
        this.hasStandHeadroom(leftEdgeX + 0.52, p.y + p.h * 0.5 + this.heroHalfH, platforms, p)
      ) {
        this.enterGrab(p, "left", 1, phys);
        return true;
      }

      // Right edge of platform -> heroine approaches from right facing LEFT (-1)
      if (
        (phys.facing === -1 || input.moveDir === -1) &&
        phys.px <= rightEdgeX + this.heroHalfW + 0.38 &&
        phys.px >= rightEdgeX - 0.14 &&
        this.hasStandHeadroom(rightEdgeX - 0.52, p.y + p.h * 0.5 + this.heroHalfH, platforms, p)
      ) {
        this.enterGrab(p, "right", -1, phys);
        return true;
      }
    }

    return false;
  }

  private hasStandHeadroom(
    targetX: number,
    targetCenterY: number,
    platforms: readonly LedgePlatformRect[],
    ignore: LedgePlatformRect
  ): boolean {
    for (const other of platforms) {
      if (other === ignore) continue;
      if (
        Math.abs(targetX - other.x) < this.heroHalfW + other.w * 0.5 - 0.08 &&
        Math.abs(targetCenterY - other.y) < this.heroHalfH + other.h * 0.5 - 0.08
      ) {
        return false;
      }
    }
    return true;
  }

  private enterGrab(
    platform: LedgePlatformRect,
    side: "left" | "right",
    facing: number,
    phys: LedgePhysicsIO
  ): void {
    this.attachedPlatform = platform;
    this.ledgeSide = side;
    this.ledgeFacing = facing;
    this.state = "LedgeGrab";
    this.stateTime = 0;

    const corner = this.getLedgeCorner();
    phys.facing = facing;
    phys.vx = 0;
    phys.vy = 0;
    phys.grounded = false;
    phys.airJumpsLeft = 1; // Catching a ledge refreshes double-jump!
    phys.px = corner.x - facing * (this.heroHalfW + 0.08);
    phys.py = corner.y - this.heroHalfH * 0.85;

    this.animator.play("LedgeGrab", true);
    this.syncCurrentCell(0);
  }

  /**
   * Advances the ledge state machine, synchronizes character physics, and computes
   * exact hand-anchored visual placement for both Pure 2D and 2.5D modes.
   */
  public update(
    dt: number,
    phys: LedgePhysicsIO,
    input: LedgeInput,
    onImpulse?: (shake: number, spawnGhost?: boolean) => void
  ): LedgeVisualPlacement {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    const footYFallback = phys.py - this.heroHalfH + 0.11;
    if (this.state === "none") {
      return {
        useLedgeSheet: false,
        pivotX: phys.px,
        pivotY: footYFallback,
        facing: phys.facing,
        suppressTopReflection: false,
        shadowFactor: 1,
      };
    }

    this.stateTime += dt;
    const corner = this.getLedgeCorner();

    if (this.state === "LedgeGrab") {
      this.animator.update(dt);
      const frameIdx = this.computeClipFrameIndex("LedgeGrab", this.stateTime);
      this.syncCurrentCell(frameIdx);

      // Keep physics body neatly tucked beneath the gripped ledge corner
      phys.px = corner.x - this.ledgeFacing * (this.heroHalfW + 0.08);
      phys.py = corner.y - this.heroHalfH * 0.85;
      phys.vx = 0;
      phys.vy = 0;
      phys.facing = this.ledgeFacing;

      // Allow instant responsive action even during the brief catch impact!
      if (input.jumpPressed) {
        this.startLedgeJump(phys, input, onImpulse);
      } else if (input.dropPressed) {
        this.startLedgeDrop(phys);
      } else if (input.climbPressed) {
        this.startLedgeClimb();
      } else if (this.stateTime >= 0.165) {
        this.state = "LedgeHang";
        this.stateTime = 0;
        this.animator.play("LedgeHang", true);
        this.syncCurrentCell(0);
      }
    } else if (this.state === "LedgeHang") {
      this.animator.update(dt);
      const frameIdx = this.computeClipFrameIndex("LedgeHang", this.stateTime);
      this.syncCurrentCell(frameIdx);

      phys.px = corner.x - this.ledgeFacing * (this.heroHalfW + 0.08);
      phys.py = corner.y - this.heroHalfH * 0.85;
      phys.vx = 0;
      phys.vy = 0;
      phys.facing = this.ledgeFacing;

      const pressingToward = input.moveDir === this.ledgeFacing;
      const pressingAway = input.moveDir === -this.ledgeFacing;

      if (input.jumpPressed) {
        this.startLedgeJump(phys, input, onImpulse);
      } else if (input.dropPressed || input.holdDown || (pressingAway && this.stateTime > 0.16)) {
        this.startLedgeDrop(phys);
      } else if (input.climbPressed || input.holdUp || (pressingToward && this.stateTime > 0.22)) {
        this.startLedgeClimb();
      }
    } else if (this.state === "LedgeClimb") {
      this.animator.update(dt);
      const clipDef = this.cfg.clips.LedgeClimb;
      const totalDuration = clipDef.frames.length / clipDef.fps;
      const frameIdx = this.computeClipFrameIndex("LedgeClimb", this.stateTime);
      this.syncCurrentCell(frameIdx);

      const p = this.attachedPlatform;
      const standX = corner.x + this.ledgeFacing * 0.52;
      const standCenterY = (p ? p.y + p.h * 0.5 : corner.y - LEDGE_TOP_VISUAL_EXTRA) + this.heroHalfH;
      const t = Math.min(1, this.stateTime / totalDuration);
      const ease = t * t * (3 - 2 * t);

      phys.px = corner.x - this.ledgeFacing * 0.45 + (standX - (corner.x - this.ledgeFacing * 0.45)) * ease;
      phys.py = corner.y - this.heroHalfH * 0.7 + (standCenterY - (corner.y - this.heroHalfH * 0.7)) * ease;
      phys.vx = 0;
      phys.vy = 0;
      phys.facing = this.ledgeFacing;

      if (this.stateTime >= totalDuration) {
        // Mantle complete — hand off seamlessly to grounded locomotion right on top of the glass deck!
        phys.px = standX;
        phys.py = standCenterY;
        phys.vx = 0;
        phys.vy = 0;
        phys.grounded = true;
        phys.airJumpsLeft = 1;
        this.state = "none";
        this.attachedPlatform = null;
        this.cooldown = 0.12;
        onImpulse?.(0.03, false);
        return {
          useLedgeSheet: false,
          pivotX: phys.px,
          pivotY: phys.py - this.heroHalfH + 0.11,
          facing: phys.facing,
          suppressTopReflection: false,
          shadowFactor: 1,
        };
      }
    } else if (this.state === "LedgeDrop") {
      this.animator.update(dt);
      const frameIdx = this.computeClipFrameIndex("LedgeDrop", this.stateTime);
      this.syncCurrentCell(frameIdx);
      if (phys.grounded || this.stateTime >= 0.18) {
        this.state = "none";
        this.attachedPlatform = null;
      }
    } else if (this.state === "LedgeJump") {
      this.animator.update(dt);
      const frameIdx = this.computeClipFrameIndex("LedgeJump", this.stateTime);
      this.syncCurrentCell(frameIdx);
      if (phys.grounded || this.stateTime >= 0.28) {
        this.state = "none";
        this.attachedPlatform = null;
      }
    }

    return this.computeVisualPlacement(phys, corner);
  }

  private startLedgeClimb(): void {
    this.state = "LedgeClimb";
    this.stateTime = 0;
    this.animator.play("LedgeClimb", true);
    this.syncCurrentCell(0);
  }

  private startLedgeDrop(phys: LedgePhysicsIO): void {
    const corner = this.getLedgeCorner();
    this.state = "LedgeDrop";
    this.stateTime = 0;
    this.cooldown = 0.30;
    this.attachedPlatform = null;

    phys.px = corner.x - this.ledgeFacing * (this.heroHalfW + 0.20);
    phys.vy = -2.2;
    phys.vx = -this.ledgeFacing * 1.4;
    phys.grounded = false;

    this.animator.play("LedgeDrop", true);
    this.syncCurrentCell(0);
  }

  private startLedgeJump(
    phys: LedgePhysicsIO,
    input: LedgeInput,
    onImpulse?: (shake: number, spawnGhost?: boolean) => void
  ): void {
    const corner = this.getLedgeCorner();
    this.state = "LedgeJump";
    this.stateTime = 0;
    this.cooldown = 0.28;
    this.attachedPlatform = null;

    // Vault diagonally up-and-over if holding toward ledge or neutral; kick away if holding opposite!
    const jumpDir = input.moveDir !== 0 ? input.moveDir : this.ledgeFacing;
    phys.facing = jumpDir;
    phys.px = corner.x - this.ledgeFacing * (this.heroHalfW + 0.08);
    phys.py = corner.y - this.heroHalfH * 0.45;
    phys.vy = 12.2;
    phys.vx = jumpDir * 5.6;
    phys.grounded = false;
    phys.airJumpsLeft = 1;

    this.animator.play("LedgeJump", true);
    this.syncCurrentCell(0);
    onImpulse?.(0.06, true);
  }

  private computeClipFrameIndex(clip: LedgeClipName, timeSec: number): number {
    const def = this.cfg.clips[clip];
    const raw = Math.floor(timeSec * def.fps);
    if (def.loop) return ((raw % def.frames.length) + def.frames.length) % def.frames.length;
    return Math.min(def.frames.length - 1, Math.max(0, raw));
  }

  private syncCurrentCell(frameIdx: number): void {
    if (this.state === "none") return;
    const def = this.cfg.clips[this.state];
    const [col, row] = def.frames[Math.min(frameIdx, def.frames.length - 1)];
    this.currentCol = col;
    this.currentRow = row;
  }

  private computeVisualPlacement(
    phys: LedgePhysicsIO,
    corner: { x: number; y: number }
  ): LedgeVisualPlacement {
    if (this.state === "none") {
      return {
        useLedgeSheet: false,
        pivotX: phys.px,
        pivotY: phys.py - this.heroHalfH + 0.11,
        facing: phys.facing,
        suppressTopReflection: false,
        shadowFactor: 1,
      };
    }

    const key = `${this.currentCol},${this.currentRow}`;
    const meta = this.cfg.frames[key];

    // Hand-locked states (LedgeGrab, LedgeHang, LedgeClimb frames 0-2):
    // Lock exact hand anchor pixel [hx, hy] directly onto the glass ledge corner (corner.x, corner.y)!
    if (
      meta &&
      meta.handLocked &&
      (this.state === "LedgeGrab" || this.state === "LedgeHang" || this.state === "LedgeClimb")
    ) {
      const [hx, hy] = meta.handAnchorPx;
      const localHandX = (hx / this.cfg.cellSize - 0.5) * this.planeSize;
      const localHandY = (0.5 - hy / this.cfg.cellSize) * this.planeSize;
      const planeCenterX = corner.x - this.ledgeFacing * localHandX;
      const planeCenterY = corner.y - localHandY;

      const isMantleTop = this.state === "LedgeClimb" && this.currentCol >= 2;
      return {
        useLedgeSheet: true,
        pivotX: planeCenterX,
        pivotY: planeCenterY - this.footAnchorOffsetY,
        facing: this.ledgeFacing,
        suppressTopReflection: !isMantleTop,
        shadowFactor: isMantleTop ? 0.65 : 0,
      };
    }

    // LedgeClimb Frame 3 (Stand-Up Recovery): shoes plant cleanly on top of the glass ledge!
    if (this.state === "LedgeClimb") {
      return {
        useLedgeSheet: true,
        pivotX: corner.x + this.ledgeFacing * 0.52,
        pivotY: corner.y - 0.01,
        facing: this.ledgeFacing,
        suppressTopReflection: false,
        shadowFactor: 1,
      };
    }

    // LedgeDrop & LedgeJump (airborne physics-driven release/vault)
    return {
      useLedgeSheet: true,
      pivotX: phys.px,
      pivotY: phys.py - this.heroHalfH + 0.11,
      facing: phys.facing,
      suppressTopReflection: true,
      shadowFactor: 0.45,
    };
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
