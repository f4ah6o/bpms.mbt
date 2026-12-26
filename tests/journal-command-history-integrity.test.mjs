import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_STORES,
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  MemoryBpmsStore,
  hashCommandPayload,
  hashPayload,
  makeReceiptKey,
  validateReceiptResponseConsistency,
} from "../js/index.mjs";
import { canonicalJson } from "../js/store-contract.mjs";

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

async function readAllEightStores(store) {
  if (store instanceof MemoryBpmsStore) {
    const out = {};
    for (const name of ALL_STORES) {
      out[name] = Array.from(store[name].entries())
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, structuredClone(v)]);
    }
    return canonicalJson(out);
  }
  const db = await store.open();
  const tx = db.transaction(ALL_STORES, "readonly");
  const out = {};
  await Promise.all(
    ALL_STORES.map(
      (name) =>
        new Promise((resolve, reject) => {
          const req = tx.objectStore(name).getAll();
          req.onsuccess = () => {
            const rows = (req.result ?? []).slice().sort((a, b) => {
              const ka = a.key ?? a.definitionVersionId ?? a.instance_id ?? "";
              const kb = b.key ?? b.definitionVersionId ?? b.instance_id ?? "";
              return ka < kb ? -1 : ka > kb ? 1 : 0;
            });
            out[name] = rows;
            resolve();
          };
          req.onerror = () => reject(req.error);
        }),
    ),
  );
  return canonicalJson(out);
}

async function createRealLibraryBackup(storeFactory) {
  let now = 1_760_000_000_000;
  const store = storeFactory();
  const runtime = new BpmsRuntime({ store, clock: () => now });
  const dep = await runtime.deployDefinition({
    xml: LIBRARY_BATCH_RESERVATION_XML,
    label: "上下巻の一括予約",
  });
  assert.equal(dep.ok, true);
  const defId = dep.definition.definitionVersionId;

  const secretVar = "SECRET_PATRON_PII_DO_NOT_LEAK_998877";
  const start = await runtime.startInstance({
    definitionVersionId: defId,
    instanceId: "lib-case-1",
    commandId: "cmd-start-1",
    actor: "patron-a",
    variables: { secretNote: secretVar },
  });
  assert.equal(start.ok, true);
  assert.equal(start.instance.revision, 1);

  const act1 = start.instance.work_items.find((w) => w.status === "open").activation_id;
  const claim = await runtime.claimWorkItem({
    instanceId: "lib-case-1",
    activationId: act1,
    actor: "patron-a",
    actorRole: "patron",
    commandId: "cmd-claim-1",
  });
  assert.equal(claim.ok, true);
  assert.equal(claim.instance.revision, 2);

  const comp = await runtime.completeWorkItem({
    instanceId: "lib-case-1",
    activationId: act1,
    actor: "patron-a",
    actorRole: "patron",
    commandId: "cmd-complete-1",
    input: {
      patronCardNo: "M-2026-8888",
      bookTitle: "非公開蔵書タイトル",
      pickupBranch: "中央館",
      requestNote: secretVar,
    },
  });
  assert.equal(comp.ok, true);
  assert.equal(comp.instance.revision, 3);

  const backup = await store.exportBackup();
  return { store, runtime, backup, defId, secretVar, act1 };
}

