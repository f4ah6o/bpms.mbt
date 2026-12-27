import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";

function makeWorkItem(i, { role = "x", status = "open", createdAtMs = 10_000 + i, instanceId = `inst-${i}` } = {}) {
  const actId = `act-${String(i).padStart(6, "0")}`;
  return {
    key: `${instanceId}::${actId}`,
    instance_id: instanceId,
    activation_id: actId,
    node_id: "reviewRequest",
    node_name: "窓口確認",
    candidate_role: role,
    status,
    created_at_ms: createdAtMs,
    assignee: null,
  };
}

function instrumentMapIterations(map) {
  const origEntries = map.entries;
  const origValues = map.values;
  const origKeys = map.keys;
  const origForEach = map.forEach;
  const origIterator = map[Symbol.iterator];
  let visits = 0;

  map.entries = function* () {
    for (const entry of Map.prototype.entries.call(this)) {
      visits += 1;
      yield entry;
    }
  };
  map.values = function* () {
    for (const val of Map.prototype.values.call(this)) {
      visits += 1;
      yield val;
    }
  };
  map.keys = function* () {
    for (const key of Map.prototype.keys.call(this)) {
      visits += 1;
      yield key;
    }
  };
  map.forEach = function (cb, thisArg) {
    return Map.prototype.forEach.call(this, (v, k, m) => {
      visits += 1;
      cb.call(thisArg, v, k, m);
    });
  };
  map[Symbol.iterator] = function* () {
    for (const entry of Map.prototype[Symbol.iterator].call(this)) {
      visits += 1;
      yield entry;
    }
  };

  return {
    reset() {
      visits = 0;
    },
    read() {
      return visits;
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

function instrumentStructuredClone() {
  const origClone = globalThis.structuredClone;
  let calls = 0;
  globalThis.structuredClone = function (...args) {
    calls += 1;
    return origClone.apply(this, args);
  };
  return {
    reset() {
      calls = 0;
    },
    read() {
      return calls;
    },
    restore() {
      globalThis.structuredClone = origClone;
    },
  };
}

function instrumentIdbWorkItems() {
  const origStoreGetAll = IDBObjectStore.prototype.getAll;
  const origIndexGetAll = IDBIndex.prototype.getAll;
  const origIndexOpenCursor = IDBIndex.prototype.openCursor;
  let storeGetAllCalls = 0;
  let indexGetAllCalls = 0;
  let storeRowsFetched = 0;
  let indexRowsFetched = 0;

  IDBObjectStore.prototype.getAll = function (...args) {
    const req = origStoreGetAll.apply(this, args);
    if (this.name === "workItems") {
      storeGetAllCalls += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) storeRowsFetched += req.result.length;
      });
    }
    return req;
  };
  IDBIndex.prototype.getAll = function (...args) {
    const req = origIndexGetAll.apply(this, args);
    if (
      this.objectStore?.name === "workItems" &&
      (this.name === "by_role_status" || this.name === "by_candidate_role" || this.name === "by_status")
    ) {
      indexGetAllCalls += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) indexRowsFetched += req.result.length;
      });
    }
    return req;
  };
  IDBIndex.prototype.openCursor = function (...args) {
    const req = origIndexOpenCursor.apply(this, args);
    if (
      this.objectStore?.name === "workItems" &&
      (this.name === "by_role_status" || this.name === "by_candidate_role" || this.name === "by_status")
    ) {
      req.addEventListener("success", () => {
        if (req.result) indexRowsFetched += 1;
      });
    }
    return req;
  };

  return {
    reset() {
      storeGetAllCalls = 0;
      indexGetAllCalls = 0;
      storeRowsFetched = 0;
      indexRowsFetched = 0;
    },
    read() {
      return { storeGetAllCalls, indexGetAllCalls, storeRowsFetched, indexRowsFetched };
    },
    restore() {
      IDBObjectStore.prototype.getAll = origStoreGetAll;
      IDBIndex.prototype.getAll = origIndexGetAll;
      IDBIndex.prototype.openCursor = origIndexOpenCursor;
    },
  };
}

