import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync("moon", ["build", "src/bindings", "--target", "js", "--release"], {
  cwd: root,
  stdio: "inherit",
});

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const candidates = walk(join(root, "_build"))
  .filter((p) => extname(p) === ".js")
  .filter((p) => readFileSync(p, "utf8").includes("bpms_invoke"));

if (candidates.length === 0) {
  throw new Error("MoonBit build produced no JS foreign_library containing bpms_invoke");
}

candidates.sort((a, b) => a.length - b.length);
const targetDir = join(root, "dist");
mkdirSync(targetDir, { recursive: true });
const target = join(targetDir, "bpms_core.mjs");
rmSync(target, { force: true });
cpSync(candidates[0], target);
console.log(`Built MoonBit BPMS kernel: ${candidates[0]} -> ${target}`);
