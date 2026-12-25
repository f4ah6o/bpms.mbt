import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
  PAYLOAD_HASH_VERSION,
  hashCommandPayload,
  hashPayload,
  isLegacyPayloadHash,
  matchesReceiptPayloadHash,
} from "../js/index.mjs";

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

test("hashCommandPayload produces versioned canonical SHA-256 and supports legacy FNV-1a verification", async () => {
  const h1 = await hashCommandPayload({ b: 2, a: "みどり図書館😀", nested: { z: true, y: null } });
  const h2 = await hashCommandPayload({ nested: { y: null, z: true }, a: "みどり図書館😀", b: 2 });
  assert.equal(h1, h2);
  assert.match(h1, new RegExp(`^${PAYLOAD_HASH_VERSION}:[0-9a-f]{64}$`));
  assert.equal(isLegacyPayloadHash(h1), false);

  const legacy = hashPayload({ a: 1, b: 2 });
  assert.equal(isLegacyPayloadHash(legacy), true);
  assert.equal(matchesReceiptPayloadHash(legacy, h1, legacy), true);
  assert.equal(matchesReceiptPayloadHash(legacy, h1, hashPayload({ a: 1, b: 3 })), false);
  assert.equal(matchesReceiptPayloadHash(h1, h2, legacy), true);
  assert.equal(matchesReceiptPayloadHash(h1, await hashCommandPayload({ different: true }), legacy), false);
});

