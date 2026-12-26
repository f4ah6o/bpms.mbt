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
    receipts: backup.receipts.map((r) => `${r.instanceId}::${r.commandId}`).sort(),
    journal: backup.journal.map((j) => `${j.instance_id}@r${j.revision}`).sort(),
    workItems: workItems.map((w) => `${w.key}:${w.status}`).sort(),
    timers: timers.map((t) => `${t.key}:${t.status}`).sort(),
    archivedTotal: archived.total,
  };
}

async function createRuntimeFixtures(store, { clockStart = 1_950_000_000_000 } = {}) {
  let now = clockStart;
  const runtime = new BpmsRuntime({ store, clock: () => now });

  // 1. Waiting instance (open work item)
  const batchDep = await runtime.deployDefinition({
    xml: LIBRARY_BATCH_RESERVATION_XML,
    label: "Batch Waiting",
  });
  assert.equal(batchDep.ok, true);
  const waitingStart = await runtime.startInstance({
    definitionVersionId: batchDep.definition.definitionVersionId,
    instanceId: "inst-waiting",
    commandId: "cmd-start-waiting",
    actor: "patron-1",
    variables: { tag: "waiting" },
  });
  assert.equal(waitingStart.ok, true);

  // 2. Completed instance (LIBRARY_RETURN_XML)
  const retDep = await runtime.deployDefinition({
    xml: LIBRARY_RETURN_XML,
    label: "Return Completed",
  });
  assert.equal(retDep.ok, true);
  const compStart = await runtime.startInstance({
    definitionVersionId: retDep.definition.definitionVersionId,
    instanceId: "inst-completed",
    commandId: "cmd-start-completed",
    actor: "counter-1",
  });
  assert.equal(compStart.ok, true);
  const retAct = compStart.instance.work_items.find((w) => w.status === "open").activation_id;
  const compDone = await runtime.completeWorkItem({
    instanceId: "inst-completed",
    activationId: retAct,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { returnChecked: true, returnNote: "done" },
    commandId: "cmd-complete-return",
  });
  assert.equal(compDone.ok, true);
  assert.equal(compDone.instance.status, "completed");

  // 3. Timer-waiting instance (PT10S pending timer)
  const timerStart = await runtime.startInstance({
    definitionVersionId: batchDep.definition.definitionVersionId,
    instanceId: "inst-timer",
    commandId: "cmd-start-timer",
    actor: "patron-2",
  });
  assert.equal(timerStart.ok, true);
  const submitAct = timerStart.instance.work_items.find((w) => w.status === "open").activation_id;
  const sub = await runtime.completeWorkItem({
    instanceId: "inst-timer",
    activationId: submitAct,
    actor: "patron-2",
    actorRole: "patron",
    input: { patronCardNo: "M-1", bookTitle: "Book", pickupBranch: "中央館" },
    commandId: "cmd-timer-submit",
  });
  assert.equal(sub.ok, true);
  const revAct = sub.instance.work_items.find((w) => w.status === "open").activation_id;
  const rev = await runtime.completeWorkItem({
    instanceId: "inst-timer",
    activationId: revAct,
    actor: "counter-2",
    actorRole: "library.counter",
    input: { reviewDecision: "accept", revisionReason: "" },
    commandId: "cmd-timer-review",
  });
  assert.equal(rev.ok, true);
  const upperAct = rev.instance.work_items.find((w) => w.node_id === "reserveUpperVolume").activation_id;
  const lowerAct = rev.instance.work_items.find((w) => w.node_id === "reserveLowerVolume").activation_id;
  const uDone = await runtime.completeWorkItem({
    instanceId: "inst-timer",
    activationId: upperAct,
    actor: "upper-1",
    actorRole: "library.upper",
    input: { upperVolumeReady: true, upperShelfCode: "U-1", upperNote: "" },
    commandId: "cmd-timer-upper",
  });
  assert.equal(uDone.ok, true);
  const lDone = await runtime.completeWorkItem({
    instanceId: "inst-timer",
    activationId: lowerAct,
    actor: "lower-1",
    actorRole: "library.lower",
    input: { lowerVolumeReady: true, lowerShelfCode: "L-1", lowerNote: "" },
    commandId: "cmd-timer-lower",
  });
  assert.equal(lDone.ok, true);
  assert.equal(lDone.instance.timers.length, 1);

  return {
    runtime,
    batchDefId: batchDep.definition.definitionVersionId,
    retDefId: retDep.definition.definitionVersionId,
    waitingWorkItem: waitingStart.instance.work_items[0],
    pendingTimer: lDone.instance.timers[0],
    advanceClock(ms) {
      now += ms;
    },
  };
}

