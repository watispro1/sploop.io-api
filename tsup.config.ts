import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
      "core/index": "src/core/index.ts",
      "data/index": "src/data/index.ts",
      "ws/index": "src/ws/index.ts",
      "macros/index": "src/macros/index.ts",
      "ui/index": "src/ui/index.ts",
      "bot/index": "src/bot/index.ts",
      "presets/index": "src/presets/index.ts",
    },
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    clean: false,
    target: "es2020",
    outExtension({ format }) {
      return { js: format === "esm" ? ".mjs" : ".cjs" };
    },
  },
  {
    entry: {
      "sploop-api": "src/global.ts",
    },
    format: ["iife"],
    globalName: "SploopAPI",
    minify: true,
    sourcemap: true,
    clean: false,
    target: "es2020",
    outExtension() {
      return { js: ".global.js" };
    },
  },
]);
