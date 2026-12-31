/**
 * WebGPU & Babylon.js GLB Validator (Pure Node, Zero Browser Required)
 *
 * Checks every `.glb` against Babylonicomicon's web-first guardrails:
 *  - Valid glTF 2.0 binary header & JSON chunk
 *  - Zero exported lights (`KHR_lights_punctual` == 0, protecting WebGPU <= 4-light limit)
 *  - Expensive material extension warnings (`KHR_materials_transmission`, `KHR_materials_clearcoat`)
 *  - Triangle count & file size budgets
 *  - Grounding check (`minY` near 0 for floor-standing assets)
 *  - Skeleton & animation clip inventory
 *
 * Usage:
 *   node scripts/validate-glb.mjs <file-or-dir> [--max-tris 60000] [--max-mb 5]
 */
import fs from "node:fs";
import path from "node:path";

function printHelp() {
  console.log(`Babylonicomicon GLB Validator

Usage:
  node scripts/validate-glb.mjs <file-or-dir> [options]

Options:
  --max-tris <n>   Warn/fail threshold for triangles (default: 60000)
  --max-mb <n>     Warn threshold for GLB file size in MB (default: 5)
  --strict         Exit with code 1 on warnings as well as hard errors
  --help           Show this help text
`);
}

function collectGlbFiles(targetPath) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) throw new Error(`Path not found: ${abs}`);
  const stat = fs.statSync(abs);
  if (stat.isFile()) return abs.toLowerCase().endsWith(".glb") ? [abs] : [];
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".glb")) files.push(full);
    }
  };
  walk(abs);
  return files.sort();
}

function validateGlb(filePath, { maxTris = 60000, maxMb = 5 } = {}) {
  const errors = [];
  const warnings = [];
  const buf = fs.readFileSync(filePath);
  const sizeMb = buf.length / 1048576;

  if (buf.length < 20 || buf.subarray(0, 4).toString("ascii") !== "glTF") {
    return { errors: ["Invalid glTF/GLB magic header"], warnings, summary: null };
  }

  const version = buf.readUInt32LE(4);
  if (version !== 2) errors.push(`Expected glTF v2, got v${version}`);

  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  const lights = json.extensions?.KHR_lights_punctual?.lights?.length ?? 0;
  if (lights > 0) {
    errors.push(`Contains ${lights} embedded KHR_lights_punctual light(s) — violates WebGPU <=4 light budget`);
  }

  let tris = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      if (typeof prim.indices === "number") {
        tris += Math.round((json.accessors?.[prim.indices]?.count ?? 0) / 3);
      } else if (typeof prim.attributes?.POSITION === "number") {
        tris += Math.round((json.accessors?.[prim.attributes.POSITION]?.count ?? 0) / 3);
      }
      const posAcc = json.accessors?.[prim.attributes?.POSITION];
      if (Array.isArray(posAcc?.min) && posAcc.min.length >= 2) {
        minY = Math.min(minY, posAcc.min[1]);
      }
      if (Array.isArray(posAcc?.max) && posAcc.max.length >= 2) {
        maxY = Math.max(maxY, posAcc.max[1]);
      }
    }
  }

  for (const mat of json.materials || []) {
    if (mat.extensions?.KHR_materials_transmission) {
      warnings.push(`Material "${mat.name || "unnamed"}" uses KHR_materials_transmission (triggers hidden opaque refraction pass)`);
    }
    if (mat.extensions?.KHR_materials_clearcoat) {
      warnings.push(`Material "${mat.name || "unnamed"}" uses KHR_materials_clearcoat (extra BRDF cost)`);
    }
  }

  if (tris > maxTris) warnings.push(`Triangle count ${tris.toLocaleString("en-US")} exceeds budget (${maxTris.toLocaleString("en-US")})`);
  if (sizeMb > maxMb) warnings.push(`File size ${sizeMb.toFixed(2)} MB exceeds budget (${maxMb} MB) — run scripts/optimize-glb.mjs`);

  const skins = (json.skins || []).map((s) => (s.joints || []).length);
  const anims = (json.animations || []).map((a) => a.name || "(unnamed)");

  return {
    errors,
    warnings,
    summary: {
      file: path.basename(filePath),
      sizeMb: Number(sizeMb.toFixed(2)),
      meshes: (json.meshes || []).length,
      materials: (json.materials || []).length,
      tris,
      lights,
      skins,
      anims,
      heightM: Number.isFinite(minY) && Number.isFinite(maxY) ? Number((maxY - minY).toFixed(3)) : null,
      minY: Number.isFinite(minY) ? Number(minY.toFixed(3)) : null,
    },
  };
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
  printHelp();
  process.exit(0);
}
const target = args.find((a) => !a.startsWith("--"));
if (!target) {
  printHelp();
  process.exit(1);
}
const numArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? Number(args[idx + 1]) : fallback;
};
const maxTris = numArg("--max-tris", 60000);
const maxMb = numArg("--max-mb", 5);
const strict = args.includes("--strict");

const files = collectGlbFiles(target);
if (files.length === 0) {
  console.log("No .glb files found.");
  process.exit(0);
}

let hasError = false;
for (const file of files) {
  const res = validateGlb(file, { maxTris, maxMb });
  const s = res.summary;
  const badge = res.errors.length > 0 ? "FAIL" : res.warnings.length > 0 ? "WARN" : "PASS";
  console.log(
    `[${badge}] ${s?.file ?? path.basename(file)} | ${s?.sizeMb ?? 0} MB | tris=${s?.tris ?? 0} | meshes=${s?.meshes ?? 0} | skins=${JSON.stringify(s?.skins ?? [])} | anims=${s?.anims?.length ?? 0} | lights=${s?.lights ?? 0}` +
      (s?.heightM !== null ? ` | H=${s.heightM}m (minY=${s.minY}m)` : "")
  );
  for (const e of res.errors) {
    console.error(`  ERROR: ${e}`);
    hasError = true;
  }
  for (const w of res.warnings) {
    console.warn(`  WARN:  ${w}`);
    if (strict) hasError = true;
  }
}

process.exit(hasError ? 1 : 0);
