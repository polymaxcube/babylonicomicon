import path from "node:path";
import { defineConfig } from "vite";
import compression from "vite-plugin-compression";
import { createBabylonTreeShakePlugin } from "./scripts/babylonTreeShakePlugin.mjs";

export default defineConfig({
  base: "./",
  assetsInclude: ["**/*.wasm", "**/*.glb"],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    target: "esnext",
    outDir: "dist",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@babylonjs/havok")) return undefined;
          if (id.includes("@babylonjs/gui")) return "vendor-babylon-gui";
          if (id.includes("@babylonjs/loaders")) return "vendor-babylon-loaders";
          if (id.includes("@babylonjs/materials")) return "vendor-babylon-materials";
          if (id.includes("@babylonjs/core")) {
            if (
              id.includes("/FlowGraph/") ||
              id.includes("/XR/") ||
              id.includes("/Physics/") ||
              id.includes("/Gizmos/") ||
              id.includes("/Debug/")
            ) {
              return undefined;
            }
            return "vendor-babylon-core";
          }
          return undefined;
        },
      },
    },
  },
  plugins: [
    createBabylonTreeShakePlugin(__dirname),
    compression({
      algorithm: "brotliCompress",
      ext: ".br",
      threshold: 1024,
      deleteOriginFile: false,
    }),
    compression({
      algorithm: "gzip",
      ext: ".gz",
      threshold: 1024,
      deleteOriginFile: false,
    }),
  ],
  optimizeDeps: {
    // Keep Havok WASM unbundled in dev so the .wasm binary resolves cleanly
    exclude: ["@babylonjs/havok", "@babylonjs/core"],
  },
});
