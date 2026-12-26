import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";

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

function instrumentMapIterations(map) {
  const origEntries = map.entries;
  const origValues = map.values;
  const origKeys = map.keys;
  const origForEach = map.forEach;
  const origIterator = map[Symbol.iterator];

  let visits = 0;
  const calls = { entries: 0, values: 0, keys: 0, forEach: 0, iterator: 0 };

  map.entries = function* () {
    calls.entries += 1;
    for (const row of Map.prototype.entries.call(this)) {
      visits += 1;
      yield row;
    }
  };
  map.values = function* () {
    calls.values += 1;
    for (const row of Map.prototype.values.call(this)) {
      visits += 1;
      yield row;
    }
  };
  map.keys = function* () {
    calls.keys += 1;
    for (const k of Map.prototype.keys.call(this)) {
      visits += 1;
      yield k;
    }
  };
  map.forEach = function (cb, thisArg) {
    calls.forEach += 1;
    return Map.prototype.forEach.call(this, (v, k, m) => {
      visits += 1;
      cb.call(thisArg, v, k, m);
    });
  };
  map[Symbol.iterator] = function* () {
    calls.iterator += 1;
    for (const row of Map.prototype[Symbol.iterator].call(this)) {
      visits += 1;
      yield row;
    }
  };

  return {
    reset() {
      visits = 0;
      calls.entries = 0;
      calls.values = 0;
      calls.keys = 0;
      calls.forEach = 0;
      calls.iterator = 0;
    },
    read() {
      return { visits, calls: { ...calls } };
    },
    restore() {
      map.entries = origEntries;
      map.values = origValues;
      map.keys = origKeys;
      map.forEach = origForEach;
      map[Symbol.iterator] = origIterator;
    },
  };
}

function instrumentIdbTimers() {
  const origStoreGetAll = IDBObjectStore.prototype.getAll;
  const origStoreGetAllKeys = IDBObjectStore.prototype.getAllKeys;
  const origStoreOpenCursor = IDBObjectStore.prototype.openCursor;
  const origStoreOpenKeyCursor = IDBObjectStore.prototype.openKeyCursor;
  const origIndexGetAll = IDBIndex.prototype.getAll;
  const origIndexGetAllKeys = IDBIndex.prototype.getAllKeys;
  const origIndexOpenCursor = IDBIndex.prototype.openCursor;

  const stats = {
    storeCalls: { getAll: 0, getAllKeys: 0, openCursor: 0, openKeyCursor: 0 },
    indexCalls: {},
    rowsFetched: 0,
  };

  function trackArrayReq(req) {
    req.addEventListener("success", () => {
      if (Array.isArray(req.result)) stats.rowsFetched += req.result.length;
    });
    return req;
  }

  function trackCursorReq(req) {
    req.addEventListener("success", () => {
      if (req.result) stats.rowsFetched += 1;
    });
    return req;
  }

  IDBObjectStore.prototype.getAll = function (...args) {
    const req = origStoreGetAll.apply(this, args);
    if (this.name === "timers") {
      stats.storeCalls.getAll += 1;
      return trackArrayReq(req);
    }
    return req;
  };
  IDBObjectStore.prototype.getAllKeys = function (...args) {
    const req = origStoreGetAllKeys.apply(this, args);
    if (this.name === "timers") {
      stats.storeCalls.getAllKeys += 1;
      return trackArrayReq(req);
    }
    return req;
  };
  IDBObjectStore.prototype.openCursor = function (...args) {
    const req = origStoreOpenCursor.apply(this, args);
    if (this.name === "timers") {
      stats.storeCalls.openCursor += 1;
      return trackCursorReq(req);
    }
    return req;
  };
  IDBObjectStore.prototype.openKeyCursor = function (...args) {
    const req = origStoreOpenKeyCursor.apply(this, args);
    if (this.name === "timers") {
      stats.storeCalls.openKeyCursor += 1;
      return trackCursorReq(req);
    }
    return req;
  };
  IDBIndex.prototype.getAll = function (...args) {
    const req = origIndexGetAll.apply(this, args);
    if (this.objectStore?.name === "timers") {
      stats.indexCalls[this.name] = (stats.indexCalls[this.name] ?? 0) + 1;
      return trackArrayReq(req);
    }
    return req;
  };
  IDBIndex.prototype.getAllKeys = function (...args) {
    const req = origIndexGetAllKeys.apply(this, args);
    if (this.objectStore?.name === "timers") {
      stats.indexCalls[this.name] = (stats.indexCalls[this.name] ?? 0) + 1;
      return trackArrayReq(req);
    }
    return req;
  };
  IDBIndex.prototype.openCursor = function (...args) {
    const req = origIndexOpenCursor.apply(this, args);
    if (this.objectStore?.name === "timers") {
      stats.indexCalls[this.name] = (stats.indexCalls[this.name] ?? 0) + 1;
      return trackCursorReq(req);
    }
    return req;
  };

  return {
    reset() {
      stats.storeCalls.getAll = 0;
      stats.storeCalls.getAllKeys = 0;
      stats.storeCalls.openCursor = 0;
      stats.storeCalls.openKeyCursor = 0;
      stats.indexCalls = {};
      stats.rowsFetched = 0;
    },
    read() {
      return {
        storeCalls: { ...stats.storeCalls },
        indexCalls: { ...stats.indexCalls },
        rowsFetched: stats.rowsFetched,
      };
    },
    restore() {
      IDBObjectStore.prototype.getAll = origStoreGetAll;
      IDBObjectStore.prototype.getAllKeys = origStoreGetAllKeys;
      IDBObjectStore.prototype.openCursor = origStoreOpenCursor;
      IDBObjectStore.prototype.openKeyCursor = origStoreOpenKeyCursor;
      IDBIndex.prototype.getAll = origIndexGetAll;
      IDBIndex.prototype.getAllKeys = origIndexGetAllKeys;
      IDBIndex.prototype.openCursor = origIndexOpenCursor;
    },
  };
}

