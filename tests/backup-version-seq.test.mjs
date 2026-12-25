import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BACKUP_FORMAT,
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  MIGRATION_META_KEY,
  MemoryBpmsStore,
  allocateNextDefinitionRecord,
} from "../js/index.mjs";

const ALT_LIBRARY_RETURN_XML = LIBRARY_RETURN_XML.replace("返却受付", "返却受付（改訂）");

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

      // Start an instance pinned to v1 before deleting v2
      const started = await srcRuntime.startInstance({
        definitionVersionId: d1.definition.definitionVersionId,
        instanceId: `inst-pin-${srcKind}-${dstKind}`,
        commandId: "cmd-pin-start",
      });
      assert.equal(started.ok, true);

      // Delete latest v2, export backup, import into empty target store
      await srcStore.deleteDefinition(d2.definition.definitionVersionId);
      const backup = await srcStore.exportBackup();
      assert.ok(Array.isArray(backup.definitionVersionSeq), "Backup must include definitionVersionSeq");
      assert.deepEqual(backup.definitionVersionSeq, [{ processId: d1.definition.processId, lastVersion: 2 }]);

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

      // Different XML deployed after restore must also keep incrementing (v4)
      const dstDiffXml = await dstRuntime.deployDefinition({ xml: ALT_LIBRARY_RETURN_XML, label: "v4-diff" });
      assert.equal(dstDiffXml.ok, true);
      assert.equal(dstDiffXml.definition.version, 4);

      // Existing instance remains pinned to v1
      const pinned = await dstStore.getInstance(`inst-pin-${srcKind}-${dstKind}`);
      assert.equal(pinned?.definition_version_id, d1.definition.definitionVersionId);
    } finally {
      await srcStore.close();
      await dstStore.close();
    }
  });
}

test("backup/restore preserves high-water marks with 0 remaining definitions, gaps, multiple processes, destination newer counter, and excludes unrelated meta", async () => {
  const srcStore = await createStore("indexeddb");
  const dstEmpty = await createStore("indexeddb");
  const dstNewer = await createStore("memory");
  try {
    const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });

    // Deploy 3 versions of LIBRARY_RETURN_XML and 1 version of LIBRARY_BATCH_RESERVATION_XML
    const a1 = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "A1" });
    const a2 = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "A2" });
    const a3 = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "A3" });
    const b1 = await srcRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "B1" });

    // Delete ALL definitions of process A (0 remaining) and delete B1 too
    await srcStore.deleteDefinition(a1.definition.definitionVersionId);
    await srcStore.deleteDefinition(a2.definition.definitionVersionId);
    await srcStore.deleteDefinition(a3.definition.definitionVersionId);
    await srcStore.deleteDefinition(b1.definition.definitionVersionId);
    assert.equal((await srcStore.listDefinitions()).length, 0);

    // Export backup: must include high-water marks for both processes AND exclude unrelated meta (migration_v2 etc.)
    const backup = await srcStore.exportBackup();
    assert.equal(backup.definitions.length, 0);
    assert.equal("meta" in backup, false, "Backup must not export raw meta store");
    assert.deepEqual(
      backup.definitionVersionSeq,
      [
        { processId: b1.definition.processId, lastVersion: 1 },
        { processId: a1.definition.processId, lastVersion: 3 },
      ].sort((x, y) => (x.processId < y.processId ? -1 : 1)),
    );
    const jsonStr = JSON.stringify(backup);
    assert.equal(jsonStr.includes(MIGRATION_META_KEY), false, "Backup must not leak unrelated migration meta keys");

    // Import into empty DB + re-applying same backup is idempotent
    await dstEmpty.importBackup(backup);
    await dstEmpty.importBackup(backup);
    const dstEmptyRt = new BpmsRuntime({ store: dstEmpty, clock: () => 1_760_000_002_000 });
    const aNext = await dstEmptyRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "A4" });
    const bNext = await dstEmptyRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "B2" });
    assert.equal(aNext.definition.version, 4);
    assert.equal(bNext.definition.version, 2);

    // Destination already has a NEWER counter (v5) -> importing older backup (v3) must NOT roll it back
    const dstNewerRt = new BpmsRuntime({ store: dstNewer, clock: () => 1_760_000_003_000 });
    for (let i = 0; i < 5; i += 1) {
      await dstNewerRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: `N${i + 1}` });
    }
    await dstNewer.importBackup(backup);
    const afterOlderImport = await dstNewerRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "N6" });
    assert.equal(afterOlderImport.definition.version, 6);
  } finally {
    await srcStore.close();
    await dstEmpty.close();
    await dstNewer.close();
  }
});

