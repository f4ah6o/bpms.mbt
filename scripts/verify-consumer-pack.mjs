#!/usr/bin/env node
/**
 * Verifies external package consumer installation from packed tarballs in a
 * clean temporary directory using standard npm `overrides` (no manual
 * node_modules overwrite hacks).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "bpms-consumer-"));
try {
  const bpmsTgz = execFileSync("npm", ["pack", "--silent", "--pack-destination", workDir], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  }).trim();

  // Pack the pinned @f12o/bpmn commit into the same temp dir so npm resolves it
  // via standard package.json `overrides` (no manual node_modules overwrite).
  execFileSync("node", ["scripts/sync-pinned-upstreams.mjs", "--pack-bpmn", workDir], {
    cwd: REPO_ROOT,
    stdio: "inherit",
  });
  const bpmnTgz = fs.readdirSync(workDir).find((f) => f.startsWith("f12o-bpmn-") && f.endsWith(".tgz"));
  if (!bpmnTgz) {
    throw new Error("Failed to locate packed @f12o/bpmn tarball");
  }

  const consumerPkg = {
    name: "bpms-external-consumer-test",
    version: "1.0.0",
    private: true,
    type: "module",
    dependencies: {
      "@f12o/bpmn": `file:./${bpmnTgz}`,
      "@f4ah6o/bpms": `file:./${bpmsTgz}`,
    },
    overrides: {
      "@f12o/bpmn": "$@f12o/bpmn",
    },
  };
  fs.writeFileSync(path.join(workDir, "package.json"), `${JSON.stringify(consumerPkg, null, 2)}\n`, "utf8");
  execFileSync("npm", ["install"], {
    cwd: workDir,
    stdio: "inherit",
  });

  const smokeScript = `
import { BpmsRuntime, LIBRARY_RETURN_XML } from "@f4ah6o/bpms";
const rt = new BpmsRuntime();
const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML });
if (!dep.ok) throw new Error("deploy failed: " + JSON.stringify(dep.diagnostics));
const s = await rt.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
if (!s.ok) throw new Error("start failed: " + s.error_code);
const c = await rt.completeWorkItem({
  instanceId: s.instance.instance_id,
  activationId: s.instance.work_items[0].activation_id,
  actor: "consumer-test",
  actorRole: "library.counter",
  input: { bookTitle: "Test Book", conditionOk: true },
});
if (!c.ok || c.instance.status !== "completed") throw new Error("workflow failed");
console.log("[verify-consumer-pack] External tarball consumer verified OK");
`;
  fs.writeFileSync(path.join(workDir, "smoke.mjs"), smokeScript, "utf8");
  execFileSync("node", ["smoke.mjs"], { cwd: workDir, stdio: "inherit" });
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}
