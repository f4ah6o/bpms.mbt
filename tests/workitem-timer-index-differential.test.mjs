import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  BpmsRuntime,
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  MIGRATION_V4_META_KEY,
  MemoryBpmsStore,
  hashCommandPayload,
  makeReceiptKey,
  sha256HexUtf8,
} from "../js/index.mjs";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function uniqueDbName(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sortedEntries(map) {
  return Array.from(map.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function distinctNonEmptyInstanceIds(map) {
  const ids = new Set();
  for (const row of map.values()) {
    if (row && typeof row === "object" && !Array.isArray(row) && typeof row.instance_id === "string" && row.instance_id.length > 0) {
      ids.add(row.instance_id);
    }
  }
  return ids;
}

/**
 * Naive full-scan reference model for MemoryBpmsStore workItems/timers state.
 */
class NaiveChildReference {
  constructor() {
    this.instances = new Map();
    this.workItems = new Map();
    this.timers = new Map();
    this.receipts = new Map();
  }

  deleteChildrenForInstance(instId) {
    for (const [k, v] of this.workItems.entries()) {
      if (v && typeof v === "object" && v.instance_id === instId) this.workItems.delete(k);
    }
    for (const [k, v] of this.timers.entries()) {
      if (v && typeof v === "object" && v.instance_id === instId) this.timers.delete(k);
    }
  }

  commit(instanceId, nextInstance) {
    this.instances.set(instanceId, structuredClone(nextInstance));
    this.deleteChildrenForInstance(instanceId);
    for (const item of nextInstance.work_items) {
      const key = `${instanceId}::${item.activation_id}`;
      this.workItems.set(key, { ...structuredClone(item), key });
    }
    for (const tmr of nextInstance.timers) {
      const key = `${instanceId}::${tmr.timer_id}`;
      this.timers.set(key, { ...structuredClone(tmr), key });
    }
  }

  clearAll() {
    this.instances.clear();
    this.workItems.clear();
    this.timers.clear();
    this.receipts.clear();
  }
}

test("R9 fixed-seed differential test: IndexedInstanceChildMap matches naive full-scan reference across all mutation paths with 0 empty buckets", async () => {
  const rng = mulberry32(0x52390009);
  const store = new MemoryBpmsStore();
  const ref = new NaiveChildReference();
  const instIds = Array.from({ length: 12 }, (_, i) => `inst-${i}`);
  const payloadHash = await hashCommandPayload({ diff: true });
  const conflictHash = await hashCommandPayload({ diff: false });

  assert.equal(store.workItems instanceof Map, true);
  assert.equal(store.timers instanceof Map, true);

  function assertParity(stepLabel) {
    assert.deepEqual(sortedEntries(store.workItems), sortedEntries(ref.workItems), `workItems mismatch at ${stepLabel}`);
    assert.deepEqual(sortedEntries(store.timers), sortedEntries(ref.timers), `timers mismatch at ${stepLabel}`);
    // Verify 0 empty buckets remain in secondary indices
    const expectedWiInsts = distinctNonEmptyInstanceIds(ref.workItems);
    const expectedTmInsts = distinctNonEmptyInstanceIds(ref.timers);
    assert.equal(store.workItems.getIndexedBucketCount(), expectedWiInsts.size, `workItems empty bucket leak at ${stepLabel}`);
    assert.equal(store.timers.getIndexedBucketCount(), expectedTmInsts.size, `timers empty bucket leak at ${stepLabel}`);
    for (const id of instIds) {
      const expectedWiKeys = Array.from(ref.workItems.entries())
        .filter(([, v]) => v?.instance_id === id)
        .map(([k]) => k)
        .sort();
      const actualWiKeys = store.workItems.getKeysByInstance(id).sort();
      assert.deepEqual(actualWiKeys, expectedWiKeys, `workItems index keys mismatch for ${id} at ${stepLabel}`);
      const expectedTmKeys = Array.from(ref.timers.entries())
        .filter(([, v]) => v?.instance_id === id)
        .map(([k]) => k)
        .sort();
      const actualTmKeys = store.timers.getKeysByInstance(id).sort();
      assert.deepEqual(actualTmKeys, expectedTmKeys, `timers index keys mismatch for ${id} at ${stepLabel}`);
    }
  }

  for (let step = 0; step < 300; step += 1) {
    const op = rng();
    const instId = instIds[Math.floor(rng() * instIds.length)];
    const cur = store.instances.get(instId);
    const curRev = cur ? cur.revision : 0;

    if (op < 0.45) {
      // commitPlan insert / update / complete (including last-element deletion when count=0)
      const wiCount = rng() < 0.25 ? 0 : Math.floor(rng() * 4);
      const tmCount = rng() < 0.3 ? 0 : Math.floor(rng() * 3);
      const nextRev = curRev + 1;
      const work_items = Array.from({ length: wiCount }, (_, j) => ({
        activation_id: `a-${step}-${j}`,
        instance_id: instId,
        status: "open",
        candidate_role: "staff",
        created_at_ms: step * 10 + j,
      }));
      const timers = Array.from({ length: tmCount }, (_, j) => ({
        timer_id: `t-${step}-${j}`,
        instance_id: instId,
        status: "pending",
        due_at_ms: 1000 + step * 10 + j,
      }));
      const nextInstance = {
        instance_id: instId,
        definition_version_id: "diff@v1-00000000",
        status: wiCount === 0 && tmCount === 0 ? "completed" : "running",
        revision: nextRev,
        work_items,
        timers,
      };
      const res = await store.commitPlan({
        instanceId: instId,
        commandId: `cmd-${step}`,
        expectedRevision: curRev,
        payloadHash,
        nextInstance,
        response: { instance: { instance_id: instId, definition_version_id: "diff@v1-00000000", revision: nextRev, status: nextInstance.status } },
      });
      assert.equal(res.ok, true);
      ref.commit(instId, nextInstance);
    } else if (op < 0.6) {
      // Direct set / overwrite / instance_id reassignment
      const otherInst = instIds[Math.floor(rng() * instIds.length)];
      const key = `direct::${Math.floor(rng() * 15)}`;
      const wiVal = { key, activation_id: key, instance_id: otherInst, status: "open", candidate_role: "staff" };
      const tmVal = { key, timer_id: key, instance_id: otherInst, status: "pending", due_at_ms: 500 + step };
      store.workItems.set(key, wiVal);
      ref.workItems.set(key, wiVal);
      store.timers.set(key, tmVal);
      ref.timers.set(key, tmVal);
    } else if (op < 0.72) {
      // Direct delete (partial or last-element)
      const wiKeys = Array.from(store.workItems.keys());
      if (wiKeys.length > 0) {
        const k = wiKeys[Math.floor(rng() * wiKeys.length)];
        assert.equal(store.workItems.delete(k), ref.workItems.delete(k));
      }
      const tmKeys = Array.from(store.timers.keys());
      if (tmKeys.length > 0) {
        const k = tmKeys[Math.floor(rng() * tmKeys.length)];
        assert.equal(store.timers.delete(k), ref.timers.delete(k));
      }
    } else if (op < 0.82) {
      // Revision conflict or command-id conflict: must leave state unchanged
      const resRev = await store.commitPlan({
        instanceId: instId,
        commandId: `cmd-conf-${step}`,
        expectedRevision: curRev + 7,
        payloadHash: conflictHash,
        nextInstance: { instance_id: instId, revision: curRev + 8, work_items: [], timers: [] },
        response: { instance: { instance_id: instId, revision: curRev + 8 } },
      });
      assert.equal(resRev.ok, false);
      assert.equal(resRev.error_code, "revision-conflict");
    } else if (op < 0.9) {
      // Failure rollback: onBeforeCommit throw and uncloneable response must leave maps + indices untouched
      const prevOnBefore = store.onBeforeCommit;
      store.onBeforeCommit = () => {
        throw new Error("injected-commit-failure");
      };
      await assert.rejects(() =>
        store.commitPlan({
          instanceId: instId,
          commandId: `cmd-fail-${step}`,
          expectedRevision: curRev,
          payloadHash,
          nextInstance: { instance_id: instId, revision: curRev + 1, work_items: [], timers: [] },
          response: { instance: { instance_id: instId, revision: curRev + 1 } },
        }),
      );
      store.onBeforeCommit = prevOnBefore;

      // Uncloneable response (contains function) must fail before mutating workItems/timers
      await assert.rejects(() =>
        store.commitPlan({
          instanceId: instId,
          commandId: `cmd-unclone-${step}`,
          expectedRevision: curRev,
          payloadHash,
          nextInstance: {
            instance_id: instId,
            revision: curRev + 1,
            work_items: [{ activation_id: "should-not-persist", instance_id: instId, status: "open" }],
            timers: [],
          },
          response: { fn: () => {} },
        }),
      );
    } else if (op < 0.96) {
      // Verify listWorkItems / listPendingTimers parity with naive reference
      const actualWi = await store.listWorkItems({ status: "open" });
      const expectedWi = Array.from(ref.workItems.values())
        .filter((w) => w.status === "open")
        .sort((a, b) => (b.created_at_ms ?? 0) - (a.created_at_ms ?? 0));
      assert.equal(actualWi.length, expectedWi.length);
      const actualTm = await store.listPendingTimers(5000);
      const expectedTm = Array.from(ref.timers.values())
        .filter((t) => t.status === "pending" && t.due_at_ms <= 5000)
        .sort((a, b) => a.due_at_ms - b.due_at_ms || a.timer_id.localeCompare(b.timer_id));
      assert.equal(actualTm.length, expectedTm.length);
    } else {
      // clearAll
      await store.clearAll();
      ref.clearAll();
    }

    assertParity(`step=${step}`);
  }

  // Edge cases: Role R counterexamples — missing or mismatched child instance_id in commitPlan
  const edgeStore = new MemoryBpmsStore();
  const edgeRes1 = await edgeStore.commitPlan({
    instanceId: "inst-1",
    commandId: "c-edge-1",
    expectedRevision: 0,
    payloadHash,
    nextInstance: {
      instance_id: "inst-1",
      definition_version_id: "diff@v1-00000000",
      status: "running",
      revision: 1,
      work_items: [
        { activation_id: "a-missing", status: "open" },
        { activation_id: "a-mismatch", instance_id: "inst-2", status: "open" },
      ],
      timers: [{ timer_id: "t-missing", status: "pending", due_at_ms: 100 }],
    },
    response: { instance: { instance_id: "inst-1", revision: 1 } },
  });
  assert.equal(edgeRes1.ok, true);
  assert.deepEqual(edgeStore.workItems.getKeysByInstance("inst-1").sort(), ["inst-1::a-mismatch", "inst-1::a-missing"]);
  assert.deepEqual(edgeStore.workItems.getKeysByInstance("inst-2"), []);
  assert.deepEqual(edgeStore.timers.getKeysByInstance("inst-1"), ["inst-1::t-missing"]);
  // Updating inst-2 must NOT delete inst-1's children; clearing inst-1 must remove all with 0 orphans
  const edgeRes2 = await edgeStore.commitPlan({
    instanceId: "inst-2",
    commandId: "c-edge-2",
    expectedRevision: 0,
    payloadHash,
    nextInstance: { instance_id: "inst-2", revision: 1, work_items: [], timers: [] },
    response: { instance: { instance_id: "inst-2", revision: 1 } },
  });
  assert.equal(edgeRes2.ok, true);
  assert.equal(edgeStore.workItems.size, 2);
  const edgeRes3 = await edgeStore.commitPlan({
    instanceId: "inst-1",
    commandId: "c-edge-3",
    expectedRevision: 1,
    payloadHash,
    nextInstance: { instance_id: "inst-1", revision: 2, work_items: [], timers: [] },
    response: { instance: { instance_id: "inst-1", revision: 2 } },
  });
  assert.equal(edgeRes3.ok, true);
  assert.equal(edgeStore.workItems.size, 0);
  assert.equal(edgeStore.timers.size, 0);
  assert.equal(edgeStore.workItems.getIndexedBucketCount(), 0);
  assert.equal(edgeStore.timers.getIndexedBucketCount(), 0);

  // Edge cases: constructor(entries), in-place mutation of row.instance_id, malformed/null/empty instance_id
  const seeded = new store.workItems.constructor([
    ["k1", { key: "k1", instance_id: "i-init", status: "open" }],
    ["k-null", null],
    ["k-empty", { key: "k-empty", instance_id: "", status: "open" }],
  ]);
  assert.deepEqual(seeded.getKeysByInstance("i-init"), ["k1"]);
  assert.equal(seeded.getIndexedBucketCount(), 1);
  assert.equal(seeded.size, 3);

  const mutableRow = { key: "k-mut", instance_id: "i-old", status: "open" };
  seeded.set("k-mut", mutableRow);
  assert.deepEqual(seeded.getKeysByInstance("i-old"), ["k-mut"]);
  mutableRow.instance_id = "i-mutated-in-place";
  assert.equal(seeded.delete("k-mut"), true);
  assert.deepEqual(seeded.getKeysByInstance("i-old"), []);
  assert.equal(seeded.getIndexedBucketCount(), 1);

  // Quarantine (runMigration) keeps workItems/timers indices synchronized
  const qStore = new MemoryBpmsStore();
  const legacyXml = "<definitions id=\"legacy\"></definitions>";
  const legacyDigest = await sha256HexUtf8(legacyXml);
  qStore.definitions.set("leg@v1", { definitionVersionId: "leg@v1", processId: "leg", version: 1, xml: legacyXml });
  qStore.instances.set("i-leg", { instance_id: "i-leg", definition_version_id: "leg@v1", revision: 1, work_items: [], timers: [] });
  qStore.workItems.set("i-leg::a1", { key: "i-leg::a1", instance_id: "i-leg", activation_id: "a1", status: "open" });
  qStore.timers.set("i-leg::t1", { key: "i-leg::t1", instance_id: "i-leg", timer_id: "t1", status: "pending", due_at_ms: 100 });
  const migRes = await qStore.runMigration({ testLegacyDigests: [legacyDigest] });
  assert.equal(migRes.migrated, true);
  assert.equal(qStore.workItems.size, 0);
  assert.equal(qStore.timers.size, 0);
  assert.equal(qStore.workItems.getIndexedBucketCount(), 0);
  assert.equal(qStore.timers.getIndexedBucketCount(), 0);
});

async function seedLibraryRuntime(store) {
  let nowMs = 1_700_000_000_000;
  const runtime = new BpmsRuntime({ store, clock: () => nowMs });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "r9-4path" });
  assert.equal(dep.ok, true);

  const s1 = await runtime.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-alpha",
    commandId: "cmd-a-start",
    actor: "patron",
    actorRole: "patron",
    variables: { bookCount: 2, memberTier: "regular" },
  });
  assert.equal(s1.ok, true);
  // Advance tasks until inst-alpha reaches the pending PT10S timer
  let cur = s1.instance;
  let stepIdx = 0;
  while (cur.timers.filter((t) => t.status === "pending").length === 0 && stepIdx < 8) {
    const open = cur.work_items.find((x) => x.status === "open");
    assert.ok(open, `Expected open work item at step ${stepIdx}`);
    const cl = await runtime.claimWorkItem({
      instanceId: "inst-alpha",
      activationId: open.activation_id,
      actor: "lib-1",
      actorRole: open.candidate_role,
      commandId: `cmd-a-claim-${stepIdx}`,
      expectedRevision: cur.revision,
    });
    assert.equal(cl.ok, true, `claim failed at step ${stepIdx}: ${cl.error_message}`);
    const cp = await runtime.completeWorkItem({
      instanceId: "inst-alpha",
      activationId: open.activation_id,
      actor: "lib-1",
      actorRole: open.candidate_role,
      commandId: `cmd-a-comp-${stepIdx}`,
      expectedRevision: cl.instance.revision,
      input: { reviewDecision: "accept" },
    });
    assert.equal(cp.ok, true, `complete failed at step ${stepIdx}: ${cp.error_message}`);
    cur = cp.instance;
    stepIdx += 1;
  }
  assert.ok(cur.timers.some((t) => t.status === "pending"), "inst-alpha should have an active pending timer");

  // Second instance with open workItem
  const s2 = await runtime.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-beta",
    commandId: "cmd-b-start",
    actor: "patron",
    actorRole: "patron",
    variables: { bookCount: 1, memberTier: "vip" },
  });
  assert.equal(s2.ok, true);

  return { runtime, defId: dep.definition.definitionVersionId };
}

