import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";

async function createStore(kind) {
  if (kind === "memory") return new MemoryBpmsStore();
  const dbName = `bpms_r4_bkpseq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
}

for (const [srcKind, dstKind] of [
  ["memory", "memory"],
  ["memory", "indexeddb"],
  ["indexeddb", "memory"],
  ["indexeddb", "indexeddb"],
]) {
  test(`${srcKind} -> ${dstKind}: restore preserves per-process version high-water mark after deleting latest definition`, async () => {
    const srcStore = await createStore(srcKind);
    const dstStore = await createStore(dstKind);
    try {
      const srcRuntime = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
      const d1 = await srcRuntime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v1" });
      const d2 = await srcRuntime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v2" });
      assert.equal(d1.ok, true);
      assert.equal(d2.ok, true);
      assert.equal(d1.definition.version, 1);
      assert.equal(d2.definition.version, 2);

      // Delete latest v2, export backup, import into empty target store
      await srcStore.deleteDefinition(d2.definition.definitionVersionId);
      const backup = await srcStore.exportBackup();
      await dstStore.importBackup(backup);

      // Both source and restored store must allocate v3 next, never reusing deleted v2 ID
      const srcNext = await srcRuntime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v3-src" });
      const dstRuntime = new BpmsRuntime({ store: dstStore, clock: () => 1_760_000_001_000 });
      const dstNext = await dstRuntime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v3-dst" });

      assert.equal(srcNext.ok, true);
      assert.equal(dstNext.ok, true);
      assert.equal(srcNext.definition.version, 3);
      assert.equal(
        dstNext.definition.version,
        3,
        `Restored store (${srcKind}->${dstKind}) reused deleted version ${dstNext.definition.version} (${dstNext.definition.definitionVersionId})`,
      );
      assert.notEqual(dstNext.definition.definitionVersionId, d2.definition.definitionVersionId);
    } finally {
      await srcStore.close();
      await dstStore.close();
    }
  });
}