function makeTimer(i, { dueAtMs, status = "pending", instanceId = `inst-${i}`, timerId = `tmr-${String(i).padStart(6, "0")}` }) {
  return {
    key: `${instanceId}::${timerId}`,
    instance_id: instanceId,
    timer_id: timerId,
    step_key: `step-${i}`,
    node_id: "waitTimer",
    status,
    due_at_ms: dueAtMs,
  };
}

async function seedIdbTimersDirect(store, rows) {
  const db = await store.open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["timers"], "readwrite");
    const ts = tx.objectStore("timers");
    for (const row of rows) ts.put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

test("R10: MemoryBpmsStore.listPendingTimers avoids full Map enumeration across N=100, 1000, 10000 and due=0, 1, 1%, all", async () => {
  const nowMs = 1_000_000;
  for (const n of [100, 1000, 10000]) {
    const dueCases = [0, 1, Math.max(1, Math.floor(n * 0.01)), n];
    for (const dueCount of dueCases) {
      const store = new MemoryBpmsStore();
      for (let i = 0; i < n; i++) {
        const dueAtMs = i < dueCount ? nowMs - (dueCount - i) : nowMs + 10_000 + i;
        const row = makeTimer(i, { dueAtMs });
        store.timers.set(row.key, row);
      }
      // Also seed non-pending past timers to ensure they are excluded
      store.timers.set("done::t1", makeTimer(999991, { dueAtMs: 0, status: "fired", instanceId: "done", timerId: "t1" }));
      store.timers.set("cancel::t2", makeTimer(999992, { dueAtMs: 0, status: "cancelled", instanceId: "cancel", timerId: "t2" }));

      const probe = instrumentMapIterations(store.timers);
      try {
        const res = await store.listPendingTimers(nowMs);
        const { visits, calls } = probe.read();
        assert.equal(res.length, dueCount, `N=${n} due=${dueCount} result length mismatch`);
        assert.equal(visits, 0, `N=${n} due=${dueCount} must perform 0 Map enumerations, got ${visits} (${JSON.stringify(calls)})`);
        for (let j = 1; j < res.length; j++) {
          assert.ok(
            res[j - 1].due_at_ms < res[j].due_at_ms ||
              (res[j - 1].due_at_ms === res[j].due_at_ms && res[j - 1].timer_id.localeCompare(res[j].timer_id) <= 0),
            "listPendingTimers must preserve due_at_ms asc, timer_id localeCompare order",
          );
        }
      } finally {
        probe.restore();
      }
    }
  }
});