test("R9 4-path restore matrix (Memory->Memory, Memory->IDB, IDB->Memory, IDB->other IDB) preserves workItems/timers and Round 8 invariants", async () => {
  const dbSrcName = uniqueDbName("r9_src");
  const dbDst1Name = uniqueDbName("r9_dst1");
  const dbDst2Name = uniqueDbName("r9_dst2");
  const dbs = [dbSrcName, dbDst1Name, dbDst2Name];
  await Promise.all(dbs.map(deleteDb));

  try {
    // Prepare Memory source & IndexedDB source with identical Midori City Library BPMN flows
    const memSrc = new MemoryBpmsStore();
    await seedLibraryRuntime(memSrc);
    const memBackup = await memSrc.exportBackup();
    const memWorkItems = await memSrc.listWorkItems();
    const memTimers = await memSrc.listPendingTimers(Infinity);
    assert.ok(memWorkItems.length >= 1);
    assert.ok(memTimers.length >= 1);

    const idbSrc = new IndexedDbBpmsStore({ dbName: dbSrcName, channelName: `ch_${dbSrcName}` });
    await idbSrc.open();
    await seedLibraryRuntime(idbSrc);
    const idbBackup = await idbSrc.exportBackup();
    await idbSrc.close();

    // 1. Memory -> Memory
    const dstMM = new MemoryBpmsStore();
    const impMM = await dstMM.importBackup(memBackup);
    assert.equal(impMM.instances, 2);
    assert.equal((await dstMM.listWorkItems()).length, memWorkItems.length);
    assert.equal((await dstMM.listPendingTimers(Infinity)).length, memTimers.length);
    assert.equal(dstMM.workItems.getIndexedBucketCount(), distinctNonEmptyInstanceIds(dstMM.workItems).size);
    assert.equal(dstMM.timers.getIndexedBucketCount(), distinctNonEmptyInstanceIds(dstMM.timers).size);

    // 2. Memory -> IndexedDB
    const dstMI = new IndexedDbBpmsStore({ dbName: dbDst1Name, channelName: `ch_${dbDst1Name}` });
    const dbMI = await dstMI.open();
    assert.equal(dbMI.version, DB_SCHEMA_VERSION);
    assert.ok(DB_SCHEMA_VERSION >= 4);
    const impMI = await dstMI.importBackup(memBackup);
    assert.equal(impMI.instances, 2);
    assert.equal((await dstMI.listWorkItems()).length, memWorkItems.length);
    assert.equal((await dstMI.listPendingTimers(Infinity)).length, memTimers.length);

    // Verify Round 8 invariant on restored IndexedDB: 0 journal reads on new command & non-unique by_instance_command
    const origIdxGetAll = IDBIndex.prototype.getAll;
    let journalIndexReads = 0;
    IDBIndex.prototype.getAll = function patchedGetAll(...args) {
      if (this.objectStore?.name === "journal") journalIndexReads += 1;
      return origIdxGetAll.apply(this, args);
    };
    try {
      const miss = await dstMI.getReceiptWithContext("inst-alpha", "fresh-r9-cmd");
      assert.equal(miss.receipt, null);
      assert.equal(journalIndexReads, 0);
    } finally {
      IDBIndex.prototype.getAll = origIdxGetAll;
    }
    await dstMI.close();

    // 3. IndexedDB -> Memory (including overwrite policy)
    const dstIM = new MemoryBpmsStore();
    const impIM = await dstIM.importBackup(idbBackup);
    assert.equal(impIM.instances, 2);
    assert.equal((await dstIM.listWorkItems()).length, memWorkItems.length);
    assert.equal((await dstIM.listPendingTimers(Infinity)).length, memTimers.length);
    // Re-import with overwrite keeps indices clean with 0 empty buckets
    const impIM2 = await dstIM.importBackup(idbBackup, { conflictPolicy: "overwrite" });
    assert.equal(impIM2.conflicts, 0);
    assert.equal(dstIM.workItems.getIndexedBucketCount(), distinctNonEmptyInstanceIds(dstIM.workItems).size);

    // 4. IndexedDB -> other IndexedDB + Round 8 duplicate journal rejection check
    const dstII = new IndexedDbBpmsStore({ dbName: dbDst2Name, channelName: `ch_${dbDst2Name}` });
    await dstII.open();
    const impII = await dstII.importBackup(idbBackup);
    assert.equal(impII.instances, 2);
    assert.equal((await dstII.listWorkItems()).length, memWorkItems.length);
    assert.equal((await dstII.listPendingTimers(Infinity)).length, memTimers.length);
    const v4Meta = await dstII.getMeta(MIGRATION_V4_META_KEY);
    assert.equal(v4Meta?.schemaVersion, DB_SCHEMA_VERSION);

    // Duplicate (instance_id, command_id) journal backup must still be rejected
    const dupBundle = structuredClone(idbBackup);
    const firstJ = dupBundle.journal.find((j) => j.instance_id === "inst-alpha" && j.command_id);
    assert.ok(firstJ);
    dupBundle.journal.push({
      ...structuredClone(firstJ),
      key: `${firstJ.instance_id}::99999999`,
      revision: 999,
    });
    const inspDup = await dstII.inspectBackup(dupBundle);
    assert.equal(inspDup.ok, false);
    assert.ok(inspDup.receiptDiagnostics.some((d) => d.code === "receipt-response-journal-duplicate"));
    await dstII.close();
  } finally {
    await Promise.all(dbs.map(deleteDb));
  }
});

