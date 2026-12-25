import { defineConfig } from "vite";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

function emitPagesMetadata() {
  return {
    name: "emit-pages-metadata",
    closeBundle() {
      const outDir = resolve(process.cwd(), "site/dist");
      mkdirSync(outDir, { recursive: true });
      writeFileSync(resolve(outDir, ".nojekyll"), "", "utf8");
      const meta = {
        name: "@f4ah6o/bpms",
        version: "0.1.0",
        commit: process.env.GITHUB_SHA || "local",
        builtAt: new Date().toISOString(),
      };
      writeFileSync(resolve(outDir, "version.json"), `${JSON.stringify(meta, null, 2)}\n`, "utf8");
    },
  };
}

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("@f12o/bpmn")) return "vendor-bpmn";
          if (id.includes("bpms_core.mjs")) return "bpms-core";
          return undefined;
        },
      },
    },
  },
  plugins: [emitPagesMetadata()],
});
