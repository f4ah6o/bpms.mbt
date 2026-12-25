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

  execFileSync("npm", ["install", "--cache", cacheDir, `./${bpmsTgz}`], {
    cwd: workDir,
    env: cleanEnv,
    stdio: "inherit",
  });

  const smokeScript = `
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { BpmsRuntime, LIBRARY_RETURN_XML } from "@f4ah6o/bpms";

function findPackageJson(startFile) {
  let dir = path.dirname(startFile);
  while (true) {
    const candidate = path.join(dir, "package.json");
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("package.json not found from " + startFile);
    dir = parent;
  }
}

const bpmsEntry = import.meta.resolve("@f4ah6o/bpms");
const reqFromBpms = createRequire(bpmsEntry);
const bpmnEntry = reqFromBpms.resolve("@f12o/bpmn");
const bpmnPkgPath = findPackageJson(bpmnEntry);
const bpmnPkg = JSON.parse(fs.readFileSync(bpmnPkgPath, "utf8"));
const bpmnMod = await import(new URL("file://" + path.resolve(bpmnEntry)).href);
const hasExportProcessIR = typeof bpmnMod.exportProcessIR === "function";
console.log(JSON.stringify({
  resolvedBpmnVersion: bpmnPkg.version,
  resolvedBpmnPkgPath: bpmnPkgPath,
  hasExportProcessIR,
}, null, 2));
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
