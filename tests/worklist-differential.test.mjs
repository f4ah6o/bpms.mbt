import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  MIGRATION_V5_META_KEY,
  MemoryBpmsStore,
} from "../js/index.mjs";

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function naiveQuery(rows, { role = null, status = null } = {}) {
  return rows
    .filter((w) => (!role || role === "admin" || w.candidate_role === role) && (!status || w.status === status))
    .map((w) => structuredClone(w))
    .sort((a, b) => (b.created_at_ms ?? 0) - (a.created_at_ms ?? 0));
}

function deleteDb(name) {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

test("R11 differential: fixed-seed randomized operations match naive full-scan reference on MemoryBpmsStore", async () => {
  const rng = makeRng(0x52313157);
  const store = new MemoryBpmsStore();
  const ref = new Map();
  const roles = ["patron", "library.counter", "library.upper", "library.lower", "x::y", "", null, undefined];
  const statuses = ["open", "completed", "cancelled", "", null, undefined];
  const instIds = ["inst-0", "inst-1", "inst-2", "inst-3", "inst-4", "inst-5"];
  const keys = Array.from({ length: 24 }, (_, i) => `k-${String(i).padStart(2, "0")}`);

  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const queries = [
    { role: "patron", status: "open" },
    { role: "library.counter", status: "open" },
    { role: "x::y", status: "open" },
    { role: "unknown", status: "open" },
    { role: "patron" },
    { status: "open" },
    { role: "admin", status: "open" },
    { role: "admin" },
    { role: null, status: null },
    { role: "", status: "" },
    {},
  ];

  for (let step = 0; step < 300; step++) {
    const op = rng();
    if (op < 0.55) {
      const k = pick(keys);
      const instId = pick(instIds);
      const role = pick(roles);
      const status = pick(statuses);
      const createdRoll = rng();
      const created =
        createdRoll < 0.15
          ? undefined
          : createdRoll < 0.25
            ? Number.NaN
            : createdRoll < 0.35
              ? -500 + Math.floor(rng() * 3)
              : 1000 + Math.floor(rng() * 6); // heavy timestamp ties + NaN/negative
      const row = {
        key: k,
        instance_id: instId,
        activation_id: `act-${k}`,
        ...(role !== undefined ? { candidate_role: role } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(created !== undefined ? { created_at_ms: created } : {}),
      };
      store.workItems.set(k, row);
      ref.set(k, structuredClone(row));
    } else if (op < 0.78) {
      const k = pick(keys);
      store.workItems.delete(k);
      ref.delete(k);
    } else if (op < 0.94) {
      const instId = pick(instIds);
      store.workItems.deleteByInstance(instId);
      for (const [k, v] of ref.entries()) {
        if (v.instance_id === instId) ref.delete(k);
      }
    } else {
      store.workItems.clear();
      ref.clear();
    }

    // Verify all query variants at every step
    const refValues = Array.from(ref.values());
    for (const q of queries) {
      const got = await store.listWorkItems(q);
      const exp = naiveQuery(refValues, q);
      assert.deepEqual(got, exp, `Memory diff mismatch at step ${step} query=${JSON.stringify(q)}`);
    }
  }
});

test("R11 differential: fixed-seed randomized operations match naive primary-key-ordered reference on IndexedDbBpmsStore", async () => {
  const rng = makeRng(0x1d8011);
  const dbName = `r11_diff_idb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  const ref = new Map();
  const roles = ["patron", "library.counter", "x::y", "", null, undefined];
  const statuses = ["open", "completed", "", null, undefined];
  const keys = Array.from({ length: 16 }, (_, i) => `k-${String(i).padStart(2, "0")}`);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const queries = [
    { role: "patron", status: "open" },
    { role: "x::y", status: "open" },
    { role: "unknown", status: "open" },
    { role: "patron" },
    { status: "open" },
    { role: "admin", status: "open" },
    {},
  ];

  try {
    const db = await store.open();
    for (let step = 0; step < 60; step++) {
      const op = rng();
      if (op < 0.7) {
        const k = pick(keys);
        const role = pick(roles);
        const status = pick(statuses);
        const created = rng() < 0.2 ? undefined : 2000 + Math.floor(rng() * 4);
        const row = {
          key: k,
          instance_id: `inst-${k}`,
          activation_id: `act-${k}`,
          ...(role !== undefined ? { candidate_role: role } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(created !== undefined ? { created_at_ms: created } : {}),
        };
        await new Promise((resolve, reject) => {
          const tx = db.transaction(["workItems"], "readwrite");
          tx.objectStore("workItems").put(row);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        ref.set(k, structuredClone(row));
      } else {
        const k = pick(keys);
        await new Promise((resolve, reject) => {
          const tx = db.transaction(["workItems"], "readwrite");
          tx.objectStore("workItems").delete(k);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        ref.delete(k);
      }

      // IndexedDB primary-key ascending tie-break reference
      const sortedRef = Array.from(ref.entries())
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([, v]) => v);
      for (const q of queries) {
        const got = await store.listWorkItems(q);
        const exp = naiveQuery(sortedRef, q);
        assert.deepEqual(got, exp, `IDB diff mismatch at step ${step} query=${JSON.stringify(q)}`);
      }
    }
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});

test("R11 real Library BPMN: role worklists, concurrent claim, parallel completion, rework, and restart", async () => {
  const dbName = `r11_lib_bpmn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const channelName = `ch_${dbName}`;
  let now = 2_000_000_000_000;
  let store = new IndexedDbBpmsStore({ dbName, channelName });
  try {
    let rt = new BpmsRuntime({ store, clock: () => now });
    const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    const st = await rt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "lib-r11-1",
      commandId: "cmd-start",
      actor: "patron-1",
    });
    assert.equal(st.ok, true);

    const patronOpen = await store.listWorkItems({ role: "patron", status: "open" });
    assert.equal(patronOpen.length, 1);
    assert.equal(patronOpen[0].node_id, "submitReservation");
    assert.equal((await store.listWorkItems({ role: "library.counter", status: "open" })).length, 0);

    // Concurrent claim on same revision -> exactly 1 winner
    const [c1, c2] = await Promise.all([
      rt.claimWorkItem({
        instanceId: "lib-r11-1",
        activationId: patronOpen[0].activation_id,
        actor: "patron-a",
        actorRole: "patron",
        commandId: "cmd-claim-a",
        expectedRevision: st.instance.revision,
      }),
      rt.claimWorkItem({
        instanceId: "lib-r11-1",
        activationId: patronOpen[0].activation_id,
        actor: "patron-b",
        actorRole: "patron",
        commandId: "cmd-claim-b",
        expectedRevision: st.instance.revision,
      }),
    ]);
    assert.equal([c1.ok, c2.ok].filter(Boolean).length, 1);
    const claimer = c1.ok ? "patron-a" : "patron-b";

    // Submit -> counter revises (rework loop) -> patron resubmits -> counter accepts -> parallel split
    now += 1000;
    await rt.completeWorkItem({
      instanceId: "lib-r11-1",
      activationId: patronOpen[0].activation_id,
      actor: claimer,
      actorRole: "patron",
      input: { patronCardNo: "M-1", bookTitle: "R11 Book", pickupBranch: "中央館" },
      commandId: "cmd-sub-1",
    });
    const counterRev1 = await store.listWorkItems({ role: "library.counter", status: "open" });
    assert.equal(counterRev1.length, 1);
    assert.equal((await store.listWorkItems({ role: "patron", status: "open" })).length, 0);

    now += 1000;
    await rt.completeWorkItem({
      instanceId: "lib-r11-1",
      activationId: counterRev1[0].activation_id,
      actor: "counter-1",
      actorRole: "library.counter",
      input: { reviewDecision: "revise", revisionReason: "recheck" },
      commandId: "cmd-revise",
    });
    const patronRework = await store.listWorkItems({ role: "patron", status: "open" });
    assert.equal(patronRework.length, 1);

    now += 1000;
    await rt.completeWorkItem({
      instanceId: "lib-r11-1",
      activationId: patronRework[0].activation_id,
      actor: "patron-1",
      actorRole: "patron",
      input: { patronCardNo: "M-1", bookTitle: "R11 Book", pickupBranch: "中央館" },
      commandId: "cmd-sub-2",
    });
    const counterRev2 = await store.listWorkItems({ role: "library.counter", status: "open" });
    assert.equal(counterRev2.length, 1);

    now += 1000;
    await rt.completeWorkItem({
      instanceId: "lib-r11-1",
      activationId: counterRev2[0].activation_id,
      actor: "counter-1",
      actorRole: "library.counter",
      input: { reviewDecision: "accept", revisionReason: "" },
      commandId: "cmd-accept",
    });

    // Restart store before parallel completion
    await store.close();
    store = new IndexedDbBpmsStore({ dbName, channelName });
    rt = new BpmsRuntime({ store, clock: () => now });

    const upperOpen = await store.listWorkItems({ role: "library.upper", status: "open" });
    const lowerOpen = await store.listWorkItems({ role: "library.lower", status: "open" });
    const adminOpen = await store.listWorkItems({ role: "admin", status: "open" });
    assert.equal(upperOpen.length, 1);
    assert.equal(lowerOpen.length, 1);
    assert.equal(adminOpen.length, 2);

    // Parallel completion
    const [uRes, lRes] = await Promise.all([
      rt.completeWorkItem({
        instanceId: "lib-r11-1",
        activationId: upperOpen[0].activation_id,
        actor: "upper-1",
        actorRole: "library.upper",
        input: { upperVolumeReady: true, upperShelfCode: "U1", upperNote: "" },
        commandId: "cmd-upper",
      }),
      rt.completeWorkItem({
        instanceId: "lib-r11-1",
        activationId: lowerOpen[0].activation_id,
        actor: "lower-1",
        actorRole: "library.lower",
        input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" },
        commandId: "cmd-lower",
      }),
    ]);
    assert.equal(uRes.ok, true);
    assert.equal(lRes.ok, true);
    assert.equal((await store.listWorkItems({ role: "library.upper", status: "open" })).length, 0);
    assert.equal((await store.listWorkItems({ role: "library.lower", status: "open" })).length, 0);
    assert.equal((await store.listPendingTimers()).length, 1);
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});

test("R11 4-path backup restore (Memory/IDB x Memory/IDB) with keep-existing and overwrite", async () => {
  const now = 2_100_000_000_000;
  async function buildSource(kind) {
    const dbName = kind === "idb" ? `r11_src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : null;
    const s = kind === "idb" ? new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` }) : new MemoryBpmsStore();
    const rt = new BpmsRuntime({ store: s, clock: () => now });
    const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    await rt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "restore-inst-1",
      commandId: "cmd-r-1",
      actor: "patron-1",
    });
    const backupV1 = await s.exportBackup();
    const open = await s.listWorkItems({ role: "patron", status: "open" });
    await rt.completeWorkItem({
      instanceId: "restore-inst-1",
      activationId: open[0].activation_id,
      actor: "patron-1",
      actorRole: "patron",
      input: { patronCardNo: "M-2", bookTitle: "Restore", pickupBranch: "中央館" },
      commandId: "cmd-r-2",
    });
    const backupV2 = await s.exportBackup();
    await s.close();
    if (dbName) await deleteDb(dbName);
    return { backupV1, backupV2 };
  }

  for (const srcKind of ["memory", "idb"]) {
    const { backupV1, backupV2 } = await buildSource(srcKind);
    for (const dstKind of ["memory", "idb"]) {
      const dbName = dstKind === "idb" ? `r11_dst_${srcKind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : null;
      const dst = dstKind === "idb" ? new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` }) : new MemoryBpmsStore();
      try {
        await dst.importBackup(backupV1);
        assert.equal((await dst.listWorkItems({ role: "patron", status: "open" })).length, 1);
        assert.equal((await dst.listWorkItems({ role: "library.counter", status: "open" })).length, 0);

        // keep-existing leaves V1 intact
        await dst.importBackup(backupV2, { conflictPolicy: "keep-existing" });
        assert.equal((await dst.listWorkItems({ role: "patron", status: "open" })).length, 1);
        assert.equal((await dst.listWorkItems({ role: "library.counter", status: "open" })).length, 0);

        // overwrite replaces V1 workItems with V2 workItems cleanly
        await dst.importBackup(backupV2, { conflictPolicy: "overwrite" });
        assert.equal((await dst.listWorkItems({ role: "patron", status: "open" })).length, 0);
        assert.equal((await dst.listWorkItems({ role: "library.counter", status: "open" })).length, 1);
      } finally {
        await dst.close();
        if (dbName) await deleteDb(dbName);
      }
    }
  }
});

