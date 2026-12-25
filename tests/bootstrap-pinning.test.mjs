import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  MANIFEST_FILE,
  PINS_PATH,
  REPO_ROOT,
  assertValidPin,
  verifyBpmnSync,
  verifyWorkflowsSync,
} from "../scripts/sync-pinned-upstreams.mjs";

test("package.json has no floating 'latest' dependency specifiers and defines unified bootstrap script", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  assert.equal(typeof pkg.scripts.bootstrap, "string");
  assert.ok(pkg.scripts.bootstrap.includes("scripts/bootstrap.mjs"));
  for (const section of ["dependencies", "devDependencies", "optionalDependencies"]) {
    for (const [name, version] of Object.entries(pkg[section] ?? {})) {
      assert.notEqual(version, "latest", `${section}.${name} must not use floating "latest"`);
    }
  }
});

test("live workspace upstreams pass cryptographic content and revision verification", async () => {
  const pins = JSON.parse(fs.readFileSync(PINS_PATH, "utf8"));
  const bpmnManifest = await verifyBpmnSync(pins.bpmn, path.join(REPO_ROOT, "node_modules", "@f12o", "bpmn"));
  assert.equal(bpmnManifest.commit, pins.bpmn.commit);
  assert.ok(Object.keys(bpmnManifest.files).length >= 6);

  const wfManifest = verifyWorkflowsSync(pins.workflows, path.join(REPO_ROOT, ".mooncakes", "f4ah6o", "workflows"));
  assert.equal(wfManifest.commit, pins.workflows.commit);
  assert.ok(Object.keys(wfManifest.files).length >= 1);
});

test("pin verification rejects invalid pin, wrong commit, stale/tampered files, and missing APIs", async () => {
  const pins = JSON.parse(fs.readFileSync(PINS_PATH, "utf8"));

  // 1. Invalid pin format
  assert.throws(() => assertValidPin("bpmn", { repo: "f4ah6o/bpmn.mbt", commit: "latest" }), /40-char/);
  assert.throws(() => assertValidPin("bpmn", { repo: "invalid", commit: "0".repeat(40) }), /repo slug/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bpms-pin-neg-"));
  try {
    // 2. Wrong commit SHA in manifest
    const bpmnCopy = path.join(tmpDir, "bpmn");
    fs.cpSync(path.join(REPO_ROOT, "node_modules", "@f12o", "bpmn"), bpmnCopy, { recursive: true });
    await assert.rejects(
      () => verifyBpmnSync({ repo: pins.bpmn.repo, commit: "0".repeat(40) }, bpmnCopy),
      /Pinned bpmn mismatch/,
    );

    // 3. Tampered / stale file (content hash mismatch)
    const jsPath = path.join(bpmnCopy, "dist", "bindings", "js.mjs");
    fs.appendFileSync(jsPath, "\n// tampered\n");
    await assert.rejects(() => verifyBpmnSync(pins.bpmn, bpmnCopy), /Content hash mismatch/);

    // 4. Missing required API even if manifest hash were rewritten
    const manifestPath = path.join(bpmnCopy, MANIFEST_FILE);
    fs.writeFileSync(jsPath, "export function parse() {}\n", "utf8");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const crypto = await import("node:crypto");
    manifest.files["dist/bindings/js.mjs"] = crypto.createHash("sha256").update(fs.readFileSync(jsPath)).digest("hex");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
    await assert.rejects(() => verifyBpmnSync(pins.bpmn, bpmnCopy), /does not export exportProcessIR/);

    // 5. Workflows wrong commit, tampered file, missing API
    const wfCopy = path.join(tmpDir, "workflows");
    fs.cpSync(path.join(REPO_ROOT, ".mooncakes", "f4ah6o", "workflows"), wfCopy, { recursive: true });
    assert.throws(
      () => verifyWorkflowsSync({ repo: pins.workflows.repo, commit: "1".repeat(40) }, wfCopy),
      /Pinned workflows mismatch/,
    );
    const corePath = path.join(wfCopy, "src", "core", "core.mbt");
    fs.appendFileSync(corePath, "\n// stale\n");
    assert.throws(() => verifyWorkflowsSync(pins.workflows, wfCopy), /Content hash mismatch/);
    fs.writeFileSync(corePath, "// empty\n", "utf8");
    const wfManifest = JSON.parse(fs.readFileSync(path.join(wfCopy, MANIFEST_FILE), "utf8"));
    wfManifest.files["src/core/core.mbt"] = crypto.createHash("sha256").update(fs.readFileSync(corePath)).digest("hex");
    fs.writeFileSync(path.join(wfCopy, MANIFEST_FILE), JSON.stringify(wfManifest, null, 2), "utf8");
    assert.throws(() => verifyWorkflowsSync(pins.workflows, wfCopy), /does not expose check_receipt/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
