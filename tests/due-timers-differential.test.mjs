import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import {
  BpmsRuntime,
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";
import { compareDueTimers } from "../js/store-contract.mjs";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uniqueDbName(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function deleteDb(name) {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

class NaiveTimerReference {
  constructor() {
    this.timers = new Map();
  }
  set(key, row) {
    this.timers.set(key, structuredClone(row));
  }
  delete(key) {
    this.timers.delete(key);
  }
  deleteByInstance(instanceId) {
    for (const [k, v] of Array.from(this.timers.entries())) {
      if (v.instance_id === instanceId) this.timers.delete(k);
    }
  }
  clear() {
    this.timers.clear();
  }
  listPendingTimers(nowMs = Infinity) {
    if (typeof nowMs !== "number" || Number.isNaN(nowMs)) return [];
    return Array.from(this.timers.values())
      .filter((t) => t.status === "pending" && typeof t.due_at_ms === "number" && !Number.isNaN(t.due_at_ms) && t.due_at_ms <= nowMs)
      .map((t) => structuredClone(t))
      .sort(compareDueTimers);
  }
}

test("R10: Fixed-seed differential test — MemoryBpmsStore.timers matches naive full-scan reference across 250 randomized operations", async () => {
  const rng = mulberry32(0x52310010);
  const store = new MemoryBpmsStore();
  const ref = new NaiveTimerReference();
  const statuses = ["pending", "pending", "pending", "fired", "cancelled"];
  const instances = ["inst-0", "inst-1", "inst-2", "inst-3", "inst-4", "inst-5"];
  const timerIds = ["t-alpha", "t-beta", "t-gamma", "t-delta", "t-eps"];
  const probeTimes = [-1000, -1, 0, 500, 1000, 5000, Infinity, Number.NaN];

  for (let step = 0; step < 250; step++) {
    const op = rng();
    const instId = instances[Math.floor(rng() * instances.length)];
    const timerId = timerIds[Math.floor(rng() * timerIds.length)];
    const key = `${instId}::${timerId}`;

    if (op < 0.45) {
      // Insert / overwrite / reschedule / status flip
      const duePick = rng();
      const dueAtMs =
        duePick < 0.1
          ? -Math.floor(rng() * 1000)
          : duePick < 0.2
            ? 0
            : Math.floor(rng() * 10_000);
      const status = statuses[Math.floor(rng() * statuses.length)];
      const row = {
        key,
        instance_id: instId,
        timer_id: timerId,
        step_key: `step-${step}`,
        node_id: "waitTimer",
        status,
        due_at_ms: dueAtMs,
      };
      store.timers.set(key, row);
      ref.set(key, row);
    } else if (op < 0.65) {
      // Delete single key
      store.timers.delete(key);
      ref.delete(key);
    } else if (op < 0.80) {
      // Delete by instance (via Round 9 deleteByInstance)
      store.timers.deleteByInstance(instId);
      ref.deleteByInstance(instId);
    } else if (op < 0.90) {
      // Reassign instance_id on existing key
      const keys = Array.from(ref.timers.keys());
      if (keys.length > 0) {
        const k = keys[Math.floor(rng() * keys.length)];
        const existing = ref.timers.get(k);
        const nextRow = { ...existing, instance_id: instId, due_at_ms: Math.floor(rng() * 8000) };
        store.timers.set(k, nextRow);
        ref.set(k, nextRow);
      }
    } else if (op < 0.95) {
      // Full clear
      store.timers.clear();
      ref.clear();
      assert.equal(store.timers.getPendingIndexedCount(), 0, "clear() must leave 0 indexed pending timers");
      assert.equal(store.timers.getIndexedBucketCount(), 0, "clear() must leave 0 instance buckets");
    } else {
      // Verify exact pending indexed count parity
      const expectedPending = ref.listPendingTimers(Infinity).length;
      assert.equal(store.timers.getPendingIndexedCount(), expectedPending, `step ${step}: heap count must match pending count (0 tombstones)`);
    }

    if (step % 5 === 0) {
      for (const nowMs of probeTimes) {
        const actual = await store.listPendingTimers(nowMs);
        const expected = ref.listPendingTimers(nowMs);
        assert.deepEqual(actual, expected, `step ${step} nowMs=${nowMs} diverged from naive full-scan reference`);
      }
    }
  }
});

test("R10: Fixed-seed differential test — IndexedDbBpmsStore matches naive full-scan reference across 100 randomized operations", async () => {
  const rng = mulberry32(0x52310011);
  const dbName = uniqueDbName("r10_diff_idb");
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  const ref = new NaiveTimerReference();
  const statuses = ["pending", "pending", "pending", "fired", "cancelled"];
  const instances = ["inst-0", "inst-1", "inst-2", "inst-3"];
  const timerIds = ["t-a", "t-b", "t-c", "t-d"];
  const probeTimes = [-500, 0, 1000, 5000, Infinity];

  try {
    const db = await store.open();
    for (let step = 0; step < 100; step++) {
      const op = rng();
      const instId = instances[Math.floor(rng() * instances.length)];
      const timerId = timerIds[Math.floor(rng() * timerIds.length)];
      const key = `${instId}::${timerId}`;

      if (op < 0.65) {
        const dueAtMs = rng() < 0.15 ? -Math.floor(rng() * 500) : Math.floor(rng() * 8000);
        const status = statuses[Math.floor(rng() * statuses.length)];
        const row = {
          key,
          instance_id: instId,
          timer_id: timerId,
          step_key: `step-${step}`,
          node_id: "waitTimer",
          status,
          due_at_ms: dueAtMs,
        };
        await new Promise((resolve, reject) => {
          const tx = db.transaction(["timers"], "readwrite");
          tx.objectStore("timers").put(row);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        ref.set(key, row);
      } else if (op < 0.88) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(["timers"], "readwrite");
          tx.objectStore("timers").delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        ref.delete(key);
      } else {
        await store.clearAll();
        ref.clear();
      }

      if (step % 10 === 0) {
        for (const nowMs of probeTimes) {
          const actual = await store.listPendingTimers(nowMs);
          const expected = ref.listPendingTimers(nowMs);
          assert.deepEqual(actual, expected, `IDB step ${step} nowMs=${nowMs} diverged from reference`);
        }
      }
    }
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});

async function seedLibraryWithDueAndFutureTimers(store, baseNow) {
  let now = baseNow;
  const rt = new BpmsRuntime({ store, clock: () => now });
  const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
  assert.equal(dep.ok, true);

  // Create inst-due (advanced to PT10S timer at baseNow + 10_000)
  const st1 = await rt.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-due",
    commandId: "start-due",
    actor: "patron-1",
  });
  let inst = st1.instance;
  const steps = [
    { actor: "patron-1", actorRole: "patron", input: { patronCardNo: "M-1", bookTitle: "Restore Book", pickupBranch: "中央館" } },
    { actor: "counter-1", actorRole: "library.counter", input: { reviewDecision: "accept", revisionReason: "" } },
    { actor: "upper-1", actorRole: "library.upper", input: { upperVolumeReady: true, upperShelfCode: "U1", upperNote: "" } },
    { actor: "lower-1", actorRole: "library.lower", input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" } },
  ];
  for (let i = 0; i < steps.length; i++) {
    const open = inst.work_items.find((w) => w.status === "open");
    const r = await rt.completeWorkItem({
      instanceId: "inst-due",
      activationId: open.activation_id,
      actor: steps[i].actor,
      actorRole: steps[i].actorRole,
      input: steps[i].input,
      commandId: `due-step-${i}`,
    });
    assert.equal(r.ok, true);
    inst = r.instance;
  }

  // Create inst-future with far-future timer + cancelled timer
  now = baseNow + 1_000;
  const st2 = await rt.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-future",
    commandId: "start-future",
    actor: "patron-2",
  });
  const next2 = structuredClone(st2.instance);
  next2.revision += 1;
  next2.timers = [
    { timer_id: "tmr-far", step_key: "sk-far", node_id: "waitTimer", status: "pending", due_at_ms: baseNow + 999_999 },
    { timer_id: "tmr-cancel", step_key: "sk-cancel", node_id: "waitTimer", status: "cancelled", due_at_ms: baseNow - 500 },
  ];
  const c2 = await store.commitPlan({
    instanceId: "inst-future",
    commandId: "add-future-timers",
    expectedRevision: st2.instance.revision,
    payloadHash: "future-timers-hash",
    nextInstance: next2,
    response: { instance: next2, transitions: [] },
  });
  assert.equal(c2.ok, true);

  return { dueAtMs: baseNow + 10_000, farDueAtMs: baseNow + 999_999 };
}

test("R10: 4-path restore matrix (Memory->Memory, Memory->IDB, IDB->Memory, IDB->other IDB) preserves due-timer index & 0 full-store IDB scans", async () => {
  const baseNow = 1_850_000_000_000;
  const dbsToClean = [];
  const storesToClose = [];

  async function makePair(srcKind, dstKind, tag) {
    const makeStore = (kind, suffix) => {
      if (kind === "memory") return new MemoryBpmsStore();
      const dbName = uniqueDbName(`r10_4path_${tag}_${suffix}`);
      dbsToClean.push(dbName);
      const s = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      storesToClose.push(s);
      return s;
    };
    const src = makeStore(srcKind, "src");
    const dst = makeStore(dstKind, "dst");
    const { dueAtMs, farDueAtMs } = await seedLibraryWithDueAndFutureTimers(src, baseNow);
    const backup = await src.exportBackup();
    await dst.importBackup(backup);

    const probePoints = [dueAtMs - 1, dueAtMs, dueAtMs + 1, farDueAtMs, Infinity];
    for (const t of probePoints) {
      const expected = await src.listPendingTimers(t);
      let storeGetAllCalls = 0;
      const origGetAll = IDBObjectStore.prototype.getAll;
      if (dstKind === "indexeddb") {
        IDBObjectStore.prototype.getAll = function (...args) {
          if (this.name === "timers") storeGetAllCalls += 1;
          return origGetAll.apply(this, args);
        };
      }
      try {
        const actual = await dst.listPendingTimers(t);
        assert.deepEqual(actual, expected, `${tag} at t=${t} mismatch`);
        assert.equal(storeGetAllCalls, 0, `${tag} destination IDB must not full-scan timers.getAll()`);
      } finally {
        IDBObjectStore.prototype.getAll = origGetAll;
      }
    }

    // Also test overwrite restore path preserves due-timer index
    await dst.importBackup(backup, { conflictPolicy: "overwrite" });
    assert.deepEqual(await dst.listPendingTimers(Infinity), await src.listPendingTimers(Infinity), `${tag} overwrite parity`);
  }

  try {
    await makePair("memory", "memory", "mem2mem");
    await makePair("memory", "indexeddb", "mem2idb");
    await makePair("indexeddb", "memory", "idb2mem");
    await makePair("indexeddb", "indexeddb", "idb2idb");
  } finally {
    for (const s of storesToClose) await s.close();
    for (const name of dbsToClean) await deleteDb(name);
  }
});

test("R10: IndexedDbBpmsStore falls back safely when an older DB lacks by_status_due index without bumping DB_SCHEMA_VERSION", async () => {
  assert.equal(DB_SCHEMA_VERSION, 4, "Round 10 must not bump DB_SCHEMA_VERSION");
  const dbName = uniqueDbName("r10_legacy_no_idx");
  try {
    // Manually create a v4 DB whose timers store lacks by_status_due
    await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, DB_SCHEMA_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        const ts = db.createObjectStore("timers", { keyPath: "key" });
        ts.createIndex("by_instance", "instance_id", { unique: false });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["timers"], "readwrite");
        tx.objectStore("timers").put({ key: "i1::t1", instance_id: "i1", timer_id: "t1", status: "pending", due_at_ms: 100 });
        tx.objectStore("timers").put({ key: "i2::t2", instance_id: "i2", timer_id: "t2", status: "pending", due_at_ms: 500 });
        tx.objectStore("timers").put({ key: "i3::t3", instance_id: "i3", timer_id: "t3", status: "fired", due_at_ms: 50 });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      const res = await store.listPendingTimers(200);
      assert.deepEqual(res.map((t) => t.key), ["i1::t1"]);
    } finally {
      await store.close();
    }
  } finally {
    await deleteDb(dbName);
  }
});
