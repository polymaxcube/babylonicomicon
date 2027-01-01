/**
 * Vite build plugin that rewrites barrel `import { ... } from "@babylonjs/core"` statements
 * in application source files to exact leaf module imports (`@babylonjs/core/<leaf>.js`).
 *
 * Why: `@babylonjs/core` marks files as having side effects, so any single barrel import can pull
 * dozens of unused subsystems (FlowGraph, FrameGraph, NodeMaterial, Gizmos, Sprites, LensFlares,
 * Compute, Probes, etc.) into the bundle. Rewriting at build time unlocks full tree-shaking while
 * letting developers write clean barrel imports.
 */
import fs from "node:fs";
import path from "node:path";

function buildBabylonCoreSymbolMap(rootDir) {
  const coreRoot = path.resolve(rootDir, "node_modules/@babylonjs/core");
  const symbolMap = new Map();
  const visited = new Set();

  function scanFile(absPath, publicRelOverride = null) {
    const norm = path.resolve(absPath);
    if (visited.has(norm) || !fs.existsSync(norm)) return;
    visited.add(norm);
    const src = fs.readFileSync(norm, "utf8");
    const rel = publicRelOverride ?? path.relative(coreRoot, norm).replace(/\\/g, "/");
    const dir = path.dirname(norm);

    for (const m of src.matchAll(/export\s+\*\s+from\s+["']([^"']+)["']/g)) {
      const childAbs = path.resolve(dir, m[1]);
      // Babylon.js 9.x+ pairs `<mod>.js` (side-effect wrapper calling Register*() / importing
      // shaders) with `<mod>.pure.js` (side-effect-free core). Always resolve `.pure.js` exports
      // to their enclosing `.js` wrapper so tree-shaking never strips required side effects!
      const isPureChild = childAbs.endsWith(".pure.js") || childAbs.endsWith(".types.js");
      scanFile(childAbs, isPureChild ? rel : publicRelOverride);
    }
    for (const m of src.matchAll(/export\s+\{([^}]+)\}\s+from\s+["']([^"']+)["']/g)) {
      const target = path.resolve(dir, m[2]);
      const isPureTarget = target.endsWith(".pure.js") || target.endsWith(".types.js");
      const targetRel = isPureTarget ? rel : (publicRelOverride ?? path.relative(coreRoot, target).replace(/\\/g, "/"));
      for (const part of m[1].split(",")) {
        const p = part.trim();
        if (!p) continue;
        const asMatch = p.match(/^(\w+)\s+as\s+(\w+)$/);
        const expName = asMatch ? asMatch[2] : p;
        if (!symbolMap.has(expName)) symbolMap.set(expName, `@babylonjs/core/${targetRel}`);
      }
      scanFile(target, isPureTarget ? rel : publicRelOverride);
    }
    for (const m of src.matchAll(/export\s+(?:async\s+)?(?:class|function|const|let|var)\s+(\w+)/g)) {
      if (!symbolMap.has(m[1])) symbolMap.set(m[1], `@babylonjs/core/${rel}`);
    }
    for (const m of src.matchAll(/export\s+\{([^}]+)\}\s*;/g)) {
      for (const part of m[1].split(",")) {
        const p = part.trim();
        if (!p) continue;
        const asMatch = p.match(/^(\w+)\s+as\s+(\w+)$/);
        const expName = asMatch ? asMatch[2] : p;
        if (!symbolMap.has(expName)) symbolMap.set(expName, `@babylonjs/core/${rel}`);
      }
    }
  }

  scanFile(path.join(coreRoot, "index.js"));
  return symbolMap;
}

const BARREL_IMPORT_RE = /import\s*\{([^}]+)\}\s*from\s*["']@babylonjs\/core["']\s*;?/g;

export function createBabylonTreeShakePlugin(rootDir) {
  let symbolMap = null;

  return {
    name: "babylon-core-treeshake",
    apply: "build",
    enforce: "pre",
    buildStart() {
      if (!symbolMap) {
        symbolMap = buildBabylonCoreSymbolMap(rootDir);
      }
    },
    transform(code, id) {
      const cleanId = id.split("?")[0];
      if (cleanId.includes("node_modules")) return null;
      if (!/\.(?:ts|tsx|js|mjs)$/.test(cleanId)) return null;
      if (!code.includes("@babylonjs/core")) return null;
      if (!symbolMap) symbolMap = buildBabylonCoreSymbolMap(rootDir);

      let changed = false;
      const out = code.replace(BARREL_IMPORT_RE, (_fullMatch, body) => {
        const byModule = new Map();
        const unresolved = [];

        for (const raw of body.split(",")) {
          const part = raw.trim();
          if (!part) continue;
          if (/^type\s+/.test(part)) continue;
          const asMatch = part.match(/^(\w+)\s+as\s+(\w+)$/);
          const origName = asMatch ? asMatch[1] : part;
          const leaf = symbolMap.get(origName);
          if (!leaf) {
            unresolved.push(part);
            continue;
          }
          let list = byModule.get(leaf);
          if (!list) {
            list = [];
            byModule.set(leaf, list);
          }
          list.push(part);
        }

        changed = true;
        const lines = [];
        for (const [leaf, specs] of byModule) {
          lines.push(`import { ${specs.join(", ")} } from "${leaf}";`);
        }
        if (unresolved.length > 0) {
          lines.push(`import type { ${unresolved.join(", ")} } from "@babylonjs/core";`);
        }
        return lines.join("\n");
      });

      return changed ? { code: out, map: null } : null;
    },
  };
}
