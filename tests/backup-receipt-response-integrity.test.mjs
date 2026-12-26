import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BACKUP_FORMAT,
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
  hashCommandPayload,
  hashPayload,
  makeReceiptKey,
} from "../js/index.mjs";

let seq = 0;
function uniqueDbName(prefix) {
  seq += 1;
  return `${prefix}_${Date.now()}_${seq}`;
}

async function createStore(kind, prefix) {
  if (kind === "memory") {
    return {
      kind,
      store: new MemoryBpmsStore(),
      async cleanup() {},
    };
  }
  const dbName = uniqueDbName(prefix);
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  await store.open();
  return {
    kind,
    store,
    async cleanup() {
      await store.close();
      try {
        indexedDB.deleteDatabase(dbName);
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}

async function snapshotAllStores(store) {
  const backup = await store.exportBackup();
  const workItems = await store.listWorkItems();
  const timers = await store.listPendingTimers(Infinity);
  const archived = await store.exportArchivedLegacy();
  return {
    definitions: backup.definitions.map((d) => d.definitionVersionId).sort(),
    definitionVersionSeq: backup.definitionVersionSeq,
    instances: backup.instances.map((i) => `${i.instance_id}@r${i.revision}:${i.status}`).sort(),
    receipts: backup.receipts
      .map((r) => `${r.instanceId}::${r.commandId}::${r.payloadHash}`)
      .sort(),
    journal: backup.journal.map((j) => `${j.instance_id}@r${j.revision}:${j.command_id ?? ""}`).sort(),
    workItems: workItems.map((w) => `${w.key}:${w.status}:${w.assignee ?? ""}`).sort(),
    timers: timers.map((t) => `${t.key}:${t.status}`).sort(),
    archivedTotal: archived.total,
  };
}

/**
 * Seeds two distinct instances using the real MoonBit kernel and library definitions:
 * - inst-alpha (LIBRARY_BATCH_RESERVATION_XML): start -> claim -> submit -> review(accept) -> upper -> lower -> timer fire (rev 7)
 * - inst-beta  (LIBRARY_RETURN_XML):            start -> claim -> complete (rev 3, completed)
 */
async function createTwoInstanceRuntimeFixtures(store, { clockStart = 1_960_000_000_000 } = {}) {
  let now = clockStart;
  const runtime = new BpmsRuntime({ store, clock: () => now });

  const batchDep = await runtime.deployDefinition({
    xml: LIBRARY_BATCH_RESERVATION_XML,
    label: "Library Batch v1",
  });
  assert.equal(batchDep.ok, true);

  const retDep = await runtime.deployDefinition({
    xml: LIBRARY_RETURN_XML,
    label: "Library Return v1",
  });
  assert.equal(retDep.ok, true);

  // Instance A: start -> claim -> complete(submit) -> complete(review) -> upper -> lower -> timer fire
  const alphaStart = await runtime.startInstance({
    definitionVersionId: batchDep.definition.definitionVersionId,
    instanceId: "inst-alpha",
    commandId: "cmd-alpha-start",
    actor: "patron-alpha",
    variables: { secretPatronEmail: "secret-alpha@example.invalid", tag: "alpha" },
  });
  assert.equal(alphaStart.ok, true);
  const submitAct = alphaStart.instance.work_items.find((w) => w.status === "open").activation_id;

  const alphaClaim = await runtime.claimWorkItem({
    instanceId: "inst-alpha",
    activationId: submitAct,
    actor: "patron-alpha",
    actorRole: "patron",
    commandId: "cmd-alpha-claim",
  });
  assert.equal(alphaClaim.ok, true);

  const alphaSubmit = await runtime.completeWorkItem({
    instanceId: "inst-alpha",
    activationId: submitAct,
    actor: "patron-alpha",
    actorRole: "patron",
    input: {
      patronCardNo: "SECRET-CARD-9999",
      bookTitle: "Secret Book",
      pickupBranch: "中央館",
    },
    commandId: "cmd-alpha-submit",
  });
  assert.equal(alphaSubmit.ok, true);

  const revAct = alphaSubmit.instance.work_items.find((w) => w.status === "open").activation_id;
  const alphaReview = await runtime.completeWorkItem({
    instanceId: "inst-alpha",
    activationId: revAct,
    actor: "counter-alpha",
    actorRole: "library.counter",
    input: { reviewDecision: "accept", revisionReason: "" },
    commandId: "cmd-alpha-review",
  });
  assert.equal(alphaReview.ok, true);

  const upperAct = alphaReview.instance.work_items.find((w) => w.node_id === "reserveUpperVolume").activation_id;
  const lowerAct = alphaReview.instance.work_items.find((w) => w.node_id === "reserveLowerVolume").activation_id;
  const alphaUpper = await runtime.completeWorkItem({
    instanceId: "inst-alpha",
    activationId: upperAct,
    actor: "upper-alpha",
    actorRole: "library.upper",
    input: { upperVolumeReady: true, upperShelfCode: "U-1", upperNote: "" },
    commandId: "cmd-alpha-upper",
  });
  assert.equal(alphaUpper.ok, true);

  const alphaLower = await runtime.completeWorkItem({
    instanceId: "inst-alpha",
    activationId: lowerAct,
    actor: "lower-alpha",
    actorRole: "library.lower",
    input: { lowerVolumeReady: true, lowerShelfCode: "L-1", lowerNote: "" },
    commandId: "cmd-alpha-lower",
  });
  assert.equal(alphaLower.ok, true);
  const timer = alphaLower.instance.timers[0];
  assert.ok(timer);

  // Fire timer so we also have a real timer receipt
  now += 15_000;
  const tickRes = await runtime.tickDueTimers();
  assert.equal(tickRes.fired.length, 1);

  // Instance B: start -> claim -> complete
  const betaStart = await runtime.startInstance({
    definitionVersionId: retDep.definition.definitionVersionId,
    instanceId: "inst-beta",
    commandId: "cmd-beta-start",
    actor: "counter-beta",
    variables: { secretBetaNote: "BETA-PRIVATE-42" },
  });
  assert.equal(betaStart.ok, true);
  const betaAct = betaStart.instance.work_items.find((w) => w.status === "open").activation_id;

  const betaClaim = await runtime.claimWorkItem({
    instanceId: "inst-beta",
    activationId: betaAct,
    actor: "counter-beta",
    actorRole: "library.counter",
    commandId: "cmd-beta-claim",
  });
  assert.equal(betaClaim.ok, true);

  const betaDone = await runtime.completeWorkItem({
    instanceId: "inst-beta",
    activationId: betaAct,
    actor: "counter-beta",
    actorRole: "library.counter",
    input: { returnChecked: true, returnNote: "ok" },
    commandId: "cmd-beta-complete",
  });
  assert.equal(betaDone.ok, true);
  assert.equal(betaDone.instance.status, "completed");

  return {
    runtime,
    batchDefId: batchDep.definition.definitionVersionId,
    retDefId: retDep.definition.definitionVersionId,
    alphaSubmitAct: submitAct,
    alphaTimerCommandId: `timer:${timer.step_key}`,
    betaAct,
    alphaStartRev: alphaStart.instance.revision,
    alphaClaimRev: alphaClaim.instance.revision,
    alphaSubmitRev: alphaSubmit.instance.revision,
    betaStartRev: betaStart.instance.revision,
  };
}

describe("Round 7: Saved receipt response and execution history integrity", () => {
  it("rejects minimal MemoryBpmsStore repro for other-instance and future-revision responses", async () => {
    const src = new MemoryBpmsStore();
    const plan = {
      instanceId: "i",
      commandId: "c",
      payloadHash: await hashCommandPayload({ instanceId: "i" }),
      expectedRevision: 0,
      nextInstance: {
        instance_id: "i",
        definition_version_id: "p",
        revision: 1,
        work_items: [],
        timers: [],
      },
    };
    plan.response = { instance: plan.nextInstance };
    const initial = await src.commitPlan(plan);
    assert.equal(initial.ok, true);

    for (const kind of ["missing", "normal", "other", "future"]) {
      const b = await src.exportBackup();
      const d = new MemoryBpmsStore();
      if (kind === "missing") b.instances = [];
      if (kind === "other") b.receipts[0].response.instance.instance_id = "j";
      if (kind === "future") b.receipts[0].response.instance.revision = 9;

      const check = await d.inspectBackup(b);
      if (kind === "normal") {
        assert.equal(check.ok, true, "normal backup must pass inspectBackup");
        await d.importBackup(b);
        const replayed = await d.commitPlan(plan);
        assert.equal(replayed.ok, true);
        assert.equal(replayed.replayed, true);
        assert.equal(replayed.response.instance.instance_id, "i");
        assert.equal(replayed.response.instance.revision, 1);
      } else {
        assert.equal(check.ok, false, `${kind} backup must be rejected by inspectBackup`);
        assert.ok(check.errors.length > 0, `${kind} must populate errors`);
        if (kind === "other" || kind === "future") {
          assert.ok(
            Array.isArray(check.receiptDiagnostics) && check.receiptDiagnostics.length > 0,
            `${kind} must populate structured receiptDiagnostics`,
          );
          const diag = check.receiptDiagnostics[0];
          assert.equal(diag.store, "receipts");
          assert.equal(diag.instanceId, "i");
          assert.equal(diag.commandId, "c");
          assert.equal(typeof diag.reason, "string");
          assert.equal(
            diag.field,
            kind === "other" ? "response.instance.instance_id" : "response.instance.revision",
          );
        }
        await assert.rejects(
          () => d.importBackup(b),
          (err) => err?.code === "invalid-backup",
          `${kind} backup must fail importBackup`,
        );
      }
    }
  });

  it("table-driven single-mutation regression on real BPMN kernel backups (empty/existing DB x keep-existing/overwrite)", async () => {
    const src = new MemoryBpmsStore();
    const fx = await createTwoInstanceRuntimeFixtures(src);
    const fullBackup = await src.exportBackup();

    const findReceipt = (b, instId, cmdId) =>
      b.receipts.find((r) => r.instanceId === instId && r.commandId === cmdId);

    const betaReceiptSnapshot = structuredClone(findReceipt(fullBackup, "inst-beta", "cmd-beta-complete"));
    assert.ok(betaReceiptSnapshot);

    const mutations = [
      {
        name: "other-instance-id on startInstance receipt",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-start",
        expectedField: "response.instance.instance_id",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-start").response.instance.instance_id = "inst-beta";
        },
      },
      {
        name: "other-definition-version-id on claimWorkItem receipt",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-claim",
        expectedField: "response.instance.definition_version_id",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-claim").response.instance.definition_version_id = fx.retDefId;
        },
      },
      {
        name: "future-revision on completeWorkItem receipt",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-submit",
        expectedField: "response.instance.revision",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-submit").response.instance.revision = 99;
        },
      },
      {
        name: "non-integer float revision on timer receipt",
        targetInstId: "inst-alpha",
        targetCmdId: fx.alphaTimerCommandId,
        expectedField: "response.instance.revision",
        mutate(b) {
          findReceipt(b, "inst-alpha", fx.alphaTimerCommandId).response.instance.revision = 1.5;
        },
      },
      {
        name: "negative revision on startInstance receipt",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-start",
        expectedField: "response.instance.revision",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-start").response.instance.revision = -1;
        },
      },
      {
        name: "string revision on claimWorkItem receipt",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-claim",
        expectedField: "response.instance.revision",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-claim").response.instance.revision = "2";
        },
      },
      {
        name: "missing instance_id on response.instance",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-start",
        expectedField: "response.instance.instance_id",
        mutate(b) {
          delete findReceipt(b, "inst-alpha", "cmd-alpha-start").response.instance.instance_id;
        },
      },
      {
        name: "missing definition_version_id on runtime response.instance",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-submit",
        expectedField: "response.instance.definition_version_id",
        mutate(b) {
          delete findReceipt(b, "inst-alpha", "cmd-alpha-submit").response.instance.definition_version_id;
        },
      },
      {
        name: "missing revision on response.instance",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-claim",
        expectedField: "response.instance.revision",
        mutate(b) {
          delete findReceipt(b, "inst-alpha", "cmd-alpha-claim").response.instance.revision;
        },
      },
      {
        name: "missing response.instance on runtime response envelope",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-start",
        expectedField: "response.instance",
        mutate(b) {
          delete findReceipt(b, "inst-alpha", "cmd-alpha-start").response.instance;
        },
      },
      {
        name: "null response.instance",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-claim",
        expectedField: "response.instance",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-claim").response.instance = null;
        },
      },
      {
        name: "whole response swapped with another instance's response",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-submit",
        expectedField: "response.instance.instance_id",
        mutate(b) {
          findReceipt(b, "inst-alpha", "cmd-alpha-submit").response = structuredClone(
            betaReceiptSnapshot.response,
          );
        },
      },
      {
        name: "valid <= parent revision that disagrees with unique journal entry",
        targetInstId: "inst-alpha",
        targetCmdId: "cmd-alpha-start",
        expectedField: "response.instance.revision",
        mutate(b) {
          // Parent inst-alpha is at revision 7, start was journal revision 1; tamper to 4 (<= 7 but != 1)
          findReceipt(b, "inst-alpha", "cmd-alpha-start").response.instance.revision = 4;
        },
      },
    ];

    for (const tc of mutations) {
      for (const targetState of ["empty-db", "existing-db"]) {
        for (const conflictPolicy of ["keep-existing", "overwrite"]) {
          const dst = new MemoryBpmsStore();
          if (targetState === "existing-db") {
            const dstRt = new BpmsRuntime({ store: dst, clock: () => 1_961_000_000_000 });
            const dep = await dstRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Existing" });
            assert.equal(dep.ok, true);
            const seeded = await dstRt.startInstance({
              definitionVersionId: dep.definition.definitionVersionId,
              instanceId: "inst-alpha",
              commandId: "cmd-existing-only",
              actor: "existing-user",
            });
            assert.equal(seeded.ok, true);
          }

          const candidate = structuredClone(fullBackup);
          tc.mutate(candidate);

          const before = await snapshotAllStores(dst);
          const inspection = await dst.inspectBackup(candidate, { conflictPolicy });
          assert.equal(
            inspection.ok,
            false,
            `${tc.name} (${targetState}, ${conflictPolicy}) must fail inspectBackup`,
          );
          assert.ok(
            Array.isArray(inspection.receiptDiagnostics) &&
              inspection.receiptDiagnostics.some(
                (d) =>
                  d.store === "receipts" &&
                  d.instanceId === tc.targetInstId &&
                  d.commandId === tc.targetCmdId &&
                  d.field === tc.expectedField &&
                  typeof d.reason === "string" &&
                  d.reason.length > 0,
              ),
            `${tc.name} (${targetState}, ${conflictPolicy}) missing expected receiptDiagnostic: ${JSON.stringify(inspection.receiptDiagnostics)}`,
          );

          // Ensure no variables / PII leak into errors or diagnostics
          const serializedDiag = JSON.stringify({
            errors: inspection.errors,
            receiptDiagnostics: inspection.receiptDiagnostics,
          });
          assert.ok(!serializedDiag.includes("secret-alpha@example.invalid"), "Must not leak variables/PII");
          assert.ok(!serializedDiag.includes("SECRET-CARD-9999"), "Must not leak variables/PII");
          assert.ok(!serializedDiag.includes("BETA-PRIVATE-42"), "Must not leak variables/PII");

          await assert.rejects(
            () => dst.importBackup(candidate, { conflictPolicy }),
            (err) => err?.code === "invalid-backup",
            `${tc.name} (${targetState}, ${conflictPolicy}) must reject importBackup`,
          );

          const after = await snapshotAllStores(dst);
          assert.deepEqual(
            after,
            before,
            `${tc.name} (${targetState}, ${conflictPolicy}) must leave all 8 stores unchanged`,
          );
        }
      }
    }
  });

  it("refuses replaying pre-existing corrupted receipts in Memory & IndexedDB and preserves error priority", async () => {
    for (const kind of ["memory", "indexeddb"]) {
      const env = await createStore(kind, `r7_existing_corrupt_${kind}`);
      try {
        const fx = await createTwoInstanceRuntimeFixtures(env.store);

        // Helper to overwrite a receipt record directly in underlying store (simulating pre-existing corrupted DB)
        const tamperReceiptInStore = async (instanceId, commandId, mutator) => {
          const rec = await env.store.getReceipt(instanceId, commandId);
          assert.ok(rec, `Receipt (${instanceId}, ${commandId}) must exist`);
          mutator(rec);
          if (kind === "memory") {
            env.store.receipts.set(rec.key, structuredClone(rec));
          } else {
            const db = await env.store.open();
            const tx = db.transaction(["receipts"], "readwrite");
            tx.objectStore("receipts").put(structuredClone(rec));
            await new Promise((res, rej) => {
              tx.oncomplete = res;
              tx.onerror = () => rej(tx.error);
            });
          }
        };

        // 1. Corrupt startInstance receipt -> other instance_id
        await tamperReceiptInStore("inst-alpha", "cmd-alpha-start", (r) => {
          r.response.instance.instance_id = "inst-beta";
        });
        // 2. Corrupt claimWorkItem receipt -> future revision
        await tamperReceiptInStore("inst-alpha", "cmd-alpha-claim", (r) => {
          r.response.instance.revision = 999;
        });
        // 3. Corrupt completeWorkItem receipt -> journal mismatch (valid <= parent rev 7, but != journal rev 3)
        await tamperReceiptInStore("inst-alpha", "cmd-alpha-submit", (r) => {
          r.response.instance.revision = 6;
        });

        const before = await snapshotAllStores(env.store);

        // Runtime early replay checks
        const startReplay = await fx.runtime.startInstance({
          definitionVersionId: fx.batchDefId,
          instanceId: "inst-alpha",
          commandId: "cmd-alpha-start",
          actor: "patron-alpha",
          variables: { secretPatronEmail: "secret-alpha@example.invalid", tag: "alpha" },
        });
        assert.equal(startReplay.ok, false, `${kind}: corrupted startInstance receipt must not replay as ok:true`);
        assert.equal(startReplay.error_code, "receipt-response-conflict");
        assert.ok(
          startReplay.diagnostics?.some(
            (d) =>
              d.store === "receipts" &&
              d.instanceId === "inst-alpha" &&
              d.commandId === "cmd-alpha-start" &&
              d.field === "response.instance.instance_id",
          ),
        );

        const claimReplay = await fx.runtime.claimWorkItem({
          instanceId: "inst-alpha",
          activationId: fx.alphaSubmitAct,
          actor: "patron-alpha",
          actorRole: "patron",
          commandId: "cmd-alpha-claim",
        });
        assert.equal(claimReplay.ok, false, `${kind}: corrupted claimWorkItem receipt must not replay as ok:true`);
        assert.equal(claimReplay.error_code, "receipt-response-conflict");
        assert.ok(
          claimReplay.diagnostics?.some((d) => d.field === "response.instance.revision"),
        );

        const completeReplay = await fx.runtime.completeWorkItem({
          instanceId: "inst-alpha",
          activationId: fx.alphaSubmitAct,
          actor: "patron-alpha",
          actorRole: "patron",
          input: {
            patronCardNo: "SECRET-CARD-9999",
            bookTitle: "Secret Book",
            pickupBranch: "中央館",
          },
          commandId: "cmd-alpha-submit",
        });
        assert.equal(completeReplay.ok, false, `${kind}: journal-mismatched completeWorkItem receipt must fail`);
        assert.equal(completeReplay.error_code, "receipt-response-conflict");

        // Direct store.commitPlan replay must also refuse corrupted receipt
        const recStart = await env.store.getReceipt("inst-alpha", "cmd-alpha-start");
        const directCommit = await env.store.commitPlan({
          instanceId: "inst-alpha",
          commandId: "cmd-alpha-start",
          payloadHash: recStart.payloadHash,
          expectedRevision: 0,
          nextInstance: {
            instance_id: "inst-alpha",
            definition_version_id: fx.batchDefId,
            revision: 1,
            work_items: [],
            timers: [],
          },
          response: { instance: { instance_id: "inst-alpha", revision: 1 } },
        });
        assert.equal(directCommit.ok, false, `${kind}: store.commitPlan must refuse corrupted receipt`);
        assert.equal(directCommit.error_code, "receipt-response-conflict");

        // Priority: payloadHash mismatch (command-id-conflict) takes precedence over corrupted response
        const diffPayload = await fx.runtime.startInstance({
          definitionVersionId: fx.batchDefId,
          instanceId: "inst-alpha",
          commandId: "cmd-alpha-start",
          actor: "different-actor",
          variables: { tag: "different" },
        });
        assert.equal(diffPayload.ok, false);
        assert.equal(diffPayload.error_code, "command-id-conflict");

        // No store mutation, no receipt deletion, no double execution
        const after = await snapshotAllStores(env.store);
        assert.deepEqual(after, before, `${kind}: refusing corrupted receipts must not mutate any store`);

        // Uncorrupted receipt on inst-beta still replays its original older historical revision!
        const legitBetaStart = await fx.runtime.startInstance({
          definitionVersionId: fx.retDefId,
          instanceId: "inst-beta",
          commandId: "cmd-beta-start",
          actor: "counter-beta",
          variables: { secretBetaNote: "BETA-PRIVATE-42" },
        });
        assert.equal(legitBetaStart.ok, true);
        assert.equal(legitBetaStart.replayed, true);
        assert.equal(
          legitBetaStart.instance.revision,
          fx.betaStartRev,
          "Historical replay must return original revision, not current completed snapshot",
        );
        const currentBeta = await env.store.getInstance("inst-beta");
        assert.equal(currentBeta.status, "completed");
        assert.equal(currentBeta.revision, 3);
      } finally {
        await env.cleanup();
      }
    }
  });

  it("enforces 4-path restore matrix (Memory/IndexedDB x Memory/IndexedDB) for normal, corrupted-response rejection, and historical replay", async () => {
    const pairs = [
      ["memory", "memory"],
      ["memory", "indexeddb"],
      ["indexeddb", "memory"],
      ["indexeddb", "indexeddb"],
    ];

    for (const [srcKind, dstKind] of pairs) {
      const srcEnv = await createStore(srcKind, `r7_src_${srcKind}_${dstKind}`);
      const dstEnv = await createStore(dstKind, `r7_dst_${srcKind}_${dstKind}`);
      try {
        const fx = await createTwoInstanceRuntimeFixtures(srcEnv.store);
        const backup = await srcEnv.store.exportBackup();

        // 1. Corrupted response backup rejected on dst
        const bad = structuredClone(backup);
        bad.receipts.find((r) => r.commandId === "cmd-alpha-start").response.instance.revision = 42;
        const badInspect = await dstEnv.store.inspectBackup(bad);
        assert.equal(badInspect.ok, false, `${srcKind}->${dstKind}: corrupted receipt must fail inspectBackup`);
        await assert.rejects(
          () => dstEnv.store.importBackup(bad),
          (err) => err?.code === "invalid-backup",
        );
        assert.equal((await dstEnv.store.listInstances()).length, 0);

        // 2. Normal restore succeeds
        const okInspect = await dstEnv.store.inspectBackup(backup);
        assert.equal(okInspect.ok, true, `${srcKind}->${dstKind}: valid backup must pass inspectBackup`);
        const imported = await dstEnv.store.importBackup(backup);
        assert.equal(imported.instances, 2);

        // 3. Historical replay of older commands returns original response without mutating current instance
        const dstRt = new BpmsRuntime({ store: dstEnv.store, clock: () => 1_960_000_050_000 });
        const beforeReplay = await snapshotAllStores(dstEnv.store);

        const rStart = await dstRt.startInstance({
          definitionVersionId: fx.batchDefId,
          instanceId: "inst-alpha",
          commandId: "cmd-alpha-start",
          actor: "patron-alpha",
          variables: { secretPatronEmail: "secret-alpha@example.invalid", tag: "alpha" },
        });
        assert.equal(rStart.ok, true);
        assert.equal(rStart.replayed, true);
        assert.equal(rStart.instance.revision, fx.alphaStartRev);

        const rClaim = await dstRt.claimWorkItem({
          instanceId: "inst-alpha",
          activationId: fx.alphaSubmitAct,
          actor: "patron-alpha",
          actorRole: "patron",
          commandId: "cmd-alpha-claim",
        });
        assert.equal(rClaim.ok, true);
        assert.equal(rClaim.replayed, true);
        assert.equal(rClaim.instance.revision, fx.alphaClaimRev);

        const afterReplay = await snapshotAllStores(dstEnv.store);
        assert.deepEqual(afterReplay, beforeReplay, `${srcKind}->${dstKind}: replay must have zero side effects`);
      } finally {
        await srcEnv.cleanup();
        await dstEnv.cleanup();
      }
    }
  });

  it("ignores mid-flight caller mutation of receipt.response and handles barrier-synchronized concurrent restore + replay", async () => {
    const src = new MemoryBpmsStore();
    const fx = await createTwoInstanceRuntimeFixtures(src);
    const validBackup = await src.exportBackup();

    // 1. Mid-flight mutation: start inspectBackup on corrupted bundle, then repair caller object immediately
    const dstMem = new MemoryBpmsStore();
    const badBundle = structuredClone(validBackup);
    badBundle.receipts.find((r) => r.commandId === "cmd-alpha-start").response.instance.revision = 88;
    const inspectP = dstMem.inspectBackup(badBundle);
    badBundle.receipts.find((r) => r.commandId === "cmd-alpha-start").response.instance.revision = 1;
    const inspectRes = await inspectP;
    assert.equal(inspectRes.ok, false, "Mid-flight repair must not bypass synchronous snapshot validation");

    // 2. Barrier-synchronized concurrent importBackup + replay on IndexedDB
    const dstEnv = await createStore("indexeddb", "r7_barrier");
    try {
      await dstEnv.store.importBackup(structuredClone(validBackup));
      const dstRt = new BpmsRuntime({ store: dstEnv.store, clock: () => 1_960_000_090_000 });

      let release;
      const barrier = new Promise((resolve) => {
        release = resolve;
      });
      const pImport = barrier.then(() => dstEnv.store.importBackup(structuredClone(validBackup)));
      const pReplay = barrier.then(() =>
        dstRt.startInstance({
          definitionVersionId: fx.batchDefId,
          instanceId: "inst-alpha",
          commandId: "cmd-alpha-start",
          actor: "patron-alpha",
          variables: { secretPatronEmail: "secret-alpha@example.invalid", tag: "alpha" },
        }),
      );
      release();
      const [imp, rep] = await Promise.all([pImport, pReplay]);
      assert.equal(imp.instances, 0);
      assert.equal(rep.ok, true);
      assert.equal(rep.replayed, true);
      assert.equal(rep.instance.revision, fx.alphaStartRev);
    } finally {
      await dstEnv.cleanup();
    }
  });
});
