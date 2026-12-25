import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, appendFileSync, constants, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pin = JSON.parse(readFileSync(join(root, ".moonbit-toolchain.json"), "utf8"));
const moonHome = process.env.MOON_HOME ?? join(homedir(), ".moon");

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

async function download(url, dest) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`);
  writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
}

const tmp = mkdtempSync(join(tmpdir(), "moonbit-toolchain-"));
const releaseRepo = "f4ah6o/workflows.mbt";

for (const [asset, expected, dest] of [
  [pin.release.moonAsset, pin.release.moonSha256, join(tmp, "moonbit.tar.gz")],
  [pin.release.coreAsset, pin.release.coreSha256, join(tmp, "core.tar.gz")],
]) {
  const url = `https://github.com/${releaseRepo}/releases/download/${pin.release.tag}/${asset}`;
  await download(url, dest);
  const actual = sha256(dest);
  if (actual !== expected) {
    throw new Error(`sha256 mismatch for ${asset}: expected ${expected}, got ${actual}`);
  }
  console.log(`verified ${asset} sha256=${actual.slice(0, 12)}...`);
}

mkdirSync(moonHome, { recursive: true });
execFileSync("tar", ["xf", join(tmp, "moonbit.tar.gz"), "--directory", moonHome]);
execFileSync("tar", ["xf", join(tmp, "core.tar.gz"), "--directory", join(moonHome, "lib")]);
execFileSync("chmod", ["-R", "+x", join(moonHome, "bin")]);

for (const tool of ["moon", "moonc", "moonrun"]) {
  accessSync(join(moonHome, "bin", tool), constants.X_OK);
}

if (process.env.GITHUB_PATH) {
  appendFileSync(process.env.GITHUB_PATH, join(moonHome, "bin") + "\n");
}
console.log(`Installed pinned MoonBit toolchain ${pin.moon} / ${pin.moonc} at ${moonHome}`);