for (const [label, makeStore] of [
  ["memory", async () => new MemoryBpmsStore()],
  [
    "indexeddb",
    async (t) => {
      const dbName = `bpms_test_conc_${Date.now()}_${Math.random().toString(16).slice(2)}`;
      t.after(() => deleteDb(dbName));
      return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    },
  ],
]) {
  test(`${label}: idempotency replay, conflict rejection, and legacy receipt compatibility`, async (t) => {
    const store = await makeStore(t);
    let now = 1_700_000_000_000;
    const runtime = new BpmsRuntime({ store, clock: () => now });
    const deployed = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
    assert.equal(deployed.ok, true);

    const start1 = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-idem-1",
      commandId: "cmd-start-1",
      actor: "patron-1",
      variables: { bookId: "B-100" },
    });
    assert.equal(start1.ok, true);
    assert.equal(start1.replayed, false);

    // Receipt stored with sha256-v1 version
    const receipt = await store.getReceipt("case-idem-1", "cmd-start-1");
    assert.ok(receipt);
    assert.match(receipt.payloadHash, /^sha256-v1:[0-9a-f]{64}$/);
    assert.equal(receipt.hashVersion, PAYLOAD_HASH_VERSION);

    // Identical command replays cleanly
    const startReplay = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-idem-1",
      commandId: "cmd-start-1",
      actor: "patron-1",
      variables: { bookId: "B-100" },
    });
    assert.equal(startReplay.ok, true);
    assert.equal(startReplay.replayed, true);
    assert.equal(startReplay.instance.revision, start1.instance.revision);

    // Same commandId with different payload is rejected
    const startConflict = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-idem-1",
      commandId: "cmd-start-1",
      actor: "patron-1",
      variables: { bookId: "B-999" },
    });
    assert.equal(startConflict.ok, false);
    assert.equal(startConflict.error_code, "command-id-conflict");

    // Legacy 32-bit FNV-1a receipt still replays identical payload and rejects conflict
    const item = start1.instance.work_items.find((w) => w.status === "open");
    assert.ok(item);
    const legacyCmd = {
      op: "claim",
      instanceId: "case-idem-1",
      activationId: item.activation_id,
      actor: "staff-legacy",
      actorRole: item.candidate_role,
    };
    const legacyHash = hashPayload(legacyCmd);
    const fakeResponse = { instance: start1.instance };
    const commitLegacy = await store.commitPlan({
      instanceId: "case-idem-1",
      commandId: "cmd-legacy-claim",
      payloadHash: legacyHash,
      expectedRevision: start1.instance.revision,
      nextInstance: start1.instance,
      journalEntry: null,
      response: fakeResponse,
    });
    assert.equal(commitLegacy.ok, true);

    const replayLegacy = await runtime.claimWorkItem({
      instanceId: "case-idem-1",
      activationId: item.activation_id,
      actor: "staff-legacy",
      actorRole: item.candidate_role,
      commandId: "cmd-legacy-claim",
    });
    assert.equal(replayLegacy.ok, true);
    assert.equal(replayLegacy.replayed, true);

    const conflictLegacy = await runtime.claimWorkItem({
      instanceId: "case-idem-1",
      activationId: item.activation_id,
      actor: "staff-other",
      actorRole: item.candidate_role,
      commandId: "cmd-legacy-claim",
    });
    assert.equal(conflictLegacy.ok, false);
    assert.equal(conflictLegacy.error_code, "command-id-conflict");
  });

  test(`${label}: concurrent claim, concurrent complete, stale expectedRevision, parallel completion, and duplicate timer firing`, async (t) => {
    const store = await makeStore(t);
    let now = 1_700_000_000_000;
    const runtimeA = new BpmsRuntime({ store, clock: () => now });
    const runtimeB = new BpmsRuntime({ store, clock: () => now });

    const deployed = await runtimeA.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    assert.equal(deployed.ok, true);

    const started = await runtimeA.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-conc-1",
      commandId: "cmd-conc-start",
      actor: "patron-1",
    });
    assert.equal(started.ok, true);
    const firstItem = started.instance.work_items.find((w) => w.status === "open");
    assert.ok(firstItem);

    // 1. Two tabs observing the same revision claim the same task concurrently -> exactly one succeeds
    const [claimA, claimB] = await Promise.all([
      runtimeA.claimWorkItem({
        instanceId: "case-conc-1",
        activationId: firstItem.activation_id,
        actor: "tab-a",
        actorRole: firstItem.candidate_role,
        commandId: "cmd-claim-a",
        expectedRevision: started.instance.revision,
      }),
      runtimeB.claimWorkItem({
        instanceId: "case-conc-1",
        activationId: firstItem.activation_id,
        actor: "tab-b",
        actorRole: firstItem.candidate_role,
        commandId: "cmd-claim-b",
        expectedRevision: started.instance.revision,
      }),
    ]);
    assert.equal([claimA.ok, claimB.ok].filter(Boolean).length, 1);

    // 2. Stale expectedRevision is rejected cleanly
    const stale = await runtimeA.completeWorkItem({
      instanceId: "case-conc-1",
      activationId: firstItem.activation_id,
      actor: "tab-a",
      actorRole: firstItem.candidate_role,
      input: { patronCardNo: "M-2026-0142", bookTitle: "銀河鉄道の夜", pickupBranch: "中央館" },
      commandId: "cmd-stale",
      expectedRevision: 0,
    });
    assert.equal(stale.ok, false);
    assert.equal(stale.error_code, "revision-conflict");

    // 3. Two tabs complete the same task concurrently -> exactly one succeeds, no duplicate journal
    const winner = claimA.ok ? "tab-a" : "tab-b";
    const [compA, compB] = await Promise.all([
      runtimeA.completeWorkItem({
        instanceId: "case-conc-1",
        activationId: firstItem.activation_id,
        actor: winner,
        actorRole: firstItem.candidate_role,
        input: { patronCardNo: "M-2026-0142", bookTitle: "銀河鉄道の夜", pickupBranch: "中央館" },
        commandId: "cmd-comp-a",
      }),
      runtimeB.completeWorkItem({
        instanceId: "case-conc-1",
        activationId: firstItem.activation_id,
        actor: winner,
        actorRole: firstItem.candidate_role,
        input: { patronCardNo: "M-2026-0142", bookTitle: "銀河鉄道の夜", pickupBranch: "中央館" },
        commandId: "cmd-comp-b",
      }),
    ]);
    assert.equal([compA.ok, compB.ok].filter(Boolean).length, 1);

    // Approve to reach parallel fork
    const reviewItem = (await store.getInstance("case-conc-1")).work_items.find((w) => w.status === "open");
    assert.ok(reviewItem);
    const approved = await runtimeA.completeWorkItem({
      instanceId: "case-conc-1",
      activationId: reviewItem.activation_id,
      actor: "staff-1",
      actorRole: reviewItem.candidate_role,
      input: { reviewDecision: "accept", revisionReason: "確認済み" },
      commandId: "cmd-approve",
    });
    assert.equal(approved.ok, true);

    // 4. Concurrent completion of parallel branches -> both succeed without lost update
    const openParallel = approved.instance.work_items.filter((w) => w.status === "open");
    assert.equal(openParallel.length, 2);
    const upperItem = openParallel.find((w) => w.node_id === "reserveUpperVolume");
    const lowerItem = openParallel.find((w) => w.node_id === "reserveLowerVolume");
    assert.ok(upperItem && lowerItem);
    const [parA, parB] = await Promise.all([
      runtimeA.completeWorkItem({
        instanceId: "case-conc-1",
        activationId: upperItem.activation_id,
        actor: "staff-a",
        actorRole: upperItem.candidate_role,
        input: { upperVolumeReady: true, upperShelfCode: "010-M-1", upperNote: "確保" },
        commandId: "cmd-par-a",
      }),
      runtimeB.completeWorkItem({
        instanceId: "case-conc-1",
        activationId: lowerItem.activation_id,
        actor: "staff-b",
        actorRole: lowerItem.candidate_role,
        input: { lowerVolumeReady: true, lowerShelfCode: "010-M-2", lowerNote: "確保" },
        commandId: "cmd-par-b",
      }),
    ]);
    assert.equal(parA.ok, true);
    assert.equal(parB.ok, true);

    // 5. Duplicate timer firing from multiple tabs -> fires exactly once
    const afterJoin = await store.getInstance("case-conc-1");
    const pendingTimer = afterJoin.timers.find((tm) => tm.status === "pending");
    assert.ok(pendingTimer);
    now = pendingTimer.due_at_ms + 1000;

    const [tickA, tickB] = await Promise.all([
      runtimeA.tickDueTimers(),
      runtimeB.tickDueTimers(),
    ]);
    assert.equal(tickA.fired.length + tickB.fired.length, 1);

    // Subsequent tick does not refire
    const tickC = await runtimeA.tickDueTimers();
    assert.equal(tickC.fired.length, 0);

    // Journal revisions are strictly monotonic with zero duplicates
    const journal = await store.getJournal("case-conc-1");
    const revisions = journal.map((j) => j.revision);
    assert.equal(new Set(revisions).size, revisions.length);
  });

  test(`${label}: input snapshot isolation, independent SHA-256 verification, unsupported value rejection, response isolation, and concurrent duplicate submission`, async (t) => {
    const store = await makeStore(t);
    const runtime = new BpmsRuntime({ store, clock: () => 1_700_000_000_000 });
    const deployed = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
    assert.equal(deployed.ok, true);

    // 1. Synchronous & queueMicrotask mutation immediately after startInstance
    const startVars = { amount: 1, nested: { tag: "initial" } };
    const startPromise = runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-mut-sync",
      commandId: "cmd-mut-sync",
      actor: "patron-1",
      variables: startVars,
    });
    startVars.amount = 999;
    startVars.nested.tag = "mutated-sync";
    queueMicrotask(() => {
      startVars.amount = 888;
      startVars.nested.tag = "mutated-microtask";
    });
    const startRes = await startPromise;
    assert.equal(startRes.ok, true);

    // Mutating returned response must not affect stored state
    startRes.instance.variables.amount = -1;
    const persistedStart = await store.getInstance("case-mut-sync");
    assert.equal(persistedStart.variables.amount, 1);
    assert.equal(persistedStart.variables.nested.tag, "initial");

    // Independent SHA-256 recomputation over canonical payload matches stored receipt
    const expectedStartHash = await hashCommandPayload({
      op: "start",
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-mut-sync",
      actor: "patron-1",
      variables: { amount: 1, nested: { tag: "initial" } },
    });
    const startReceipt = await store.getReceipt("case-mut-sync", "cmd-mut-sync");
    assert.equal(startReceipt.payloadHash, expectedStartHash);

    // Replay with original payload succeeds; mutated payload fails with command-id-conflict
    const replayStart = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-mut-sync",
      commandId: "cmd-mut-sync",
      actor: "patron-1",
      variables: { amount: 1, nested: { tag: "initial" } },
    });
    assert.equal(replayStart.ok, true);
    assert.equal(replayStart.replayed, true);
    const conflictStart = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-mut-sync",
      commandId: "cmd-mut-sync",
      actor: "patron-1",
      variables: { amount: 999, nested: { tag: "mutated-sync" } },
    });
    assert.equal(conflictStart.ok, false);
    assert.equal(conflictStart.error_code, "command-id-conflict");

    // 2. Unsupported values rejected BEFORE any side effect
    const circular = {};
    circular.self = circular;
    for (const bad of [
      { amount: Number.NaN },
      { amount: Number.POSITIVE_INFINITY },
      { big: 10n },
      { fn: () => 1 },
      { sym: Symbol("x") },
      { when: new Date() },
      { map: new Map() },
      circular,
      [1, 2],
      null,
    ]) {
      const rejected = await runtime.startInstance({
        definitionVersionId: deployed.definition.definitionVersionId,
        instanceId: "case-bad-input",
        commandId: "cmd-bad-input",
        actor: "patron-1",
        variables: bad,
      });
      assert.equal(rejected.ok, false);
      assert.equal(rejected.error_code, "invalid-input");
    }
    assert.equal(await store.getInstance("case-bad-input"), null);
    assert.equal(await store.getReceipt("case-bad-input", "cmd-bad-input"), null);

    // 3. Deterministic barrier mutation between hashCommandPayload and persistence + retry on revision-conflict
    const item = persistedStart.work_items.find((w) => w.status === "open");
    assert.ok(item);
    const completeInput = { amount: 1, bookTitle: "Original", conditionOk: true };
    const origGetReceipt = store.getReceipt.bind(store);
    const origCommitPlan = store.commitPlan.bind(store);
    let injectedConflict = false;
    store.getReceipt = async (...args) => {
      completeInput.amount = 777;
      completeInput.bookTitle = "MutatedBetweenHashAndPersist";
      return origGetReceipt(...args);
    };
    store.commitPlan = async (planArgs) => {
      if (!injectedConflict) {
        injectedConflict = true;
        return { ok: false, error_code: "revision-conflict", error_message: "Injected transient conflict" };
      }
      return origCommitPlan(planArgs);
    };
    const compRes = await runtime.completeWorkItem({
      instanceId: "case-mut-sync",
      activationId: item.activation_id,
      actor: "counter-1",
      actorRole: "library.counter",
      input: completeInput,
      commandId: "cmd-mut-comp",
    });
    store.getReceipt = origGetReceipt;
    store.commitPlan = origCommitPlan;
    assert.equal(compRes.ok, true);
    assert.equal(injectedConflict, true);
    compRes.instance.variables.bookTitle = "MutatedResponse";
    const persistedComp = await store.getInstance("case-mut-sync");
    assert.equal(persistedComp.variables.amount, 1);
    assert.equal(persistedComp.variables.bookTitle, "Original");
    assert.equal(persistedComp.variables[`branch_${item.node_id}`].amount, 1);

    // 4. Concurrent duplicate submission with post-call mutation
    const v1 = { tag: "same", count: 42 };
    const v2 = { tag: "same", count: 42 };
    const pA = runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-conc-dup",
      commandId: "cmd-conc-dup",
      actor: "patron-1",
      variables: v1,
    });
    const pB = runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-conc-dup",
      commandId: "cmd-conc-dup",
      actor: "patron-1",
      variables: v2,
    });
    v1.count = 9999;
    v2.count = 8888;
    const [rA, rB] = await Promise.all([pA, pB]);
    assert.equal(rA.ok, true);
    assert.equal(rB.ok, true);
    assert.equal([rA.replayed, rB.replayed].filter(Boolean).length, 1);
    const savedConc = await store.getInstance("case-conc-dup");
    assert.equal(savedConc.variables.count, 42);
  });

  test(`${label}: fault injection before commit (atomic rollback) and after commit/before response (idempotent replay)`, async (t) => {
    const store = await makeStore(t);
    let now = 1_800_000_000_000;
    const runtime = new BpmsRuntime({ store, clock: () => now });
    const deployed = await runtime.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    assert.equal(deployed.ok, true);

    // 1. Fault BEFORE commit on startInstance: abort tx / throw before commit completes
    let beforeAbortFired = false;
    store.onBeforeCommit = (txOrCtx) => {
      if (!beforeAbortFired) {
        beforeAbortFired = true;
        if (txOrCtx && typeof txOrCtx.abort === "function") {
          txOrCtx.abort();
        } else {
          throw new Error("Simulated pre-commit storage failure");
        }
      }
    };
    await assert.rejects(
      () =>
        runtime.startInstance({
          definitionVersionId: deployed.definition.definitionVersionId,
          instanceId: "case-fault-1",
          commandId: "cmd-fault-start",
          actor: "patron-1",
          variables: { requestRef: "REQ-01" },
        }),
    );
    store.onBeforeCommit = null;
    assert.equal(beforeAbortFired, true);
    // Complete atomic rollback: zero leaked instance, work items, timers, journal, or receipt
    assert.equal(await store.getInstance("case-fault-1"), null);
    assert.equal(await store.getReceipt("case-fault-1", "cmd-fault-start"), null);
    assert.deepEqual(await store.getJournal("case-fault-1"), []);
    assert.deepEqual(await store.listWorkItems(), []);
    assert.deepEqual(await store.listPendingTimers(), []);

    // Resending the exact same commandId succeeds cleanly as a fresh commit
    const startOk = await runtime.startInstance({
      definitionVersionId: deployed.definition.definitionVersionId,
      instanceId: "case-fault-1",
      commandId: "cmd-fault-start",
      actor: "patron-1",
      variables: { requestRef: "REQ-01" },
    });
    assert.equal(startOk.ok, true);
    assert.equal(startOk.replayed, false);
    assert.equal(startOk.instance.revision, 1);

    // Advance to parallel branches (submit -> accept review -> upper done -> lower ready to trigger join + timer)
    const submitItem = startOk.instance.work_items.find((w) => w.status === "open");
    const afterSubmit = await runtime.completeWorkItem({
      instanceId: "case-fault-1",
      activationId: submitItem.activation_id,
      actor: "patron-1",
      actorRole: "patron",
      input: { patronCardNo: "M-1", bookTitle: "Fault Test", pickupBranch: "中央館" },
      commandId: "cmd-fault-submit",
    });
    assert.equal(afterSubmit.ok, true);
    const reviewItem = afterSubmit.instance.work_items.find((w) => w.status === "open");
    const afterReview = await runtime.completeWorkItem({
      instanceId: "case-fault-1",
      activationId: reviewItem.activation_id,
      actor: "counter-1",
      actorRole: "library.counter",
      input: { reviewDecision: "accept", revisionReason: "" },
      commandId: "cmd-fault-review",
    });
    assert.equal(afterReview.ok, true);
    const upperItem = afterReview.instance.work_items.find(
      (w) => w.status === "open" && w.node_id === "reserveUpperVolume",
    );
    const lowerItem = afterReview.instance.work_items.find(
      (w) => w.status === "open" && w.node_id === "reserveLowerVolume",
    );
    const afterUpper = await runtime.completeWorkItem({
      instanceId: "case-fault-1",
      activationId: upperItem.activation_id,
      actor: "upper-1",
      actorRole: "library.upper",
      input: { upperVolumeReady: true, upperShelfCode: "U1", upperNote: "" },
      commandId: "cmd-fault-upper",
    });
    assert.equal(afterUpper.ok, true);
    const revBeforeJoin = afterUpper.instance.revision;

    // 2. Fault BEFORE commit on parallel join completion (would create timer)
    let joinAbortFired = false;
    store.onBeforeCommit = (txOrCtx) => {
      if (!joinAbortFired) {
        joinAbortFired = true;
        if (txOrCtx && typeof txOrCtx.abort === "function") {
          txOrCtx.abort();
        } else {
          throw new Error("Simulated pre-commit failure on parallel join");
        }
      }
    };
    await assert.rejects(
      () =>
        runtime.completeWorkItem({
          instanceId: "case-fault-1",
          activationId: lowerItem.activation_id,
          actor: "lower-1",
          actorRole: "library.lower",
          input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" },
          commandId: "cmd-fault-lower",
        }),
    );
    store.onBeforeCommit = null;
    assert.equal(joinAbortFired, true);
    // No orphan timer, revision unchanged, lowerItem still open
    const afterAbortInst = await store.getInstance("case-fault-1");
    assert.equal(afterAbortInst.revision, revBeforeJoin);
    assert.equal((await store.listPendingTimers()).length, 0);
    assert.equal(await store.getReceipt("case-fault-1", "cmd-fault-lower"), null);

    // 3. Fault AFTER commit completes / BEFORE response reaches caller
    const origCommitPlan = store.commitPlan.bind(store);
    let postCommitCrashFired = false;
    store.commitPlan = async (args) => {
      const committed = await origCommitPlan(args);
      if (!postCommitCrashFired) {
        postCommitCrashFired = true;
        throw new Error("Simulated crash after commit before response");
      }
      return committed;
    };
    await assert.rejects(
      () =>
        runtime.completeWorkItem({
          instanceId: "case-fault-1",
          activationId: lowerItem.activation_id,
          actor: "lower-1",
          actorRole: "library.lower",
          input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" },
          commandId: "cmd-fault-lower",
        }),
      /Simulated crash after commit before response/,
    );
    store.commitPlan = origCommitPlan;
    assert.equal(postCommitCrashFired, true);

    // Commit actually persisted in storage with 1 timer and revision = revBeforeJoin + 1
    const afterCrashInst = await store.getInstance("case-fault-1");
    assert.equal(afterCrashInst.revision, revBeforeJoin + 1);
    assert.equal((await store.listPendingTimers()).length, 1);

    // Caller resends the exact same commandId -> replays cleanly with zero double transition / zero orphan timer
    const replayedLower = await runtime.completeWorkItem({
      instanceId: "case-fault-1",
      activationId: lowerItem.activation_id,
      actor: "lower-1",
      actorRole: "library.lower",
      input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" },
      commandId: "cmd-fault-lower",
    });
    assert.equal(replayedLower.ok, true);
    assert.equal(replayedLower.replayed, true);
    assert.equal(replayedLower.instance.revision, revBeforeJoin + 1);
    assert.equal((await store.listPendingTimers()).length, 1);

    // 4. Fault AFTER commit on timer fire -> next tick does NOT double-fire
    const timer = (await store.listPendingTimers())[0];
    now = timer.due_at_ms + 500;
    let timerCrashFired = false;
    store.commitPlan = async (args) => {
      const committed = await origCommitPlan(args);
      if (!timerCrashFired) {
        timerCrashFired = true;
        throw new Error("Simulated crash after timer commit");
      }
      return committed;
    };
    await assert.rejects(() => runtime.tickDueTimers(), /Simulated crash after timer commit/);
    store.commitPlan = origCommitPlan;
    assert.equal(timerCrashFired, true);

    // Subsequent tick sees timer already fired -> 0 fires, 0 pending timers, strictly contiguous journal revisions
    const retryTick = await runtime.tickDueTimers();
    assert.equal(retryTick.fired.length, 0);
    assert.equal((await store.listPendingTimers()).length, 0);
    const journal = await store.getJournal("case-fault-1");
    const revisions = journal.map((j) => j.revision);
    assert.deepEqual(
      revisions,
      Array.from({ length: revisions.length }, (_, idx) => idx + 1),
      `Expected contiguous journal revisions 1..${revisions.length}, got ${JSON.stringify(revisions)}`,
    );
  });
}
