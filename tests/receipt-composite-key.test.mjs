import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BACKUP_FORMAT,
  BpmsRuntime,
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
  LIBRARY_RETURN_XML,
  MIGRATION_V3_META_KEY,
  MemoryBpmsStore,
  hashCommandPayload,
  makeReceiptKey,
  parseReceiptKey,
} from "../js/index.mjs";

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function seedV2Database(dbName, { definitions = [], instances = [], receipts = [], journal = [] }) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("definitions", { keyPath: "definitionVersionId" });
      db.createObjectStore("instances", { keyPath: "instance_id" });
      const ws = db.createObjectStore("workItems", { keyPath: "key" });
      ws.createIndex("by_instance", "instance_id", { unique: false });
      ws.createIndex("by_role_status", ["candidate_role", "status"], { unique: false });
      const ts = db.createObjectStore("timers", { keyPath: "key" });
      ts.createIndex("by_instance", "instance_id", { unique: false });
      ts.createIndex("by_status_due", ["status", "due_at_ms"], { unique: false });
      db.createObjectStore("receipts", { keyPath: "key" });
      const js = db.createObjectStore("journal", { keyPath: "key" });
      js.createIndex("by_instance", "instance_id", { unique: false });
      db.createObjectStore("meta", { keyPath: "key" });
      const as = db.createObjectStore("archivedLegacy", { keyPath: "key" });
      as.createIndex("by_store", "store", { unique: false });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["definitions", "instances", "receipts", "journal"], "readwrite");
      for (const d of definitions) tx.objectStore("definitions").put(d);
      for (const i of instances) tx.objectStore("instances").put(i);
      for (const r of receipts) tx.objectStore("receipts").put(r);
      for (const j of journal) tx.objectStore("journal").put(j);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });
}

function readRawReceiptsAtVersion(dbName, version) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, version);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["receipts"], "readonly");
      const getAll = tx.objectStore("receipts").getAll();
      getAll.onsuccess = () => {
        const rows = getAll.result;
        db.close();
        resolve(rows);
      };
      getAll.onerror = () => {
        db.close();
        reject(getAll.error);
      };
    };
    req.onerror = () => reject(req.error);
  });
}

test("makeReceiptKey and parseReceiptKey roundtrip arbitrary delimiter/Unicode strings and reject empty/non-string IDs", () => {
  const cases = [
    ["a::b", "c"],
    ["a", "b::c"],
    ["a::::b", "c::::d"],
    ['["a","b"]', "c"],
    ["a", '["b","c"]'],
    ["日本語::図書", "返却::📚"],
  ];
  const encoded = new Set();
  for (const [inst, cmd] of cases) {
    const key = makeReceiptKey(inst, cmd);
    assert.equal(encoded.has(key), false, `Duplicate key generated for (${inst}, ${cmd})`);
    encoded.add(key);
    assert.deepEqual(parseReceiptKey(key), { instanceId: inst, commandId: cmd });
  }
  assert.equal(parseReceiptKey("a::b::c"), null);
  assert.throws(() => makeReceiptKey("", "cmd"), (err) => err?.code === "invalid-receipt-key");
  assert.throws(() => makeReceiptKey("inst", ""), (err) => err?.code === "invalid-receipt-key");
  assert.throws(() => makeReceiptKey(null, "cmd"), (err) => err?.code === "invalid-receipt-key");
});