function deleteDb(name) {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

async function seedIdbWorkItemsDirect(store, rows) {
  const db = await store.open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["workItems"], "readwrite");
    const ws = tx.objectStore("workItems");
    for (const r of rows) ws.put(r);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

test("R11 MemoryBpmsStore: role+status, role-only, status-only avoid primary Map full scan across N=100,1000,10000 and skewed distributions", async () => {
  for (const n of [100, 1000, 10000]) {
    const scenarios = [
      { tag: "match0", matchCount: 0 },
      { tag: "match1", matchCount: 1 },
      { tag: "match1pct", matchCount: Math.max(1, Math.floor(n * 0.01)) },
      { tag: "matchAll", matchCount: n },
    ];
    for (const sc of scenarios) {
      const store = new MemoryBpmsStore();
      for (let i = 0; i < n; i++) {
        const isMatch = i < sc.matchCount;
        const w = makeWorkItem(i, {
          role: isMatch ? "y" : "x",
          status: "open",
          createdAtMs: 100_000 + i,
        });
        store.workItems.set(w.key, w);
      }

      const mapProbe = instrumentMapIterations(store.workItems);
      const cloneProbe = instrumentStructuredClone();
      try {
        mapProbe.reset();
        cloneProbe.reset();
        const out = await store.listWorkItems({ role: "y", status: "open" });
        assert.equal(out.length, sc.matchCount, `N=${n} ${sc.tag} count`);
        assert.equal(
          mapProbe.read(),
          0,
          `N=${n} ${sc.tag}: role+status must not iterate primary workItems Map`,
        );
        assert.equal(
          cloneProbe.read(),
          sc.matchCount,
          `N=${n} ${sc.tag}: clone count must equal matched rows`,
        );
        for (let k = 1; k < out.length; k++) {
          assert.ok(
            (out[k - 1].created_at_ms ?? 0) >= (out[k].created_at_ms ?? 0),
            `N=${n} ${sc.tag}: descending created_at_ms`,
          );
        }

        // role-only & status-only should also avoid primary Map full scan
        mapProbe.reset();
        const byRole = await store.listWorkItems({ role: "y" });
        assert.equal(byRole.length, sc.matchCount);
        assert.equal(mapProbe.read(), 0, `N=${n} ${sc.tag}: role-only must not iterate primary Map`);

        mapProbe.reset();
        const byStatus = await store.listWorkItems({ role: "admin", status: "completed" });
        assert.equal(byStatus.length, 0);
        assert.equal(mapProbe.read(), 0, `N=${n} ${sc.tag}: admin+status must use status index`);
      } finally {
        mapProbe.restore();
        cloneProbe.restore();
      }
    }
  }

  // Skewed distribution: 99% role=x (open), 1% role=y (open), plus 0-match role=z
  const skewed = new MemoryBpmsStore();
  for (let i = 0; i < 10_000; i++) {
    const w = makeWorkItem(i, {
      role: i < 100 ? "y" : "x",
      status: i % 5 === 0 ? "completed" : "open",
      createdAtMs: 5000 + (i % 7),
    });
    skewed.workItems.set(w.key, w);
  }
  const mapProbe = instrumentMapIterations(skewed.workItems);
  const cloneProbe = instrumentStructuredClone();
  try {
    mapProbe.reset();
    cloneProbe.reset();
    const zero = await skewed.listWorkItems({ role: "z", status: "open" });
    assert.equal(zero.length, 0);
    assert.equal(mapProbe.read(), 0);
    assert.equal(cloneProbe.read(), 0);

    mapProbe.reset();
    cloneProbe.reset();
    const rare = await skewed.listWorkItems({ role: "y", status: "open" });
    assert.equal(rare.length, 80);
    assert.equal(mapProbe.read(), 0);
    assert.equal(cloneProbe.read(), 80);
  } finally {
    mapProbe.restore();
    cloneProbe.restore();
  }
});

test("R11 IndexedDbBpmsStore: role+status uses by_role_status with 0 workItems.getAll() and 0 rows fetched on 0-match", async () => {
  for (const n of [100, 1000, 10000]) {
    const scenarios = [
      { tag: "match0", matchCount: 0 },
      { tag: "match1", matchCount: 1 },
      { tag: "match1pct", matchCount: Math.max(1, Math.floor(n * 0.01)) },
    ];
    for (const sc of scenarios) {
      const dbName = `r11_idb_${n}_${sc.tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      try {
        const rows = [];
        for (let i = 0; i < n; i++) {
          rows.push(
            makeWorkItem(i, {
              role: i < sc.matchCount ? "y" : "x",
              status: "open",
              createdAtMs: 20_000 + i,
            }),
          );
        }
        await seedIdbWorkItemsDirect(store, rows);

        const spy = instrumentIdbWorkItems();
        try {
          spy.reset();
          const out = await store.listWorkItems({ role: "y", status: "open" });
          const st = spy.read();
          assert.equal(out.length, sc.matchCount, `IDB N=${n} ${sc.tag} count`);
          assert.equal(st.storeGetAllCalls, 0, `IDB N=${n} ${sc.tag}: must not call workItems.getAll()`);
          assert.equal(st.storeRowsFetched, 0, `IDB N=${n} ${sc.tag}: store rows fetched must be 0`);
          assert.equal(st.indexGetAllCalls, 1, `IDB N=${n} ${sc.tag}: must query by_role_status once`);
          assert.equal(
            st.indexRowsFetched,
            sc.matchCount,
            `IDB N=${n} ${sc.tag}: index rows fetched must equal matched count`,
          );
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

test("R11 filter edge cases, immutability, tie-break preservation, and empty-bucket hygiene", async () => {
  const mem = new MemoryBpmsStore();
  // Insert items with equal created_at_ms, missing created_at_ms, missing status/role
  const items = [
    { key: "i1::a1", instance_id: "i1", activation_id: "a1", candidate_role: "r1", status: "open", created_at_ms: 500 },
    { key: "i2::a2", instance_id: "i2", activation_id: "a2", candidate_role: "r1", status: "open", created_at_ms: 500 },
    { key: "i3::a3", instance_id: "i3", activation_id: "a3", candidate_role: "r1", status: "completed", created_at_ms: 500 },
    { key: "i4::a4", instance_id: "i4", activation_id: "a4", candidate_role: "r2", status: "open" }, // missing created_at_ms -> 0
    { key: "i5::a5", instance_id: "i5", activation_id: "a5", candidate_role: "r1" }, // missing status
    { key: "i6::a6", instance_id: "i6", activation_id: "a6", status: "open", created_at_ms: 100 }, // missing role
  ];
  for (const it of items) mem.workItems.set(it.key, it);

  // Update i1::a1 in place (role r1 -> r2 -> r1): primary Map insertion order must keep i1::a1 before i2::a2!
  mem.workItems.set("i1::a1", { ...items[0], candidate_role: "r2" });
  mem.workItems.set("i1::a1", { ...items[0], candidate_role: "r1" });

  const r1Open = await mem.listWorkItems({ role: "r1", status: "open" });
  assert.deepEqual(
    r1Open.map((w) => w.key),
    ["i1::a1", "i2::a2"],
    "Equal created_at_ms must preserve primary Map insertion order even after role/status re-indexing",
  );

  // NaN / Infinity created_at_ms tie-break after re-indexing must also preserve primary Map insertion order
  const nanStore = new MemoryBpmsStore();
  nanStore.workItems.set("n1::a1", { key: "n1::a1", instance_id: "n1", activation_id: "a1", candidate_role: "r1", status: "open", created_at_ms: Number.NaN });
  nanStore.workItems.set("n2::a2", { key: "n2::a2", instance_id: "n2", activation_id: "a2", candidate_role: "r1", status: "open", created_at_ms: Number.NaN });
  nanStore.workItems.set("n1::a1", { key: "n1::a1", instance_id: "n1", activation_id: "a1", candidate_role: "r2", status: "open", created_at_ms: Number.NaN });
  nanStore.workItems.set("n1::a1", { key: "n1::a1", instance_id: "n1", activation_id: "a1", candidate_role: "r1", status: "open", created_at_ms: Number.NaN });
  const nanOut = await nanStore.listWorkItems({ role: "r1", status: "open" });
  assert.deepEqual(nanOut.map((w) => w.key), ["n1::a1", "n2::a2"], "NaN created_at_ms must preserve Map insertion order");

  const infStore = new MemoryBpmsStore();
  infStore.workItems.set("inf1::a1", { key: "inf1::a1", instance_id: "inf1", activation_id: "a1", candidate_role: "r1", status: "open", created_at_ms: Infinity });
  infStore.workItems.set("inf2::a2", { key: "inf2::a2", instance_id: "inf2", activation_id: "a2", candidate_role: "r1", status: "open", created_at_ms: Infinity });
  infStore.workItems.set("inf1::a1", { key: "inf1::a1", instance_id: "inf1", activation_id: "a1", candidate_role: "r2", status: "open", created_at_ms: Infinity });
  infStore.workItems.set("inf1::a1", { key: "inf1::a1", instance_id: "inf1", activation_id: "a1", candidate_role: "r1", status: "open", created_at_ms: Infinity });
  const infOut = await infStore.listWorkItems({ role: "r1", status: "open" });
  assert.deepEqual(infOut.map((w) => w.key), ["inf1::a1", "inf2::a2"], "Infinity created_at_ms must preserve Map insertion order");

  // Mutating returned object must NOT mutate stored state
  r1Open[0].status = "hacked";
  r1Open[0].candidate_role = "hacked";
  const r1OpenAgain = await mem.listWorkItems({ role: "r1", status: "open" });
  assert.equal(r1OpenAgain.length, 2);
  assert.equal(r1OpenAgain[0].status, "open");

  // admin returns all roles, while respecting status
  const adminOpen = await mem.listWorkItems({ role: "admin", status: "open" });
  assert.deepEqual(
    adminOpen.map((w) => w.key),
    ["i1::a1", "i2::a2", "i6::a6", "i4::a4"],
  );

  // role-only includes missing-status item i5::a5
  const r1All = await mem.listWorkItems({ role: "r1" });
  assert.deepEqual(
    r1All.map((w) => w.key),
    ["i1::a1", "i2::a2", "i3::a3", "i5::a5"],
  );

  // null / "" / undefined filters behave identically to unfiltered
  const allUnfiltered = await mem.listWorkItems();
  const allNull = await mem.listWorkItems({ role: null, status: null });
  const allEmpty = await mem.listWorkItems({ role: "", status: "" });
  assert.deepEqual(allNull, allUnfiltered);
  assert.deepEqual(allEmpty, allUnfiltered);
  assert.equal(allUnfiltered.length, 6);

  // Unknown role returns []
  assert.deepEqual(await mem.listWorkItems({ role: "unknown-role", status: "open" }), []);
  assert.deepEqual(await mem.listWorkItems({ role: "unknown-role" }), []);

  // Backup must not expose internal index structures
  const backup = await mem.exportBackup();
  assert.equal("workItems" in backup, false);
  assert.equal(Object.keys(mem.workItems).length, 0);

  // Delete all entries one by one and via deleteByInstance -> 0 items & 0 stale buckets
  mem.workItems.deleteByInstance("i1");
  mem.workItems.delete("i2::a2");
  mem.workItems.delete("i3::a3");
  mem.workItems.delete("i4::a4");
  mem.workItems.delete("i5::a5");
  mem.workItems.delete("i6::a6");
  assert.equal(mem.workItems.size, 0);
  assert.deepEqual(await mem.listWorkItems(), []);
  if (typeof mem.workItems.getWorkItemIndexStats === "function") {
    const stats = mem.workItems.getWorkItemIndexStats();
    assert.equal(stats.byRoleBuckets, 0);
    assert.equal(stats.byStatusBuckets, 0);
    assert.equal(stats.byRoleStatusBuckets, 0);
    assert.equal(stats.indexedCount, 0);
    assert.equal(stats.insertSeqCount, 0);
  }
});

test("R11 non-regression: Round 9 commitPlan and Round 10 listPendingTimers preserve 0 unrelated visits", async () => {
  const store = new MemoryBpmsStore();
  for (let i = 0; i < 2000; i++) {
    const w = makeWorkItem(i, { role: "x", status: "open" });
    store.workItems.set(w.key, w);
    store.timers.set(`inst-${i}::tmr-${i}`, {
      key: `inst-${i}::tmr-${i}`,
      instance_id: `inst-${i}`,
      timer_id: `tmr-${i}`,
      status: "pending",
      due_at_ms: 5000 + i,
    });
  }

  const workProbe = instrumentMapIterations(store.workItems);
  const timerProbe = instrumentMapIterations(store.timers);
  try {
    // Round 10 due-timer check
    timerProbe.reset();
    assert.equal((await store.listPendingTimers(4999)).length, 0);
    assert.equal((await store.listPendingTimers(5000)).length, 1);
    assert.equal((await store.listPendingTimers(5001)).length, 2);
    assert.equal(timerProbe.read(), 0, "R10 listPendingTimers must keep 0 primary Map visits");

    // Round 9 commitPlan check
    const rt = new BpmsRuntime({ store, clock: () => 10_000 });
    const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    workProbe.reset();
    timerProbe.reset();
    const st = await rt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "r9-check-inst",
      commandId: "cmd-r9-check",
      actor: "patron-1",
    });
    assert.equal(st.ok, true);
    assert.equal(workProbe.read(), 0, "R9 commitPlan must keep 0 workItems primary Map visits");
    assert.equal(timerProbe.read(), 0, "R9 commitPlan must keep 0 timers primary Map visits");
  } finally {
    workProbe.restore();
    timerProbe.restore();
  }
});

test("R12 IndexedDbBpmsStore v5: role-only, status-only, and admin+status use single-field indexes with 0 workItems.getAll()", async () => {
  for (const n of [100, 1000, 10000]) {
    const dbName = `r12_idb_v5_${n}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      const rows = [];
      for (let i = 0; i < n; i++) {
        rows.push(
          makeWorkItem(i, {
            role: i < 3 ? "rare_role" : "bulk_role",
            status: i < 5 ? "open" : "completed",
            createdAtMs: 50_000 + i,
          }),
        );
      }
      // Include a legacy row with missing status (must match role-only via by_candidate_role)
      rows.push({
        key: "legacy-no-status::a1",
        instance_id: "legacy-no-status",
        activation_id: "a1",
        candidate_role: "rare_role",
        created_at_ms: 40_000,
      });
      // Include a legacy row with missing candidate_role (must match status-only & admin+status via by_status)
      rows.push({
        key: "legacy-no-role::a1",
        instance_id: "legacy-no-role",
        activation_id: "a1",
        status: "open",
        created_at_ms: 40_001,
      });
      await seedIdbWorkItemsDirect(store, rows);

      const spy = instrumentIdbWorkItems();
      try {
        // role-only -> by_candidate_role (3 normal + 1 missing-status = 4)
        spy.reset();
        const roleOnly = await store.listWorkItems({ role: "rare_role" });
        const stRole = spy.read();
        assert.equal(roleOnly.length, 4, `IDB N=${n} role-only count`);
        assert.equal(stRole.storeGetAllCalls, 0, `IDB N=${n} role-only must not call workItems.getAll()`);
        assert.equal(stRole.indexGetAllCalls, 1, `IDB N=${n} role-only must query by_candidate_role`);
        assert.equal(stRole.indexRowsFetched, 4, `IDB N=${n} role-only rows fetched`);

        // status-only -> by_status (5 normal + 1 missing-role = 6)
        spy.reset();
        const statusOnly = await store.listWorkItems({ status: "open" });
        const stStatus = spy.read();
        assert.equal(statusOnly.length, 6, `IDB N=${n} status-only count`);
        assert.equal(stStatus.storeGetAllCalls, 0, `IDB N=${n} status-only must not call workItems.getAll()`);
        assert.equal(stStatus.indexGetAllCalls, 1, `IDB N=${n} status-only must query by_status`);
        assert.equal(stStatus.indexRowsFetched, 6, `IDB N=${n} status-only rows fetched`);

        // admin+status -> by_status (same 6 open rows)
        spy.reset();
        const adminStatus = await store.listWorkItems({ role: "admin", status: "open" });
        const stAdmin = spy.read();
        assert.equal(adminStatus.length, 6, `IDB N=${n} admin+status count`);
        assert.equal(stAdmin.storeGetAllCalls, 0, `IDB N=${n} admin+status must not call workItems.getAll()`);
        assert.equal(stAdmin.indexGetAllCalls, 1, `IDB N=${n} admin+status must query by_status`);
        assert.equal(stAdmin.indexRowsFetched, 6, `IDB N=${n} admin+status rows fetched`);

        // 0-match role-only and admin+status -> 0 rows fetched
        spy.reset();
        assert.deepEqual(await store.listWorkItems({ role: "nobody" }), []);
        assert.equal(spy.read().storeGetAllCalls, 0);
        assert.equal(spy.read().indexRowsFetched, 0);

        spy.reset();
        assert.deepEqual(await store.listWorkItems({ role: "admin", status: "nonexistent" }), []);
        assert.equal(spy.read().storeGetAllCalls, 0);
        assert.equal(spy.read().indexRowsFetched, 0);
      } finally {
        spy.restore();
      }
    } finally {
      await store.close();
      await deleteDb(dbName);
    }
  }
});

test("R12 MemoryBpmsStore churn: 100/1000/10000 insert-update-delete cycles leave zero leaked buckets or entries", async () => {
  for (const cycles of [100, 1000, 10000]) {
    const store = new MemoryBpmsStore();
    for (let i = 0; i < cycles; i++) {
      const key = `inst-${i % 64}::act-${i}`;
      const row = makeWorkItem(i, {
        instanceId: `inst-${i % 64}`,
        role: `role-${i % 8}`,
        status: "open",
        createdAtMs: 1000 + i,
      });
      store.workItems.set(key, row);
      // Unchanged role/status fast-path (claim)
      store.workItems.set(key, { ...row, assignee: `user-${i}` });
      // Changed role & status
      store.workItems.set(key, { ...row, candidate_role: `role-${(i + 1) % 8}`, status: "completed" });
      if (i % 2 === 0) {
        store.workItems.delete(key);
      } else {
        store.workItems.deleteByInstance(`inst-${i % 64}`);
      }
    }
    store.workItems.clear();
    assert.equal(store.workItems.size, 0);
    const stats = store.workItems.getWorkItemIndexStats();
    assert.equal(stats.byRoleBuckets, 0, `cycles=${cycles}: byRoleBuckets must be 0`);
    assert.equal(stats.byStatusBuckets, 0, `cycles=${cycles}: byStatusBuckets must be 0`);
    assert.equal(stats.byRoleStatusBuckets, 0, `cycles=${cycles}: byRoleStatusBuckets must be 0`);
    assert.equal(stats.indexedCount, 0, `cycles=${cycles}: indexedCount must be 0`);
    assert.equal(stats.insertSeqCount, 0, `cycles=${cycles}: insertSeqCount must be 0`);
  }
});
