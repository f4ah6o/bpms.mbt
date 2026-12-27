import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
  MIGRATION_V4_META_KEY,
  MemoryBpmsStore,
  hashCommandPayload,
  inspectBackupBundle,
  makeReceiptKey,
} from "../js/index.mjs";
import { runJournalBenchmarks } from "../scripts/bench-journal-lookup.mjs";

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

test("P2 benchmark capture (100 / 1,000 / 10,000 journal entries, single-long & multi-instance)", async () => {
  const results = await runJournalBenchmarks({ sizes: [100, 1000, 10000] });
  console.log("R8_P2_BENCH_JSON=" + JSON.stringify(results));
  assert.equal(results.length, 12);
});

test("P2 IndexedDB schema v4: by_instance_command composite index & zero journal reads on new command", async () => {
  assert.ok(DB_SCHEMA_VERSION >= 4, "DB_SCHEMA_VERSION must be >= 4 for by_instance_command");

  const dbName = `test_r8_p2_idb_${Date.now()}`;
  await deleteDb(dbName);
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  try {
    const db = await store.open();
    const txCheck = db.transaction(["journal"], "readonly");
    const jStore = txCheck.objectStore("journal");
    assert.equal(jStore.indexNames.contains("by_instance"), true);
    assert.equal(jStore.indexNames.contains("by_instance_command"), true);
    const compIdx = jStore.index("by_instance_command");
    assert.equal(compIdx.unique, false, "by_instance_command must be non-unique to preserve P1 duplicate detection");
    assert.deepEqual(compIdx.keyPath, ["instance_id", "command_id"]);

    // Seed 200 journal rows on inst-1
    const payloadHash = await hashCommandPayload({ op: "seed" });
    const seedTx = db.transaction(["instances", "receipts", "journal"], "readwrite");
    seedTx.objectStore("instances").put({
      instance_id: "inst-1",
      definition_version_id: "def@v1-00000000",
      status: "running",
      revision: 200,
      work_items: [],
      timers: [],
    });
    for (let r = 1; r <= 200; r += 1) {
      const cmdId = `cmd-${r}`;
      seedTx.objectStore("journal").put({
        key: `inst-1::${String(r).padStart(8, "0")}`,
        instance_id: "inst-1",
        revision: r,
        command_id: cmdId,
      });
      seedTx.objectStore("receipts").put({
        key: makeReceiptKey("inst-1", cmdId),
        instanceId: "inst-1",
        commandId: cmdId,
        payloadHash,
        hashVersion: "sha256-v1",
        state: "completed",
        response: {
          instance: { instance_id: "inst-1", definition_version_id: "def@v1-00000000", revision: r, status: "running" },
          transitions: [],
        },
      });
    }
    await new Promise((resolve, reject) => {
      seedTx.oncomplete = () => resolve();
      seedTx.onerror = () => reject(seedTx.error);
    });

    // Instrument IDBIndex.prototype.getAll
    const origGetAll = IDBIndex.prototype.getAll;
    let journalIndexCalls = 0;
    let journalRowsReturned = 0;
    const indexNamesUsed = [];
    IDBIndex.prototype.getAll = function patchedGetAll(...args) {
      const req = origGetAll.apply(this, args);
      if (this.objectStore?.name === "journal") {
        journalIndexCalls += 1;
        indexNamesUsed.push(this.name);
        req.addEventListener("success", () => {
          if (Array.isArray(req.result)) journalRowsReturned += req.result.length;
        });
      }
      return req;
    };
    try {
      // 1. New command (no receipt) -> ZERO journal reads!
      const miss = await store.getReceiptWithContext("inst-1", "cmd-never-seen");
      assert.equal(miss.receipt, null);
      assert.equal(journalIndexCalls, 0, "New command path must perform 0 journal reads");
      assert.equal(journalRowsReturned, 0);

      // 2. Existing command replay -> reads ONLY matching (inst-1, cmd-50) via by_instance_command
      const hit = await store.getReceiptWithContext("inst-1", "cmd-50");
      assert.ok(hit.receipt);
      assert.equal(journalIndexCalls, 1);
      assert.equal(indexNamesUsed[0], "by_instance_command");
      assert.equal(journalRowsReturned, 1, "Replay must read only matching journal row(s), not all 200");
    } finally {
      IDBIndex.prototype.getAll = origGetAll;
    }
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});

test("P2 MemoryBpmsStore & inspectBackupBundle: zero journal reads/clones on new command and non-quadratic backup visit count", async () => {
  const store = new MemoryBpmsStore();
  const payloadHash = await hashCommandPayload({ op: "seed" });
  const N = 300;
  store.instances.set("inst-1", {
    instance_id: "inst-1",
    definition_version_id: "def@v1-00000000",
    status: "running",
    revision: N,
    work_items: [],
    timers: [],
  });
  for (let r = 1; r <= N; r += 1) {
    const cmdId = `cmd-${r}`;
    store.journal.set(`inst-1::${String(r).padStart(8, "0")}`, {
      key: `inst-1::${String(r).padStart(8, "0")}`,
      instance_id: "inst-1",
      revision: r,
      command_id: cmdId,
    });
    const rKey = makeReceiptKey("inst-1", cmdId);
    store.receipts.set(rKey, {
      key: rKey,
      instanceId: "inst-1",
      commandId: cmdId,
      payloadHash,
      hashVersion: "sha256-v1",
      state: "completed",
      response: {
        instance: { instance_id: "inst-1", definition_version_id: "def@v1-00000000", revision: r, status: "running" },
        transitions: [],
      },
    });
  }

  // 1. MemoryBpmsStore.journal must be indexed and perform 0 scans on new command
  assert.equal(typeof store.journal.getByInstanceCommand, "function", "MemoryBpmsStore.journal must support indexed (instanceId, commandId) lookup");
  let valuesCalled = 0;
  const origValues = store.journal.values.bind(store.journal);
  store.journal.values = function () {
    valuesCalled += 1;
    return origValues();
  };
  try {
    const miss = await store.getReceiptWithContext("inst-1", "cmd-fresh");
    assert.equal(miss.receipt, null);
    assert.equal(valuesCalled, 0, "MemoryBpmsStore new command must not scan store.journal.values()");

    const hit = await store.getReceiptWithContext("inst-1", "cmd-150");
    assert.ok(hit.receipt);
    assert.equal(hit.journal.length, 1);
    assert.equal(valuesCalled, 0, "MemoryBpmsStore replay must use secondary index instead of scanning store.journal.values()");
  } finally {
    store.journal.values = origValues;
  }

  // 2. inspectBackupBundle must visit O(R + J) journal rows, NOT O(R * J)
  const backup = await store.exportBackup();
  const metrics = { journalIndexed: 0, receiptsChecked: 0, journalRowsVisited: 0 };
  const insp = await inspectBackupBundle(
    backup,
    { definitions: [], instances: [], workItems: [], timers: [], receipts: [], journal: [] },
    { __metrics: metrics },
  );
  assert.equal(insp.ok, true);
  assert.equal(metrics.receiptsChecked, N, "inspectBackupBundle must track receiptsChecked");
  assert.equal(metrics.journalRowsVisited, N, "inspectBackupBundle must visit O(R) matched rows, not O(R * J)");
});

function seedV3Database(dbName, { instances = [], receipts = [], journal = [] }) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 3);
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
      const tx = db.transaction(["instances", "receipts", "journal"], "readwrite");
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

