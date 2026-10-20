import { createRequire } from "node:module";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const esbuild = require("../extension/node_modules/esbuild");
const root = join(process.cwd(), "vendor/ai-job-search/.agents/skills");

for (const name of readdirSync(root)) {
  const entry = join(root, name, "cli/src/cli.ts");
  if (!existsSync(entry)) continue;
  const outfile = join(root, name, "cli/cli.mjs");
  try {
    await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node22",
      outfile,
      logLevel: "silent",
    });
    console.log(name);
  } catch {
    console.error(`${name} was not bundled. It needs packages this worker does not install, so /scrape skips it until that portal is wired up.`);
  }
}
