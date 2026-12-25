import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BUILTIN_DEFINITIONS,
  FORM_REGISTRY,
  LIBRARY_NAME,
  ROLE_CATALOG,
} from "../js/index.mjs";

const ROOT = process.cwd();

test("examples/*.bpmn match js/examples.mjs exports byte-for-byte", () => {
  assert.equal(BUILTIN_DEFINITIONS.length, 4);
  for (const def of BUILTIN_DEFINITIONS) {
    const fileContent = readFileSync(resolve(ROOT, def.file), "utf8");
    assert.equal(
      fileContent.trimEnd(),
      def.xml.trimEnd(),
      `${def.file} must match js/examples.mjs verbatim`,
    );
  }
});

test("public library allowlist: process IDs, default auto-deploy, roles, and forms", () => {
  assert.equal(LIBRARY_NAME, "みどり市立図書館");
  assert.deepEqual(
    BUILTIN_DEFINITIONS.map((d) => d.processId),
    [
      "library_batch_reservation",
      "library_reservation",
      "library_return",
      "library_unsupported_script",
    ],
  );
  assert.deepEqual(
    BUILTIN_DEFINITIONS.filter((d) => d.defaultAutoDeploy).map((d) => d.processId),
    ["library_batch_reservation"],
  );
  assert.deepEqual(
    BUILTIN_DEFINITIONS.filter((d) => !d.deployable).map((d) => d.processId),
    ["library_unsupported_script"],
  );
  assert.deepEqual(
    ROLE_CATALOG.map((r) => r.id),
    ["patron", "library.counter", "library.upper", "library.lower", "admin"],
  );
  assert.deepEqual(Object.keys(FORM_REGISTRY).sort(), [
    "library.checkout@1",
    "library.fulfill@1",
    "library.lower@1",
    "library.notify@1",
    "library.request@1",
    "library.return@1",
    "library.review@1",
    "library.standard_request@1",
    "library.upper@1",
  ]);
});

test("package.json and LICENSE metadata integrity", () => {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "@f4ah6o/bpms");
  assert.equal(pkg.license, "Apache-2.0");
  const license = readFileSync(resolve(ROOT, "LICENSE"), "utf8");
  assert.ok(license.includes("Apache License"));
  assert.equal(license.includes("YV appropriateness"), false);
});