test("R11/R12 legacy IndexedDB without workItems query indexes falls back safely to workItems.getAll()", async () => {
  const dbName = `r11_legacy_no_idx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  // Manually create a DB at current DB_SCHEMA_VERSION whose workItems store lacks query indexes
  await new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, DB_SCHEMA_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const ws = db.createObjectStore("workItems", { keyPath: "key" });
      ws.createIndex("by_instance", "instance_id", { unique: false });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["workItems"], "readwrite");
      tx.objectStore("workItems").put({
        key: "leg::a1",
        instance_id: "leg",
        activation_id: "a1",
        candidate_role: "patron",
        status: "open",
        created_at_ms: 42,
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });

  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  try {
    assert.equal((await store.listWorkItems({ role: "patron", status: "open" })).length, 1);
    assert.equal((await store.listWorkItems({ role: "patron" })).length, 1);
    assert.equal((await store.listWorkItems({ status: "open" })).length, 1);
    assert.equal((await store.listWorkItems({ role: "admin", status: "open" })).length, 1);
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});

test("R12 Q01-Q14 differential query matrix parity across MemoryBpmsStore and IndexedDbBpmsStore (v5)", async () => {
  const dbName = `r12_q01_q14_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const mem = new MemoryBpmsStore();
  const idb = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });

  const fixtureRows = [
    { key: "k01", instance_id: "i1", activation_id: "a1", candidate_role: "patron", status: "open", created_at_ms: 500 },
    { key: "k02", instance_id: "i2", activation_id: "a2", candidate_role: "patron", status: "open", created_at_ms: 500 },
    { key: "k03", instance_id: "i3", activation_id: "a3", candidate_role: "patron", status: "completed", created_at_ms: 400 },
    { key: "k04", instance_id: "i4", activation_id: "a4", candidate_role: "patron", created_at_ms: 300 }, // missing status
    { key: "k05", instance_id: "i5", activation_id: "a5", candidate_role: "patron", status: null, created_at_ms: 250 },
    { key: "k06", instance_id: "i6", activation_id: "a6", candidate_role: "library.counter", status: "open", created_at_ms: 500 },
    { key: "k07", instance_id: "i7", activation_id: "a7", status: "open", created_at_ms: 200 }, // missing role
    { key: "k08", instance_id: "i8", activation_id: "a8", candidate_role: null, status: "open", created_at_ms: 150 },
    { key: "k09", instance_id: "i9", activation_id: "a9", candidate_role: "", status: "open" }, // missing created_at_ms -> 0
    { key: "k10", instance_id: "i10", activation_id: "a10", candidate_role: "patron", status: "", created_at_ms: 100 },
  ];

  const qMatrix = [
    ["Q01", { role: "patron", status: "open" }],
    ["Q02", { role: "patron", status: "completed" }],
    ["Q03", { role: "patron", status: null }],
    ["Q04", { role: null, status: "open" }],
    ["Q05", { role: null, status: "completed" }],
    ["Q06", { role: "admin", status: "open" }],
    ["Q07", { role: "admin", status: null }],
    ["Q08", { role: null, status: null }],
    ["Q09", { role: "unknown-role", status: "open" }],
    ["Q10", { role: "unknown-role", status: null }],
    ["Q11", { role: "", status: "open" }],
    ["Q12", { role: "patron", status: "" }],
    ["Q13", { role: "patron", status: "unknown-status" }],
    ["Q14", { role: "admin", status: "unknown-status" }],
  ];

  try {
    const db = await idb.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["workItems"], "readwrite");
      for (const r of fixtureRows) {
        mem.workItems.set(r.key, structuredClone(r));
        tx.objectStore("workItems").put(structuredClone(r));
      }
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });

    for (const [qid, filter] of qMatrix) {
      const expected = naiveQuery(fixtureRows, filter);
      const gotMem = await mem.listWorkItems(filter);
      const gotIdb = await idb.listWorkItems(filter);
      assert.deepEqual(gotMem, expected, `${qid} Memory mismatch for ${JSON.stringify(filter)}`);
      assert.deepEqual(gotIdb, expected, `${qid} IDB mismatch for ${JSON.stringify(filter)}`);
    }
  } finally {
    await idb.close();
    await deleteDb(dbName);
  }
});

