/**
 * Lossless-Geometry GLB Optimizer for WebGPU / Babylon.js
 *
 * Preserves 100% of triangles, node names, mesh names, material names, skeletons, and animations:
 *  1. Strips expensive multi-pass material extensions (`KHR_materials_clearcoat`, `KHR_materials_transmission`).
 *  2. Strips strictly-unused `TEXCOORD_*` channels not referenced by the primitive's material.
 *  3. Applies GPU-native `KHR_mesh_quantization` (I8 normals, U16 unit UVs, U8 bone weights, U16 indices)
 *     with zero runtime WASM/CPU decode overhead.
 *  4. Re-encodes embedded PNG / oversized JPEG textures into compact `EXT_texture_webp` via `ffmpeg` (if installed).
 *  5. Compacts orphaned bufferViews into a clean 4-byte-aligned BIN chunk and verifies exact structural parity.
 *
 * Usage:
 *   node scripts/optimize-glb.mjs <file-or-dir> [--max-tex 1024] [--webp-q 84] [--dry-run]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

function printHelp() {
  console.log(`Babylonicomicon Lossless-Geometry GLB Optimizer

Usage:
  node scripts/optimize-glb.mjs <file-or-dir> [options]

Options:
  --max-tex <px>   Max texture dimension for WebP transcode (default: 1024)
  --webp-q <1-100> WebP quality level (default: 84)
  --dry-run        Measure savings without overwriting files
  --help           Show this help text
`);
}

function collectGlbFiles(targetPath) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Path not found: ${abs}`);
  }
  const stat = fs.statSync(abs);
  if (stat.isFile()) return abs.toLowerCase().endsWith(".glb") ? [abs] : [];
  const results = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".glb")) results.push(full);
    }
  };
  walk(abs);
  return results.sort();
}

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20 || buf.subarray(0, 4).toString("ascii") !== "glTF") {
    throw new Error(`Invalid GLB header: ${filePath}`);
  }
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binHdr = 20 + jsonLen;
  const binLen = binHdr + 8 <= buf.length ? buf.readUInt32LE(binHdr) : 0;
  const bin = binLen > 0 ? buf.subarray(binHdr + 8, binHdr + 8 + binLen) : Buffer.alloc(0);
  return { size: buf.length, json, bin };
}

function buildGlbBuffer(json, binBuf) {
  let jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binPad = (4 - (binBuf.length % 4)) % 4;
  const binPadded = binPad > 0 ? Buffer.concat([binBuf, Buffer.alloc(binPad, 0)]) : binBuf;
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binPadded.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jHdr = Buffer.alloc(8);
  jHdr.writeUInt32LE(jsonBuf.length, 0);
  jHdr.writeUInt32LE(0x4e4f534a, 4);

  const bHdr = Buffer.alloc(8);
  bHdr.writeUInt32LE(binPadded.length, 0);
  bHdr.writeUInt32LE(0x004e4942, 4);

  return Buffer.concat([header, jHdr, jsonBuf, bHdr, binPadded]);
}

function summarize(json) {
  let tris = 0;
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      if (typeof p.indices === "number") {
        tris += Math.round((json.accessors[p.indices]?.count || 0) / 3);
      }
    }
  }
  return {
    meshes: (json.meshes || []).length,
    materials: (json.materials || []).length,
    tris,
    skins: (json.skins || []).map((s) => (s.joints || []).length),
    anims: (json.animations || []).map((a) => `${a.name}:${(a.channels || []).length}`).sort(),
    nodes: (json.nodes || []).map((n) => n.name || ""),
    lights: (json.extensions?.KHR_lights_punctual?.lights || []).length,
  };
}

function collectMaterialUsedTexCoords(mat) {
  const used = new Set();
  if (!mat || typeof mat !== "object") return used;
  const visit = (obj) => {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (!v || typeof v !== "object") continue;
      if (k.endsWith("Texture") && typeof v.index === "number") {
        used.add(typeof v.texCoord === "number" ? v.texCoord : 0);
      } else {
        visit(v);
      }
    }
  };
  visit(mat);
  return used;
}

function convertImageToWebp(imgBytes, extHint, maxTex, webpQ) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "babylonicomicon-webp-"));
  const inFile = path.join(tmpDir, `in.${extHint}`);
  const outFile = path.join(tmpDir, "out.webp");
  try {
    fs.writeFileSync(inFile, imgBytes);
    const vf = `scale='min(${maxTex},iw)':'min(${maxTex},ih)':force_original_aspect_ratio=decrease`;
    const res = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-i",
        inFile,
        "-vf",
        vf,
        "-c:v",
        "libwebp",
        "-quality",
        String(webpQ),
        "-compression_level",
        "5",
        outFile,
      ],
      { encoding: "utf8" }
    );
    if (res.status !== 0 || !fs.existsSync(outFile)) return null;
    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export function optimizeGlbFile(filePath, { maxTex = 1024, webpQ = 84, dryRun = false } = {}) {
  const { size: origSize, json, bin } = parseGlb(filePath);
  if ((json.extensionsUsed || []).includes("EXT_meshopt_compression")) {
    console.log(`[SKIP] ${filePath} uses EXT_meshopt_compression (already compressed).`);
    return { origSize, newSize: origSize };
  }

  const before = summarize(json);

  // 1. Strip expensive multi-pass material extensions
  const strippedExts = new Set(["KHR_materials_clearcoat", "KHR_materials_transmission"]);
  for (const mat of json.materials || []) {
    if (!mat.extensions) continue;
    for (const ext of strippedExts) {
      if (ext in mat.extensions) delete mat.extensions[ext];
    }
    if (Object.keys(mat.extensions).length === 0) delete mat.extensions;
  }

  // 2. Strip strictly-unused TEXCOORD_* slots
  let strippedUvSlots = 0;
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      if (typeof p.material !== "number") continue;
      const mat = json.materials?.[p.material];
      if (!mat) continue;
      const usedTc = collectMaterialUsedTexCoords(mat);
      for (const attr of Object.keys(p.attributes || {})) {
        const match = /^TEXCOORD_(\d+)$/.exec(attr);
        if (!match) continue;
        if (!usedTc.has(Number(match[1]))) {
          delete p.attributes[attr];
          strippedUvSlots++;
        }
      }
    }
  }

  // Reachable accessors
  const usedAccessors = new Set();
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      if (typeof p.indices === "number") usedAccessors.add(p.indices);
      for (const idx of Object.values(p.attributes || {})) {
        if (typeof idx === "number") usedAccessors.add(idx);
      }
      for (const target of p.targets || []) {
        for (const idx of Object.values(target || {})) {
          if (typeof idx === "number") usedAccessors.add(idx);
        }
      }
    }
  }
  for (const s of json.skins || []) {
    if (typeof s.inverseBindMatrices === "number") usedAccessors.add(s.inverseBindMatrices);
  }
  for (const a of json.animations || []) {
    for (const smp of a.samplers || []) {
      if (typeof smp.input === "number") usedAccessors.add(smp.input);
      if (typeof smp.output === "number") usedAccessors.add(smp.output);
    }
  }

  const bvRefCount = new Map();
  const bumpBv = (bv) => {
    if (typeof bv === "number") bvRefCount.set(bv, (bvRefCount.get(bv) || 0) + 1);
  };
  for (const accIdx of usedAccessors) {
    const acc = json.accessors?.[accIdx];
    if (!acc) continue;
    bumpBv(acc.bufferView);
    if (acc.sparse) {
      bumpBv(acc.sparse.indices?.bufferView);
      bumpBv(acc.sparse.values?.bufferView);
    }
  }
  for (const img of json.images || []) bumpBv(img.bufferView);

  // 3. GPU-native KHR_mesh_quantization
  const normalSet = new Set();
  const uvSet = new Set();
  const weightSet = new Set();
  const indexSet = new Set();
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      if (typeof p.attributes?.NORMAL === "number") normalSet.add(p.attributes.NORMAL);
      for (const [attr, idx] of Object.entries(p.attributes || {})) {
        if (/^TEXCOORD_\d+$/.test(attr) && typeof idx === "number") uvSet.add(idx);
      }
      if (typeof p.attributes?.WEIGHTS_0 === "number") weightSet.add(p.attributes.WEIGHTS_0);
      if (typeof p.indices === "number") indexSet.add(p.indices);
    }
  }

  const replacedData = new Map();
  const replacedStride = new Map();
  let usesQuantization = (json.extensionsUsed || []).includes("KHR_mesh_quantization");

  for (const accIdx of normalSet) {
    const acc = json.accessors?.[accIdx];
    if (!acc || acc.componentType !== 5126 || acc.type !== "VEC3" || acc.sparse) continue;
    const bvIdx = acc.bufferView;
    if (typeof bvIdx !== "number" || bvRefCount.get(bvIdx) !== 1 || replacedData.has(bvIdx)) continue;
    const bv = json.bufferViews[bvIdx];
    if (bv.byteStride && bv.byteStride !== 12) continue;
    const srcOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const out = Buffer.alloc(acc.count * 4);
    for (let k = 0; k < acc.count; k++) {
      const nx = bin.readFloatLE(srcOff + k * 12);
      const ny = bin.readFloatLE(srcOff + k * 12 + 4);
      const nz = bin.readFloatLE(srcOff + k * 12 + 8);
      const len = Math.hypot(nx, ny, nz) || 1;
      out.writeInt8(Math.max(-127, Math.min(127, Math.round((nx / len) * 127))), k * 4);
      out.writeInt8(Math.max(-127, Math.min(127, Math.round((ny / len) * 127))), k * 4 + 1);
      out.writeInt8(Math.max(-127, Math.min(127, Math.round((nz / len) * 127))), k * 4 + 2);
      out.writeInt8(0, k * 4 + 3);
    }
    replacedData.set(bvIdx, out);
    replacedStride.set(bvIdx, 4);
    acc.componentType = 5120;
    acc.normalized = true;
    delete acc.byteOffset;
    delete acc.min;
    delete acc.max;
    usesQuantization = true;
  }

  for (const accIdx of uvSet) {
    const acc = json.accessors?.[accIdx];
    if (!acc || acc.componentType !== 5126 || acc.type !== "VEC2" || acc.sparse) continue;
    const bvIdx = acc.bufferView;
    if (typeof bvIdx !== "number" || bvRefCount.get(bvIdx) !== 1 || replacedData.has(bvIdx)) continue;
    const bv = json.bufferViews[bvIdx];
    if (bv.byteStride && bv.byteStride !== 8) continue;
    const srcOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    let inUnit = true;
    for (let k = 0; k < acc.count; k++) {
      const u = bin.readFloatLE(srcOff + k * 8);
      const v = bin.readFloatLE(srcOff + k * 8 + 4);
      if (!Number.isFinite(u) || !Number.isFinite(v) || u < -1e-4 || u > 1.0001 || v < -1e-4 || v > 1.0001) {
        inUnit = false;
        break;
      }
    }
    if (!inUnit) continue;
    const out = Buffer.alloc(acc.count * 4);
    for (let k = 0; k < acc.count; k++) {
      const u = Math.max(0, Math.min(1, bin.readFloatLE(srcOff + k * 8)));
      const v = Math.max(0, Math.min(1, bin.readFloatLE(srcOff + k * 8 + 4)));
      out.writeUInt16LE(Math.round(u * 65535), k * 4);
      out.writeUInt16LE(Math.round(v * 65535), k * 4 + 2);
    }
    replacedData.set(bvIdx, out);
    replacedStride.set(bvIdx, 4);
    acc.componentType = 5123;
    acc.normalized = true;
    delete acc.byteOffset;
    delete acc.min;
    delete acc.max;
    usesQuantization = true;
  }

  for (const accIdx of weightSet) {
    const acc = json.accessors?.[accIdx];
    if (!acc || acc.componentType !== 5126 || acc.type !== "VEC4" || acc.sparse) continue;
    const bvIdx = acc.bufferView;
    if (typeof bvIdx !== "number" || bvRefCount.get(bvIdx) !== 1 || replacedData.has(bvIdx)) continue;
    const bv = json.bufferViews[bvIdx];
    if (bv.byteStride && bv.byteStride !== 16) continue;
    const srcOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const out = Buffer.alloc(acc.count * 4);
    for (let k = 0; k < acc.count; k++) {
      const w0 = Math.max(0, bin.readFloatLE(srcOff + k * 16));
      const w1 = Math.max(0, bin.readFloatLE(srcOff + k * 16 + 4));
      const w2 = Math.max(0, bin.readFloatLE(srcOff + k * 16 + 8));
      const w3 = Math.max(0, bin.readFloatLE(srcOff + k * 16 + 12));
      const sum = w0 + w1 + w2 + w3 || 1;
      const b = [
        Math.round((w0 / sum) * 255),
        Math.round((w1 / sum) * 255),
        Math.round((w2 / sum) * 255),
        Math.round((w3 / sum) * 255),
      ];
      const diff = 255 - (b[0] + b[1] + b[2] + b[3]);
      let maxI = 0;
      for (let j = 1; j < 4; j++) if (b[j] > b[maxI]) maxI = j;
      b[maxI] = Math.max(0, Math.min(255, b[maxI] + diff));
      out.writeUInt8(b[0], k * 4);
      out.writeUInt8(b[1], k * 4 + 1);
      out.writeUInt8(b[2], k * 4 + 2);
      out.writeUInt8(b[3], k * 4 + 3);
    }
    replacedData.set(bvIdx, out);
    replacedStride.set(bvIdx, 4);
    acc.componentType = 5121;
    acc.normalized = true;
    delete acc.byteOffset;
    delete acc.min;
    delete acc.max;
  }

  for (const accIdx of indexSet) {
    const acc = json.accessors?.[accIdx];
    if (!acc || acc.componentType !== 5125 || acc.type !== "SCALAR" || acc.sparse) continue;
    const bvIdx = acc.bufferView;
    if (typeof bvIdx !== "number" || bvRefCount.get(bvIdx) !== 1 || replacedData.has(bvIdx)) continue;
    const bv = json.bufferViews[bvIdx];
    const srcOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    let maxIdx = 0;
    for (let k = 0; k < acc.count; k++) {
      const v = bin.readUInt32LE(srcOff + k * 4);
      if (v > maxIdx) maxIdx = v;
    }
    if (maxIdx >= 65535) continue;
    const out = Buffer.alloc(acc.count * 2);
    for (let k = 0; k < acc.count; k++) {
      out.writeUInt16LE(bin.readUInt32LE(srcOff + k * 4), k * 2);
    }
    replacedData.set(bvIdx, out);
    acc.componentType = 5123;
    delete acc.byteOffset;
    delete acc.min;
    delete acc.max;
  }

  // 4. WebP texture re-encoding via ffmpeg (optional if ffmpeg is installed)
  const webpConvertedImageIndices = new Set();
  let webpConvertedCount = 0;
  for (let i = 0; i < (json.images || []).length; i++) {
    const img = json.images[i];
    if (typeof img.bufferView !== "number") continue;
    const mime = img.mimeType || "";
    if (mime === "image/webp") {
      webpConvertedImageIndices.add(i);
      continue;
    }
    if (mime !== "image/png" && mime !== "image/jpeg") continue;
    const bv = json.bufferViews[img.bufferView];
    const rawBytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    if (mime === "image/jpeg" && rawBytes.length < 100 * 1024) continue;
    const webpBytes = convertImageToWebp(rawBytes, mime === "image/png" ? "png" : "jpg", maxTex, webpQ);
    if (webpBytes && webpBytes.length < rawBytes.length) {
      replacedData.set(img.bufferView, webpBytes);
      img.mimeType = "image/webp";
      webpConvertedImageIndices.add(i);
      webpConvertedCount++;
    }
  }

  if (webpConvertedImageIndices.size > 0) {
    for (const tex of json.textures || []) {
      const srcIdx = tex.extensions?.EXT_texture_webp?.source ?? tex.source;
      if (typeof srcIdx === "number" && webpConvertedImageIndices.has(srcIdx)) {
        tex.extensions = { ...(tex.extensions || {}), EXT_texture_webp: { source: srcIdx } };
        delete tex.source;
      }
    }
  }

  // 5. Compact reachable bufferViews
  const reachableBvs = new Set(bvRefCount.keys());
  const bvRemap = new Map();
  const newBvs = [];
  const chunks = [];
  let cursor = 0;

  for (let oldIdx = 0; oldIdx < (json.bufferViews || []).length; oldIdx++) {
    if (!reachableBvs.has(oldIdx)) continue;
    const bv = json.bufferViews[oldIdx];
    const data = replacedData.has(oldIdx)
      ? replacedData.get(oldIdx)
      : bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const pad = (4 - (cursor % 4)) % 4;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad));
      cursor += pad;
    }
    const nextBv = { ...bv, buffer: 0, byteOffset: cursor, byteLength: data.length };
    if (replacedStride.has(oldIdx)) nextBv.byteStride = replacedStride.get(oldIdx);
    bvRemap.set(oldIdx, newBvs.length);
    newBvs.push(nextBv);
    chunks.push(data);
    cursor += data.length;
  }

  for (let accIdx = 0; accIdx < (json.accessors || []).length; accIdx++) {
    const acc = json.accessors[accIdx];
    if (!usedAccessors.has(accIdx)) {
      delete acc.bufferView;
      delete acc.byteOffset;
      delete acc.sparse;
      continue;
    }
    if (typeof acc.bufferView === "number") acc.bufferView = bvRemap.get(acc.bufferView);
    if (acc.sparse) {
      if (typeof acc.sparse.indices?.bufferView === "number") {
        acc.sparse.indices.bufferView = bvRemap.get(acc.sparse.indices.bufferView);
      }
      if (typeof acc.sparse.values?.bufferView === "number") {
        acc.sparse.values.bufferView = bvRemap.get(acc.sparse.values.bufferView);
      }
    }
  }
  for (const img of json.images || []) {
    if (typeof img.bufferView === "number") img.bufferView = bvRemap.get(img.bufferView);
  }

  const newBin = Buffer.concat(chunks);
  json.bufferViews = newBvs;
  json.buffers = [{ byteLength: newBin.length }];

  const usedExts = new Set((json.extensionsUsed || []).filter((e) => !strippedExts.has(e)));
  const reqExts = new Set((json.extensionsRequired || []).filter((e) => !strippedExts.has(e)));
  if (usesQuantization) {
    usedExts.add("KHR_mesh_quantization");
    reqExts.add("KHR_mesh_quantization");
  }
  if (webpConvertedImageIndices.size > 0) {
    usedExts.add("EXT_texture_webp");
    reqExts.add("EXT_texture_webp");
  }
  if (usedExts.size > 0) json.extensionsUsed = [...usedExts];
  else delete json.extensionsUsed;
  if (reqExts.size > 0) json.extensionsRequired = [...reqExts];
  else delete json.extensionsRequired;

  const after = summarize(json);
  if (
    before.meshes !== after.meshes ||
    before.materials !== after.materials ||
    before.tris !== after.tris ||
    JSON.stringify(before.skins) !== JSON.stringify(after.skins) ||
    JSON.stringify(before.anims) !== JSON.stringify(after.anims) ||
    JSON.stringify(before.nodes) !== JSON.stringify(after.nodes)
  ) {
    throw new Error(`Parity mismatch on ${filePath}: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
  }

  const outBuf = buildGlbBuffer(json, newBin);
  const newSize = outBuf.length;
  if (newSize >= origSize) {
    console.log(`[SKIP] ${path.basename(filePath)} already optimal (${(origSize / 1048576).toFixed(2)} MB)`);
    return { origSize, newSize: origSize };
  }

  const pct = (((origSize - newSize) / origSize) * 100).toFixed(1);
  if (!dryRun) {
    const tmpOut = `${filePath}.opt.tmp`;
    fs.writeFileSync(tmpOut, outBuf);
    fs.renameSync(tmpOut, filePath);
  }
  console.log(
    `[${dryRun ? "DRY" : "OK"}] ${path.basename(filePath)}: ${(origSize / 1048576).toFixed(2)} MB -> ${(newSize / 1048576).toFixed(2)} MB (-${pct}%) | tris=${after.tris} | webp=${webpConvertedCount} | strippedUV=${strippedUvSlots}`
  );
  return { origSize, newSize };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("optimize-glb.mjs")) {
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
  const maxTex = numArg("--max-tex", 1024);
  const webpQ = numArg("--webp-q", 84);
  const dryRun = args.includes("--dry-run");

  const files = collectGlbFiles(target);
  if (files.length === 0) {
    console.log("No .glb files found.");
    process.exit(0);
  }

  let totalBefore = 0;
  let totalAfter = 0;
  for (const file of files) {
    const res = optimizeGlbFile(file, { maxTex, webpQ, dryRun });
    totalBefore += res.origSize;
    totalAfter += res.newSize;
  }
  const savedMb = ((totalBefore - totalAfter) / 1048576).toFixed(2);
  const savedPct = (((totalBefore - totalAfter) / Math.max(1, totalBefore)) * 100).toFixed(1);
  console.log(
    `TOTAL: ${(totalBefore / 1048576).toFixed(2)} MB -> ${(totalAfter / 1048576).toFixed(2)} MB (saved ${savedMb} MB, -${savedPct}%)`
  );
}