test("R10: IndexedDbBpmsStore.listPendingTimers uses by_status_due range scan with 0 full-store timers.getAll across N=100, 1000, 10000", async () => {
  const nowMs = 1_000_000;
  for (const n of [100, 1000, 10000]) {
    const dueCases = [0, 1, Math.max(1, Math.floor(n * 0.01)), n];
    for (const dueCount of dueCases) {
      const dbName = uniqueDbName(`r10_idb_${n}_${dueCount}`);
      const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      try {
        const rows = [];
        for (let i = 0; i < n; i++) {
          const dueAtMs = i < dueCount ? nowMs - (dueCount - i) : nowMs + 10_000 + i;
          rows.push(makeTimer(i, { dueAtMs }));
        }
        rows.push(makeTimer(999991, { dueAtMs: 0, status: "fired", instanceId: "done", timerId: "t1" }));
        rows.push(makeTimer(999992, { dueAtMs: 0, status: "cancelled", instanceId: "cancel", timerId: "t2" }));
        await seedIdbTimersDirect(store, rows);

        const spy = instrumentIdbTimers();
        try {
          const res = await store.listPendingTimers(nowMs);
          const stats = spy.read();
          assert.equal(res.length, dueCount, `IDB N=${n} due=${dueCount} length mismatch`);
          assert.equal(stats.storeCalls.getAll, 0, `IDB N=${n} due=${dueCount} must not call timers.getAll()`);
          assert.equal(stats.storeCalls.getAllKeys, 0, `IDB N=${n} due=${dueCount} must not call timers.getAllKeys()`);
          assert.equal(stats.storeCalls.openCursor, 0, `IDB N=${n} due=${dueCount} must not call timers.openCursor()`);
          assert.equal(stats.storeCalls.openKeyCursor, 0, `IDB N=${n} due=${dueCount} must not call timers.openKeyCursor()`);
          assert.ok((stats.indexCalls.by_status_due ?? 0) >= 1, `IDB N=${n} due=${dueCount} must query by_status_due index`);
          assert.equal(stats.rowsFetched, dueCount, `IDB N=${n} due=${dueCount} must fetch exactly ${dueCount} rows, got ${stats.rowsFetched}`);
        } finally {
          spy.restore();
        }
      } finally {
        await store.close();
        await deleteDb(dbName);
      }
    }
  }
});

test("R10: listPendingTimers contract edge cases (Infinity, 0, negative, boundaries, rollback, reload, same timer_id, immutability, non-destructive)", async () => {
  async function verifyStore(store, { reopen } = {}) {
    const seedRows = [
      makeTimer(1, { dueAtMs: -500, instanceId: "inst-neg", timerId: "t-neg" }),
      makeTimer(2, { dueAtMs: 0, instanceId: "inst-zero", timerId: "t-zero" }),
      makeTimer(3, { dueAtMs: 1000, instanceId: "inst-b", timerId: "t-same" }),
      makeTimer(4, { dueAtMs: 1000, instanceId: "inst-a", timerId: "t-same" }),
      makeTimer(5, { dueAtMs: 1000, instanceId: "inst-c", timerId: "t-alpha" }),
      makeTimer(6, { dueAtMs: 2000, instanceId: "inst-fut", timerId: "t-fut" }),
      makeTimer(7, { dueAtMs: 500, status: "fired", instanceId: "inst-fired", timerId: "t-fired" }),
      makeTimer(8, { dueAtMs: 500, status: "cancelled", instanceId: "inst-cancel", timerId: "t-cancel" }),
    ];

    if (store instanceof MemoryBpmsStore) {
      for (const r of seedRows) store.timers.set(r.key, r);
    } else {
      await seedIdbTimersDirect(store, seedRows);
    }

    // Default Infinity returns all 6 pending timers in deterministic order
    const allPending = await store.listPendingTimers();
    assert.deepEqual(
      allPending.map((t) => t.key),
      [
        "inst-neg::t-neg",
        "inst-zero::t-zero",
        "inst-c::t-alpha",
        "inst-a::t-same",
        "inst-b::t-same",
        "inst-fut::t-fut",
      ],
    );

    // Boundaries: due-1, due, due+1
    assert.deepEqual((await store.listPendingTimers(-501)).map((t) => t.key), []);
    assert.deepEqual((await store.listPendingTimers(-500)).map((t) => t.key), ["inst-neg::t-neg"]);
    assert.deepEqual((await store.listPendingTimers(0)).map((t) => t.key), ["inst-neg::t-neg", "inst-zero::t-zero"]);
    assert.deepEqual((await store.listPendingTimers(999)).map((t) => t.key), ["inst-neg::t-neg", "inst-zero::t-zero"]);
    assert.equal((await store.listPendingTimers(1000)).length, 5);
    assert.equal((await store.listPendingTimers(1999)).length, 5);
    assert.equal((await store.listPendingTimers(2000)).length, 6);
    assert.deepEqual(await store.listPendingTimers(Number.NaN), []);
    // Cross-store parity on non-number nowMs and -0 vs +0
    assert.deepEqual(await store.listPendingTimers(null), []);
    assert.deepEqual(await store.listPendingTimers("2000"), []);
    assert.deepEqual(await store.listPendingTimers(false), []);
    assert.deepEqual((await store.listPendingTimers(-0)).map((t) => t.key), ["inst-neg::t-neg", "inst-zero::t-zero"]);
    if (store instanceof MemoryBpmsStore) {
      // Symbol due_at_ms must not throw TypeError in #indexDue
      store.timers.set("sym::t-sym", { key: "sym::t-sym", instance_id: "sym", timer_id: "t-sym", status: "pending", due_at_ms: Symbol("x") });
      assert.equal((await store.listPendingTimers(Infinity)).some((t) => t.key === "sym::t-sym"), false);
      store.timers.delete("sym::t-sym");
    }

    // Clock rollback & non-destructive read
    assert.equal((await store.listPendingTimers(2000)).length, 6);
    assert.equal((await store.listPendingTimers(0)).length, 2);
    assert.equal((await store.listPendingTimers(2000)).length, 6);

    // Immutability: mutating returned object does not leak into store
    const snapshot = await store.listPendingTimers(0);
    snapshot[0].status = "cancelled";
    snapshot[0].due_at_ms = 9_999_999;
    const afterMutate = await store.listPendingTimers(0);
    assert.equal(afterMutate.length, 2);
    assert.equal(afterMutate[0].status, "pending");
    assert.equal(afterMutate[0].due_at_ms, -500);

    // Reload persistence (IndexedDB)
    if (reopen) {
      const reopened = await reopen();
      const reloaded = await reopened.listPendingTimers(1000);
      assert.equal(reloaded.length, 5);
      await reopened.close();
    }
  }

  await verifyStore(new MemoryBpmsStore());

  const dbName = uniqueDbName("r10_edges");
  const idb = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  try {
    await verifyStore(idb, {
      reopen: async () => {
        await idb.close();
        return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      },
    });
  } finally {
    await idb.close();
    await deleteDb(dbName);
  }
});