test("R12 historical IndexedDB schema upgrades (v1/v2/v3/v4 -> v5) and interrupted upgrade recovery", async () => {
  for (const fromVer of [1, 2, 3, 4]) {
    const dbName = `r12_upgrade_v${fromVer}_v5_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, fromVer);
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
        if (fromVer >= 4) {
          js.createIndex("by_instance_command", ["instance_id", "command_id"], { unique: false });
        }
        if (fromVer >= 2) {
          db.createObjectStore("meta", { keyPath: "key" });
          const as = db.createObjectStore("archivedLegacy", { keyPath: "key" });
          as.createIndex("by_store", "store", { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["workItems"], "readwrite");
        tx.objectStore("workItems").put({
          key: `v${fromVer}::a1`,
          instance_id: `v${fromVer}`,
          activation_id: "a1",
          candidate_role: "patron",
          status: "open",
          created_at_ms: 100,
        });
        tx.objectStore("workItems").put({
          key: `v${fromVer}::a2`,
          instance_id: `v${fromVer}`,
          activation_id: "a2",
          candidate_role: "patron",
          created_at_ms: 50,
        });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    // Simulate interrupted upgrade on v4 -> v5 first, then retry cleanly
    if (fromVer === 4) {
      const abortStore = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}_abort` });
      abortStore.onBeforeUpgradeCommit = () => {
        throw new Error("simulated-v5-upgrade-abort");
      };
      await assert.rejects(() => abortStore.open(), /simulated-v5-upgrade-abort/);
      await abortStore.close();
    }

    const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      const db = await store.open();
      assert.equal(db.version, DB_SCHEMA_VERSION);
      const tx = db.transaction(["workItems"], "readonly");
      const ws = tx.objectStore("workItems");
      assert.equal(ws.indexNames.contains("by_role_status"), true);
      assert.equal(ws.indexNames.contains("by_candidate_role"), true);
      assert.equal(ws.indexNames.contains("by_status"), true);

      const metaV5 = await store.getMeta(MIGRATION_V5_META_KEY);
      assert.equal(metaV5?.status, "completed");
      assert.equal(metaV5?.fromVersion, fromVer);

      assert.equal((await store.listWorkItems({ role: "patron" })).length, 2);
      assert.equal((await store.listWorkItems({ role: "admin", status: "open" })).length, 1);
    } finally {
      await store.close();
      await deleteDb(dbName);
    }
  }
});

