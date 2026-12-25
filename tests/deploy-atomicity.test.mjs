import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";

/**
 * Synchronization barrier that releases once `count` callers arrive.
 * Attached only to `listDefinitions()` in the legacy-race reproduction test so
 * the new atomic `allocateAndPutDefinition()` path never blocks on it.
 */
function createBarrier(count) {
  let arrived = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  return async () => {
    arrived += 1;
    if (arrived >= count) {
      release();
    }
    await gate;
  };
}

test("concurrent deployDefinition with same XML and different labels produces distinct versions without overwrite (Memory)", async () => {
  const store = new MemoryBpmsStore();
  const origList = store.listDefinitions.bind(store);
  const waitBoth = createBarrier(2);
  store.listDefinitions = async () => {
    const defs = await origList();
    await waitBoth();
    return defs;
  };

  const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });
  const [resA, resB] = await Promise.all([
    runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Label A" }),
    runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Label B" }),
  ]);

  assert.equal(resA.ok, true);
  assert.equal(resB.ok, true);
  assert.notEqual(
    resA.definition.definitionVersionId,
    resB.definition.definitionVersionId,
    "Concurrent deploys must never receive the same definitionVersionId",
  );
  assert.notEqual(resA.definition.version, resB.definition.version);

  const fetchedA = await store.getDefinition(resA.definition.definitionVersionId);
  const fetchedB = await store.getDefinition(resB.definition.definitionVersionId);
  assert.ok(fetchedA, "Definition A must remain stored under its returned ID");
  assert.ok(fetchedB, "Definition B must remain stored under its returned ID");
  assert.equal(fetchedA.name, "Label A");
  assert.equal(fetchedB.name, "Label B");
});

test("concurrent deployDefinition produces unique versions without overwrite on IndexedDbBpmsStore (fake-indexeddb)", async () => {
  const dbName = `bpms_deploy_atomic_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_001_000 });

  try {
    const results = await Promise.all(
      ["Label 1", "Label 2", "Label 3", "Label 4"].map((label) =>
        runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label }),
      ),
    );
    for (const r of results) {
      assert.equal(r.ok, true);
    }
    const ids = results.map((r) => r.definition.definitionVersionId);
    const versions = results.map((r) => r.definition.version).sort((a, b) => a - b);
    assert.equal(new Set(ids).size, 4, `Expected 4 distinct definitionVersionIds, got ${JSON.stringify(ids)}`);
    assert.deepEqual(versions, [1, 2, 3, 4]);

    for (let i = 0; i < results.length; i += 1) {
      const stored = await store.getDefinition(results[i].definition.definitionVersionId);
      assert.ok(stored);
      assert.equal(stored.name, `Label ${i + 1}`);
    }
  } finally {
    await store.close();
  }
});