test("P1 minimal reproduction (low-level MemoryBpmsStore): duplicate command_id across journal revisions must NOT silence mismatch", async () => {
  const store = new MemoryBpmsStore();
  const makeInst = (rev) => ({
    instance_id: "i",
    definition_version_id: "def@v1-00000000",
    status: "running",
    revision: rev,
    work_items: [],
    timers: [],
  });

  // Commit 3 revisions with command IDs: other (rev 1), c1 (rev 2), c3 (rev 3)
  await store.commitPlan({
    instanceId: "i",
    commandId: "other",
    payloadHash: await hashCommandPayload({ step: 1 }),
    expectedRevision: 0,
    nextInstance: makeInst(1),
    journalEntry: { instance_id: "i", revision: 1, command_id: "other" },
    response: { instance: makeInst(1), transitions: [] },
  });
  await store.commitPlan({
    instanceId: "i",
    commandId: "c1",
    payloadHash: await hashCommandPayload({ step: 2 }),
    expectedRevision: 1,
    nextInstance: makeInst(2),
    journalEntry: { instance_id: "i", revision: 2, command_id: "c1" },
    response: { instance: makeInst(2), transitions: [] },
  });
  await store.commitPlan({
    instanceId: "i",
    commandId: "c3",
    payloadHash: await hashCommandPayload({ step: 3 }),
    expectedRevision: 2,
    nextInstance: makeInst(3),
    journalEntry: { instance_id: "i", revision: 3, command_id: "c3" },
    response: { instance: makeInst(3), transitions: [] },
  });

  const baseBackup = await store.exportBackup();
  // Tamper receipt c1 to claim revision 1 (which belongs to `other`, not `c1`)
  const singleMismatchBundle = structuredClone(baseBackup);
  singleMismatchBundle.receipts = singleMismatchBundle.receipts.filter((r) => r.commandId === "c1");
  singleMismatchBundle.receipts[0].response.instance.revision = 1;

  const target1 = new MemoryBpmsStore();
  const insp1 = await target1.inspectBackup(singleMismatchBundle);
  assert.equal(insp1.ok, false);
  assert.equal(insp1.receiptDiagnostics[0].code, "receipt-response-journal-mismatch");

  // Now change journal rev 3 command_id from "c3" to "c1" -> journal has (other, c1, c1) for rev (1, 2, 3)
  // BEFORE fix: matchingJournal.length === 2 skipped validation and returned ok: true!
  const dupBundle = structuredClone(singleMismatchBundle);
  const rev3Entry = dupBundle.journal.find((j) => j.revision === 3);
  rev3Entry.command_id = "c1";

  const target2 = new MemoryBpmsStore();
  const insp2 = await target2.inspectBackup(dupBundle);
  assert.equal(insp2.ok, false, "Duplicate journal rows for c1 must be rejected, not silently skipped");
  assert.equal(insp2.receiptDiagnostics.length, 1);
  assert.equal(insp2.receiptDiagnostics[0].code, "receipt-response-journal-duplicate");
  assert.equal(insp2.receiptDiagnostics[0].instanceId, "i");
  assert.equal(insp2.receiptDiagnostics[0].commandId, "c1");
  assert.equal(insp2.receiptDiagnostics[0].responseRevision, 1);
  assert.deepEqual(insp2.receiptDiagnostics[0].journalRevisions, [2, 3]);
  await assert.rejects(() => target2.importBackup(dupBundle), (err) => err?.code === "invalid-backup");
});

test("P1 real MoonBit kernel + library BPMN complete backup (zero definition warnings): duplicate journal & invalid revision rejected without PII leak", async () => {
  const { backup, secretVar } = await createRealLibraryBackup(() => new MemoryBpmsStore());

  // Baseline valid complete backup has 0 errors and 0 missing-definition warnings
  const cleanTarget = new MemoryBpmsStore();
  const cleanInsp = await cleanTarget.inspectBackup(backup);
  assert.equal(cleanInsp.ok, true);
  assert.equal(cleanInsp.missingReferences.length, 0);
  assert.equal(cleanInsp.warnings.length, 0);

  // Case A: duplicate command_id across rev 2 & rev 3 while receipt cmd-claim-1 claims rev 1 (all mismatched)
  const dupAllMismatch = structuredClone(backup);
  const claimReceipt = dupAllMismatch.receipts.find((r) => r.commandId === "cmd-claim-1");
  claimReceipt.response.instance.revision = 1;
  dupAllMismatch.journal.find((j) => j.revision === 3).command_id = "cmd-claim-1";

  const targetA = new MemoryBpmsStore();
  const inspA = await targetA.inspectBackup(dupAllMismatch);
  assert.equal(inspA.ok, false);
  assert.ok(
    inspA.receiptDiagnostics.some(
      (d) =>
        d.code === "receipt-response-journal-duplicate" &&
        d.instanceId === "lib-case-1" &&
        d.commandId === "cmd-claim-1" &&
        d.responseRevision === 1 &&
        JSON.stringify(d.journalRevisions) === JSON.stringify([2, 3]),
    ),
  );
  // Ensure no business variables / PII leak into diagnostics or errors
  const diagText = JSON.stringify({ errors: inspA.errors, receiptDiagnostics: inspA.receiptDiagnostics });
  assert.equal(diagText.includes(secretVar), false);
  assert.equal(diagText.includes("非公開蔵書タイトル"), false);
  assert.equal(diagText.includes("M-2026-8888"), false);

  // Case B: mixed matching + mismatched rows (rev 2 matches, rev 3 also has cmd-claim-1)
  const dupMixed = structuredClone(backup);
  dupMixed.journal.find((j) => j.revision === 3).command_id = "cmd-claim-1";
  const inspB = await new MemoryBpmsStore().inspectBackup(dupMixed);
  assert.equal(inspB.ok, false);
  assert.ok(
    inspB.receiptDiagnostics.some(
      (d) =>
        d.code === "receipt-response-journal-duplicate" &&
        d.commandId === "cmd-claim-1" &&
        d.responseRevision === 2 &&
        JSON.stringify(d.journalRevisions) === JSON.stringify([2, 3]),
    ),
  );

  // Case C: single matching journal row with invalid revision (negative / NaN / string)
  for (const badRev of [-1, 1.5, "2", null]) {
    const badRevBundle = structuredClone(backup);
    const j2 = badRevBundle.journal.find((j) => j.command_id === "cmd-claim-1");
    j2.revision = badRev;
    const inspC = await new MemoryBpmsStore().inspectBackup(badRevBundle);
    assert.equal(inspC.ok, false, `Invalid journal revision ${String(badRev)} must be rejected`);
    assert.ok(
      inspC.receiptDiagnostics.some(
        (d) => d.code === "receipt-response-journal-invalid-revision" && d.commandId === "cmd-claim-1",
      ),
    );
  }
});

