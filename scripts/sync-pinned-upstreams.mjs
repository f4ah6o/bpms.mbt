#!/usr/bin/env node
/**
 * Reproducibly synchronizes and cryptographically verifies pinned upstream commits
 * of f4ah6o/bpmn.mbt and f4ah6o/workflows.mbt declared in upstream-pins.json
 * without local paths or silent fallback to stale published packages.
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");
export const PINS_PATH = path.join(REPO_ROOT, "upstream-pins.json");
export const CACHE_ROOT = path.join(REPO_ROOT, ".cache", "upstreams");
export const MANIFEST_FILE = ".sync-manifest.json";

const BPMN_TRACKED_FILES = [
  "package.json",
  "dist/bindings/core.mjs",
  "dist/bindings/core.wasm",
  "dist/bindings/js.mjs",
  "dist/bindings/api.mjs",
  "dist/bindings/expressions.mjs",
];

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function collectFilesRecursive(baseDir, relPrefix = "") {
  const out = {};
  const dir = relPrefix ? path.join(baseDir, relPrefix) : baseDir;
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      Object.assign(out, collectFilesRecursive(baseDir, rel));
    } else if (entry.isFile() && entry.name !== MANIFEST_FILE) {
      out[rel] = sha256File(path.join(baseDir, rel));
    }
  }
  return out;
}

export function assertValidPin(name, pin) {
  if (!pin || typeof pin.repo !== "string" || !pin.repo.includes("/")) {
    throw new Error(`Pin for ${name} is missing a valid repo slug`);
  }
  if (typeof pin.commit !== "string" || !/^[0-9a-f]{40}$/.test(pin.commit)) {
    throw new Error(`Pin for ${name} (${pin.repo}) must be a full 40-char lowercase commit SHA, got: ${pin?.commit}`);
  }
}

function buildBpmnManifest(pin, destDir) {
  const files = {};
  for (const rel of BPMN_TRACKED_FILES) {
    const full = path.join(destDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Expected synced file missing in ${destDir}: ${rel}`);
    }
    files[rel] = sha256File(full);
  }
  return {
    schema: "bpms.mbt/upstream-sync-manifest@1",
    name: "bpmn",
    repo: pin.repo,
    commit: pin.commit,
    files,
  };
}

function buildWorkflowsManifest(pin, destDir) {
  const files = collectFilesRecursive(destDir, "src/core");
  if (Object.keys(files).length === 0) {
    throw new Error(`No files found under ${path.join(destDir, "src/core")}`);
  }
  return {
    schema: "bpms.mbt/upstream-sync-manifest@1",
    name: "workflows",
    repo: pin.repo,
    commit: pin.commit,
    files,
  };
}

export async function verifyBpmnSync(pin, destDir) {
  assertValidPin("bpmn", pin);
  const manifestPath = path.join(destDir, MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing sync manifest at ${manifestPath}; run npm run bootstrap`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.repo !== pin.repo || manifest.commit !== pin.commit) {
    throw new Error(
      `Pinned bpmn mismatch in ${destDir}: manifest has ${manifest.repo}@${manifest.commit}, expected ${pin.repo}@${pin.commit}`,
    );
  }
  for (const rel of BPMN_TRACKED_FILES) {
    const expectedHash = manifest.files?.[rel];
    if (!expectedHash) {
      throw new Error(`Sync manifest in ${destDir} is missing hash for ${rel}`);
    }
    const full = path.join(destDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Synced bpmn file missing: ${full}`);
    }
    const actualHash = sha256File(full);
    if (actualHash !== expectedHash) {
      throw new Error(
        `Content hash mismatch for ${rel} in ${destDir} (expected ${expectedHash.slice(0, 12)}, got ${actualHash.slice(0, 12)})`,
      );
    }
  }
  const jsUrl = `${pathToFileURL(path.join(destDir, "dist", "bindings", "js.mjs")).href}?verify=${Date.now()}-${Math.random()}`;
  const mod = await import(jsUrl);
  if (typeof mod.exportProcessIR !== "function") {
    throw new Error(
      `Synced ${pin.repo}@${pin.commit} at ${destDir} does not export exportProcessIR`,
    );
  }
  return manifest;
}

export function verifyWorkflowsSync(pin, destDir) {
  assertValidPin("workflows", pin);
  const manifestPath = path.join(destDir, MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing sync manifest at ${manifestPath}; run npm run bootstrap`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.repo !== pin.repo || manifest.commit !== pin.commit) {
    throw new Error(
      `Pinned workflows mismatch in ${destDir}: manifest has ${manifest.repo}@${manifest.commit}, expected ${pin.repo}@${pin.commit}`,
    );
  }
  const trackedEntries = Object.entries(manifest.files ?? {});
  if (trackedEntries.length === 0) {
    throw new Error(`Sync manifest in ${destDir} tracks zero files`);
  }
  for (const [rel, expectedHash] of trackedEntries) {
    const full = path.join(destDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Synced workflows file missing: ${full}`);
    }
    const actualHash = sha256File(full);
    if (actualHash !== expectedHash) {
      throw new Error(
        `Content hash mismatch for ${rel} in ${destDir} (expected ${expectedHash.slice(0, 12)}, got ${actualHash.slice(0, 12)})`,
      );
    }
  }
  const corePath = path.join(destDir, "src", "core", "core.mbt");
  if (!fs.existsSync(corePath)) {
    throw new Error(`Synced workflows core.mbt missing at ${corePath}`);
  }
  const coreSrc = fs.readFileSync(corePath, "utf8");
  if (!coreSrc.includes("pub fn check_receipt(")) {
    throw new Error(
      `Synced ${pin.repo}@${pin.commit} at ${destDir} does not expose check_receipt`,
    );
  }
  return manifest;
}

function parseArgs(argv) {
  const opts = {
    bpmnOnly: false,
    workflowsOnly: false,
    verifyOnly: false,
    packBpmnDir: null,
    bpmnDest: path.join(REPO_ROOT, "node_modules", "@f12o", "bpmn"),
    workflowsDest: path.join(REPO_ROOT, ".mooncakes", "f4ah6o", "workflows"),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--bpmn-only") opts.bpmnOnly = true;
    else if (arg === "--workflows-only") opts.workflowsOnly = true;
    else if (arg === "--verify") opts.verifyOnly = true;
    else if (arg === "--pack-bpmn" && argv[i + 1]) {
      opts.packBpmnDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === "--bpmn-dest" && argv[i + 1]) {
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
  assertValidPin(name, { repo, commit });
  const cacheDir = path.join(CACHE_ROOT, `${name}-${commit}`);
  const manifestPath = path.join(cacheDir, ".fetch-manifest.json");
  if (fs.existsSync(manifestPath)) {
    const existing = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (existing.repo === repo && existing.commit === commit && existing.tarball_sha256) {
      return cacheDir;
    }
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
  const tarballSha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const tgzPath = path.join(CACHE_ROOT, `${name}-${commit}.tar.gz`);
  fs.writeFileSync(tgzPath, buf);
  try {
    execFileSync("tar", ["-xzf", tgzPath, "--strip-components=1", "-C", cacheDir], {
      stdio: "inherit",
    });
  } finally {
    fs.rmSync(tgzPath, { force: true });
  }
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify({ repo, commit, tarball_sha256: tarballSha256 }, null, 2)}\n`,
    "utf8",
  );
  return cacheDir;
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: true });
}

async function ensureBuiltBpmnCache(pin) {
  const srcDir = await fetchPinnedRepo("bpmn", pin.repo, pin.commit);
  const builtManifestPath = path.join(srcDir, MANIFEST_FILE);
  let needsBuild = true;
  if (fs.existsSync(builtManifestPath)) {
    try {
      await verifyBpmnSync(pin, srcDir);
      needsBuild = false;
    } catch {
      needsBuild = true;
    }
  }
  if (needsBuild) {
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
    const manifest = buildBpmnManifest(pin, srcDir);
    fs.writeFileSync(builtManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  }
  return srcDir;
}

export async function syncBpmn(pin, destDir) {
  const srcDir = await ensureBuiltBpmnCache(pin);
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(path.join(srcDir, "package.json"), path.join(destDir, "package.json"));
  for (const noticeFile of ["LICENSE", "LICENSE.md", "NOTICE", "README.md"]) {
    const srcNotice = path.join(srcDir, noticeFile);
    if (fs.existsSync(srcNotice)) {
      fs.copyFileSync(srcNotice, path.join(destDir, noticeFile));
    }
  }
  copyDir(path.join(srcDir, "bindings"), path.join(destDir, "bindings"));
  copyDir(path.join(srcDir, "dist", "bindings"), path.join(destDir, "dist", "bindings"));
  const manifest = buildBpmnManifest(pin, destDir);
  fs.writeFileSync(path.join(destDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await verifyBpmnSync(pin, destDir);
  console.log(
    `[sync-pinned-upstreams] Synced & verified @f12o/bpmn -> ${pin.repo}@${pin.commit.slice(0, 10)} (${destDir})`,
  );
}

export async function packPinnedBpmn(pin, outDir) {
  const srcDir = await ensureBuiltBpmnCache(pin);
  fs.mkdirSync(outDir, { recursive: true });
  const tgzName = execFileSync("npm", ["pack", "--silent", "--pack-destination", outDir], {
    cwd: srcDir,
    encoding: "utf8",
  }).trim();
  const fullPath = path.join(outDir, tgzName);
  console.log(`[sync-pinned-upstreams] Packed pinned @f12o/bpmn tarball -> ${fullPath}`);
  return fullPath;
}

export async function syncWorkflows(pin, destDir) {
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
    for (const modFile of ["moon.mod", "moon.mod.json"]) {
      if (fs.existsSync(path.join(srcDir, modFile))) {
        fs.copyFileSync(path.join(srcDir, modFile), path.join(destDir, modFile));
      }
    }
  }
  copyDir(path.join(srcDir, "src", "core"), targetCoreDir);
  const manifest = buildWorkflowsManifest(pin, destDir);
  fs.writeFileSync(path.join(destDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  verifyWorkflowsSync(pin, destDir);
  console.log(
    `[sync-pinned-upstreams] Synced & verified f4ah6o/workflows/src/core -> ${pin.repo}@${pin.commit.slice(0, 10)}`,
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pins = JSON.parse(fs.readFileSync(PINS_PATH, "utf8"));
  if (opts.packBpmnDir) {
    await packPinnedBpmn(pins.bpmn, opts.packBpmnDir);
    return;
  }
  if (opts.verifyOnly) {
    if (!opts.workflowsOnly) await verifyBpmnSync(pins.bpmn, opts.bpmnDest);
    if (!opts.bpmnOnly) verifyWorkflowsSync(pins.workflows, opts.workflowsDest);
    console.log("[sync-pinned-upstreams] All pinned upstreams verified OK.");
    return;
  }
  if (!opts.workflowsOnly) {
    await syncBpmn(pins.bpmn, opts.bpmnDest);
  }
  if (!opts.bpmnOnly) {
    await syncWorkflows(pins.workflows, opts.workflowsDest);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error("[sync-pinned-upstreams] ERROR:", err);
    process.exit(1);
  });
}
