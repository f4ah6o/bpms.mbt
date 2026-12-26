import test from "node:test";
import assert from "node:assert/strict";
import {
  BpmsRuntime,
  LIBRARY_BATCH_RESERVATION_XML,
  MemoryBpmsStore,
  hashCommandPayload,
} from "../js/index.mjs";

/**
 * Instrument all five Map iteration entry points (`entries`, `values`, `keys`,
 * `forEach`, `[Symbol.iterator]`) so no alternative full-scan primitive can hide
 * linear scans over unrelated workItems or timers.
 */
function instrumentMapIterations(map) {
  const origEntries = map.entries;
  const origValues = map.values;
  const origKeys = map.keys;
  const origForEach = map.forEach;
  const origIterator = map[Symbol.iterator];

  let visits = 0;
  const calls = { entries: 0, values: 0, keys: 0, forEach: 0, iterator: 0 };

  function wrapIter(iter) {
    return {
      [Symbol.iterator]() {
        return this;
      },
      next() {
        const step = iter.next();
        if (!step.done) visits += 1;
        return step;
      },
      return(value) {
        return typeof iter.return === "function" ? iter.return(value) : { done: true, value };
      },
      throw(err) {
        if (typeof iter.throw === "function") return iter.throw(err);
        throw err;
      },
    };
  }

  map.entries = function instrumentedEntries() {
    calls.entries += 1;
    return wrapIter(origEntries.call(this));
  };
  map.values = function instrumentedValues() {
    calls.values += 1;
    return wrapIter(origValues.call(this));
  };
  map.keys = function instrumentedKeys() {
    calls.keys += 1;
    return wrapIter(origKeys.call(this));
  };
  map.forEach = function instrumentedForEach(cb, thisArg) {
    calls.forEach += 1;
    return origForEach.call(this, (val, key, m) => {
      visits += 1;
      return cb.call(thisArg, val, key, m);
    });
  };
  map[Symbol.iterator] = function instrumentedIterator() {
    calls.iterator += 1;
    return wrapIter(origIterator.call(this));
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

test("R9 indexed workItems/timers: MemoryBpmsStore.commitPlan visits 0 unrelated children at N=100, 1000, 10000", async () => {
  for (const n of [100, 1000, 10000]) {
    const db = new MemoryBpmsStore();
    for (let i = 0; i < n; i += 1) {
      db.workItems.set(`p${i}::act-1`, { key: `p${i}::act-1`, instance_id: `p${i}`, activation_id: "act-1", status: "open" });
      db.timers.set(`p${i}::tmr-1`, { key: `p${i}::tmr-1`, instance_id: `p${i}`, timer_id: "tmr-1", status: "pending", due_at_ms: 1000 });
    }

    const wiProbe = instrumentMapIterations(db.workItems);
    const tmProbe = instrumentMapIterations(db.timers);
    try {
      // 1. New instance commit (target count = 0): must visit 0 unrelated workItems/timers
      const resNew = await db.commitPlan({
        instanceId: "new",
        commandId: "c-new",
        expectedRevision: 0,
        payloadHash: "x",
        nextInstance: { instance_id: "new", revision: 1, work_items: [], timers: [] },
        response: { instance: { instance_id: "new", revision: 1 } },
      });
      assert.equal(resNew.ok, true);
      const newWi = wiProbe.read();
      const newTm = tmProbe.read();
      assert.equal(
        newWi.visits + newTm.visits,
        0,
        `N=${n} new instance commitPlan must visit 0 unrelated children (got workItems=${newWi.visits}, timers=${newTm.visits})`,
      );

      // 2. Existing instance update (target count = 1 -> 2): must perform 0 full-map scans
      db.instances.set("p0", {
        instance_id: "p0",
        definition_version_id: "def@v1",
        status: "running",
        revision: 1,
        work_items: [{ activation_id: "act-1", instance_id: "p0", status: "open" }],
        timers: [{ timer_id: "tmr-1", instance_id: "p0", status: "pending", due_at_ms: 1000 }],
      });
      wiProbe.reset();
      tmProbe.reset();
      const resUpd = await db.commitPlan({
        instanceId: "p0",
        commandId: "c-upd",
        expectedRevision: 1,
        payloadHash: "y",
        nextInstance: {
          instance_id: "p0",
          definition_version_id: "def@v1",
          status: "running",
          revision: 2,
          work_items: [
            { activation_id: "act-2", instance_id: "p0", status: "open" },
            { activation_id: "act-3", instance_id: "p0", status: "open" },
          ],
          timers: [{ timer_id: "tmr-2", instance_id: "p0", status: "pending", due_at_ms: 2000 }],
        },
        response: { instance: { instance_id: "p0", revision: 2 } },
      });
      assert.equal(resUpd.ok, true);
      const updWi = wiProbe.read();
      const updTm = tmProbe.read();
      assert.equal(
        updWi.visits + updTm.visits,
        0,
        `N=${n} update commitPlan must not scan workItems/timers maps (got workItems=${updWi.visits}, timers=${updTm.visits})`,
      );
      assert.equal(db.workItems.has("p0::act-1"), false);
      assert.equal(db.workItems.has("p0::act-2"), true);
      assert.equal(db.workItems.has("p0::act-3"), true);
      assert.equal(db.timers.has("p0::tmr-1"), false);
      assert.equal(db.timers.has("p0::tmr-2"), true);
    } finally {
      wiProbe.restore();
      tmProbe.restore();
    }
  }
});

test("R9 indexed workItems/timers: MemoryBpmsStore.importBackup avoids per-instance full rescan under keep-existing and overwrite", async () => {
  const existingN = 1000;
  const importedK = 20;

  const target = new MemoryBpmsStore();
  const payloadHash = await hashCommandPayload({ seed: true });
  for (let i = 0; i < existingN; i += 1) {
    const instId = `existing-${i}`;
    target.instances.set(instId, {
      instance_id: instId,
      definition_version_id: "def@v1-00000000",
      status: "running",
      revision: 1,
      work_items: [{ activation_id: "a1", instance_id: instId, status: "open", candidate_role: "staff" }],
      timers: [{ timer_id: "t1", instance_id: instId, status: "pending", due_at_ms: 5000 }],
    });
    target.workItems.set(`${instId}::a1`, {
      key: `${instId}::a1`,
      activation_id: "a1",
      instance_id: instId,
      status: "open",
      candidate_role: "staff",
    });
    target.timers.set(`${instId}::t1`, {
      key: `${instId}::t1`,
      timer_id: "t1",
      instance_id: instId,
      status: "pending",
      due_at_ms: 5000,
    });
  }

  const src = new MemoryBpmsStore();
  for (let k = 0; k < importedK; k += 1) {
    const instId = `imported-${k}`;
    const nextInstance = {
      instance_id: instId,
      definition_version_id: "def@v1-00000000",
      status: "running",
      revision: 1,
      work_items: [{ activation_id: "a1", instance_id: instId, status: "open", candidate_role: "staff" }],
      timers: [{ timer_id: "t1", instance_id: instId, status: "pending", due_at_ms: 6000 }],
    };
    const r = await src.commitPlan({
      instanceId: instId,
      commandId: `cmd-imp-${k}`,
      expectedRevision: 0,
      payloadHash,
      nextInstance,
      journalEntry: { key: `${instId}::00000001`, instance_id: instId, revision: 1, command_id: `cmd-imp-${k}` },
      response: { instance: { instance_id: instId, definition_version_id: "def@v1-00000000", revision: 1, status: "running" } },
    });
    assert.equal(r.ok, true);
  }
  const bundle = await src.exportBackup();

  const wiProbe = instrumentMapIterations(target.workItems);
  const tmProbe = instrumentMapIterations(target.timers);
  try {
    const res = await target.importBackup(bundle, { conflictPolicy: "keep-existing" });
    assert.equal(res.instances, importedK);
    const totalVisits = wiProbe.read().visits + tmProbe.read().visits;
    // _readActiveSnapshotSync reads workItems + timers once for inspect and once for TOCTOU check (~4 * existingN = 4000).
    // Before R9, per-instance rescan inside activeUpserts.instances adds K * 2 * existingN = 40,000+ visits!
    assert.ok(
      totalVisits < 10 * (existingN + importedK),
      `importBackup must not perform O(K * (W + T)) per-instance rescan (got ${totalVisits} visits for existing=${existingN}, imported=${importedK})`,
    );
    assert.equal(target.workItems.size, existingN + importedK);
    assert.equal(target.timers.size, existingN + importedK);

    // Also verify overwrite policy replacing overlapping instances avoids O(K * (W + T)) rescan
    const ovSrc = new MemoryBpmsStore();
    for (let k = 0; k < importedK; k += 1) {
      const instId = `existing-${k}`;
      const r = await ovSrc.commitPlan({
        instanceId: instId,
        commandId: `cmd-ov-${k}`,
        expectedRevision: 0,
        payloadHash,
        nextInstance: {
          instance_id: instId,
          definition_version_id: "def@v1-00000000",
          status: "running",
          revision: 2,
          work_items: [{ activation_id: "a2", instance_id: instId, status: "open", candidate_role: "staff" }],
          timers: [{ timer_id: "t2", instance_id: instId, status: "pending", due_at_ms: 9000 }],
        },
        journalEntry: { key: `${instId}::00000002`, instance_id: instId, revision: 2, command_id: `cmd-ov-${k}` },
        response: { instance: { instance_id: instId, definition_version_id: "def@v1-00000000", revision: 2, status: "running" } },
      });
      assert.equal(r.ok, true);
    }
    const ovBundle = await ovSrc.exportBackup();
    wiProbe.reset();
    tmProbe.reset();
    const ovRes = await target.importBackup(ovBundle, { conflictPolicy: "overwrite" });
    assert.equal(ovRes.instances, importedK);
    const ovVisits = wiProbe.read().visits + tmProbe.read().visits;
    assert.ok(
      ovVisits < 10 * (existingN + importedK),
      `overwrite importBackup must not perform O(K * (W + T)) rescan (got ${ovVisits} visits)`,
    );
    assert.equal(target.workItems.has("existing-0::a1"), false);
    assert.equal(target.workItems.has("existing-0::a2"), true);
  } finally {
    wiProbe.restore();
    tmProbe.restore();
  }
});

test("R9 indexed workItems/timers: real Midori City Library BPMN + BpmsRuntime lifecycle avoids full scans", async () => {
  let nowMs = 1_700_000_000_000;
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => nowMs });
  const deployed = await runtime.deployDefinition({
    xml: LIBRARY_BATCH_RESERVATION_XML,
    label: "library-r9-test",
  });
  assert.equal(deployed.ok, true);

  // Seed 200 real instances with active workItems (and timers after parallel join on subset)
  const bgCount = 200;
  for (let i = 0; i < bgCount; i += 1) {
    const s = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: `lib-bg-${i}`,
      commandId: `cmd-start-${i}`,
      actor: "patron",
      actorRole: "patron",
      variables: { bookCount: 2, memberTier: "regular" },
    });
    assert.equal(s.ok, true);
  }

  // Start and advance one target instance through full workItem + parallel join + timer lifecycle
  const started = await runtime.startInstance({
    definitionVersionId: deployed.definition.definitionVersionId,
    instanceId: "lib-target",
    commandId: "cmd-target-start",
    actor: "patron",
    actorRole: "patron",
    variables: { bookCount: 2, memberTier: "regular" },
  });
  assert.equal(started.ok, true);

  const wiProbe = instrumentMapIterations(store.workItems);
  const tmProbe = instrumentMapIterations(store.timers);
  try {
    const open0 = started.instance.work_items.filter((w) => w.status === "open");
    assert.ok(open0.length >= 1);
    const firstAct = open0[0].activation_id;

    wiProbe.reset();
    tmProbe.reset();
    const claimed = await runtime.claimWorkItem({
      instanceId: "lib-target",
      activationId: firstAct,
      actor: "librarian-1",
      actorRole: open0[0].candidate_role,
      commandId: "cmd-target-claim-0",
      expectedRevision: started.instance.revision,
    });
    assert.equal(claimed.ok, true);

    const completed = await runtime.completeWorkItem({
      instanceId: "lib-target",
      activationId: firstAct,
      actor: "librarian-1",
      actorRole: open0[0].candidate_role,
      commandId: "cmd-target-complete-0",
      expectedRevision: claimed.instance.revision,
      variables: { reviewDecision: "accept" },
    });
    assert.equal(completed.ok, true);

    const totalVisits = wiProbe.read().visits + tmProbe.read().visits;
    assert.equal(
      totalVisits,
      0,
      `Real BPMN claim+complete lifecycle must not full-scan workItems/timers (got ${totalVisits} visits with ${bgCount} background instances)`,
    );
  } finally {
    wiProbe.restore();
    tmProbe.restore();
  }
});