for (const backend of ["memory", "indexeddb"]) {
  async function createStore() {
    if (backend === "memory") return new MemoryBpmsStore();
    const dbName = `bpms_r4_receipt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  }

  test(`${backend}: store commitPlan/getReceipt isolates colliding pairs, delimiters, Unicode, reverse order, concurrency, replay & conflict`, async () => {
    const store = await createStore();
    try {
      const pairs = [
        ["a::b", "c"],
        ["a", "b::c"],
        ["a::::b", "c"],
        ["a::", "::c"],
        ["日本語::ケース", "コマンド::1"],
        ["日本語", "ケース::コマンド::1"],
        ['["x","y"]', "z"],
      ];

      // Concurrent submission of all potentially colliding pairs
      const results = await Promise.all(
        pairs.map(async ([instanceId, commandId]) =>
          store.commitPlan({
            instanceId,
            commandId,
            expectedRevision: 0,
            payloadHash: await hashCommandPayload({ instanceId, commandId, tag: "v1" }),
            nextInstance: { instance_id: instanceId, revision: 1, work_items: [], timers: [] },
            response: { instanceId, commandId, tag: "v1" },
          }),
        ),
      );
      for (const res of results) {
        assert.equal(res.ok, true);
        assert.equal(res.replayed, false);
      }

      // Reverse order lookup: never returns another instance's receipt
      for (const [instanceId, commandId] of [...pairs].reverse()) {
        const rec = await store.getReceipt(instanceId, commandId);
        assert.ok(rec, `Receipt must exist for (${instanceId}, ${commandId})`);
        assert.equal(rec.instanceId, instanceId);
        assert.equal(rec.commandId, commandId);
        assert.equal(rec.response.instanceId, instanceId);
        assert.equal(rec.response.commandId, commandId);
        assert.equal(rec.key, makeReceiptKey(instanceId, commandId));
      }

      // Non-existent cross-split pair must return null (never cross-instance receipt)
      assert.equal(await store.getReceipt("a::b::c", "d"), null);
      assert.equal(await store.getReceipt("a", "b"), null);

      // Same pair + same payload -> replay; same pair + different payload -> command-id-conflict
      const replay = await store.commitPlan({
        instanceId: "a",
        commandId: "b::c",
        expectedRevision: 0,
        payloadHash: await hashCommandPayload({ instanceId: "a", commandId: "b::c", tag: "v1" }),
        nextInstance: { instance_id: "a", revision: 1, work_items: [], timers: [] },
        response: { instanceId: "a", commandId: "b::c", tag: "v1" },
      });
      assert.equal(replay.ok, true);
      assert.equal(replay.replayed, true);
      assert.equal(replay.response.instanceId, "a");

      const conflict = await store.commitPlan({
        instanceId: "a",
        commandId: "b::c",
        expectedRevision: 0,
        payloadHash: await hashCommandPayload({ instanceId: "a", commandId: "b::c", tag: "DIFFERENT" }),
        nextInstance: { instance_id: "a", revision: 1, work_items: [], timers: [] },
        response: { instanceId: "a", commandId: "b::c", tag: "DIFFERENT" },
      });
      assert.equal(conflict.ok, false);
      assert.equal(conflict.error_code, "command-id-conflict");

      // Empty string contract: rejected explicitly
      const emptyInst = await store.commitPlan({
        instanceId: "",
        commandId: "cmd-1",
        expectedRevision: 0,
        payloadHash: await hashCommandPayload({ x: 1 }),
        nextInstance: { instance_id: "", revision: 1, work_items: [], timers: [] },
        response: {},
      });
      assert.equal(emptyInst.ok, false);
      assert.equal(emptyInst.error_code, "invalid-input");
      assert.equal(await store.getReceipt("", "cmd-1"), null);
      assert.equal(await store.getReceipt("a", ""), null);
    } finally {
      await store.close();
    }
  });

  test(`${backend}: public BpmsRuntime.startInstance isolates ("a::b","c") vs ("a","b::c") and replays after backup roundtrip`, async () => {
    const store = await createStore();
    const restoredStore = await createStore();
    try {
      const runtime = new BpmsRuntime({ store, clock: () => 1_760_000_000_000 });
      const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Receipt Collision Repro" });
      assert.equal(dep.ok, true);

      const s1 = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "a::b",
        commandId: "c",
        variables: { tag: "first" },
      });
      assert.equal(s1.ok, true);
      assert.equal(s1.replayed, false);
      assert.equal(s1.instance.instance_id, "a::b");

      const s2 = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "a",
        commandId: "b::c",
        variables: { tag: "second" },
      });
      assert.equal(s2.ok, true);
      assert.equal(s2.replayed, false);
      assert.equal(s2.instance.instance_id, "a");

      // Public API empty string contract
      const emptyCmd = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "inst-empty-cmd",
        commandId: "",
      });
      assert.equal(emptyCmd.ok, false);
      assert.equal(emptyCmd.error_code, "invalid-input");

      // Backup roundtrip -> resending same commandId replays saved response
      const backup = await store.exportBackup();
      await restoredStore.importBackup(backup);
      const restoredRuntime = new BpmsRuntime({ store: restoredStore, clock: () => 1_760_000_001_000 });

      const r1 = await restoredRuntime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "a::b",
        commandId: "c",
        variables: { tag: "first" },
      });
      assert.equal(r1.ok, true);
      assert.equal(r1.replayed, true);
      assert.equal(r1.instance.instance_id, "a::b");

      const r2 = await restoredRuntime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "a",
        commandId: "b::c",
        variables: { tag: "second" },
      });
      assert.equal(r2.ok, true);
      assert.equal(r2.replayed, true);
      assert.equal(r2.instance.instance_id, "a");
    } finally {
      await store.close();
      await restoredStore.close();
    }
  });
}

test("Legacy backup import handles both legacy-keyed receipts and keyless receipts, and rejects key/identity mismatch", async () => {
  const store = new IndexedDbBpmsStore({
    dbName: `bpms_r4_legacy_bkp_${Date.now()}`,
    channelName: `ch_legacy_bkp_${Date.now()}`,
  });
  try {
    const runtime = new BpmsRuntime({ store, clock: () => 1_760_000_002_000 });
    const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Legacy Backup" });
    const payload1 = {
      op: "start",
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "a::b",
      actor: "local-user",
      variables: { tag: "with-key" },
    };
    const payload2 = {
      op: "start",
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "a",
      actor: "local-user",
      variables: { tag: "no-key" },
    };
    const hash1 = await hashCommandPayload(payload1);
    const hash2 = await hashCommandPayload(payload2);

    const legacyBundle = {
      format: BACKUP_FORMAT,
      exportedAtMs: 1_760_000_002_000,
      definitions: [dep.definition],
      instances: [
        {
          instance_id: "a::b",
          definition_version_id: dep.definition.definitionVersionId,
          revision: 1,
          status: "waiting",
          work_items: [],
          timers: [],
        },
        {
          instance_id: "a",
          definition_version_id: dep.definition.definitionVersionId,
          revision: 1,
          status: "waiting",
          work_items: [],
          timers: [],
        },
      ],
      journal: [],
      receipts: [
        {
          // Old backup WITH legacy concatenated key
          key: "a::b::c",
          instanceId: "a::b",
          commandId: "c",
          payloadHash: hash1,
          state: "completed",
          response: { instance: { instance_id: "a::b", revision: 1 }, transitions: [] },
        },
        {
          // Old backup WITHOUT key field at all
          instanceId: "a",
          commandId: "b::c",
          payloadHash: hash2,
          state: "completed",
          response: { instance: { instance_id: "a", revision: 1 }, transitions: [] },
        },
      ],
    };

    await store.importBackup(legacyBundle);

    const replay1 = await runtime.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "a::b",
      commandId: "c",
      variables: { tag: "with-key" },
    });
    assert.equal(replay1.ok, true);
    assert.equal(replay1.replayed, true);
    assert.equal(replay1.instance.instance_id, "a::b");

    const replay2 = await runtime.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "a",
      commandId: "b::c",
      variables: { tag: "no-key" },
    });
    assert.equal(replay2.ok, true);
    assert.equal(replay2.replayed, true);
    assert.equal(replay2.instance.instance_id, "a");

    // Corrupted backup with mismatched key must be rejected cleanly
    const badBundle = {
      ...legacyBundle,
      receipts: [
        {
          key: JSON.stringify(["other", "cmd"]),
          instanceId: "a::b",
          commandId: "c",
          payloadHash: hash1,
          state: "completed",
          response: {},
        },
      ],
    };
    await assert.rejects(() => store.importBackup(badBundle), (err) => err?.code === "invalid-backup");
  } finally {
    await store.close();
  }
});

test("IndexedDB v2 -> v3 migration: re-keys from record identity, rolls back on abort/corruption, supports versionchange and blocked", async () => {
  const dbOk = `bpms_r4_mig_ok_${Date.now()}`;
  const dbCorrupt = `bpms_r4_mig_corrupt_${Date.now()}`;
  const dbBlocked = `bpms_r4_mig_blocked_${Date.now()}`;
  const dbVersionChange = `bpms_r4_mig_vc_${Date.now()}`;
  await Promise.all([deleteDb(dbOk), deleteDb(dbCorrupt), deleteDb(dbBlocked), deleteDb(dbVersionChange)]);

  try {
    // 1. Clean v2 -> v3 migration with interrupted first attempt + retry
    await seedV2Database(dbOk, {
      receipts: [
        {
          key: "a::b::c",
          instanceId: "a::b",
          commandId: "c",
          payloadHash: "sha256-v1:1111",
          state: "completed",
          response: { owner: "a::b" },
        },
        {
          key: "case-1::cmd-1",
          instanceId: "case-1",
          commandId: "cmd-1",
          payloadHash: "sha256-v1:2222",
          state: "completed",
          response: { owner: "case-1" },
        },
      ],
    });

    const storeOk = new IndexedDbBpmsStore({ dbName: dbOk, channelName: `ch_${dbOk}` });
    // Simulate interrupted migration (tx.abort inside upgrade)
    storeOk.onBeforeUpgradeCommit = (tx) => tx.abort();
    await assert.rejects(() => storeOk.open());

    // Original v2 DB must still be intact after aborted upgrade
    const rawAfterAbort = await readRawReceiptsAtVersion(dbOk, 2);
    assert.equal(rawAfterAbort.length, 2);
    assert.ok(rawAfterAbort.some((r) => r.key === "a::b::c"));

    // Retry upgrade cleanly
    storeOk.onBeforeUpgradeCommit = null;
    const rMigrated = await storeOk.getReceipt("a::b", "c");
    assert.ok(rMigrated);
    assert.equal(rMigrated.key, makeReceiptKey("a::b", "c"));
    assert.equal(rMigrated.response.owner, "a::b");
    assert.equal(await storeOk.getReceipt("a", "b::c"), null);

    const v3Meta = await storeOk.getMeta(MIGRATION_V3_META_KEY);
    assert.equal(v3Meta?.status, "completed");
    assert.equal(v3Meta?.schemaVersion, DB_SCHEMA_VERSION);
    assert.equal(v3Meta?.migratedCount, 2);
    await storeOk.close();

    // 2. Corrupted v2 DB (two distinct receipts with same (instanceId, commandId)) must fail without mutating v2 DB
    await seedV2Database(dbCorrupt, {
      receipts: [
        {
          key: "a::b::c",
          instanceId: "a::b",
          commandId: "c",
          payloadHash: "sha256-v1:aaaa",
          state: "completed",
          response: { v: 1 },
        },
        {
          key: makeReceiptKey("a::b", "c"),
          instanceId: "a::b",
          commandId: "c",
          payloadHash: "sha256-v1:bbbb",
          state: "completed",
          response: { v: 2 },
        },
      ],
    });
    const storeCorrupt = new IndexedDbBpmsStore({ dbName: dbCorrupt, channelName: `ch_${dbCorrupt}` });
    await assert.rejects(
      () => storeCorrupt.open(),
      (err) =>
        err?.code === "receipt-migration-failed" &&
        Array.isArray(err?.details?.diagnostics) &&
        err.details.diagnostics.some((d) => d.code === "receipt-duplicate-conflict"),
    );
    // Original v2 DB preserved untouched
    const rawCorrupt = await readRawReceiptsAtVersion(dbCorrupt, 2);
    assert.equal(rawCorrupt.length, 2);
    await storeCorrupt.close();

    // 3. Multi-tab versionchange & blocked behavior on v2 -> v3 upgrade
    await seedV2Database(dbBlocked, {
      receipts: [
        {
          key: "tab::1::cmd",
          instanceId: "tab::1",
          commandId: "cmd",
          payloadHash: "sha256-v1:cccc",
          state: "completed",
          response: { ok: true },
        },
      ],
    });

    // 3a. Open legacy v2 connection that refuses to close -> triggers blocked
    const blockingV2Db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbBlocked, 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    let versionChangeSeen = false;
    blockingV2Db.onversionchange = () => {
      versionChangeSeen = true;
      // Intentionally do NOT close to verify blocked handling
    };
    let blockedCallbackFired = false;
    const storeBlocked = new IndexedDbBpmsStore({
      dbName: dbBlocked,
      channelName: `ch_${dbBlocked}`,
      onBlocked: () => {
        blockedCallbackFired = true;
      },
    });
    await assert.rejects(() => storeBlocked.open(), (err) => err?.code === "db-blocked");
    assert.equal(versionChangeSeen, true);
    assert.equal(blockedCallbackFired, true);
    // Close the blocking v2 handle so the pending upgrade can finish and clean up
    blockingV2Db.close();
    await storeBlocked.close();

    // 3b. Separate v2 DB whose open handle closes on versionchange -> v3 upgrade completes cleanly
    await seedV2Database(dbVersionChange, {
      receipts: [
        {
          key: "tab::1::cmd",
          instanceId: "tab::1",
          commandId: "cmd",
          payloadHash: "sha256-v1:cccc",
          state: "completed",
          response: { ok: true },
        },
      ],
    });
    const cooperativeV2Db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbVersionChange, 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    let vcClosed = false;
    cooperativeV2Db.onversionchange = () => {
      vcClosed = true;
      cooperativeV2Db.close();
    };
    const storeVc = new IndexedDbBpmsStore({ dbName: dbVersionChange, channelName: `ch_${dbVersionChange}` });
    const recAfterUnblock = await storeVc.getReceipt("tab::1", "cmd");
    assert.equal(vcClosed, true);
    assert.ok(recAfterUnblock);
    assert.equal(recAfterUnblock.key, makeReceiptKey("tab::1", "cmd"));
    await storeVc.close();
  } finally {
    await Promise.all([deleteDb(dbOk), deleteDb(dbCorrupt), deleteDb(dbBlocked), deleteDb(dbVersionChange)]);
  }
});