test("R12 regression: role-only / status-only ordering parity with naive full scan under NaN, +/-Infinity, status changes, re-indexing, and delete+re-insert", async () => {
  // Exact minimal counterexample from independent review:
  // A(r/open, 100), B(r/completed, NaN), C(r/open, 200)
  // Naive full scan keeps primary Map insertion order [A, B, C] before sorting with
  // (b.created_at_ms ?? 0) - (a.created_at_ms ?? 0).
  const minimal = new MemoryBpmsStore();
  const minRef = new Map();
  const minRows = [
    { key: "A", instance_id: "iA", activation_id: "aA", candidate_role: "r", status: "open", created_at_ms: 100 },
    { key: "B", instance_id: "iB", activation_id: "aB", candidate_role: "r", status: "completed", created_at_ms: Number.NaN },
    { key: "C", instance_id: "iC", activation_id: "aC", candidate_role: "r", status: "open", created_at_ms: 200 },
  ];
  for (const row of minRows) {
    minimal.workItems.set(row.key, structuredClone(row));
    minRef.set(row.key, structuredClone(row));
  }
  const gotMin = await minimal.listWorkItems({ role: "r" });
  const expMin = naiveQuery(Array.from(minRef.values()), { role: "r" });
  assert.deepEqual(
    gotMin.map((w) => w.key),
    expMin.map((w) => w.key),
    `Minimal NaN role-only counterexample diverged: got=${JSON.stringify(gotMin.map((w) => w.key))} expected=${JSON.stringify(expMin.map((w) => w.key))}`,
  );
  assert.deepEqual(gotMin, expMin);

  // Extended differential: status changes, role re-indexing, delete+re-insert, and NaN / finite / +/-Infinity / undefined
  const rng = makeRng(0x5231324e);
  const store = new MemoryBpmsStore();
  const ref = new Map();
  const keys = Array.from({ length: 18 }, (_, i) => `k-${String(i).padStart(2, "0")}`);
  const roles = ["r", "r2", "patron", "", null];
  const statuses = ["open", "completed", "cancelled", "", null];
  const timestamps = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -100, 0, 100, 200, undefined];
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const queries = [
    { role: "r" },
    { role: "r2" },
    { role: "patron" },
    { status: "open" },
    { status: "completed" },
    { role: "r", status: "open" },
    { role: "r", status: "completed" },
    { role: "admin", status: "open" },
    { role: "admin" },
    {},
  ];

  for (let step = 0; step < 200; step++) {
    const op = rng();
    const k = pick(keys);
    if (op < 0.45) {
      // Insert or full update
      const ts = pick(timestamps);
      const row = {
        key: k,
        instance_id: `inst-${k}`,
        activation_id: `act-${k}`,
        candidate_role: pick(roles),
        status: pick(statuses),
        ...(ts !== undefined ? { created_at_ms: ts } : {}),
      };
      store.workItems.set(k, structuredClone(row));
      ref.set(k, structuredClone(row));
    } else if (op < 0.65 && ref.has(k)) {
      // In-place status change only (must preserve primary Map insertion seq)
      const prev = structuredClone(ref.get(k));
      prev.status = pick(statuses);
      store.workItems.set(k, structuredClone(prev));
      ref.set(k, prev);
    } else if (op < 0.80 && ref.has(k)) {
      // In-place role re-index (must preserve primary Map insertion seq)
      const prev = structuredClone(ref.get(k));
      prev.candidate_role = pick(roles);
      store.workItems.set(k, structuredClone(prev));
      ref.set(k, prev);
    } else if (op < 0.92) {
      // Delete + immediate re-insert (must advance primary Map insertion seq)
      store.workItems.delete(k);
      ref.delete(k);
      if (rng() < 0.7) {
        const ts = pick(timestamps);
        const row = {
          key: k,
          instance_id: `inst-${k}`,
          activation_id: `act-${k}`,
          candidate_role: pick(roles),
          status: pick(statuses),
          ...(ts !== undefined ? { created_at_ms: ts } : {}),
        };
        store.workItems.set(k, structuredClone(row));
        ref.set(k, structuredClone(row));
      }
    } else {
      store.workItems.delete(k);
      ref.delete(k);
    }

    const refValues = Array.from(ref.values());
    for (const q of queries) {
      const got = await store.listWorkItems(q);
      const exp = naiveQuery(refValues, q);
      assert.deepEqual(
        got,
        exp,
        `NaN/Infinity differential mismatch at step ${step} query=${JSON.stringify(q)} gotKeys=${JSON.stringify(got.map((w) => w.key))} expKeys=${JSON.stringify(exp.map((w) => w.key))}`,
      );
    }
  }
});