async function seedPendingLibraryTimer(store, initialNow = 1_800_000_000_000, instanceId = "inst-r10-tick") {
  let now = initialNow;
  const rt = new BpmsRuntime({ store, clock: () => now });
  const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
  assert.equal(dep.ok, true);
  const st = await rt.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId,
    commandId: `start:${instanceId}`,
    actor: "patron-1",
  });
  assert.equal(st.ok, true);
  let inst = st.instance;
  const steps = [
    { actor: "patron-1", actorRole: "patron", input: { patronCardNo: "M-1", bookTitle: "R10 Book", pickupBranch: "中央館" } },
    { actor: "counter-1", actorRole: "library.counter", input: { reviewDecision: "accept", revisionReason: "" } },
    { actor: "upper-1", actorRole: "library.upper", input: { upperVolumeReady: true, upperShelfCode: "U1", upperNote: "" } },
    { actor: "lower-1", actorRole: "library.lower", input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" } },
  ];
  for (let i = 0; i < steps.length; i++) {
    const open = inst.work_items.find((w) => w.status === "open");
    assert.ok(open, `Expected open work item at step ${i}`);
    const res = await rt.completeWorkItem({
      instanceId,
      activationId: open.activation_id,
      actor: steps[i].actor,
      actorRole: steps[i].actorRole,
      input: steps[i].input,
      commandId: `step-${i}:${instanceId}`,
    });
    assert.equal(res.ok, true, `step ${i} failed: ${res.error_code}`);
    inst = res.instance;
  }
  const timers = await store.listPendingTimers(Infinity);
  const target = timers.find((t) => t.instance_id === instanceId);
  assert.ok(target, "Expected pending PT10S timer");
  return { rt, setNow: (t) => { now = t; }, timer: target, defId: dep.definition.definitionVersionId };
}

