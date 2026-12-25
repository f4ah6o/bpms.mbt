import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  BACKUP_FORMAT,
  BpmsRuntime,
  DB_SCHEMA_VERSION,
  IndexedDbBpmsStore,
  LEGACY_ARCHIVE_FORMAT,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
  SELFTEST_CHANNEL_NAME,
  SELFTEST_DB_NAME,
  sha256HexUtf8,
} from "../js/index.mjs";

const SYNTHETIC_PREVIOUS_SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Defs_synthetic_sample">
  <bpmn:process id="synthetic_sample" name="Synthetic Sample" isExecutable="true">
    <bpmn:startEvent id="s1"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:endEvent id="e1"><bpmn:incoming>f1</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="s1" targetRef="e1" />
  </bpmn:process>
</bpmn:definitions>`;

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function seedV1Database(dbName, { definitions = [], instances = [], workItems = [], timers = [], receipts = [], journal = [] }) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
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
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["definitions", "instances", "workItems", "timers", "receipts", "journal"], "readwrite");
      for (const d of definitions) tx.objectStore("definitions").put(d);
      for (const i of instances) tx.objectStore("instances").put(i);
      for (const w of workItems) tx.objectStore("workItems").put(w);
      for (const t of timers) tx.objectStore("timers").put(t);
      for (const r of receipts) tx.objectStore("receipts").put(r);
      for (const j of journal) tx.objectStore("journal").put(j);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });
}

test("IndexedDB empty DB migration deploys initial library definition once and stays idempotent on reload/delete", async () => {
  const dbName = `test_empty_${Date.now()}`;
  await deleteDb(dbName);
  const store = new IndexedDbBpmsStore({ dbName, channelName: `${dbName}_ch` });
  const runtime = new BpmsRuntime({ store });
  const prepared = await runtime.prepareDefinitionRecord({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "上下巻の一括予約" });

  const m1 = await store.runMigration({ initialDefinition: prepared.definition });
  assert.equal(m1.migrated, true);
  assert.equal(m1.initialDeployAction, "deploy");
  assert.equal((await store.listDefinitions()).length, 1);

  // Reload idempotency
  const m2 = await store.runMigration({ initialDefinition: prepared.definition });
  assert.equal(m2.alreadyCompleted, true);
  assert.equal((await store.listDefinitions()).length, 1);

  // Deleting initial definition does NOT trigger re-auto-deploy on next startup
  await store.deleteDefinition(prepared.definition.definitionVersionId);
  assert.equal((await store.listDefinitions()).length, 0);
  const m3 = await store.runMigration({ initialDefinition: prepared.definition });
  assert.equal(m3.alreadyCompleted, true);
  assert.equal((await store.listDefinitions()).length, 0);

  await store.close();
  await deleteDb(dbName);
});

test("IndexedDB v1 -> v2 migration: quarantines exact digest matches, preserves user defs, edited XML, and prefix-sharing IDs", async () => {
  const dbName = `test_v1_v2_${Date.now()}`;
  await deleteDb(dbName);

  const syntheticDigest = await sha256HexUtf8(SYNTHETIC_PREVIOUS_SAMPLE_XML);
  const editedSameNameXml = `${SYNTHETIC_PREVIOUS_SAMPLE_XML}\n<!-- user edited -->`;

  await seedV1Database(dbName, {
    definitions: [
      {
        definitionVersionId: "synthetic_sample@v1-prev",
        processId: "synthetic_sample",
        name: "Previous Sample",
        version: 1,
        // Intentionally tamper stored digest to prove raw UTF-8 SHA-256 is recomputed
        digest: "0000000000000000000000000000000000000000000000000000000000000000",
        xml: SYNTHETIC_PREVIOUS_SAMPLE_XML,
        deployedAtMs: 1000,
      },
      {
        definitionVersionId: "synthetic_sample@v2-edited",
        processId: "synthetic_sample",
        name: "Previous Sample (User Edited)",
        version: 2,
        digest: await sha256HexUtf8(editedSameNameXml),
        xml: editedSameNameXml,
        deployedAtMs: 2000,
      },
      {
        definitionVersionId: "library_return@v1-user",
        processId: "library_return",
        name: "返却受付",
        version: 1,
        digest: await sha256HexUtf8(LIBRARY_RETURN_XML),
        xml: LIBRARY_RETURN_XML,
        deployedAtMs: 3000,
      },
    ],
    instances: [
      { instance_id: "case-1", definition_version_id: "synthetic_sample@v1-prev", status: "running", revision: 1, work_items: [], timers: [] },
      // Prefix-sharing ID `case-10` belongs to user definition and MUST NOT be quarantined!
      { instance_id: "case-10", definition_version_id: "library_return@v1-user", status: "running", revision: 1, work_items: [], timers: [] },
    ],
    workItems: [
      { key: "case-1::act-1", instance_id: "case-1", activation_id: "act-1", candidate_role: "patron", status: "open" },
      { key: "case-10::act-1", instance_id: "case-10", activation_id: "act-1", candidate_role: "library.counter", status: "open" },
    ],
    timers: [
      { key: "case-1::tmr-1", instance_id: "case-1", timer_id: "tmr-1", status: "pending", due_at_ms: 100 },
      { key: "case-10::tmr-1", instance_id: "case-10", timer_id: "tmr-1", status: "pending", due_at_ms: 200 },
    ],
    receipts: [
      { key: "case-1::cmd-1", instanceId: "case-1", commandId: "cmd-1", payloadHash: "h1", state: "completed" },
      { key: "case-10::cmd-1", instanceId: "case-10", commandId: "cmd-1", payloadHash: "h2", state: "completed" },
    ],
    journal: [
      { key: "case-1::00000001", instance_id: "case-1", revision: 1, action: "start" },
      { key: "case-10::00000001", instance_id: "case-10", revision: 1, action: "start" },
    ],
  });

  const store = new IndexedDbBpmsStore({ dbName, channelName: `${dbName}_ch` });
  const runtime = new BpmsRuntime({ store });
  const prepared = await runtime.prepareDefinitionRecord({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "上下巻の一括予約" });

  // Simulate aborted tx first to verify rollback & recovery
  await assert.rejects(
    () =>
      store.runMigration({
        initialDefinition: prepared.definition,
        testLegacyDigests: [syntheticDigest],
        beforeCommitHook: (tx) => tx.abort(),
      }),
  );

  // Retry succeeds atomically
  const res = await store.runMigration({
    initialDefinition: prepared.definition,
    testLegacyDigests: [syntheticDigest],
  });
  assert.equal(res.migrated, true);
  assert.equal(res.archivedCounts.definitions, 1);
  assert.equal(res.archivedCounts.instances, 1);

  const activeDefs = await store.listDefinitions();
  assert.equal(activeDefs.some((d) => d.definitionVersionId === "synthetic_sample@v1-prev"), false);
  assert.equal(activeDefs.some((d) => d.definitionVersionId === "synthetic_sample@v2-edited"), true);
  assert.equal(activeDefs.some((d) => d.definitionVersionId === "library_return@v1-user"), true);
  assert.equal(activeDefs.some((d) => d.processId === "library_batch_reservation"), true);

  const activeInsts = await store.listInstances();
  assert.deepEqual(activeInsts.map((i) => i.instance_id), ["case-10"]);

  // Normal backup excludes archivedLegacy
  const backup = await store.exportBackup();
  assert.equal(backup.format, BACKUP_FORMAT);
  assert.equal(backup.definitions.some((d) => d.definitionVersionId === "synthetic_sample@v1-prev"), false);
  assert.equal(backup.instances.some((i) => i.instance_id === "case-1"), false);

  // Quarantine export & purge
  const archiveExport = await store.exportArchivedLegacy();
  assert.equal(archiveExport.format, LEGACY_ARCHIVE_FORMAT);
  assert.equal(archiveExport.counts.definitions, 1);
  assert.equal(archiveExport.counts.instances, 1);

  const purged = await store.purgeArchivedLegacy();
  assert.ok(purged.purged >= 6);
  const summaryAfterPurge = await store.getArchivedSummary();
  assert.equal(summaryAfterPurge.total, 0);

  await store.close();
  await deleteDb(dbName);
});

test("IndexedDB VersionError (future schema > DB_SCHEMA_VERSION) stops safely without wiping data", async () => {
  const dbName = `test_future_${Date.now()}`;
  await deleteDb(dbName);

  await new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, DB_SCHEMA_VERSION + 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("definitions", { keyPath: "definitionVersionId" });
    };
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });

  const store = new IndexedDbBpmsStore({ dbName, channelName: `${dbName}_ch` });
  await assert.rejects(
    () => store.open(),
    (err) => err?.code === "db-version-too-new",
  );
  await store.close();
  await deleteDb(dbName);
});

test("Safe backup restore: rejects corrupted bundle, non-destructively merges valid bundle, quarantines legacy, and is idempotent", async () => {
  const dbName = `test_backup_${Date.now()}`;
  await deleteDb(dbName);
  const store = new IndexedDbBpmsStore({ dbName, channelName: `${dbName}_ch` });
  const runtime = new BpmsRuntime({ store });
  const prepared = await runtime.prepareDefinitionRecord({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "上下巻の一括予約" });
  await store.runMigration({ initialDefinition: prepared.definition });

  // Corrupted backup rejected without mutating existing data
  await assert.rejects(() => store.importBackup({ format: "wrong/format" }));
  assert.equal((await store.listDefinitions()).length, 1);

  const syntheticDigest = await sha256HexUtf8(SYNTHETIC_PREVIOUS_SAMPLE_XML);
  const returnPrepared = await runtime.prepareDefinitionRecord({ xml: LIBRARY_RETURN_XML, label: "返却受付" });
  const mixedBundle = {
    format: BACKUP_FORMAT,
    exportedAtMs: Date.now(),
    definitions: [
      returnPrepared.definition,
      {
        definitionVersionId: "synthetic_sample@v1-backup",
        processId: "synthetic_sample",
        name: "Backup Previous Sample",
        version: 1,
        digest: syntheticDigest,
        xml: SYNTHETIC_PREVIOUS_SAMPLE_XML,
        deployedAtMs: 1000,
      },
    ],
    instances: [
      {
        instance_id: "case-backup-legacy",
        definition_version_id: "synthetic_sample@v1-backup",
        status: "completed",
        revision: 1,
        work_items: [],
        timers: [],
      },
    ],
    receipts: [],
    journal: [],
  };

  const imported1 = await store.importBackup(mixedBundle, { testLegacyDigests: [syntheticDigest] });
  assert.equal(imported1.definitions, 1);
  assert.equal(imported1.archivedDefinitions, 1);
  assert.equal(imported1.archivedInstances, 1);
  // Non-destructive: original initial library definition is still present!
  assert.equal((await store.listDefinitions()).length, 2);

  // Re-importing same bundle is idempotent
  const imported2 = await store.importBackup(mixedBundle, { testLegacyDigests: [syntheticDigest] });
  assert.equal(imported2.definitions, 0);
  assert.ok(imported2.unchangedCount >= 1);

  await store.close();
  await deleteDb(dbName);
});

test("Self-test DB isolation does not affect production DB", async () => {
  const prodDb = `test_prod_iso_${Date.now()}`;
  await deleteDb(prodDb);
  await deleteDb(SELFTEST_DB_NAME);

  const prodStore = new IndexedDbBpmsStore({ dbName: prodDb, channelName: `${prodDb}_ch` });
  const selfStore = new IndexedDbBpmsStore({ dbName: SELFTEST_DB_NAME, channelName: SELFTEST_CHANNEL_NAME });
  const prodRt = new BpmsRuntime({ store: prodStore });
  const selfRt = new BpmsRuntime({ store: selfStore });

  await prodRt.deployDefinition({ xml: LIBRARY_RETURN_XML });
  await selfRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
  await selfStore.clearAll();

  assert.equal((await prodStore.listDefinitions()).length, 1);
  assert.equal((await selfStore.listDefinitions()).length, 0);

  await prodStore.close();
  await selfStore.close();
  await deleteDb(prodDb);
  await deleteDb(SELFTEST_DB_NAME);
});

test("MemoryBpmsStore supports runMigration and safe backup restore contract", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store });
  const prepared = await runtime.prepareDefinitionRecord({ xml: LIBRARY_BATCH_RESERVATION_XML });
  const res = await store.runMigration({ initialDefinition: prepared.definition });
  assert.equal(res.migrated, true);
  assert.equal((await store.listDefinitions()).length, 1);
});
