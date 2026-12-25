#!/usr/bin/env node
/**
 * Reproducibly synchronizes pinned upstream commits of f4ah6o/bpmn.mbt and
 * f4ah6o/workflows.mbt declared in upstream-pins.json without local paths
 * or silent fallback to stale published packages.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PINS_PATH = path.join(REPO_ROOT, "upstream-pins.json");
const CACHE_ROOT = path.join(REPO_ROOT, ".cache", "upstreams");

function parseArgs(argv) {
  const opts = {
    bpmnOnly: false,
    workflowsOnly: false,
    bpmnDest: path.join(REPO_ROOT, "node_modules", "@f12o", "bpmn"),
    workflowsDest: path.join(REPO_ROOT, ".mooncakes", "f4ah6o", "workflows"),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--bpmn-only") opts.bpmnOnly = true;
    else if (arg === "--workflows-only") opts.workflowsOnly = true;
    else if (arg === "--bpmn-dest" && argv[i + 1]) {
      opts.bpmnDest = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === "--workflows-dest" && argv[i + 1]) {
      opts.workflowsDest = path.resolve(argv[i + 1]);
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

async function fetchPinnedRepo(name, repo, commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error(`Pin for ${name} (${repo}) must be a full 40-char commit SHA, got: ${commit}`);
  }
  const cacheDir = path.join(CACHE_ROOT, `${name}-${commit}`);
  const marker = path.join(cacheDir, ".fetched-ok");
  if (fs.existsSync(marker)) {
    return cacheDir;
  }
  fs.rmSync(cacheDir, { recursive: true, force: true });
  fs.mkdirSync(cacheDir, { recursive: true });

  const url = `https://codeload.github.com/${repo}/tar.gz/${commit}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "bpms.mbt-upstream-sync/1.0",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const tgzPath = path.join(CACHE_ROOT, `${name}-${commit}.tar.gz`);
  fs.writeFileSync(tgzPath, buf);
  try {
    execFileSync("tar", ["-xzf", tgzPath, "--strip-components=1", "-C", cacheDir], {
      stdio: "inherit",
    });
  } finally {
    fs.rmSync(tgzPath, { force: true });
  }
  fs.writeFileSync(marker, `${repo}@${commit}\n`, "utf8");
  return cacheDir;
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: true });
}

async function syncBpmn(pin, destDir) {
  const srcDir = await fetchPinnedRepo("bpmn", pin.repo, pin.commit);
  const builtMarker = path.join(srcDir, "dist", "bindings", ".built-sha");
  const expectedMarker = `${pin.commit}\n`;
  if (!fs.existsSync(builtMarker) || fs.readFileSync(builtMarker, "utf8") !== expectedMarker) {
    console.log(`[sync-pinned-upstreams] Building ${pin.repo}@${pin.commit.slice(0, 10)} bindings...`);
    execFileSync("moon", ["build", "bindings", "--target", "js", "--release"], {
      cwd: srcDir,
      stdio: "inherit",
    });
    execFileSync("moon", ["build", "bindings", "--target", "wasm-gc", "--release"], {
      cwd: srcDir,
      stdio: "inherit",
    });
    const distBindings = path.join(srcDir, "dist", "bindings");
    fs.mkdirSync(distBindings, { recursive: true });
    fs.copyFileSync(
      path.join(srcDir, "_build", "js", "release", "build", "bindings", "bindings.js"),
      path.join(distBindings, "core.mjs"),
    );
    fs.copyFileSync(
      path.join(srcDir, "_build", "wasm-gc", "release", "build", "bindings", "bindings.wasm"),
      path.join(distBindings, "core.wasm"),
    );
    for (const entry of fs.readdirSync(path.join(srcDir, "bindings"))) {
      if (entry.endsWith(".mjs") || entry.endsWith(".mts")) {
        fs.copyFileSync(
          path.join(srcDir, "bindings", entry),
          path.join(distBindings, entry),
        );
      }
    }
    fs.writeFileSync(builtMarker, expectedMarker, "utf8");
  }

  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(path.join(srcDir, "package.json"), path.join(destDir, "package.json"));
  copyDir(path.join(srcDir, "bindings"), path.join(destDir, "bindings"));
  copyDir(path.join(srcDir, "dist", "bindings"), path.join(destDir, "dist", "bindings"));

  const mod = await import(pathToFileURL(path.join(destDir, "dist", "bindings", "js.mjs")).href);
  if (typeof mod.exportProcessIR !== "function") {
    throw new Error(
      `Synced ${pin.repo}@${pin.commit} at ${destDir} does not export exportProcessIR`,
    );
  }
  console.log(
    `[sync-pinned-upstreams] Synced @f12o/bpmn -> ${pin.repo}@${pin.commit.slice(0, 10)} (${destDir})`,
  );
}

async function syncWorkflows(pin, destDir) {
  const srcDir = await fetchPinnedRepo("workflows", pin.repo, pin.commit);
  if (path.resolve(destDir) === path.resolve(REPO_ROOT, ".mooncakes", "f4ah6o", "workflows")) {
    try {
      execFileSync("moon", ["check", "--target", "js"], { cwd: REPO_ROOT, stdio: "ignore" });
    } catch {
      // Expected on clean runners before overlaying pinned workflows.mbt symbols onto .mooncakes.
    }
  }
  const targetCoreDir = path.join(destDir, "src", "core");
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
    if (fs.existsSync(path.join(srcDir, "moon.mod.json"))) {
      for (const modFile of ["moon.mod", "moon.mod.json"]) {
    if (fs.existsSync(path.join(srcDir, modFile))) {
      fs.copyFileSync(path.join(srcDir, modFile), path.join(destDir, modFile));
    }
  }
    }
  }
  copyDir(path.join(srcDir, "src", "core"), targetCoreDir);

  const coreSrc = fs.readFileSync(path.join(targetCoreDir, "core.mbt"), "utf8");
  if (!coreSrc.includes("pub fn check_receipt(")) {
    throw new Error(
      `Synced ${pin.repo}@${pin.commit} at ${targetCoreDir} does not expose check_receipt`,
    );
  }
  console.log(
    `[sync-pinned-upstreams] Synced f4ah6o/workflows/src/core -> ${pin.repo}@${pin.commit.slice(0, 10)}`,
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pins = JSON.parse(fs.readFileSync(PINS_PATH, "utf8"));
  if (!opts.workflowsOnly) {
    await syncBpmn(pins.bpmn, opts.bpmnDest);
  }
  if (!opts.bpmnOnly) {
    await syncWorkflows(pins.workflows, opts.workflowsDest);
  }
}

main().catch((err) => {
  console.error("[sync-pinned-upstreams] ERROR:", err);
  process.exit(1);
});
