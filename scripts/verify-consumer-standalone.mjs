#!/usr/bin/env node
/**
 * Verifies standalone single-tarball installation of `@f4ah6o/bpms` in a clean
 * temporary directory outside the repository with an empty npm cache, unset
 * NODE_PATH, zero npm `overrides`, and zero manual node_modules swaps.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "bpms-standalone-consumer-"));
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "bpms-standalone-cache-"));
try {
  const bpmsTgz = execFileSync("npm", ["pack", "--silent", "--pack-destination", workDir], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  }).trim();

  const consumerPkg = {
    name: "bpms-standalone-consumer-test",
    version: "1.0.0",
    private: true,
    type: "module",
  };
  fs.writeFileSync(path.join(workDir, "package.json"), `${JSON.stringify(consumerPkg, null, 2)}\n`, "utf8");

  const cleanEnv = { ...process.env };
  delete cleanEnv.NODE_PATH;

  execFileSync("npm", ["install", "--offline", "--no-audit", "--no-fund", "--cache", cacheDir, `./${bpmsTgz}`], {
    cwd: workDir,
    env: cleanEnv,
    stdio: "inherit",
  });

  const smokeScript = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BpmsRuntime, LIBRARY_RETURN_XML } from "@f4ah6o/bpms";

function findPackageRoot(startFile) {
  let dir = path.dirname(startFile);
  while (true) {
    if (fs.existsSync(path.join(dir, "package.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("package.json not found from " + startFile);
    dir = parent;
  }
}

const bpmsEntry = fileURLToPath(import.meta.resolve("@f4ah6o/bpms"));
const bpmsRoot = findPackageRoot(bpmsEntry);
const candidates = [
  path.join(bpmsRoot, "node_modules", "@f12o", "bpmn"),
  path.join(process.cwd(), "node_modules", "@f12o", "bpmn"),
];
const bpmnRoot = candidates.find((dir) => fs.existsSync(path.join(dir, "package.json")));
if (!bpmnRoot) {
  throw new Error("Could not locate installed @f12o/bpmn package in " + candidates.join(", "));
}
const bpmnPkgPath = path.join(bpmnRoot, "package.json");
const bpmnPkg = JSON.parse(fs.readFileSync(bpmnPkgPath, "utf8"));
const mainExport = bpmnPkg.exports?.["."];
const relEntry = typeof mainExport === "string"
  ? mainExport
  : (mainExport?.import ?? mainExport?.default ?? bpmnPkg.main ?? "./index.js");
const bpmnMod = await import(pathToFileURL(path.resolve(bpmnRoot, relEntry)).href);
const hasExportProcessIR = typeof bpmnMod.exportProcessIR === "function";
const bundledInsideBpms = bpmnRoot.startsWith(bpmsRoot);
console.log(JSON.stringify({
  resolvedBpmnVersion: bpmnPkg.version,
  resolvedBpmnPkgPath: bpmnPkgPath,
  bundledInsideBpms,
  hasExportProcessIR,
}, null, 2));
if (!bundledInsideBpms) {
  throw new Error(\`Expected @f12o/bpmn to be bundled inside @f4ah6o/bpms, but resolved \${bpmnPkgPath}\`);
}
if (!hasExportProcessIR) {
  throw new Error(\`Resolved @f12o/bpmn@\${bpmnPkg.version} (\${bpmnPkgPath}) does not expose exportProcessIR()\`);
}

const rt = new BpmsRuntime();
const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML });
if (!dep.ok) throw new Error("deploy failed: " + JSON.stringify(dep.diagnostics));
const s = await rt.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
if (!s.ok) throw new Error("start failed: " + s.error_code);
const c = await rt.completeWorkItem({
  instanceId: s.instance.instance_id,
  activationId: s.instance.work_items[0].activation_id,
  actor: "standalone-consumer-test",
  actorRole: "library.counter",
  input: { bookTitle: "Standalone Book", conditionOk: true },
});
if (!c.ok || c.instance.status !== "completed") throw new Error("workflow failed: " + JSON.stringify(c));
console.log("[verify-consumer-standalone] Standalone single-tarball consumer verified OK");
`;
  fs.writeFileSync(path.join(workDir, "smoke.mjs"), smokeScript, "utf8");
  execFileSync("node", ["smoke.mjs"], { cwd: workDir, env: cleanEnv, stdio: "inherit" });
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.rmSync(cacheDir, { recursive: true, force: true });
}