test("R9 IndexedDbBpmsStore.commitPlan uses by_instance index getAllKeys with 0 full-store workItems/timers getAll scans", async () => {
  const dbName = uniqueDbName("r9_idb_idx");
  await deleteDb(dbName);
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  try {
    const db = await store.open();
    // Seed 50 background instances with workItems & timers
    const tx = db.transaction(["instances", "workItems", "timers"], "readwrite");
    for (let i = 0; i < 50; i += 1) {
      const id = `bg-${i}`;
      tx.objectStore("instances").put({
        instance_id: id,
        definition_version_id: "def@v1",
        status: "running",
        revision: 1,
        work_items: [{ activation_id: "a1", instance_id: id, status: "open" }],
        timers: [{ timer_id: "t1", instance_id: id, status: "pending", due_at_ms: 1000 }],
      });
      tx.objectStore("workItems").put({ key: `${id}::a1`, instance_id: id, activation_id: "a1", status: "open" });
      tx.objectStore("timers").put({ key: `${id}::t1`, instance_id: id, timer_id: "t1", status: "pending", due_at_ms: 1000 });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const origStoreGetAll = IDBObjectStore.prototype.getAll;
    const origIdxGetAllKeys = IDBIndex.prototype.getAllKeys;
    let fullStoreScans = 0;
    const byInstanceKeyCalls = [];
    IDBObjectStore.prototype.getAll = function patchedStoreGetAll(...args) {
      if (this.name === "workItems" || this.name === "timers") fullStoreScans += 1;
      return origStoreGetAll.apply(this, args);
    };
    IDBIndex.prototype.getAllKeys = function patchedIdxGetAllKeys(...args) {
      if ((this.objectStore?.name === "workItems" || this.objectStore?.name === "timers") && this.name === "by_instance") {
        byInstanceKeyCalls.push(this.objectStore.name);
      }
      return origIdxGetAllKeys.apply(this, args);
    };
    try {
      const res = await store.commitPlan({
        instanceId: "bg-0",
        commandId: "cmd-idb-upd",
        expectedRevision: 1,
        payloadHash: await hashCommandPayload({ idb: 1 }),
        nextInstance: {
          instance_id: "bg-0",
          definition_version_id: "def@v1",
          status: "running",
          revision: 2,
          work_items: [{ activation_id: "a2", instance_id: "bg-0", status: "open" }],
          timers: [],
        },
        response: { instance: { instance_id: "bg-0", definition_version_id: "def@v1", revision: 2, status: "running" } },
      });
      assert.equal(res.ok, true);
      assert.equal(fullStoreScans, 0, "IndexedDbBpmsStore.commitPlan must perform 0 full-store getAll scans on workItems/timers");
      assert.deepEqual(byInstanceKeyCalls.sort(), ["timers", "workItems"]);
    } finally {
      IDBObjectStore.prototype.getAll = origStoreGetAll;
      IDBIndex.prototype.getAllKeys = origIdxGetAllKeys;
    }
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});