describe("Round 6: Backup orphan child-record rejection and receipt-instance consistency", () => {
  it("rejects minimal receipt-only backup without parent instance (MemoryBpmsStore repro)", async () => {
    const src = new MemoryBpmsStore();
    const srcRt = new BpmsRuntime({ store: src, clock: () => 1_950_000_000_000 });
    const dep = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Return v1" });
    assert.equal(dep.ok, true);
    const started = await srcRt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "inst-minimal-1",
      commandId: "cmd-minimal-1",
      actor: "patron-1",
    });
    assert.equal(started.ok, true);

    const backup = await src.exportBackup();
    const orphanBundle = {
      ...structuredClone(backup),
      instances: [],
      journal: [],
    };

    const dst = new MemoryBpmsStore();
    const inspection = await dst.inspectBackup(orphanBundle);
    assert.equal(inspection.ok, false, "inspectBackup must reject receipt without parent instance");
    assert.ok(inspection.errors.length > 0, "Expected non-empty structured errors");
    assert.ok(
      inspection.missingReferences.some(
        (m) => m.store === "receipts" && m.instanceId === "inst-minimal-1" && m.code === "missing-parent-instance",
      ),
      `Expected missing-parent-instance in missingReferences, got ${JSON.stringify(inspection.missingReferences)}`,
    );

    const before = await snapshotAllStores(dst);
    await assert.rejects(
      () => dst.importBackup(orphanBundle),
      (err) => err?.code === "invalid-backup",
    );
    const after = await snapshotAllStores(dst);
    assert.deepEqual(after, before, "Rejected import must leave all 8 stores completely unchanged");
  });

  it("rejects every orphan child-record combination across waiting/completed/timer instances, empty/existing DB, and keep-existing/overwrite", async () => {
    const src = new MemoryBpmsStore();
    const fixtures = await createRuntimeFixtures(src);
    const fullBackup = await src.exportBackup();

    const orphanVariants = [
      ...["inst-waiting", "inst-completed", "inst-timer"].flatMap((instId) => [
        {
          name: `receipt-only (${instId})`,
          expectedStore: "receipts",
          expectedInstId: instId,
          mutate(b) {
            b.instances = [];
            b.journal = [];
            b.receipts = b.receipts.filter((r) => r.instanceId === instId);
          },
        },
        {
          name: `journal-only (${instId})`,
          expectedStore: "journal",
          expectedInstId: instId,
          mutate(b) {
            b.instances = [];
            b.receipts = [];
            b.journal = b.journal.filter((j) => j.instance_id === instId);
          },
        },
        {
          name: `receipt+journal both (${instId})`,
          expectedStore: "receipts",
          expectedInstId: instId,
          mutate(b) {
            b.instances = [];
            b.receipts = b.receipts.filter((r) => r.instanceId === instId);
            b.journal = b.journal.filter((j) => j.instance_id === instId);
          },
        },
      ]),
      {
        name: "workItems-only without parent instance",
        expectedStore: "workItems",
        expectedInstId: "inst-waiting",
        mutate(b) {
          b.instances = [];
          b.receipts = [];
          b.journal = [];
          b.workItems = [
            {
              ...structuredClone(fixtures.waitingWorkItem),
              key: `inst-waiting::${fixtures.waitingWorkItem.activation_id}`,
              instance_id: "inst-waiting",
            },
          ];
        },
      },
      {
        name: "timers-only without parent instance",
        expectedStore: "timers",
        expectedInstId: "inst-timer",
        mutate(b) {
          b.instances = [];
          b.receipts = [];
          b.journal = [];
          b.timers = [
            {
              ...structuredClone(fixtures.pendingTimer),
              key: `inst-timer::${fixtures.pendingTimer.timer_id}`,
              instance_id: "inst-timer",
            },
          ];
        },
      },
    ];

    for (const variant of orphanVariants) {
      for (const targetState of ["empty-db", "existing-same-id-db"]) {
        for (const conflictPolicy of ["keep-existing", "overwrite"]) {
          const dst = new MemoryBpmsStore();
          if (targetState === "existing-same-id-db") {
            // Seed existing DB with a DIFFERENT history under the same instance_id
            const dstRt = new BpmsRuntime({ store: dst, clock: () => 1_960_000_000_000 });
            const dep = await dstRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Existing DB Def" });
            assert.equal(dep.ok, true);
            const seeded = await dstRt.startInstance({
              definitionVersionId: dep.definition.definitionVersionId,
              instanceId: variant.expectedInstId,
              commandId: "cmd-existing-db-history",
              actor: "existing-actor",
              variables: { origin: "existing-db" },
            });
            assert.equal(seeded.ok, true);
          }

          const candidate = structuredClone(fullBackup);
          variant.mutate(candidate);

          const before = await snapshotAllStores(dst);
          const inspection = await dst.inspectBackup(candidate, { conflictPolicy });
          assert.equal(
            inspection.ok,
            false,
            `${variant.name} (${targetState}, ${conflictPolicy}) must fail inspectBackup`,
          );
          assert.ok(
            inspection.missingReferences.some(
              (m) =>
                m.store === variant.expectedStore &&
                m.instanceId === variant.expectedInstId &&
                m.code === "missing-parent-instance",
            ),
            `${variant.name} (${targetState}, ${conflictPolicy}) missing expected missingReference: ${JSON.stringify(inspection.missingReferences)}`,
          );

          await assert.rejects(
            () => dst.importBackup(candidate, { conflictPolicy }),
            (err) => err?.code === "invalid-backup",
            `${variant.name} (${targetState}, ${conflictPolicy}) must reject importBackup`,
          );

          const after = await snapshotAllStores(dst);
          assert.deepEqual(
            after,
            before,
            `${variant.name} (${targetState}, ${conflictPolicy}) must leave target DB unchanged`,
          );
        }
      }
    }
  });

  it("enforces 4-path restore matrix (Memory/IndexedDB x Memory/IndexedDB): normal, orphan rejection, replay, and conflict", async () => {
    const pairs = [
      ["memory", "memory"],
      ["memory", "indexeddb"],
      ["indexeddb", "memory"],
      ["indexeddb", "indexeddb"],
    ];

    for (const [srcKind, dstKind] of pairs) {
      const srcEnv = await createStore(srcKind, `r6_src_${srcKind}_${dstKind}`);
      const dstEnv = await createStore(dstKind, `r6_dst_${srcKind}_${dstKind}`);
      try {
        const fixtures = await createRuntimeFixtures(srcEnv.store);
        const backup = await srcEnv.store.exportBackup();

        // 1. Orphan backup must be rejected on dst
        const orphan = structuredClone(backup);
        orphan.instances = [];
        const badInspect = await dstEnv.store.inspectBackup(orphan);
        assert.equal(badInspect.ok, false, `${srcKind}->${dstKind}: orphan inspectBackup must be false`);
        await assert.rejects(
          () => dstEnv.store.importBackup(orphan),
          (err) => err?.code === "invalid-backup",
        );
        assert.equal((await dstEnv.store.listInstances()).length, 0);

        // 2. Normal restore succeeds
        const okInspect = await dstEnv.store.inspectBackup(backup);
        assert.equal(okInspect.ok, true, `${srcKind}->${dstKind}: valid backup inspectBackup must pass`);
        const imported = await dstEnv.store.importBackup(backup);
        assert.equal(imported.instances, 3);

        // 3. Legitimate replay after restore (older revision on running/timer instance + completed instance)
        const dstRt = new BpmsRuntime({ store: dstEnv.store, clock: () => 1_950_000_005_000 });
        const replayWaiting = await dstRt.startInstance({
          definitionVersionId: fixtures.batchDefId,
          instanceId: "inst-waiting",
          commandId: "cmd-start-waiting",
          actor: "patron-1",
          variables: { tag: "waiting" },
        });
        assert.equal(replayWaiting.ok, true, `${srcKind}->${dstKind}: waiting replay must succeed`);
        assert.equal(replayWaiting.replayed, true);

        const replayOlderRev = await dstRt.startInstance({
          definitionVersionId: fixtures.batchDefId,
          instanceId: "inst-timer",
          commandId: "cmd-start-timer",
          actor: "patron-2",
        });
        assert.equal(replayOlderRev.ok, true, `${srcKind}->${dstKind}: older-rev replay must succeed`);
        assert.equal(replayOlderRev.replayed, true);
        const timerInstAfterReplay = await dstEnv.store.getInstance("inst-timer");
        assert.equal(timerInstAfterReplay.revision, 5, "Replay must preserve current instance revision");
        assert.equal(timerInstAfterReplay.timers.length, 1, "Replay must preserve pending timers");

        const replayCompleted = await dstRt.startInstance({
          definitionVersionId: fixtures.retDefId,
          instanceId: "inst-completed",
          commandId: "cmd-start-completed",
          actor: "counter-1",
        });
        assert.equal(replayCompleted.ok, true, `${srcKind}->${dstKind}: completed replay must succeed`);
        assert.equal(replayCompleted.replayed, true);

        // Different payload with same commandId -> command-id-conflict
        const diffPayload = await dstRt.startInstance({
          definitionVersionId: fixtures.batchDefId,
          instanceId: "inst-waiting",
          commandId: "cmd-start-waiting",
          actor: "patron-1",
          variables: { tag: "different" },
        });
        assert.equal(diffPayload.ok, false);
        assert.equal(diffPayload.error_code, "command-id-conflict");

        // 4. Conflict handling: keep-existing vs overwrite on valid complete instance unit
        const modified = structuredClone(backup);
        const targetWaiting = modified.instances.find((i) => i.instance_id === "inst-waiting");
        targetWaiting.variables = { tag: "overwritten-tag" };
        const keepRes = await dstEnv.store.importBackup(modified, { conflictPolicy: "keep-existing" });
        assert.ok(keepRes.conflicts > 0);
        assert.equal((await dstEnv.store.getInstance("inst-waiting")).variables.tag, "waiting");

        await dstEnv.store.importBackup(modified, { conflictPolicy: "overwrite" });
        assert.equal((await dstEnv.store.getInstance("inst-waiting")).variables.tag, "overwritten-tag");
      } finally {
        await srcEnv.cleanup();
        await dstEnv.cleanup();
      }
    }
  });

  it("refuses orphan receipt replay in existing DB with explicit orphan-receipt-conflict (Memory & IndexedDB)", async () => {
    for (const kind of ["memory", "indexeddb"]) {
      const env = await createStore(kind, `r6_orphan_db_${kind}`);
      try {
        const rt = new BpmsRuntime({ store: env.store, clock: () => 1_950_000_000_000 });
        const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Return v1" });
        assert.equal(dep.ok, true);

        const defId = dep.definition.definitionVersionId;
        const startPayload = {
          op: "start",
          definitionVersionId: defId,
          instanceId: "inst-preexisting-orphan",
          actor: "patron-1",
          variables: {},
        };
        const startHash = await hashCommandPayload(startPayload);
        const startLegacyHash = hashPayload(startPayload);
        const receiptKey = makeReceiptKey("inst-preexisting-orphan", "cmd-orphan-start");
        const orphanReceipt = {
          key: receiptKey,
          instanceId: "inst-preexisting-orphan",
          commandId: "cmd-orphan-start",
          payloadHash: startHash,
          hashVersion: "sha256-v1",
          state: "completed",
          response: {
            instance: { instance_id: "inst-preexisting-orphan", revision: 1, status: "waiting" },
            transitions: [],
          },
        };

        // Inject pre-existing orphan receipt directly into underlying store (simulating corrupted/legacy DB)
        if (kind === "memory") {
          env.store.receipts.set(receiptKey, structuredClone(orphanReceipt));
        } else {
          const db = await env.store.open();
          const tx = db.transaction(["receipts"], "readwrite");
          tx.objectStore("receipts").put(structuredClone(orphanReceipt));
          await new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
          });
        }

        // 1. BpmsRuntime.startInstance must NOT return { ok: true, replayed: true }
        const startRes = await rt.startInstance({
          definitionVersionId: defId,
          instanceId: "inst-preexisting-orphan",
          commandId: "cmd-orphan-start",
          actor: "patron-1",
          variables: {},
        });
        assert.equal(startRes.ok, false, `${kind}: runtime.startInstance must reject orphan receipt replay`);
        assert.equal(startRes.error_code, "orphan-receipt-conflict");
        assert.equal(await env.store.getInstance("inst-preexisting-orphan"), null, "Must not fabricate instance");
        assert.ok(
          await env.store.getReceipt("inst-preexisting-orphan", "cmd-orphan-start"),
          "Must not silently delete orphan receipt",
        );

        // 2. Direct store.commitPlan must also return orphan-receipt-conflict
        const commitRes = await env.store.commitPlan({
          instanceId: "inst-preexisting-orphan",
          commandId: "cmd-orphan-start",
          payloadHash: startHash,
          legacyPayloadHash: startLegacyHash,
          expectedRevision: 0,
          nextInstance: { instance_id: "inst-preexisting-orphan", revision: 1, work_items: [], timers: [] },
          journalEntry: null,
          response: { instance: { instance_id: "inst-preexisting-orphan", revision: 1 } },
        });
        assert.equal(commitRes.ok, false, `${kind}: store.commitPlan must reject orphan receipt replay`);
        assert.equal(commitRes.error_code, "orphan-receipt-conflict");
        assert.equal(await env.store.getInstance("inst-preexisting-orphan"), null);

        // 3. Different payload on orphan receipt still returns command-id-conflict without executing
        const diffRes = await rt.startInstance({
          definitionVersionId: defId,
          instanceId: "inst-preexisting-orphan",
          commandId: "cmd-orphan-start",
          actor: "patron-other",
          variables: {},
        });
        assert.equal(diffRes.ok, false);
        assert.equal(diffRes.error_code, "command-id-conflict");
        assert.equal(await env.store.getInstance("inst-preexisting-orphan"), null);

        // 4. Pre-existing orphan receipts for claimWorkItem and completeWorkItem must also return orphan-receipt-conflict
        const claimPayload = {
          op: "claim",
          instanceId: "inst-preexisting-orphan",
          activationId: "act-orphan-1",
          actor: "counter-1",
          actorRole: "library.counter",
        };
        const claimHash = await hashCommandPayload(claimPayload);
        const claimKey = makeReceiptKey("inst-preexisting-orphan", "cmd-orphan-claim");
        const completePayload = {
          op: "complete",
          instanceId: "inst-preexisting-orphan",
          activationId: "act-orphan-1",
          actor: "counter-1",
          actorRole: "library.counter",
          input: { returnChecked: true },
        };
        const completeHash = await hashCommandPayload(completePayload);
        const completeKey = makeReceiptKey("inst-preexisting-orphan", "cmd-orphan-complete");
        const extraReceipts = [
          {
            key: claimKey,
            instanceId: "inst-preexisting-orphan",
            commandId: "cmd-orphan-claim",
            payloadHash: claimHash,
            hashVersion: "sha256-v1",
            state: "completed",
            response: { instance: { instance_id: "inst-preexisting-orphan", revision: 2 } },
          },
          {
            key: completeKey,
            instanceId: "inst-preexisting-orphan",
            commandId: "cmd-orphan-complete",
            payloadHash: completeHash,
            hashVersion: "sha256-v1",
            state: "completed",
            response: { instance: { instance_id: "inst-preexisting-orphan", revision: 3 }, transitions: [] },
          },
        ];
        if (kind === "memory") {
          for (const rec of extraReceipts) env.store.receipts.set(rec.key, structuredClone(rec));
        } else {
          const db = await env.store.open();
          const tx = db.transaction(["receipts"], "readwrite");
          for (const rec of extraReceipts) tx.objectStore("receipts").put(structuredClone(rec));
          await new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
          });
        }

        const claimRes = await rt.claimWorkItem({
          instanceId: "inst-preexisting-orphan",
          activationId: "act-orphan-1",
          actor: "counter-1",
          actorRole: "library.counter",
          commandId: "cmd-orphan-claim",
        });
        assert.equal(claimRes.ok, false, `${kind}: claimWorkItem must reject orphan receipt replay`);
        assert.equal(claimRes.error_code, "orphan-receipt-conflict");
        assert.ok(await env.store.getReceipt("inst-preexisting-orphan", "cmd-orphan-claim"));

        const completeRes = await rt.completeWorkItem({
          instanceId: "inst-preexisting-orphan",
          activationId: "act-orphan-1",
          actor: "counter-1",
          actorRole: "library.counter",
          input: { returnChecked: true },
          commandId: "cmd-orphan-complete",
        });
        assert.equal(completeRes.ok, false, `${kind}: completeWorkItem must reject orphan receipt replay`);
        assert.equal(completeRes.error_code, "orphan-receipt-conflict");
        assert.ok(await env.store.getReceipt("inst-preexisting-orphan", "cmd-orphan-complete"));
        assert.equal(await env.store.getInstance("inst-preexisting-orphan"), null);
      } finally {
        await env.cleanup();
      }
    }
  });

  it("refuses claimWorkItem when pinned definition is missing (definition-missing)", async () => {
    const store = new MemoryBpmsStore();
    const rt = new BpmsRuntime({ store, clock: () => 1_950_000_000_000 });
    const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Return v1" });
    assert.equal(dep.ok, true);
    const started = await rt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "inst-missing-def",
      commandId: "cmd-start-missing-def",
      actor: "counter-1",
    });
    assert.equal(started.ok, true);
    const actId = started.instance.work_items[0].activation_id;

    // Delete the pinned definition
    await store.deleteDefinition(dep.definition.definitionVersionId);

    const claimRes = await rt.claimWorkItem({
      instanceId: "inst-missing-def",
      activationId: actId,
      actor: "counter-1",
      actorRole: "library.counter",
      commandId: "cmd-claim-missing-def",
    });
    assert.equal(claimRes.ok, false, "claimWorkItem must refuse execution when pinned definition is missing");
    assert.equal(claimRes.error_code, "definition-missing");
  });

  it("ignores caller mutation of bundle.instances mid-flight during inspectBackup/importBackup", async () => {
    const src = new MemoryBpmsStore();
    const srcRt = new BpmsRuntime({ store: src, clock: () => 1_950_000_000_000 });
    const dep = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Return v1" });
    assert.equal(dep.ok, true);
    await srcRt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "inst-mutate-1",
      commandId: "cmd-mutate-1",
      actor: "counter-1",
    });
    const backup = await src.exportBackup();
    const orphanBundle = structuredClone(backup);
    orphanBundle.instances = [];

    const dst = new MemoryBpmsStore();
    const inspectPromise = dst.inspectBackup(orphanBundle);
    // Mutate caller object immediately after invoking async inspectBackup
    orphanBundle.instances = structuredClone(backup.instances);
    const inspection = await inspectPromise;
    assert.equal(inspection.ok, false, "Mid-flight mutation adding instances must not bypass orphan rejection");

    const orphanBundle2 = structuredClone(backup);
    orphanBundle2.instances = [];
    const importPromise = dst.importBackup(orphanBundle2);
    orphanBundle2.instances = structuredClone(backup.instances);
    await assert.rejects(() => importPromise, (err) => err?.code === "invalid-backup");
    assert.equal((await dst.listInstances()).length, 0);

    // Mutating receipts mid-flight to inject an orphan receipt after valid import starts must not corrupt DB
    const validBundle = structuredClone(backup);
    const validImportPromise = dst.importBackup(validBundle);
    validBundle.receipts.push({
      key: makeReceiptKey("inst-injected-midflight", "cmd-midflight"),
      instanceId: "inst-injected-midflight",
      commandId: "cmd-midflight",
      payloadHash: "sha256-v1:0000",
      state: "completed",
      response: {},
    });
    const res = await validImportPromise;
    assert.equal(res.instances, 1);
    assert.equal(await dst.getReceipt("inst-injected-midflight", "cmd-midflight"), null);
  });

  it("maintains parent-instance consistency under barrier-synchronized concurrent importBackup and startInstance", async () => {
    const src = new MemoryBpmsStore();
    const srcRt = new BpmsRuntime({ store: src, clock: () => 1_950_000_000_000 });
    const dep = await srcRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Barrier Def" });
    assert.equal(dep.ok, true);
    const started = await srcRt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: "inst-barrier-1",
      commandId: "cmd-barrier-start",
      actor: "counter-1",
    });
    assert.equal(started.ok, true);
    const fullBackup = await src.exportBackup();

    const dstEnv = await createStore("indexeddb", "r6_barrier");
    try {
      const dstRt = new BpmsRuntime({ store: dstEnv.store, clock: () => 1_950_000_001_000 });
      await dstEnv.store.putDefinition(dep.definition);

      // Deterministic barrier: release both concurrent operations in the exact same tick (no fixed sleep)
      let releaseBarrier;
      const barrier = new Promise((resolve) => {
        releaseBarrier = resolve;
      });
      const pImport = barrier.then(() => dstEnv.store.importBackup(structuredClone(fullBackup)));
      const pStart = barrier.then(() =>
        dstRt.startInstance({
          definitionVersionId: dep.definition.definitionVersionId,
          instanceId: "inst-barrier-live",
          commandId: "cmd-barrier-live",
          actor: "counter-live",
        }),
      );
      releaseBarrier();
      const [importRes, startRes] = await Promise.all([pImport, pStart]);
      assert.equal(importRes.instances, 1);
      assert.equal(startRes.ok, true);

      // Verify every persisted receipt and journal entry has a matching parent instance
      const afterBackup = await dstEnv.store.exportBackup();
      const instIds = new Set(afterBackup.instances.map((i) => i.instance_id));
      assert.ok(instIds.has("inst-barrier-1"));
      assert.ok(instIds.has("inst-barrier-live"));
      for (const r of afterBackup.receipts) {
        assert.ok(instIds.has(r.instanceId), `Orphan receipt detected for ${r.instanceId}`);
      }
      for (const j of afterBackup.journal) {
        assert.ok(instIds.has(j.instance_id), `Orphan journal detected for ${j.instance_id}`);
      }
    } finally {
      await dstEnv.cleanup();
    }
  });
});