test("P2 IndexedDB v3 -> v4 migration: preserves all rows & duplicates, handles interrupted upgrade, reopen, versionchange, blocked, and VersionError", async () => {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const dbMig = `test_r8_v3v4_mig_${suffix}`;
  const dbBlocked = `test_r8_v3v4_blk_${suffix}`;
  const dbVc = `test_r8_v3v4_vc_${suffix}`;
  const dbFuture = `test_r8_v3v4_v5_${suffix}`;
  await Promise.all([deleteDb(dbMig), deleteDb(dbBlocked), deleteDb(dbVc), deleteDb(dbFuture)]);

  try {
    const payloadHash = await hashCommandPayload({ op: "v3" });
    await seedV3Database(dbMig, {
      instances: [
        {
          instance_id: "inst-v3",
          definition_version_id: "def@v1-00000000",
          status: "running",
          revision: 3,
          work_items: [],
          timers: [],
        },
      ],
      receipts: [
        {
          key: makeReceiptKey("inst-v3", "cmd-dup"),
          instanceId: "inst-v3",
          commandId: "cmd-dup",
          payloadHash,
          hashVersion: "sha256-v1",
          state: "completed",
          response: {
            instance: { instance_id: "inst-v3", definition_version_id: "def@v1-00000000", revision: 1, status: "running" },
            transitions: [],
          },
        },
      ],
      journal: [
        { key: "inst-v3::00000001", instance_id: "inst-v3", revision: 1, command_id: "cmd-dup" },
        { key: "inst-v3::00000002", instance_id: "inst-v3", revision: 2, command_id: "cmd-dup" },
        { key: "inst-v3::00000003", instance_id: "inst-v3", revision: 3 }, // legacy row omitting command_id
      ],
    });

    // 1. Interrupted v3 -> v4 upgrade rolls back cleanly to v3
    const storeMig = new IndexedDbBpmsStore({ dbName: dbMig, channelName: `ch_${dbMig}` });
    storeMig.onBeforeUpgradeCommit = (tx) => tx.abort();
    await assert.rejects(() => storeMig.open());

    const v3AfterAbort = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbMig, 3);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["journal"], "readonly");
        const hasIdx = tx.objectStore("journal").indexNames.contains("by_instance_command");
        const getAll = tx.objectStore("journal").getAll();
        getAll.onsuccess = () => {
          const count = getAll.result.length;
          db.close();
          resolve({ version: db.version, hasIdx, count });
        };
        getAll.onerror = () => reject(getAll.error);
      };
      req.onerror = () => reject(req.error);
    });
    assert.equal(v3AfterAbort.version, 3);
    assert.equal(v3AfterAbort.hasIdx, false);
    assert.equal(v3AfterAbort.count, 3);

    // 2. Retry v3 -> v4 succeeds, preserves all 3 rows, and detects duplicate command_id via by_instance_command
    storeMig.onBeforeUpgradeCommit = null;
    const allJournal = await storeMig.getJournal("inst-v3");
    assert.equal(allJournal.length, 3, "All existing journal rows (including legacy row without command_id) must be preserved");
    const v4Meta = await storeMig.getMeta(MIGRATION_V4_META_KEY);
    assert.equal(v4Meta?.status, "completed");
    assert.equal(v4Meta?.fromVersion, 3);
    assert.equal(v4Meta?.schemaVersion, DB_SCHEMA_VERSION);

    const dupCommit = await storeMig.commitPlan({
      instanceId: "inst-v3",
      commandId: "cmd-dup",
      payloadHash,
      expectedRevision: 0,
      nextInstance: { instance_id: "inst-v3", revision: 1, work_items: [], timers: [] },
      journalEntry: null,
      response: { instance: { instance_id: "inst-v3", revision: 1 } },
    });
    assert.equal(dupCommit.ok, false);
    assert.equal(dupCommit.error_code, "receipt-response-conflict");
    assert.equal(dupCommit.diagnostics[0].code, "receipt-response-journal-duplicate");

    // 3. Reopen at v4 succeeds cleanly without re-upgrading
    await storeMig.close();
    const storeReopen = new IndexedDbBpmsStore({ dbName: dbMig, channelName: `ch_${dbMig}_2` });
    const reopenedJournal = await storeReopen.getJournal("inst-v3");
    assert.equal(reopenedJournal.length, 3);
    await storeReopen.close();

    // 4. Multi-tab blocked + versionchange on v3 -> v4
    await seedV3Database(dbBlocked, { journal: [{ key: "i::00000001", instance_id: "i", revision: 1, command_id: "c1" }] });
    const blockingV3 = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbBlocked, 3);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    let vcSeen = false;
    blockingV3.onversionchange = () => {
      vcSeen = true;
    };
    let blockedSeen = false;
    const storeBlk = new IndexedDbBpmsStore({
      dbName: dbBlocked,
      channelName: `ch_${dbBlocked}`,
      onBlocked: () => {
        blockedSeen = true;
      },
    });
    await assert.rejects(() => storeBlk.open(), (err) => err?.code === "db-blocked");
    assert.equal(vcSeen, true);
    assert.equal(blockedSeen, true);
    blockingV3.close();
    await storeBlk.close();

    // Cooperative tab closes on versionchange -> v4 upgrade completes
    await seedV3Database(dbVc, { journal: [{ key: "i::00000001", instance_id: "i", revision: 1, command_id: "c1" }] });
    const coopV3 = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbVc, 3);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    let coopClosed = false;
    coopV3.onversionchange = () => {
      coopClosed = true;
      coopV3.close();
    };
    const storeVc = new IndexedDbBpmsStore({ dbName: dbVc, channelName: `ch_${dbVc}` });
    const jVc = await storeVc.getJournal("i");
    assert.equal(coopClosed, true);
    assert.equal(jVc.length, 1);
    await storeVc.close();

    // 5. Future v5 DB -> VersionError mapped to db-version-too-new
    await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbFuture, DB_SCHEMA_VERSION + 1);
      req.onupgradeneeded = () => req.result.createObjectStore("definitions", { keyPath: "definitionVersionId" });
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
    const storeFuture = new IndexedDbBpmsStore({ dbName: dbFuture, channelName: `ch_${dbFuture}` });
    await assert.rejects(() => storeFuture.open(), (err) => err?.code === "db-version-too-new");
    await storeFuture.close();
  } finally {
    await Promise.all([deleteDb(dbMig), deleteDb(dbBlocked), deleteDb(dbVc), deleteDb(dbFuture)]);
  }
});

