import { Texture } from "@babylonjs/core";

export interface SpriteClipDef {
  /** 0-indexed grid cells [col, row] where row 0 is the TOP row of the PNG. */
  frames: readonly (readonly [number, number])[];
  fps: number;
  loop?: boolean;
}

export interface SpriteUvFrame {
  uScale: number;
  vScale: number;
  uOffset: number;
  vOffset: number;
}

/**
 * Reusable grid-atlas SpriteSheetAnimator for Babylon.js 9 lit 2.5D sprite planes.
 *
 * Uses Babylon's standard invertY=true texture coordinate space (row 0 = top of PNG)
 * and applies a tiny half-texel UV inset so neighboring cells never bleed on WebGPU/WebGL2.
 */
export class SpriteSheetAnimator<TClip extends string> {
  private readonly cols: number;
  private readonly rows: number;
  private readonly clips: Record<TClip, SpriteClipDef>;
  private readonly texture: Texture;
  private readonly uvInsetU: number;
  private readonly uvInsetV: number;

  private currentClip: TClip;
  private frameIndex = 0;
  private elapsed = 0;
  private lastCol = -1;
  private lastRow = -1;

  constructor(
    texture: Texture,
    cols: number,
    rows: number,
    clips: Record<TClip, SpriteClipDef>,
    initialClip: TClip,
    texWidthPx = 1024,
    texHeightPx = 1024
  ) {
    this.texture = texture;
    this.cols = cols;
    this.rows = rows;
    this.clips = clips;
    this.currentClip = initialClip;

    // 0.75-texel inset inside each cell eliminates neighbor bleed at fractional DPI scales
    this.uvInsetU = 0.75 / texWidthPx;
    this.uvInsetV = 0.75 / texHeightPx;

    this.texture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.texture.uScale = 1 / cols - this.uvInsetU * 2;
    this.texture.vScale = 1 / rows - this.uvInsetV * 2;

    this.applyCurrentFrame(true);
  }

  public get clipName(): TClip {
    return this.currentClip;
  }

  public play(clip: TClip, restart = false): void {
    if (this.currentClip === clip && !restart) return;
    this.currentClip = clip;
    this.frameIndex = 0;
    this.elapsed = 0;
    this.applyCurrentFrame(true);
  }

  public update(dt: number, speedScale = 1): void {
    const def = this.clips[this.currentClip];
    if (!def || def.frames.length <= 1 || def.fps <= 0) return;

    this.elapsed += dt * Math.max(0.1, speedScale);
    const step = 1 / def.fps;
    while (this.elapsed >= step) {
      this.elapsed -= step;
      if (def.loop !== false) {
        this.frameIndex = (this.frameIndex + 1) % def.frames.length;
      } else {
        this.frameIndex = Math.min(def.frames.length - 1, this.frameIndex + 1);
      }
    }
    this.applyCurrentFrame(false);
  }

  /** Returns the current frame's UV rectangle so dash afterimage ghosts can clone the exact pose. */
  public getCurrentUvFrame(): SpriteUvFrame {
    return {
      uScale: this.texture.uScale,
      vScale: this.texture.vScale,
      uOffset: this.texture.uOffset,
      vOffset: this.texture.vOffset,
    };
  }

  private applyCurrentFrame(force: boolean): void {
    const def = this.clips[this.currentClip];
    const [col, row] = def.frames[Math.min(this.frameIndex, def.frames.length - 1)];
    if (!force && col === this.lastCol && row === this.lastRow) return;
    this.lastCol = col;
    this.lastRow = row;

    // With invertY=true (Babylon default), V=1 is the top of the PNG and V=0 is the bottom.
    this.texture.uOffset = col / this.cols + this.uvInsetU;
    this.texture.vOffset = 1 - (row + 1) / this.rows + this.uvInsetV;
  }
}
