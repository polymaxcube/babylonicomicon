import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PhysicsAggregate,
  PhysicsShapeType,
  Scene,
  Vector3,
} from "@babylonjs/core";

export interface AsciiLevelData {
  mapId: string;
  name: string;
  tileSize: number;
  wallHeight: number;
  grid: string[];
}

export interface InteractableTarget {
  id: string;
  position: Vector3;
  radius: number;
  getPrompt: () => string | null;
  interact: () => void;
}

export interface BuiltMap {
  playerSpawn: Vector3;
  interactables: InteractableTarget[];
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Data-driven JSON ASCII map builder with Havok static colliders,
 * sliding security gate, keycard pickup, and goal beacon.
 */
export function buildAsciiMap(scene: Scene, data: AsciiLevelData): BuiltMap {
  const tile = data.tileSize;
  const wallH = data.wallHeight;
  const rows = data.grid.length;
  const cols = Math.max(...data.grid.map((r) => r.length));
  const halfW = (cols * tile) / 2;
  const halfD = (rows * tile) / 2;

  const toWorld = (row: number, col: number): Vector3 =>
    new Vector3(col * tile - halfW + tile * 0.5, 0, row * tile - halfD + tile * 0.5);

  const floorMat = new PBRMaterial("floorMat", scene);
  floorMat.albedoColor = new Color3(0.14, 0.17, 0.21);
  floorMat.roughness = 0.84;
  floorMat.metallic = 0.08;

  const wallMat = new PBRMaterial("wallMat", scene);
  wallMat.albedoColor = new Color3(0.24, 0.29, 0.35);
  wallMat.roughness = 0.78;
  wallMat.metallic = 0.12;

  const gateMat = new PBRMaterial("gateMat", scene);
  gateMat.albedoColor = new Color3(0.75, 0.34, 0.18);
  gateMat.emissiveColor = new Color3(0.22, 0.06, 0.02);
  gateMat.roughness = 0.45;
  gateMat.metallic = 0.65;

  const keyMat = new PBRMaterial("keycardMat", scene);
  keyMat.albedoColor = new Color3(0.18, 0.92, 0.72);
  keyMat.emissiveColor = new Color3(0.12, 0.55, 0.42);
  keyMat.roughness = 0.35;
  keyMat.metallic = 0.25;

  const goalMat = new PBRMaterial("goalMat", scene);
  goalMat.albedoColor = new Color3(0.95, 0.78, 0.24);
  goalMat.emissiveColor = new Color3(0.45, 0.34, 0.06);
  goalMat.roughness = 0.3;
  goalMat.metallic = 0.6;

  const disposables: Array<{ dispose: () => void }> = [];
  const interactables: InteractableTarget[] = [];

  // Ground floor slab + static collider
  const floor = MeshBuilder.CreateBox(
    "mapFloor",
    { width: cols * tile, height: 0.4, depth: rows * tile },
    scene
  );
  floor.position.set(0, -0.2, 0);
  floor.material = floorMat;
  disposables.push(floor, new PhysicsAggregate(floor, PhysicsShapeType.BOX, { mass: 0, friction: 0.7 }, scene));

  let playerSpawn = new Vector3(0, 1.0, 0);
  let hasKeycard = false;
  let reachedGoal = false;

  const animatedGates: Array<{ mesh: Mesh; agg: PhysicsAggregate; closedX: number; openX: number; open: boolean }> = [];
  const spinningPickups: Mesh[] = [];

  for (let r = 0; r < rows; r++) {
    const line = data.grid[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      const pos = toWorld(r, c);

      if (ch === "#") {
        const wall = MeshBuilder.CreateBox(
          `wall_${r}_${c}`,
          { width: tile, height: wallH, depth: tile },
          scene
        );
        wall.position.set(pos.x, wallH * 0.5, pos.z);
        wall.material = wallMat;
        disposables.push(wall, new PhysicsAggregate(wall, PhysicsShapeType.BOX, { mass: 0 }, scene));
      } else if (ch === "P") {
        playerSpawn = new Vector3(pos.x, 1.05, pos.z);
      } else if (ch === "K") {
        const card = MeshBuilder.CreateBox("keycard", { width: 0.42, height: 0.26, depth: 0.04 }, scene);
        card.position.set(pos.x, 1.0, pos.z);
        card.material = keyMat;
        disposables.push(card);
        spinningPickups.push(card);
        interactables.push({
          id: `keycard_${r}_${c}`,
          position: new Vector3(pos.x, 1.0, pos.z),
          radius: 2.3,
          getPrompt: () => (hasKeycard ? null : "[E] Pick up Security Keycard"),
          interact: () => {
            if (hasKeycard) return;
            hasKeycard = true;
            card.setEnabled(false);
          },
        });
      } else if (ch === "D") {
        const gate = MeshBuilder.CreateBox(
          `gate_${r}_${c}`,
          { width: tile * 0.96, height: wallH * 0.9, depth: 0.34 },
          scene
        );
        gate.position.set(pos.x, wallH * 0.45, pos.z);
        gate.material = gateMat;
        const agg = new PhysicsAggregate(gate, PhysicsShapeType.BOX, { mass: 0 }, scene);
        disposables.push(gate, agg);

        const gateState = { mesh: gate, agg, closedX: pos.x, openX: pos.x + tile * 0.92, open: false };
        animatedGates.push(gateState);

        interactables.push({
          id: `gate_${r}_${c}`,
          position: new Vector3(pos.x, 1.2, pos.z),
          radius: 2.8,
          getPrompt: () => {
            if (gateState.open) return "[E] Close Security Gate";
            return hasKeycard ? "[E] Unlock & Open Security Gate" : "Locked — Find the Security Keycard (K)";
          },
          interact: () => {
            if (!hasKeycard) return;
            gateState.open = !gateState.open;
            gateMat.emissiveColor = gateState.open
              ? new Color3(0.05, 0.28, 0.14)
              : new Color3(0.22, 0.06, 0.02);
            // Disable collider when gate opens cleanly
            gateState.agg.body.disablePreStep = false;
            gate.position.x = gateState.open ? gateState.openX : gateState.closedX;
          },
        });
      } else if (ch === "G") {
        const beacon = MeshBuilder.CreateCylinder(
          "goalBeacon",
          { diameter: 0.9, height: 1.8, tessellation: 18 },
          scene
        );
        beacon.position.set(pos.x, 0.9, pos.z);
        beacon.material = goalMat;
        disposables.push(beacon);
        spinningPickups.push(beacon);
        interactables.push({
          id: `goal_${r}_${c}`,
          position: new Vector3(pos.x, 1.0, pos.z),
          radius: 2.5,
          getPrompt: () => (reachedGoal ? "Chamber Cleared! Press [R] to Reset" : "[E] Activate Extraction Beacon"),
          interact: () => {
            reachedGoal = true;
            goalMat.emissiveColor = new Color3(0.15, 0.85, 0.55);
          },
        });
      }
    }
  }

  let time = 0;
  const update = (dt: number): void => {
    time += dt;
    for (const mesh of spinningPickups) {
      if (!mesh.isEnabled()) continue;
      mesh.rotation.y += dt * 1.8;
      mesh.position.y = 0.95 + Math.sin(time * 2.6) * 0.08;
    }
  };

  const dispose = (): void => {
    for (const item of disposables) item.dispose();
    floorMat.dispose();
    wallMat.dispose();
    gateMat.dispose();
    keyMat.dispose();
    goalMat.dispose();
  };

  return { playerSpawn, interactables, update, dispose };
}