test("old backup format without definitionVersionSeq imports cleanly and preserves max(existing, imported)", async () => {
  const srcStore = new MemoryBpmsStore();
  const dstStore = await createStore("indexeddb");
  try {
    const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
    const d1 = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v1" });
    const d2 = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v2" });
    const legacyBackup = await srcStore.exportBackup();
    delete legacyBackup.definitionVersionSeq;

    await dstStore.importBackup(legacyBackup);
    const dstRt = new BpmsRuntime({ store: dstStore, clock: () => 1_760_000_001_000 });
    const d3 = await dstRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "v3" });
    assert.equal(d3.ok, true);
    assert.equal(d3.definition.version, 3);
    assert.notEqual(d3.definition.definitionVersionId, d2.definition.definitionVersionId);
    assert.notEqual(d3.definition.definitionVersionId, d1.definition.definitionVersionId);
  } finally {
    await srcStore.close();
    await dstStore.close();
  }
});

test("concurrent deployDefinition racing with importBackup never rolls back or overwrites", async () => {
  for (const kind of ["memory", "indexeddb"]) {
    const srcStore = new MemoryBpmsStore();
    const dstStore = await createStore(kind);
    try {
      const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
      await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "S1" });
      const s2 = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "S2" });
      await srcStore.deleteDefinition(s2.definition.definitionVersionId);
      const backup = await srcStore.exportBackup();

      const dstRt = new BpmsRuntime({ store: dstStore, clock: () => 1_760_000_001_000 });
      // Race importBackup and deployDefinition concurrently
      const [impRes, depRes] = await Promise.allSettled([
        dstStore.importBackup(backup),
        dstRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Concurrent" }),
      ]);
      assert.equal(impRes.status, "fulfilled", `importBackup failed in ${kind}: ${impRes.reason}`);
      assert.equal(depRes.status, "fulfilled", `deployDefinition failed in ${kind}: ${depRes.reason}`);
      assert.equal(depRes.value.ok, true);

      // Subsequent deploy must be strictly greater than both the backup seq (2) and the concurrent deploy version
      const next = await dstRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "AfterRace" });
      assert.equal(next.ok, true);
      assert.ok(
        next.definition.version > Math.max(2, depRes.value.definition.version),
        `Expected version > ${Math.max(2, depRes.value.definition.version)}, got ${next.definition.version}`,
      );
    } finally {
      await srcStore.close();
      await dstStore.close();
    }
  }
});

test("malformed definitionVersionSeq, ID/version mismatches, and MAX_SAFE_INTEGER overflow are rejected with zero state mutation", async () => {
  const store = await createStore("indexeddb");
  try {
    const rt = new BpmsRuntime({ store, clock: () => 1_760_000_000_000 });
    const d1 = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Baseline" });
    const baseBundle = {
      format: BACKUP_FORMAT,
      exportedAtMs: 1_760_000_000_000,
      definitions: [],
      instances: [],
      receipts: [],
      journal: [],
    };

    const invalidBundles = [
      { ...baseBundle, definitionVersionSeq: "not-an-array" },
      { ...baseBundle, definitionVersionSeq: [{ processId: "", lastVersion: 2 }] },
      { ...baseBundle, definitionVersionSeq: [{ processId: "p1", lastVersion: 0 }] },
      { ...baseBundle, definitionVersionSeq: [{ processId: "p1", lastVersion: -3 }] },
      { ...baseBundle, definitionVersionSeq: [{ processId: "p1", lastVersion: 1.5 }] },
      { ...baseBundle, definitionVersionSeq: [{ processId: "p1", lastVersion: Number.MAX_SAFE_INTEGER + 1 }] },
      {
        ...baseBundle,
        definitionVersionSeq: [
          { processId: "p1", lastVersion: 2 },
          { processId: "p1", lastVersion: 3 },
        ],
      },
      {
        ...baseBundle,
        definitions: [
          {
            ...d1.definition,
            definitionVersionId: `${d1.definition.processId}@v9-deadbeef`,
            version: 2, // Mismatches @v9 in definitionVersionId
          },
        ],
      },
      {
        ...baseBundle,
        definitions: [
          {
            ...d1.definition,
            definitionVersionId: "other_process@v1-deadbeef",
            processId: d1.definition.processId, // Mismatches prefix in definitionVersionId
          },
        ],
      },
    ];

    for (const bad of invalidBundles) {
      await assert.rejects(() => store.importBackup(bad), (err) => err?.code === "invalid-backup");
    }

    // Store state must remain completely untouched after rejected imports
    const defsAfter = await store.listDefinitions();
    assert.equal(defsAfter.length, 1);
    assert.equal(defsAfter[0].definitionVersionId, d1.definition.definitionVersionId);

    // MAX_SAFE_INTEGER overflow in allocateNextDefinitionRecord throws structured error
    assert.throws(
      () =>
        allocateNextDefinitionRecord(
          [],
          { key: "def_version_seq::p1", processId: "p1", lastVersion: Number.MAX_SAFE_INTEGER },
          {
            processId: "p1",
            xmlDigest: "abcdef0123456789",
            name: "Overflow",
            xml: "<xml/>",
            ir: {},
            runtimeVersion: "0.1.0",
            deployedAtMs: 1_760_000_000_000,
          },
        ),
      (err) => err?.code === "definition-version-overflow",
    );
  } finally {
    await store.close();
  }
});
