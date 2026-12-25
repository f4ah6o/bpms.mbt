#!/usr/bin/env node
/**
 * Unified clean-environment bootstrap for both local development and CI.
 * Runs in deterministic order so neither `npm ci` nor `moon update` can
 * overwrite pinned upstream commits declared in `upstream-pins.json`.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function run(cmd, args) {
  console.log(`[bootstrap] $ ${cmd} ${args.join(" ")}`);
  execFileSync(cmd, args, { cwd: REPO_ROOT, stdio: "inherit" });
}

const args = new Set(process.argv.slice(2));
if (args.has("--clean-cache")) {
  fs.rmSync(path.join(REPO_ROOT, ".cache", "upstreams"), { recursive: true, force: true });
}

run("npm", ["ci"]);
run("moon", ["update"]);
run("node", ["scripts/sync-pinned-upstreams.mjs"]);
run("node", ["scripts/sync-pinned-upstreams.mjs", "--verify"]);
run("npm", ["run", "build:core"]);
console.log("[bootstrap] Clean bootstrap completed and verified.");
