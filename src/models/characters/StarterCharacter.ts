import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PhysicsAggregate,
  PhysicsShapeType,
  Scene,
  UniversalCamera,
  Vector3,
} from "@babylonjs/core";

export interface CharacterConfig {
  walkSpeed: number;
  sprintSpeed: number;
  jumpImpulse: number;
  spawn: Vector3;
}

/**
 * Clean Havok physics capsule player controller supporting:
 * - WASD movement + Shift sprint + Space jump
 * - Pointer Lock mouse look
 * - Toggleable 1st-person / 3rd-person camera (`V`)
 * - Centralized clean respawn reset (`R` / `resetToSpawn()`)
 */
export class StarterCharacter {
  public readonly mesh: Mesh;
  public readonly aggregate: PhysicsAggregate;
  public readonly camera: UniversalCamera;

  private readonly _spawn: Vector3;
  private readonly _walkSpeed: number;
  private readonly _sprintSpeed: number;
  private readonly _jumpImpulse: number;
  private readonly _keys = new Set<string>();
  private readonly _canvas: HTMLCanvasElement;

  private _yaw = 0;
  private _pitch = 0.12;
  private _thirdPerson = true;
  private _canJump = true;

  private readonly _onKeyDown: (e: KeyboardEvent) => void;
  private readonly _onKeyUp: (e: KeyboardEvent) => void;
  private readonly _onMouseMove: (e: MouseEvent) => void;
  private readonly _onCanvasClick: () => void;

  constructor(scene: Scene, canvas: HTMLCanvasElement, config: CharacterConfig) {
    this._canvas = canvas;
    this._spawn = config.spawn.clone();
    this._walkSpeed = config.walkSpeed;
    this._sprintSpeed = config.sprintSpeed;
    this._jumpImpulse = config.jumpImpulse;

    this.mesh = MeshBuilder.CreateCapsule(
      "playerCapsule",
      { height: 1.75, radius: 0.36, tessellation: 16 },
      scene
    );
    this.mesh.position.copyFrom(this._spawn);

    const bodyMat = new PBRMaterial("playerMat", scene);
    bodyMat.albedoColor = new Color3(0.24, 0.56, 0.88);
    bodyMat.roughness = 0.55;
    bodyMat.metallic = 0.15;
    this.mesh.material = bodyMat;

    this.aggregate = new PhysicsAggregate(
      this.mesh,
      PhysicsShapeType.CAPSULE,
      { mass: 70, friction: 0.2, restitution: 0 },
      scene
    );
    this.aggregate.body.setMassProperties({ inertia: Vector3.Zero() });
    this.aggregate.body.setAngularDamping(100);

    this.camera = new UniversalCamera("playerCamera", this._spawn.add(new Vector3(0, 1.4, -3.6)), scene);
    this.camera.minZ = 0.1;
    this.camera.fov = 0.92;
    scene.activeCamera = this.camera;

    this._onKeyDown = (e: KeyboardEvent) => {
      this._keys.add(e.code);
      if (e.code === "KeyV" && !e.repeat) {
        this._thirdPerson = !this._thirdPerson;
        this.mesh.isVisible = this._thirdPerson;
      } else if (e.code === "KeyR" && !e.repeat) {
        this.resetToSpawn();
      }
    };
    this._onKeyUp = (e: KeyboardEvent) => {
      this._keys.delete(e.code);
    };
    this._onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== this._canvas) return;
      this._yaw += e.movementX * 0.0024;
      this._pitch = Math.max(-1.15, Math.min(1.15, this._pitch + e.movementY * 0.0024));
    };
    this._onCanvasClick = () => {
      if (document.pointerLockElement !== this._canvas) {
        void this._canvas.requestPointerLock?.();
      }
    };

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("mousemove", this._onMouseMove);
    this._canvas.addEventListener("click", this._onCanvasClick);
  }

  public get position(): Vector3 {
    return this.mesh.position;
  }

  public resetToSpawn(): void {
    const body = this.aggregate.body;
    body.disablePreStep = false;
    this.mesh.position.copyFrom(this._spawn);
    body.setLinearVelocity(Vector3.Zero());
    body.setAngularVelocity(Vector3.Zero());
    this._yaw = 0;
    this._pitch = 0.12;
  }

  public update(): void {
    const forward = new Vector3(Math.sin(this._yaw), 0, Math.cos(this._yaw));
    const right = new Vector3(Math.cos(this._yaw), 0, -Math.sin(this._yaw));
    const move = Vector3.Zero();

    if (this._keys.has("KeyW") || this._keys.has("ArrowUp")) move.addInPlace(forward);
    if (this._keys.has("KeyS") || this._keys.has("ArrowDown")) move.subtractInPlace(forward);
    if (this._keys.has("KeyD") || this._keys.has("ArrowRight")) move.addInPlace(right);
    if (this._keys.has("KeyA") || this._keys.has("ArrowLeft")) move.subtractInPlace(right);

    const speed =
      this._keys.has("ShiftLeft") || this._keys.has("ShiftRight")
        ? this._sprintSpeed
        : this._walkSpeed;

    const currentVel = this.aggregate.body.getLinearVelocity();
    if (move.lengthSquared() > 0.0001) {
      move.normalize().scaleInPlace(speed);
      this.aggregate.body.setLinearVelocity(new Vector3(move.x, currentVel.y, move.z));
    } else {
      this.aggregate.body.setLinearVelocity(new Vector3(currentVel.x * 0.72, currentVel.y, currentVel.z * 0.72));
    }

    const grounded = Math.abs(currentVel.y) < 0.08 && this.mesh.position.y < 1.25;
    if (this._keys.has("Space") && grounded && this._canJump) {
      this._canJump = false;
      this.aggregate.body.applyImpulse(new Vector3(0, this._jumpImpulse, 0), this.mesh.position);
    } else if (!this._keys.has("Space")) {
      this._canJump = true;
    }

    // Update 1st-person or over-the-shoulder 3rd-person camera
    const headPos = this.mesh.position.add(new Vector3(0, 0.58, 0));
    if (this._thirdPerson) {
      const dist = 3.8;
      const shoulderOffset = right.scale(0.45);
      const back = new Vector3(
        -Math.sin(this._yaw) * Math.cos(this._pitch),
        Math.sin(this._pitch),
        -Math.cos(this._yaw) * Math.cos(this._pitch)
      ).scale(dist);
      this.camera.position.copyFrom(headPos).addInPlace(shoulderOffset).addInPlace(back);
      this.camera.setTarget(headPos.add(shoulderOffset));
    } else {
      this.camera.position.copyFrom(headPos);
      const lookDir = new Vector3(
        Math.sin(this._yaw) * Math.cos(this._pitch),
        -Math.sin(this._pitch),
        Math.cos(this._yaw) * Math.cos(this._pitch)
      );
      this.camera.setTarget(headPos.add(lookDir));
    }
  }

  public dispose(): void {
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("mousemove", this._onMouseMove);
    this._canvas.removeEventListener("click", this._onCanvasClick);
    this.aggregate.dispose();
    this.mesh.material?.dispose();
    this.mesh.dispose();
    this.camera.dispose();
  }
}
