import * as esbuild from "esbuild";
import { cpSync, mkdirSync } from "node:fs";

await esbuild.build({
  entryPoints: { "popup/popup": "src/popup.ts" },
  bundle: true,
  outdir: "dist",
  format: "iife",
  target: "chrome120",
  platform: "browser",
});

mkdirSync("dist/background", { recursive: true });
mkdirSync("dist/popup", { recursive: true });
cpSync("vendor/applyai/content_scripts", "dist/content_scripts", { recursive: true });
cpSync("vendor/applyai/icons", "dist/icons", { recursive: true });
cpSync("src/service_worker.js", "dist/background/service_worker.js");
cpSync("src/track.js", "dist/content_scripts/track.js");
cpSync("manifest.json", "dist/manifest.json");
cpSync("popup.html", "dist/popup/popup.html");
