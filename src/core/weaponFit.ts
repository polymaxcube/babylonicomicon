import { Mesh, TransformNode } from "@babylonjs/core";

export type Vec3Like = { x: number; y: number; z: number };

/** How a held weapon or tool sits on a character's hand bone. */
export type WeaponFit = {
  /** Hand-local offset (meters when `length` is set, else hand's own units). */
  position: Vec3Like;
  /** Euler rotation in radians. */
  rotation: Vec3Like;
  /** Plain multiplier when `length` is not set. */
  scale: number;
  /** Desired world length in meters; automatically compensates for bone scale (e.g. Mixamo 0.01). */
  length?: number;
  /** Slide along the shaft as a fraction of its length. */
  gripSlide?: number;
};

/**
 * Places `weapon` (parented to `grip`, with its normalized scale in `keptScale`) onto `hand`.
 * Uses the longest bounding-box axis as the weapon shaft.
 */
export function applyWeaponFit(
  grip: TransformNode,
  weapon: Mesh,
  keptScale: number,
  hand: TransformNode,
  fit: WeaponFit
): void {
  grip.position.set(fit.position.x, fit.position.y, fit.position.z);
  grip.rotationQuaternion = null;
  grip.rotation.set(fit.rotation.x, fit.rotation.y, fit.rotation.z);
  grip.scaling.setAll(fit.scale);
  weapon.position.set(0, 0, 0);

  if (!fit.length) return;
  if (weapon.getTotalVertices() > 0) {
    weapon.refreshBoundingInfo();
  }
  const extent = weapon.getBoundingInfo().boundingBox.extendSize;
  const rawLength = Math.max(extent.x, extent.y, extent.z, 0.01) * 2 * keptScale;
  hand.computeWorldMatrix(true);
  const handScale = Math.max(hand.absoluteScaling.x, 1e-6);
  grip.position.scaleInPlace(1 / handScale);
  grip.scaling.setAll(fit.length / (rawLength * handScale));
  weapon.position.z = (fit.gripSlide ?? 0) * rawLength;
}
