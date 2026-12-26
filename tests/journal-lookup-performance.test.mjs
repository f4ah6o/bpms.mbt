import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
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
  assert.equal(DB_SCHEMA_VERSION, 4, "DB_SCHEMA_VERSION must be upgraded to 4 for by_instance_command");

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