test("validateReceiptResponseConsistency: exhaustive unit matrix (0/1/multi, exact duplicate, order reversal, cross-instance, lookup failure, legacy & custom)", () => {
  const parent = {
    instance_id: "inst-1",
    definition_version_id: "proc@v1-abcdef01",
    revision: 5,
    status: "running",
  };
  const receipt = {
    instanceId: "inst-1",
    commandId: "cmd-a",
    response: {
      instance: {
        instance_id: "inst-1",
        definition_version_id: "proc@v1-abcdef01",
        revision: 2,
        status: "running",
      },
      transitions: [],
    },
  };

  // 1. 0 matching journal entries (omitted / empty) -> PASS
  assert.equal(validateReceiptResponseConsistency(receipt, parent, []).ok, true);
  assert.equal(validateReceiptResponseConsistency(receipt, parent).ok, true);

  // 2. 1 matching entry (valid older historical revision <= parent.revision) -> PASS
  assert.equal(
    validateReceiptResponseConsistency(receipt, parent, [
      { instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
    ]).ok,
    true,
  );

  // 3. Different instance with same command_id does NOT collide -> PASS
  assert.equal(
    validateReceiptResponseConsistency(receipt, parent, [
      { instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
      { instance_id: "inst-2", command_id: "cmd-a", revision: 99 },
    ]).ok,
    true,
  );

  // 4. Exact duplicate (same instance_id, command_id, and same revision 2 & 2) -> REJECT
  const exactDup = validateReceiptResponseConsistency(receipt, parent, [
    { key: "inst-1::00000002", instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
    { key: "inst-1::2", instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
  ]);
  assert.equal(exactDup.ok, false);
  assert.equal(exactDup.diagnostics[0].code, "receipt-response-journal-duplicate");
  assert.deepEqual(exactDup.diagnostics[0].journalRevisions, [2, 2]);

  // 5. Order reversal yields identical rejection and sorted journalRevisions
  const fwd = validateReceiptResponseConsistency(receipt, parent, [
    { instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
    { instance_id: "inst-1", command_id: "cmd-a", revision: 4 },
  ]);
  const rev = validateReceiptResponseConsistency(receipt, parent, [
    { instance_id: "inst-1", command_id: "cmd-a", revision: 4 },
    { instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
  ]);
  assert.equal(fwd.ok, false);
  assert.equal(rev.ok, false);
  assert.equal(fwd.diagnostics[0].code, rev.diagnostics[0].code);
  assert.deepEqual(fwd.diagnostics[0].journalRevisions, [2, 4]);
  assert.deepEqual(rev.diagnostics[0].journalRevisions, [2, 4]);

  // 6. Invalid revision among multiples -> REJECT without leaking raw invalid string
  const invalidMulti = validateReceiptResponseConsistency(receipt, parent, [
    { instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
    { instance_id: "inst-1", command_id: "cmd-a", revision: "SECRET_RAW_VALUE" },
  ]);
  assert.equal(invalidMulti.ok, false);
  assert.equal(invalidMulti.diagnostics[0].code, "receipt-response-journal-duplicate");
  assert.equal(JSON.stringify(invalidMulti.diagnostics).includes("SECRET_RAW_VALUE"), false);

  // 7. Distinguish "no matching journal" ([]) vs "journal lookup failure"
  const lookupErr1 = validateReceiptResponseConsistency(receipt, parent, null);
  assert.equal(lookupErr1.ok, false);
  assert.equal(lookupErr1.diagnostics[0].code, "receipt-response-journal-lookup-failed");

  const lookupErr2 = validateReceiptResponseConsistency(receipt, parent, [], {
    journalLookupStatus: "failed",
  });
  assert.equal(lookupErr2.ok, false);
  assert.equal(lookupErr2.diagnostics[0].code, "receipt-response-journal-lookup-failed");

  // 8. Minimal legacy receipt (omits definition_version_id & runtime snapshot fields) with omitted journal -> PASS
  const legacyReceipt = {
    instanceId: "inst-1",
    commandId: "cmd-legacy",
    response: { instance: { instance_id: "inst-1", revision: 1 }, transitions: [] },
  };
  assert.equal(validateReceiptResponseConsistency(legacyReceipt, parent, []).ok, true);

  // 9. Store-direct custom response (no instance, no transitions) -> PASS
  const customReceipt = {
    instanceId: "inst-1",
    commandId: "cmd-custom",
    response: { ok: true, customToken: "abc" },
  };
  assert.equal(
    validateReceiptResponseConsistency(customReceipt, parent, [
      { instance_id: "inst-1", command_id: "cmd-custom", revision: 2 },
      { instance_id: "inst-1", command_id: "cmd-custom", revision: 3 },
    ]).ok,
    true,
  );

  // 10. journalLookupError takes precedence even when journalLookupStatus is "omitted"
  const omittedWithErr = validateReceiptResponseConsistency(receipt, parent, [], {
    journalLookupStatus: "omitted",
    journalLookupError: new Error("IDB read failed"),
  });
  assert.equal(omittedWithErr.ok, false);
  assert.equal(omittedWithErr.diagnostics[0].code, "receipt-response-journal-lookup-failed");

  // 11. Malformed journal rows (non-object or matching command_id with missing instance_id) -> REJECT
  const malformedNull = validateReceiptResponseConsistency(receipt, parent, [null, 42]);
  assert.equal(malformedNull.ok, false);
  assert.equal(malformedNull.diagnostics[0].code, "receipt-response-journal-malformed");

  const malformedMissingInst = validateReceiptResponseConsistency(receipt, parent, [
    { instance_id: "inst-1", command_id: "cmd-a", revision: 2 },
    { command_id: "cmd-a", revision: 99 },
  ]);
  assert.equal(malformedMissingInst.ok, false);
  assert.equal(malformedMissingInst.diagnostics[0].code, "receipt-response-journal-malformed");

  // 12. Invalid response revision co-occurring with journal failure reports both diagnostics
  const badRespReceipt = structuredClone(receipt);
  badRespReceipt.response.instance.revision = -1;
  const coOccur = validateReceiptResponseConsistency(badRespReceipt, parent, null);
  assert.equal(coOccur.ok, false);
  const coCodes = coOccur.diagnostics.map((d) => d.code);
  assert.ok(coCodes.includes("receipt-response-revision-invalid"));
  assert.ok(coCodes.includes("receipt-response-journal-lookup-failed"));

  // 13. -0 revision is normalized to +0
  const zeroReceipt = structuredClone(receipt);
  zeroReceipt.response.instance.revision = 0;
  const negZero = validateReceiptResponseConsistency(zeroReceipt, parent, [
    { instance_id: "inst-1", command_id: "cmd-a", revision: -0 },
    { instance_id: "inst-1", command_id: "cmd-a", revision: 1 },
  ]);
  assert.equal(negZero.ok, false);
  assert.equal(Object.is(negZero.diagnostics[0].journalRevisions[0], 0), true);
});

test("Runtime custom store lookup failures, completeWorkItem/tickDueTimers duplicate replay, and orphan-receipt-conflict precedence", async () => {
  const { store: baseStore, defId, act1 } = await createRealLibraryBackup(() => new MemoryBpmsStore());

  // 1. Custom store returning journalLookupError alongside journal: [] must fail closed
  const wrappedErrorStore = {
    getDefinition: (id) => baseStore.getDefinition(id),
    getInstance: (id) => baseStore.getInstance(id),
    getReceiptWithContext: async (instId, cmdId) => {
      const ctx = await baseStore.getReceiptWithContext(instId, cmdId);
      return {
        receipt: ctx.receipt,
        instance: ctx.instance,
        journal: [],
        journalLookupError: new Error("simulated IDB cursor abort"),
      };
    },
  };
  const errRuntime = new BpmsRuntime({ store: wrappedErrorStore });
  const errReplay = await errRuntime.claimWorkItem({
    instanceId: "lib-case-1",
    activationId: act1,
    actor: "patron-a",
    actorRole: "patron",
    commandId: "cmd-claim-1",
  });
  assert.equal(errReplay.ok, false);
  assert.equal(errReplay.error_code, "receipt-response-conflict");
  assert.equal(errReplay.diagnostics[0].code, "receipt-response-journal-lookup-failed");

  // 2. Custom store where getJournal() throws must fail closed with receipt-response-journal-lookup-failed
  const throwingJournalStore = {
    getDefinition: (id) => baseStore.getDefinition(id),
    getInstance: (id) => baseStore.getInstance(id),
    getReceiptWithInstance: (instId, cmdId) => baseStore.getReceiptWithInstance(instId, cmdId),
    getJournal: async () => {
      throw new Error("journal store unavailable");
    },
  };
  const throwRuntime = new BpmsRuntime({ store: throwingJournalStore });
  const throwReplay = await throwRuntime.claimWorkItem({
    instanceId: "lib-case-1",
    activationId: act1,
    actor: "patron-a",
    actorRole: "patron",
    commandId: "cmd-claim-1",
  });
  assert.equal(throwReplay.ok, false);
  assert.equal(throwReplay.error_code, "receipt-response-conflict");
  assert.equal(throwReplay.diagnostics[0].code, "receipt-response-journal-lookup-failed");

  // 3. completeWorkItem replay detects duplicate journal for cmd-complete-1
  baseStore.journal.set("lib-case-1::00000097", {
    key: "lib-case-1::00000097",
    instance_id: "lib-case-1",
    revision: 97,
    command_id: "cmd-complete-1",
  });
  const baseRuntime = new BpmsRuntime({ store: baseStore });
  const compReplay = await baseRuntime.completeWorkItem({
    instanceId: "lib-case-1",
    activationId: act1,
    actor: "patron-a",
    actorRole: "patron",
    commandId: "cmd-complete-1",
    input: {
      patronCardNo: "M-2026-8888",
      bookTitle: "非公開蔵書タイトル",
      pickupBranch: "中央館",
      requestNote: "SECRET_PATRON_PII_DO_NOT_LEAK_998877",
    },
  });
  assert.equal(compReplay.ok, false);
  assert.equal(compReplay.error_code, "receipt-response-conflict");
  assert.equal(compReplay.diagnostics[0].code, "receipt-response-journal-duplicate");

  // 4. tickDueTimers replay detects duplicate journal on timer command_id
  const timerInst = await baseStore.getInstance("lib-case-1");
  const pendingTimer = {
    key: "lib-case-1::tmr-dup",
    instance_id: "lib-case-1",
    timer_id: "tmr-dup",
    step_key: "step-dup-1",
    status: "pending",
    due_at_ms: 1_000,
  };
  baseStore.timers.set(pendingTimer.key, pendingTimer);
  const timerCmdId = `timer:${pendingTimer.step_key}`;
  const timerPayload = { op: "fire_timer", timerId: pendingTimer.timer_id, stepKey: pendingTimer.step_key };
  const timerReceiptKey = makeReceiptKey("lib-case-1", timerCmdId);
  baseStore.receipts.set(timerReceiptKey, {
    key: timerReceiptKey,
    instanceId: "lib-case-1",
    commandId: timerCmdId,
    payloadHash: await hashCommandPayload(timerPayload),
    state: "completed",
    response: { instance: timerInst, transitions: [] },
  });
  baseStore.journal.set("lib-case-1::00000095", {
    key: "lib-case-1::00000095",
    instance_id: "lib-case-1",
    revision: 95,
    command_id: timerCmdId,
  });
  baseStore.journal.set("lib-case-1::00000096", {
    key: "lib-case-1::00000096",
    instance_id: "lib-case-1",
    revision: 96,
    command_id: timerCmdId,
  });
  const tickRes = await baseRuntime.tickDueTimers();
  assert.ok(Array.isArray(tickRes.conflicts));
  assert.equal(tickRes.conflicts.length, 1);
  assert.equal(tickRes.conflicts[0].error_code, "receipt-response-conflict");
  assert.equal(tickRes.conflicts[0].diagnostics[0].code, "receipt-response-journal-duplicate");

  // 5. Error precedence: orphan-receipt-conflict beats receipt-response-conflict
  baseStore.instances.delete("lib-case-1");
  const orphanReplay = await baseRuntime.startInstance({
    definitionVersionId: defId,
    instanceId: "lib-case-1",
    commandId: "cmd-start-1",
    actor: "patron-a",
    variables: { secretNote: "SECRET_PATRON_PII_DO_NOT_LEAK_998877" },
  });
  assert.equal(orphanReplay.ok, false);
  assert.equal(orphanReplay.error_code, "orphan-receipt-conflict");
});

test("Runtime replay (start/claim/complete/timer) & commitPlan refuse pre-existing duplicate journal without deleting rows or double-executing, preserving error precedence", async () => {
  for (const backend of ["memory", "indexeddb"]) {
    const dbName = `test_r8_p1_replay_${backend}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let store;
    try {
      store =
        backend === "memory"
          ? new MemoryBpmsStore()
          : new IndexedDbBpmsStore({ dbName, channelName: `${dbName}_ch` });
      const { runtime, defId, act1 } = await createRealLibraryBackup(() => store);

      // Inject duplicate journal row for cmd-claim-1 (rev 2 already exists; add rev 99 with same command_id)
      const dupJournalRow = {
        key: "lib-case-1::00000099",
        instance_id: "lib-case-1",
        revision: 99,
        command_id: "cmd-claim-1",
        command_kind: "claim-work-item",
        actor: "patron-a",
        observed_time_ms: 1_760_000_000_999,
        transitions: [],
        summary: "Corrupted duplicate",
      };
      if (store instanceof MemoryBpmsStore) {
        store.journal.set(dupJournalRow.key, dupJournalRow);
      } else {
        const db = await store.open();
        const tx = db.transaction(["journal"], "readwrite");
        tx.objectStore("journal").put(dupJournalRow);
        await new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }

      const beforeState = await readAllEightStores(store);

      // 1. Runtime early replay of claimWorkItem with same commandId & same payload -> receipt-response-conflict
      const claimReplay = await runtime.claimWorkItem({
        instanceId: "lib-case-1",
        activationId: act1,
        actor: "patron-a",
        actorRole: "patron",
        commandId: "cmd-claim-1",
      });
      assert.equal(claimReplay.ok, false);
      assert.equal(claimReplay.error_code, "receipt-response-conflict");
      assert.equal(claimReplay.diagnostics[0].code, "receipt-response-journal-duplicate");

      // 2. Store commitPlan replay directly -> receipt-response-conflict
      const claimPayload = {
        op: "claim",
        instanceId: "lib-case-1",
        activationId: act1,
        actor: "patron-a",
        actorRole: "patron",
      };
      const directCommit = await store.commitPlan({
        instanceId: "lib-case-1",
        commandId: "cmd-claim-1",
        payloadHash: await hashCommandPayload(claimPayload),
        legacyPayloadHash: hashPayload(claimPayload),
        expectedRevision: 1,
        nextInstance: await store.getInstance("lib-case-1"),
        journalEntry: null,
        response: { instance: await store.getInstance("lib-case-1") },
      });
      assert.equal(directCommit.ok, false);
      assert.equal(directCommit.error_code, "receipt-response-conflict");
      assert.equal(directCommit.diagnostics[0].code, "receipt-response-journal-duplicate");

      // 3. Error precedence: command-id-conflict beats receipt-response-conflict
      const payloadConflict = await runtime.claimWorkItem({
        instanceId: "lib-case-1",
        activationId: act1,
        actor: "different-actor",
        actorRole: "patron",
        commandId: "cmd-claim-1",
      });
      assert.equal(payloadConflict.ok, false);
      assert.equal(payloadConflict.error_code, "command-id-conflict");

      // 4. Verify zero mutation (journal not deleted, receipt not modified, no re-execution)
      const afterState = await readAllEightStores(store);
      assert.equal(afterState, beforeState, `${backend} store must remain unchanged on conflict`);

      // 5. Also verify startInstance replay detects duplicate journal on cmd-start-1
      const dupStartRow = {
        key: "lib-case-1::00000098",
        instance_id: "lib-case-1",
        revision: 98,
        command_id: "cmd-start-1",
        command_kind: "start-instance",
        actor: "patron-a",
        observed_time_ms: 1_760_000_000_998,
        transitions: [],
        summary: "Corrupted duplicate start",
      };
      if (store instanceof MemoryBpmsStore) {
        store.journal.set(dupStartRow.key, dupStartRow);
      } else {
        const db = await store.open();
        const tx = db.transaction(["journal"], "readwrite");
        tx.objectStore("journal").put(dupStartRow);
        await new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
      const startReplay = await runtime.startInstance({
        definitionVersionId: defId,
        instanceId: "lib-case-1",
        commandId: "cmd-start-1",
        actor: "patron-a",
        variables: { secretNote: "SECRET_PATRON_PII_DO_NOT_LEAK_998877" },
      });
      assert.equal(startReplay.ok, false);
      assert.equal(startReplay.error_code, "receipt-response-conflict");
      assert.equal(startReplay.diagnostics[0].code, "receipt-response-journal-duplicate");
    } finally {
      if (store) await store.close();
      if (backend === "indexeddb") await deleteDb(dbName);
    }
  }
});

test("4-path restore matrix (Memory/IndexedDB x Memory/IndexedDB) under keep-existing & overwrite on empty and populated DB leaves all 8 stores unchanged on rejection", async () => {
  const paths = [
    ["memory", "memory"],
    ["memory", "indexeddb"],
    ["indexeddb", "memory"],
    ["indexeddb", "indexeddb"],
  ];

  for (const [srcKind, dstKind] of paths) {
    const srcDb = `test_r8_p1_src_${srcKind}_${dstKind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const dstDb = `test_r8_p1_dst_${srcKind}_${dstKind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let srcStore;
    let dstStore;
    try {
      const { store, backup } = await createRealLibraryBackup(() =>
        srcKind === "memory"
          ? new MemoryBpmsStore()
          : new IndexedDbBpmsStore({ dbName: srcDb, channelName: `${srcDb}_ch` }),
      );
      srcStore = store;

      // Tamper backup with duplicate command_id across rev 2 and rev 3
      const corruptBackup = structuredClone(backup);
      corruptBackup.journal.find((j) => j.revision === 3).command_id = "cmd-claim-1";

      dstStore =
        dstKind === "memory"
          ? new MemoryBpmsStore()
          : new IndexedDbBpmsStore({ dbName: dstDb, channelName: `${dstDb}_ch` });

      // Test on empty DB first (both policies)
      for (const conflictPolicy of ["keep-existing", "overwrite"]) {
        const snapBefore = await readAllEightStores(dstStore);
        const insp = await dstStore.inspectBackup(corruptBackup, { conflictPolicy });
        assert.equal(insp.ok, false, `${srcKind}->${dstKind} empty (${conflictPolicy}) must reject`);
        assert.ok(insp.receiptDiagnostics.some((d) => d.code === "receipt-response-journal-duplicate"));
        await assert.rejects(
          () => dstStore.importBackup(corruptBackup, { conflictPolicy }),
          (err) => err?.code === "invalid-backup",
        );
        const snapAfter = await readAllEightStores(dstStore);
        assert.equal(snapAfter, snapBefore, `${srcKind}->${dstKind} empty (${conflictPolicy}) must not mutate any store`);
      }

      // Now populate destination with valid backup, then attempt corrupt import under both policies
      await dstStore.importBackup(backup);
      for (const conflictPolicy of ["keep-existing", "overwrite"]) {
        const snapBefore = await readAllEightStores(dstStore);
        const insp = await dstStore.inspectBackup(corruptBackup, { conflictPolicy });
        assert.equal(insp.ok, false, `${srcKind}->${dstKind} populated (${conflictPolicy}) must reject`);
        await assert.rejects(
          () => dstStore.importBackup(corruptBackup, { conflictPolicy }),
          (err) => err?.code === "invalid-backup",
        );
        const snapAfter = await readAllEightStores(dstStore);
        assert.equal(snapAfter, snapBefore, `${srcKind}->${dstKind} populated (${conflictPolicy}) must not mutate any store`);
      }
    } finally {
      if (srcStore) await srcStore.close();
      if (dstStore) await dstStore.close();
      if (srcKind === "indexeddb") await deleteDb(srcDb);
      if (dstKind === "indexeddb") await deleteDb(dstDb);
    }
  }
});
