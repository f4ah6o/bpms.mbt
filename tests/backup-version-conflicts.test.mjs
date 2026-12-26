import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
} from "../js/index.mjs";

const LIBRARY_RETURN_ALT_XML = LIBRARY_RETURN_XML.replace("返却確認", "返却確認（別DB版）");

async function createStore(kind) {
  if (kind === "memory") return new MemoryBpmsStore();
  const dbName = `bpms_r5_vc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
}

for (const [srcKind, dstKind] of [
  ["memory", "memory"],
  ["memory", "indexeddb"],
  ["indexeddb", "memory"],
  ["indexeddb", "indexeddb"],
]) {
  test(`${srcKind} -> ${dstKind}: cross-DB same (processId, version) coexists with explicit preview versionCollisions, full-ID operations, and monotonic next deploy`, async () => {
    const db1 = await createStore(srcKind);
    const db2 = await createStore(dstKind);
    try {
      const rt1 = new BpmsRuntime({ store: db1, clock: () => 1_760_000_000_000 });
      const rt2 = new BpmsRuntime({ store: db2, clock: () => 1_760_000_000_500 });

      const dep1 = await rt1.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "DB1 Return v1" });
      const dep2 = await rt2.deployDefinition({ xml: LIBRARY_RETURN_ALT_XML, label: "DB2 Return v1" });
      assert.equal(dep1.ok, true);
      assert.equal(dep2.ok, true);
      assert.equal(dep1.definition.processId, dep2.definition.processId);
      assert.equal(dep1.definition.version, 1);
      assert.equal(dep2.definition.version, 1);
      assert.notEqual(dep1.definition.definitionVersionId, dep2.definition.definitionVersionId);

      // Start an instance pinned to DB2's v1 before importing DB1's backup
      const inst2 = await rt2.startInstance({
        definitionVersionId: dep2.definition.definitionVersionId,
        instanceId: `inst-db2-${srcKind}-${dstKind}`,
        commandId: "cmd-db2-start",
      });
      assert.equal(inst2.ok, true);

      const backup1 = await db1.exportBackup();
      const preview = await db2.inspectBackup(backup1);
      assert.equal(preview.ok, true, `Expected cross-DB v1 backup to be valid, got: ${JSON.stringify(preview.errors)}`);
      assert.ok(
        Array.isArray(preview.versionCollisions) &&
          preview.versionCollisions.some(
            (c) =>
              c.processId === dep1.definition.processId &&
              c.version === 1 &&
              c.incomingDefinitionVersionId === dep1.definition.definitionVersionId &&
              c.existingDefinitionVersionId === dep2.definition.definitionVersionId,
          ),
        `Expected preview.versionCollisions to report same (processId, version) coexistence, got ${JSON.stringify(preview.versionCollisions)}`,
      );

      // Default keep-existing import succeeds and keeps both distinct v1 definitions
      await db2.importBackup(backup1);
      const defs = await db2.listDefinitions();
      assert.equal(defs.length, 2);
      assert.ok(await db2.getDefinition(dep1.definition.definitionVersionId));
      assert.ok(await db2.getDefinition(dep2.definition.definitionVersionId));

      // Re-applying identical backup is idempotent
      const reimport = await db2.importBackup(backup1);
      assert.equal(reimport.definitions, 0);
      assert.ok(reimport.unchangedCount >= 1);

      // Starting and completing an instance on DB1's imported definition works independently by full ID
      const inst1 = await rt2.startInstance({
        definitionVersionId: dep1.definition.definitionVersionId,
        instanceId: `inst-db1-${srcKind}-${dstKind}`,
        commandId: "cmd-db1-start",
      });
      assert.equal(inst1.ok, true);
      assert.equal(inst1.instance.definition_version_id, dep1.definition.definitionVersionId);

      // DB2's original instance remains pinned to DB2's full definitionVersionId
      const pinned2 = await db2.getInstance(`inst-db2-${srcKind}-${dstKind}`);
      assert.equal(pinned2.definition_version_id, dep2.definition.definitionVersionId);

      // Deleting DB1's v1 by full ID leaves DB2's v1 untouched
      await db2.deleteDefinition(dep1.definition.definitionVersionId);
      assert.equal(await db2.getDefinition(dep1.definition.definitionVersionId), null);
      assert.ok(await db2.getDefinition(dep2.definition.definitionVersionId));

      // Next deploy allocates v2 (never reuses v1)
      const nextDep = await rt2.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Next v2" });
      assert.equal(nextDep.ok, true);
      assert.equal(nextDep.definition.version, 2);
    } finally {
      await db1.close();
      await db2.close();
    }
  });
}

test("P1 conflict unit integrity: same full definitionVersionId with different content refuses cross-history attachment (keep-existing) and refuses mutating pinned definitions (overwrite)", async () => {
  for (const kind of ["memory", "indexeddb"]) {
    const targetStore = await createStore(kind);
    const foreignStore = new MemoryBpmsStore();
    try {
      const targetRt = new BpmsRuntime({ store: targetStore, clock: () => 1_760_000_000_000 });
      const foreignRt = new BpmsRuntime({ store: foreignStore, clock: () => 1_760_000_000_500 });

      const depTarget = await targetRt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Target Def" });
      const instTarget = await targetRt.startInstance({
        definitionVersionId: depTarget.definition.definitionVersionId,
        instanceId: "inst-target-pinned",
        commandId: "cmd-target-start",
      });
      assert.equal(instTarget.ok, true);

      const depForeign = await foreignRt.deployDefinition({ xml: LIBRARY_RETURN_ALT_XML, label: "Foreign Def" });
      const instForeign = await foreignRt.startInstance({
        definitionVersionId: depForeign.definition.definitionVersionId,
        instanceId: "inst-foreign-child",
        commandId: "cmd-foreign-start",
      });
      assert.equal(instForeign.ok, true);

      // Force a full definitionVersionId collision with different XML/IR content
      const collidingBackup = await foreignStore.exportBackup();
      const forcedId = depTarget.definition.definitionVersionId;
      collidingBackup.definitions[0].definitionVersionId = forcedId;
      collidingBackup.instances[0].definition_version_id = forcedId;

      // 1. Under keep-existing: must NOT attach inst-foreign-child to target's different definition content
      await assert.rejects(
        () => targetStore.importBackup(collidingBackup, { conflictPolicy: "keep-existing" }),
        (err) => err?.code === "invalid-backup" || err?.code === "backup-conflict",
        `Expected keep-existing to reject attaching foreign instance to conflicting definitionVersionId in ${kind}`,
      );
      assert.equal(
        await targetStore.getInstance("inst-foreign-child"),
        null,
        `Foreign instance must NOT be imported onto mismatched definition in ${kind}`,
      );

      // 2. Under overwrite: must NOT overwrite a definition that already has a pinned instance with different content
      await assert.rejects(
        () => targetStore.importBackup(collidingBackup, { conflictPolicy: "overwrite" }),
        (err) => err?.code === "invalid-backup" || err?.code === "backup-conflict",
        `Expected overwrite to reject mutating pinned definitionVersionId in ${kind}`,
      );
      const defAfter = await targetStore.getDefinition(forcedId);
      assert.equal(defAfter.xml, LIBRARY_RETURN_XML, `Pinned definition XML must remain unchanged in ${kind}`);
    } finally {
      await targetStore.close();
      await foreignStore.close();
    }
  }
});

test("P1 conflict unit integrity: same instance_id with divergent history never mixes journal/receipts under keep-existing or overwrite", async () => {
  for (const kind of ["memory", "indexeddb"]) {
    const dbA = await createStore(kind);
    const dbB = new MemoryBpmsStore();
    try {
      const rtA = new BpmsRuntime({ store: dbA, clock: () => 1_760_000_000_000 });
      const rtB = new BpmsRuntime({ store: dbB, clock: () => 1_760_000_000_000 });

      // Deploy identical definition in both DBs so definitionVersionId matches identically
      const depA = await rtA.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Shared Return" });
      const depB = await rtB.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Shared Return" });
      assert.equal(depA.definition.definitionVersionId, depB.definition.definitionVersionId);

      // History H1 in dbA: start + claim (revision 2, receipt cmd-claim-h1)
      const sA = await rtA.startInstance({
        definitionVersionId: depA.definition.definitionVersionId,
        instanceId: "case-shared-id",
        commandId: "cmd-start-shared",
        actor: "actor-a",
      });
      assert.equal(sA.ok, true);
      const actA = sA.instance.work_items[0].activation_id;
      const cA = await rtA.claimWorkItem({
        instanceId: "case-shared-id",
        activationId: actA,
        actor: "counter-a",
        actorRole: "library.counter",
        commandId: "cmd-claim-h1",
      });
      assert.equal(cA.ok, true);

      // Divergent History H2 in dbB: start + claim (different cmd) + complete (revision 3, receipt cmd-complete-h2)
      const sB = await rtB.startInstance({
        definitionVersionId: depB.definition.definitionVersionId,
        instanceId: "case-shared-id",
        commandId: "cmd-start-shared",
        actor: "actor-a",
      });
      const actB = sB.instance.work_items[0].activation_id;
      await rtB.claimWorkItem({
        instanceId: "case-shared-id",
        activationId: actB,
        actor: "counter-b",
        actorRole: "library.counter",
        commandId: "cmd-claim-h2",
      });
      const doneB = await rtB.completeWorkItem({
        instanceId: "case-shared-id",
        activationId: actB,
        actor: "counter-b",
        actorRole: "library.counter",
        input: { itemCondition: "良好", returnNote: "H2完了" },
        commandId: "cmd-complete-h2",
      });
      assert.equal(doneB.ok, true);

      const backupB = await dbB.exportBackup();

      // 1. Under keep-existing: dbA must retain H1 intact with ZERO H2 receipts, workItems, timers, or journal leaked
      await dbA.importBackup(backupB, { conflictPolicy: "keep-existing" });
      const instAfterKeep = await dbA.getInstance("case-shared-id");
      const journalAfterKeep = await dbA.getJournal("case-shared-id");
      const workItemsAfterKeep = (await dbA.listWorkItems()).filter((w) => w.instance_id === "case-shared-id");
      const timersAfterKeep = (await dbA.listPendingTimers()).filter((t) => t.instance_id === "case-shared-id");
      assert.equal(instAfterKeep.revision, 2);
      assert.equal(workItemsAfterKeep.length, cA.instance.work_items.length);
      assert.equal(workItemsAfterKeep[0].status, cA.instance.work_items[0].status);
      assert.equal(workItemsAfterKeep[0].assignee, cA.instance.work_items[0].assignee);
      assert.equal(timersAfterKeep.length, 0);
      assert.equal(
        journalAfterKeep.length,
        2,
        `keep-existing leaked extra H2 journal entries into H1 in ${kind}: ${JSON.stringify(journalAfterKeep.map((j) => j.command_id))}`,
      );
      assert.equal(
        await dbA.getReceipt("case-shared-id", "cmd-complete-h2"),
        null,
        `keep-existing leaked H2 receipt cmd-complete-h2 into H1 in ${kind}`,
      );
      assert.ok(await dbA.getReceipt("case-shared-id", "cmd-claim-h1"));

      // 1b. P0 regression: partial/orphan backup containing only a receipt for existing instance_id must NOT wipe live instance under overwrite
      const orphanBackup = structuredClone(backupB);
      orphanBackup.instances = [];
      orphanBackup.journal = [];
      await assert.rejects(
        () => dbA.importBackup(orphanBackup, { conflictPolicy: "overwrite" }),
        (err) => err?.code === "invalid-backup",
        `Expected overwrite to reject partial/orphan child records for existing instance in ${kind}`,
      );
      assert.equal((await dbA.getInstance("case-shared-id"))?.revision, 2);
      assert.ok(await dbA.getReceipt("case-shared-id", "cmd-claim-h1"));

      // 2. Under overwrite: dbA must replace the ENTIRE instance unit with H2 (removing stale H1 workItems/receipts)
      await dbA.importBackup(backupB, { conflictPolicy: "overwrite" });
      const instAfterOverwrite = await dbA.getInstance("case-shared-id");
      const journalAfterOverwrite = await dbA.getJournal("case-shared-id");
      const workItemsAfterOverwrite = (await dbA.listWorkItems()).filter((w) => w.instance_id === "case-shared-id");
      const timersAfterOverwrite = (await dbA.listPendingTimers()).filter((t) => t.instance_id === "case-shared-id");
      assert.equal(instAfterOverwrite.revision, 3);
      assert.equal(instAfterOverwrite.status, "completed");
      assert.equal(journalAfterOverwrite.length, 3);
      assert.equal(workItemsAfterOverwrite.length, doneB.instance.work_items.length);
      if (workItemsAfterOverwrite.length > 0) {
        assert.equal(workItemsAfterOverwrite[0].status, doneB.instance.work_items[0].status);
        assert.equal(workItemsAfterOverwrite[0].assignee, doneB.instance.work_items[0].assignee);
      }
      assert.equal(timersAfterOverwrite.length, 0);
      assert.equal(
        await dbA.getReceipt("case-shared-id", "cmd-claim-h1"),
        null,
        `overwrite left stale H1 receipt cmd-claim-h1 mixed with H2 in ${kind}`,
      );
      assert.ok(await dbA.getReceipt("case-shared-id", "cmd-complete-h2"));
    } finally {
      await dbA.close();
      await dbB.close();
    }
  }
});