test("P2 MemoryBpmsStore IndexedJournalMap stays synchronized across direct set/overwrite/delete/clear and preserves duplicates", async () => {
  const store = new MemoryBpmsStore();
  assert.equal(store.journal instanceof Map, true);

  store.journal.set("i1::00000001", { key: "i1::00000001", instance_id: "i1", revision: 1, command_id: "c1" });
  store.journal.set("i1::00000002", { key: "i1::00000002", instance_id: "i1", revision: 2, command_id: "c1" });
  store.journal.set("i2::00000001", { key: "i2::00000001", instance_id: "i2", revision: 1, command_id: "c1" });

  assert.equal(store.journal.getByInstanceCommand("i1", "c1").length, 2);
  assert.equal(store.journal.getByInstanceCommand("i2", "c1").length, 1);

  // Overwrite key changing command_id -> old index bucket updated, new bucket populated
  store.journal.set("i1::00000002", { key: "i1::00000002", instance_id: "i1", revision: 2, command_id: "c2" });
  assert.equal(store.journal.getByInstanceCommand("i1", "c1").length, 1);
  assert.equal(store.journal.getByInstanceCommand("i1", "c2").length, 1);

  // Delete single key
  assert.equal(store.journal.delete("i1::00000002"), true);
  assert.equal(store.journal.getByInstanceCommand("i1", "c2").length, 0);
  assert.equal((await store.getJournal("i1")).length, 1);

  // Clear all
  store.journal.clear();
  assert.equal(store.journal.size, 0);
  assert.equal(store.journal.getByInstance("i1").length, 0);
  assert.equal(store.journal.getByInstanceCommand("i1", "c1").length, 0);

  // Constructor with initial entries must not fail on private field initialization
  const seeded = new store.journal.constructor([
    ["i3::00000001", { key: "i3::00000001", instance_id: "i3", revision: 1, command_id: "c3" }],
  ]);
  assert.equal(seeded.getByInstanceCommand("i3", "c3").length, 1);

  // In-place mutation of entry fields followed by delete() must not leave phantom index buckets
  const mutableEntry = { key: "i4::00000001", instance_id: "i4", revision: 1, command_id: "c4" };
  store.journal.set("i4::00000001", mutableEntry);
  mutableEntry.command_id = "c4-mutated";
  mutableEntry.instance_id = "i4-mutated";
  assert.equal(store.journal.delete("i4::00000001"), true);
  assert.equal(store.journal.getByInstance("i4").length, 0);
  assert.equal(store.journal.getByInstanceCommand("i4", "c4").length, 0);

  // getJournal total-order sort with non-numeric revision
  store.journal.set("i5::00000002", { key: "i5::00000002", instance_id: "i5", revision: 2, command_id: "c2" });
  store.journal.set("i5::bad", { key: "i5::bad", instance_id: "i5", revision: "bad", command_id: "cbad" });
  store.journal.set("i5::00000001", { key: "i5::00000001", instance_id: "i5", revision: 1, command_id: "c1" });
  const sorted = await store.getJournal("i5");
  assert.deepEqual(sorted.map((j) => j.key), ["i5::00000001", "i5::00000002", "i5::bad"]);
});
