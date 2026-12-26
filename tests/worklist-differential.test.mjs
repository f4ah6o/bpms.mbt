import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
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

test("R11 legacy IndexedDB without by_role_status falls back safely to workItems.getAll()", async () => {
  const dbName = `r11_legacy_no_idx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  // Manually create a v4 DB whose workItems store lacks by_role_status
  await new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 4);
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
    const res = await store.listWorkItems({ role: "patron", status: "open" });
    assert.equal(res.length, 1);
    assert.equal(res[0].key, "leg::a1");
  } finally {
    await store.close();
    await deleteDb(dbName);
  }
});
