import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BACKUP_FORMAT,
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";

/**
 * Synchronization barrier attached only to `listDefinitions()` so it reproduces
 * the legacy read-then-write race without deadlocking the atomic transaction path.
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

for (const backend of ["memory", "indexeddb"]) {
  async function createStore() {
    if (backend === "memory") return new MemoryBpmsStore();
    const dbName = `bpms_deploy_atomic_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  }

  test(`${backend}: concurrent deployDefinition with same XML/different labels, different XMLs, and different processes`, async () => {
    const store = await createStore();
    try {
      if (backend === "memory") {
        const origList = store.listDefinitions.bind(store);
        const waitBoth = createBarrier(2);
        store.listDefinitions = async () => {
          const defs = await origList();
          await waitBoth();
          return defs;
        };
      }

      const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });

      // 1. 2-way concurrent deploy: same process, same XML, different labels A/B
      const [resA, resB] = await Promise.all([
        runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Label A" }),
        runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Label B" }),
      ]);
      assert.equal(resA.ok, true);
      assert.equal(resB.ok, true);
      assert.notEqual(resA.definition.definitionVersionId, resB.definition.definitionVersionId);
      assert.deepEqual([resA.definition.version, resB.definition.version].sort((a, b) => a - b), [1, 2]);

      const fetchedA = await store.getDefinition(resA.definition.definitionVersionId);
      const fetchedB = await store.getDefinition(resB.definition.definitionVersionId);
      assert.equal(fetchedA.name, "Label A");
      assert.equal(fetchedB.name, "Label B");

      // 2. Start an instance pinned to v1, then deploy different XML concurrently
      const started = await runtime.startInstance({
        definitionVersionId: resA.definition.definitionVersionId,
        instanceId: "inst-pinned-v1",
        commandId: "cmd-start-v1",
      });
      assert.equal(started.ok, true);

      const editedReturnXml = LIBRARY_RETURN_XML.replace("本の返却受付", "本の返却受付（改訂）");
      const [resC, resD, resOther] = await Promise.all([
        runtime.deployDefinition({ xml: editedReturnXml, label: "Edited Return" }),
        runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Label D" }),
        runtime.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "Batch Process" }),
      ]);
      assert.equal(resC.ok, true);
      assert.equal(resD.ok, true);
      assert.equal(resOther.ok, true);
      assert.deepEqual([resC.definition.version, resD.definition.version].sort((a, b) => a - b), [3, 4]);
      assert.equal(resOther.definition.version, 1);

      // Existing running instance stays pinned to v1
      const instAfter = await store.getInstance("inst-pinned-v1");
      assert.equal(instAfter.definition_version_id, resA.definition.definitionVersionId);
      const pinnedDef = await store.getDefinition(instAfter.definition_version_id);
      assert.equal(pinnedDef.name, "Label A");
      assert.equal(pinnedDef.xml, LIBRARY_RETURN_XML);
    } finally {
      await store.close();
    }
  });

  test(`${backend}: version monotonicity across gaps, deletions, and backup restore`, async () => {
    const store = await createStore();
    try {
      const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_002_000 });
      const prep1 = await runtime.prepareDefinitionRecord({ xml: LIBRARY_RETURN_XML, label: "Restored v1", versionNumber: 1 });
      const prep4 = await runtime.prepareDefinitionRecord({ xml: LIBRARY_RETURN_XML, label: "Restored v4", versionNumber: 4 });
      assert.equal(prep1.ok, true);
      assert.equal(prep4.ok, true);

      // Restore bundle with version gap (v1 and v4 only, v2/v3 missing)
      await store.importBackup({
        format: BACKUP_FORMAT,
        exportedAtMs: 1_750_000_002_000,
        definitions: [prep1.definition, prep4.definition],
        instances: [],
        receipts: [],
        journal: [],
      });

      // Next deploy must allocate v5 (never reusing gap v2/v3)
      const dep5 = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Deploy v5" });
      assert.equal(dep5.ok, true);
      assert.equal(dep5.definition.version, 5);

      // Delete v5 -> next deploy must allocate v6 (never reusing deleted v5)
      await store.deleteDefinition(dep5.definition.definitionVersionId);
      const dep6 = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Deploy v6" });
      assert.equal(dep6.ok, true);
      assert.equal(dep6.definition.version, 6);
      assert.notEqual(dep6.definition.definitionVersionId, dep5.definition.definitionVersionId);
    } finally {
      await store.close();
    }
  });
}

test("external custom store without allocateAndPutDefinition fails explicitly without silent racy fallback", async () => {
  let putCalled = false;
  const legacyCustomStore = {
    async listDefinitions() {
      return [];
    },
    async putDefinition() {
      putCalled = true;
    },
  };
  const runtime = new BpmsRuntime({ store: legacyCustomStore, clock: () => 1_750_000_003_000 });
  const res = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "External" });
  assert.equal(res.ok, false);
  assert.equal(res.error_code, "store-unsupported-atomic-deploy");
  assert.equal(putCalled, false, "Must not write to custom store when atomic deploy is unsupported");
});