test("R10: tickDueTimers barrier concurrency prevents double fire, cancelled fire, and early fire after reschedule", async () => {
  for (const kind of ["memory", "indexeddb"]) {
    const dbName = uniqueDbName(`r10_barrier_${kind}`);
    const makeStore = () =>
      kind === "memory"
        ? new MemoryBpmsStore()
        : new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });

    // Scenario A: Consumed by another caller between listPendingTimers and commitPlan
    {
      const store = makeStore();
      try {
        const { rt, setNow, timer } = await seedPendingLibraryTimer(store, 1_800_000_000_000, "inst-race-consume");
        const dueTime = timer.due_at_ms + 500;
        setNow(dueTime);
        const rt2 = new BpmsRuntime({ store, clock: () => dueTime });
        const origList = store.listPendingTimers.bind(store);
        let injected = false;
        store.listPendingTimers = async (nowMs) => {
          const rows = await origList(nowMs);
          if (!injected) {
            injected = true;
            // Side-channel caller fires the timer before first caller commits
            const r2 = await rt2.tickDueTimers();
            assert.equal(r2.fired.length, 1, `${kind}: side-channel caller should fire once`);
          }
          return rows;
        };
        const r1 = await rt.tickDueTimers();
        assert.equal(r1.fired.length, 0, `${kind}: first caller must not double-fire`);
        assert.equal((await store.listPendingTimers(Infinity)).length, 0);
      } finally {
        if (store.close) await store.close();
        if (kind === "indexeddb") await deleteDb(dbName);
      }
    }

    // Scenario B: Cancelled between listPendingTimers and commitPlan
    {
      const dbB = `${dbName}_cancel`;
      const store = kind === "memory" ? new MemoryBpmsStore() : new IndexedDbBpmsStore({ dbName: dbB, channelName: `ch_${dbB}` });
      try {
        const { rt, setNow, timer } = await seedPendingLibraryTimer(store, 1_800_000_000_000, "inst-race-cancel");
        const dueTime = timer.due_at_ms + 500;
        setNow(dueTime);
        const origList = store.listPendingTimers.bind(store);
        let injected = false;
        store.listPendingTimers = async (nowMs) => {
          const rows = await origList(nowMs);
          if (!injected) {
            injected = true;
            const inst = await store.getInstance("inst-race-cancel");
            const next = structuredClone(inst);
            next.revision += 1;
            next.timers = next.timers.map((t) => ({ ...t, status: "cancelled" }));
            await store.commitPlan({
              instanceId: "inst-race-cancel",
              commandId: "cmd-cancel-race",
              expectedRevision: inst.revision,
              payloadHash: "cancel-race-hash",
              nextInstance: next,
              response: { instance: next, transitions: [] },
            });
          }
          return rows;
        };
        const r1 = await rt.tickDueTimers();
        assert.equal(r1.fired.length, 0, `${kind}: cancelled timer must not fire`);
      } finally {
        if (store.close) await store.close();
        if (kind === "indexeddb") await deleteDb(dbB);
      }
    }

    // Scenario C: Rescheduled into the future between listPendingTimers and commitPlan -> no early fire, fires when new due arrives
    {
      const dbC = `${dbName}_resched`;
      const store = kind === "memory" ? new MemoryBpmsStore() : new IndexedDbBpmsStore({ dbName: dbC, channelName: `ch_${dbC}` });
      try {
        const { rt, setNow, timer } = await seedPendingLibraryTimer(store, 1_800_000_000_000, "inst-race-resched");
        const oldDue = timer.due_at_ms + 500;
        const newDue = oldDue + 60_000;
        setNow(oldDue);
        const origList = store.listPendingTimers.bind(store);
        let injected = false;
        store.listPendingTimers = async (nowMs) => {
          const rows = await origList(nowMs);
          if (!injected) {
            injected = true;
            const inst = await store.getInstance("inst-race-resched");
            const next = structuredClone(inst);
            next.revision += 1;
            next.timers = next.timers.map((t) => ({ ...t, due_at_ms: newDue }));
            await store.commitPlan({
              instanceId: "inst-race-resched",
              commandId: "cmd-resched-race",
              expectedRevision: inst.revision,
              payloadHash: "resched-race-hash",
              nextInstance: next,
              response: { instance: next, transitions: [] },
            });
          }
          return rows;
        };
        const r1 = await rt.tickDueTimers();
        assert.equal(r1.fired.length, 0, `${kind}: rescheduled timer must not fire early`);
        store.listPendingTimers = origList;
        assert.equal((await store.listPendingTimers(oldDue)).length, 0);
        setNow(newDue + 100);
        const r2 = await rt.tickDueTimers();
        assert.equal(r2.fired.length, 1, `${kind}: rescheduled timer must fire once at new due_at_ms`);
      } finally {
        if (store.close) await store.close();
        if (kind === "indexeddb") await deleteDb(dbC);
      }
    }
  }
});