test("R12 IndexedDB v4 -> v5 held connection triggers versionchange/blocked and upgrades cleanly on close", async () => {
  const seedV4Db = (name) =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 4);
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
        js.createIndex("by_instance_command", ["instance_id", "command_id"], { unique: false });
        db.createObjectStore("meta", { keyPath: "key" });
        const as = db.createObjectStore("archivedLegacy", { keyPath: "key" });
        as.createIndex("by_store", "store", { unique: false });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["workItems"], "readwrite");
        tx.objectStore("workItems").put({
          key: "held-v4::a1",
          instance_id: "held-v4",
          activation_id: "a1",
          candidate_role: "patron",
          status: "open",
          created_at_ms: 500,
        });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

  // Phase 1: Hold a v4 connection open without closing on versionchange -> open() must fail closed with db-blocked
  const dbNameBlocked = `r12_v4_held_blocked_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await seedV4Db(dbNameBlocked);
  let versionChangeEvent = null;
  const holderDb = await new Promise((resolve, reject) => {
    const req = indexedDB.open(dbNameBlocked, 4);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  holderDb.onversionchange = (ev) => {
    versionChangeEvent = { oldVersion: ev.oldVersion, newVersion: ev.newVersion };
    // Intentionally keep holderDb open to verify db-blocked behavior
  };

  const blockedStore = new IndexedDbBpmsStore({ dbName: dbNameBlocked, channelName: `ch_${dbNameBlocked}` });
  try {
    await assert.rejects(
      () => blockedStore.open(),
      (err) => err?.code === "db-blocked",
      "Expected db-blocked when v4 connection stays open across versionchange",
    );
    assert.deepEqual(versionChangeEvent, { oldVersion: 4, newVersion: DB_SCHEMA_VERSION });
  } finally {
    holderDb.close();
    await blockedStore.close();
    await deleteDb(dbNameBlocked);
  }

  // Phase 2: Cooperative v4 holder that closes immediately in onversionchange -> upgrades cleanly to v5
  const dbNameCoop = `r12_v4_held_coop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await seedV4Db(dbNameCoop);
  let coopVersionChange = null;
  const coopHolder = await new Promise((resolve, reject) => {
    const req = indexedDB.open(dbNameCoop, 4);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  coopHolder.onversionchange = (ev) => {
    coopVersionChange = { oldVersion: ev.oldVersion, newVersion: ev.newVersion };
    coopHolder.close();
  };

  const store = new IndexedDbBpmsStore({ dbName: dbNameCoop, channelName: `ch_${dbNameCoop}` });
  try {
    const db = await store.open();
    assert.equal(db.version, DB_SCHEMA_VERSION);
    assert.deepEqual(coopVersionChange, { oldVersion: 4, newVersion: DB_SCHEMA_VERSION });

    const metaV5 = await store.getMeta(MIGRATION_V5_META_KEY);
    assert.equal(metaV5?.status, "completed");
    assert.equal(metaV5?.fromVersion, 4);
    const rows = await store.listWorkItems({ role: "patron" });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].key, "held-v4::a1");
  } finally {
    try {
      coopHolder.close();
    } catch {
      // Ignore already closed
    }
    await store.close();
    await deleteDb(dbNameCoop);
  }
});
