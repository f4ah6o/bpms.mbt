/**
 * Browser IndexedDB durable adapter for bpms.mbt (schema v5).
 *
 * Maintains `bpms_mbt_v1` at physical version 5 so v1–v4-pinned clients cannot
 * overwrite migrated state, uses unambiguous JSON composite keys for receipts,
 * indexes `journal` by non-unique composite `by_instance_command` (`["instance_id", "command_id"]`),
 * indexes `workItems` by `by_role_status`, `by_candidate_role`, and `by_status`,
 * adds `meta` and `archivedLegacy` stores, and executes all state commits,
 * migrations, and safe backup restores inside single atomic readwrite
 * transactions with BroadcastChannel multi-tab sync.
 */

import {
  ACTIVE_STORES,
  ALL_STORES,
  BACKUP_FORMAT,
  DB_SCHEMA_VERSION,
  MIGRATION_META_KEY,
  MIGRATION_V3_META_KEY,
  MIGRATION_V4_META_KEY,
  MIGRATION_V5_META_KEY,
  PRODUCTION_CHANNEL_NAME,
  detectPayloadHashVersion,
  makeReceiptKey,
  matchesReceiptIdentity,
  matchesReceiptPayloadHash,
  planReceiptKeyMigration,
  PRODUCTION_DB_NAME,
  QUARANTINE_REASON,
  allocateNextDefinitionRecord,
  buildArchiveEntries,
  buildLegacyArchiveExport,
  captureBackupInput,
  classifySnapshotForQuarantine,
  compareDueTimers,
  computeDefinitionDigests,
  computeSnapshotFingerprint,
  createEmptyCounts,
  createStructuredError,
  extractDefinitionVersionSeq,
  inspectBackupBundle,
  makeDefinitionSeqKey,
  resolveInitialLibraryDeployment,
  resolveLegacyDigestSet,
  sha256HexUtf8,
  summarizeArchivedEntries,
  validateReceiptResponseConsistency,
} from "./store-contract.mjs";

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? createStructuredError("tx-aborted", "IndexedDB transaction aborted"));
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction error"));
  });
}

export class IndexedDbBpmsStore {
  constructor({
    dbName = PRODUCTION_DB_NAME,
    channelName = PRODUCTION_CHANNEL_NAME,
    onBlocked = null,
    onVersionChange = null,
  } = {}) {
    this.dbName = dbName;
    this.channelName = channelName;
    this.onBlocked = onBlocked;
    this.onVersionChange = onVersionChange;
    this.dbPromise = null;
    this.onBeforeCommit = null;
    this.onAfterCommit = null;
    this.onBeforeUpgradeCommit = null;
    this.channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(channelName) : null;
    this.channel?.unref?.();
  }

  open() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      let settled = false;
      let upgradeAbortError = null;
      const req = indexedDB.open(this.dbName, DB_SCHEMA_VERSION);

      req.onblocked = () => {
        const err = createStructuredError(
          "db-blocked",
          "他のタブで旧バージョンの接続が開いているためデータベースを更新できません。他のタブを閉じて再試行してください。",
        );
        try {
          this.onBlocked?.(err);
        } catch {
          // Ignore callback error
        }
        if (!settled) {
          settled = true;
          this.dbPromise = null;
          reject(err);
        }
      };

      req.onupgradeneeded = (ev) => {
        const db = req.result;
        if (!db.objectStoreNames.contains("definitions")) {
          db.createObjectStore("definitions", { keyPath: "definitionVersionId" });
        }
        if (!db.objectStoreNames.contains("instances")) {
          db.createObjectStore("instances", { keyPath: "instance_id" });
        }
        if (!db.objectStoreNames.contains("workItems")) {
          const ws = db.createObjectStore("workItems", { keyPath: "key" });
          ws.createIndex("by_instance", "instance_id", { unique: false });
          ws.createIndex("by_role_status", ["candidate_role", "status"], { unique: false });
          ws.createIndex("by_candidate_role", "candidate_role", { unique: false });
          ws.createIndex("by_status", "status", { unique: false });
        }
        if (!db.objectStoreNames.contains("timers")) {
          const ts = db.createObjectStore("timers", { keyPath: "key" });
          ts.createIndex("by_instance", "instance_id", { unique: false });
          ts.createIndex("by_status_due", ["status", "due_at_ms"], { unique: false });
        }
        if (!db.objectStoreNames.contains("receipts")) {
          db.createObjectStore("receipts", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("journal")) {
          const js = db.createObjectStore("journal", { keyPath: "key" });
          js.createIndex("by_instance", "instance_id", { unique: false });
          js.createIndex("by_instance_command", ["instance_id", "command_id"], { unique: false });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("archivedLegacy")) {
          const as = db.createObjectStore("archivedLegacy", { keyPath: "key" });
          as.createIndex("by_store", "store", { unique: false });
        }

        // Mark migration as pending inside schema upgrade so interrupted migrations retry safely
        const upgradeTx = req.transaction;
        if (upgradeTx) {
          const oldVer = ev.oldVersion ?? 0;
          const metaStore = upgradeTx.objectStore("meta");
          const journalStore = upgradeTx.objectStore("journal");
          const workStore = upgradeTx.objectStore("workItems");
          if (!journalStore.indexNames.contains("by_instance_command")) {
            journalStore.createIndex("by_instance_command", ["instance_id", "command_id"], {
              unique: false,
            });
          }
          if (!workStore.indexNames.contains("by_role_status")) {
            workStore.createIndex("by_role_status", ["candidate_role", "status"], { unique: false });
          }
          if (!workStore.indexNames.contains("by_candidate_role")) {
            workStore.createIndex("by_candidate_role", "candidate_role", { unique: false });
          }
          if (!workStore.indexNames.contains("by_status")) {
            workStore.createIndex("by_status", "status", { unique: false });
          }
          const getReq = metaStore.get(MIGRATION_META_KEY);
          getReq.onsuccess = () => {
            if (!getReq.result) {
              metaStore.put({
                key: MIGRATION_META_KEY,
                status: "pending",
                schemaVersion: DB_SCHEMA_VERSION,
                fromVersion: oldVer,
                initialDeployDone: false,
                updatedAtMs: Date.now(),
              });
            }
          };

          // v1/v2 -> v3+: atomically re-key legacy receipts from record's own (instanceId, commandId)
          if (oldVer > 0 && oldVer < 3) {
            const receiptStore = upgradeTx.objectStore("receipts");
            const allReceiptsReq = receiptStore.getAll();
            allReceiptsReq.onerror = () => {
              upgradeAbortError = createStructuredError(
                "receipt-migration-failed",
                allReceiptsReq.error?.message || "Failed to read legacy receipts during v3 schema upgrade",
              );
              try {
                upgradeTx.abort();
              } catch {
                // Transaction may already be aborting
              }
            };
            allReceiptsReq.onsuccess = () => {
              const plan = planReceiptKeyMigration(allReceiptsReq.result ?? []);
              if (!plan.ok) {
                upgradeAbortError = createStructuredError(
                  "receipt-migration-failed",
                  `Failed to migrate legacy receipt keys: ${plan.diagnostics.map((d) => d.reason).join("; ")}`,
                  { diagnostics: plan.diagnostics },
                );
                upgradeTx.abort();
                return;
              }
              for (const oldKey of plan.keysToDelete) {
                receiptStore.delete(oldKey);
              }
              for (const rec of plan.records) {
                receiptStore.put(rec);
              }
              metaStore.put({
                key: MIGRATION_V3_META_KEY,
                status: "completed",
                schemaVersion: DB_SCHEMA_VERSION,
                fromVersion: oldVer,
                migratedCount: plan.migratedCount,
                unchangedCount: plan.unchangedCount,
                updatedAtMs: Date.now(),
              });
              metaStore.put({
                key: MIGRATION_V4_META_KEY,
                status: "completed",
                schemaVersion: DB_SCHEMA_VERSION,
                fromVersion: oldVer,
                indexName: "by_instance_command",
                updatedAtMs: Date.now(),
              });
              metaStore.put({
                key: MIGRATION_V5_META_KEY,
                status: "completed",
                schemaVersion: DB_SCHEMA_VERSION,
                fromVersion: oldVer,
                indexNames: ["by_candidate_role", "by_status"],
                updatedAtMs: Date.now(),
              });
              if (typeof this.onBeforeUpgradeCommit === "function") {
                try {
                  this.onBeforeUpgradeCommit(upgradeTx, plan);
                } catch (hookErr) {
                  upgradeAbortError = hookErr;
                  upgradeTx.abort();
                }
              }
            };
          } else if (oldVer === 0) {
            metaStore.put({
              key: MIGRATION_V3_META_KEY,
              status: "completed",
              schemaVersion: DB_SCHEMA_VERSION,
              fromVersion: 0,
              migratedCount: 0,
              unchangedCount: 0,
              updatedAtMs: Date.now(),
            });
            metaStore.put({
              key: MIGRATION_V4_META_KEY,
              status: "completed",
              schemaVersion: DB_SCHEMA_VERSION,
              fromVersion: 0,
              indexName: "by_instance_command",
              updatedAtMs: Date.now(),
            });
            metaStore.put({
              key: MIGRATION_V5_META_KEY,
              status: "completed",
              schemaVersion: DB_SCHEMA_VERSION,
              fromVersion: 0,
              indexNames: ["by_candidate_role", "by_status"],
              updatedAtMs: Date.now(),
            });
          } else if (oldVer < 4) {
            metaStore.put({
              key: MIGRATION_V4_META_KEY,
              status: "completed",
              schemaVersion: DB_SCHEMA_VERSION,
              fromVersion: oldVer,
              indexName: "by_instance_command",
              updatedAtMs: Date.now(),
            });
            metaStore.put({
              key: MIGRATION_V5_META_KEY,
              status: "completed",
              schemaVersion: DB_SCHEMA_VERSION,
              fromVersion: oldVer,
              indexNames: ["by_candidate_role", "by_status"],
              updatedAtMs: Date.now(),
            });
            if (typeof this.onBeforeUpgradeCommit === "function") {
              try {
                this.onBeforeUpgradeCommit(upgradeTx, {
                  fromVersion: oldVer,
                  toVersion: DB_SCHEMA_VERSION,
                  indexNames: ["by_instance_command", "by_candidate_role", "by_status"],
                });
              } catch (hookErr) {
                upgradeAbortError = hookErr;
                upgradeTx.abort();
              }
            }
          } else if (oldVer < 5) {
            metaStore.put({
              key: MIGRATION_V5_META_KEY,
              status: "completed",
              schemaVersion: DB_SCHEMA_VERSION,
              fromVersion: oldVer,
              indexNames: ["by_candidate_role", "by_status"],
              updatedAtMs: Date.now(),
            });
            if (typeof this.onBeforeUpgradeCommit === "function") {
              try {
                this.onBeforeUpgradeCommit(upgradeTx, {
                  fromVersion: oldVer,
                  toVersion: DB_SCHEMA_VERSION,
                  indexNames: ["by_candidate_role", "by_status"],
                });
              } catch (hookErr) {
                upgradeAbortError = hookErr;
                upgradeTx.abort();
              }
            }
          }
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
          try {
            this.onVersionChange?.();
          } catch {
            // Ignore callback error
          }
        };
        if (!settled) {
          settled = true;
          resolve(db);
        } else {
          db.close();
        }
      };

      req.onerror = () => {
        const rawErr = req.error ?? new Error("Failed to open IndexedDB");
        let wrapped = upgradeAbortError ?? rawErr;
        if (!upgradeAbortError && rawErr?.name === "VersionError") {
          wrapped = createStructuredError(
            "db-version-too-new",
            "このブラウザにはより新しいスキーマ版のデータベースが存在するため、保護のため初期化せずに停止しました。",
          );
        }
        if (!settled) {
          settled = true;
          this.dbPromise = null;
          reject(wrapped);
        }
      };
    });
    return this.dbPromise;
  }

  async close() {
    if (this.dbPromise) {
      try {
        const db = await this.dbPromise;
        db.close();
      } catch {
        // Ignore if open failed
      }
      this.dbPromise = null;
    }
    try {
      this.channel?.close();
    } catch {
      // Ignore
    }
  }

  notify(kind, detail = {}) {
    try {
      this.channel?.postMessage({ kind, detail, ts: Date.now() });
    } catch {
      // Ignore closed channel
    }
  }

  onSync(listener) {
    if (!this.channel) return () => {};
    const handler = (ev) => listener(ev.data);
    this.channel.addEventListener("message", handler);
    return () => this.channel.removeEventListener("message", handler);
  }

  async _readActiveSnapshot(db) {
    const tx = db.transaction([...ACTIVE_STORES, "meta"], "readonly");
    const done = txDone(tx);
    const [definitions, instances, workItems, timers, receipts, journal, metaRecords] = await Promise.all([
      reqPromise(tx.objectStore("definitions").getAll()),
      reqPromise(tx.objectStore("instances").getAll()),
      reqPromise(tx.objectStore("workItems").getAll()),
      reqPromise(tx.objectStore("timers").getAll()),
      reqPromise(tx.objectStore("receipts").getAll()),
      reqPromise(tx.objectStore("journal").getAll()),
      reqPromise(tx.objectStore("meta").getAll()),
    ]);
    await done;
    const definitionVersionSeq = extractDefinitionVersionSeq(definitions, metaRecords);
    return { definitions, instances, workItems, timers, receipts, journal, definitionVersionSeq };
  }

  async getMeta(key) {
    const db = await this.open();
    const tx = db.transaction(["meta"], "readonly");
    const done = txDone(tx);
    const rec = await reqPromise(tx.objectStore("meta").get(key));
    await done;
    return rec ?? null;
  }

  /**
   * Two-phase atomic migration:
   *   Phase 1 (outside write tx): read state, recompute raw UTF-8 SHA-256 of every XML,
   *     classify records strictly by exact IDs, and resolve initial library deployment.
   *   Phase 2 (single readwrite tx over all 8 stores): re-verify meta & snapshot fingerprint,
   *     quarantine matching records, deploy initial definition once, and mark migration completed.
   *   BroadcastChannel notification fires only after commit completes.
   */
  async runMigration({
    initialDefinition = null,
    testLegacyDigests = undefined,
    beforeCommitHook = null,
  } = {}) {
    const db = await this.open();
    const legacyDigestSet = resolveLegacyDigestSet(testLegacyDigests);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const existingMeta = await this.getMeta(MIGRATION_META_KEY);
      if (existingMeta?.status === "completed") {
        return {
          migrated: false,
          alreadyCompleted: true,
          archivedCounts: existingMeta.archivedCounts ?? createEmptyCounts(),
          initialDeployAction: "already-completed",
          initialDefinitionVersionId: existingMeta.initialDefinitionVersionId ?? null,
        };
      }

      // Phase 1: read-only snapshot & async SHA-256 verification outside write tx
      const snapshot = await this._readActiveSnapshot(db);
      const expectedFingerprint = computeSnapshotFingerprint(snapshot);
      const { digestByDefId, unverifiableIds } = await computeDefinitionDigests(snapshot.definitions);
      const classification = classifySnapshotForQuarantine(
        snapshot,
        digestByDefId,
        legacyDigestSet,
        unverifiableIds,
      );

      let deployPlan = { action: "none", definition: null };
      if (initialDefinition && !existingMeta?.initialDeployDone) {
        const initialDigest = await sha256HexUtf8(initialDefinition.xml);
        deployPlan = resolveInitialLibraryDeployment({
          initialDef: initialDefinition,
          initialDigest,
          existingDefinitions: classification.activeRecords.definitions,
          existingDigestByDefId: digestByDefId,
        });
      }

      const nowMs = Date.now();
      const archiveEntries = buildArchiveEntries(classification.archivedRecords, nowMs, QUARANTINE_REASON);

      // Phase 2: single atomic readwrite transaction across all 8 stores
      const tx = db.transaction(ALL_STORES, "readwrite");
      const done = txDone(tx);
      const metaStore = tx.objectStore("meta");
      const defStore = tx.objectStore("definitions");
      const instStore = tx.objectStore("instances");
      const workStore = tx.objectStore("workItems");
      const timerStore = tx.objectStore("timers");
      const receiptStore = tx.objectStore("receipts");
      const journalStore = tx.objectStore("journal");
      const archiveStore = tx.objectStore("archivedLegacy");

      const currentMeta = await reqPromise(metaStore.get(MIGRATION_META_KEY));
      if (currentMeta?.status === "completed") {
        await done;
        return {
          migrated: false,
          alreadyCompleted: true,
          archivedCounts: currentMeta.archivedCounts ?? createEmptyCounts(),
          initialDeployAction: "already-completed",
          initialDefinitionVersionId: currentMeta.initialDefinitionVersionId ?? null,
        };
      }

      // Re-verify live snapshot matches Phase 1 before mutating
      const [liveDefs, liveInsts, liveWork, liveTimers, liveReceipts, liveJournal, liveMeta] = await Promise.all([
        reqPromise(defStore.getAll()),
        reqPromise(instStore.getAll()),
        reqPromise(workStore.getAll()),
        reqPromise(timerStore.getAll()),
        reqPromise(receiptStore.getAll()),
        reqPromise(journalStore.getAll()),
        reqPromise(metaStore.getAll()),
      ]);
      const liveFingerprint = computeSnapshotFingerprint({
        definitions: liveDefs,
        instances: liveInsts,
        workItems: liveWork,
        timers: liveTimers,
        receipts: liveReceipts,
        journal: liveJournal,
        definitionVersionSeq: extractDefinitionVersionSeq(liveDefs, liveMeta),
      });

      if (liveFingerprint !== expectedFingerprint) {
        tx.abort();
        try {
          await done;
        } catch {
          // Expected abort on concurrent change; retry
        }
        continue;
      }

      // Write quarantined records into archivedLegacy
      for (const entry of archiveEntries) {
        archiveStore.put(entry);
      }

      // Delete exact quarantined keys from active stores (never prefix matching)
      for (const def of classification.archivedRecords.definitions) {
        defStore.delete(def.definitionVersionId);
      }
      for (const inst of classification.archivedRecords.instances) {
        instStore.delete(inst.instance_id);
      }
      for (const w of classification.archivedRecords.workItems) {
        workStore.delete(w.key);
      }
      for (const t of classification.archivedRecords.timers) {
        timerStore.delete(t.key);
      }
      for (const r of classification.archivedRecords.receipts) {
        if (typeof r.key === "string") receiptStore.delete(r.key);
        if (typeof r.instanceId === "string" && r.instanceId.length > 0 && typeof r.commandId === "string" && r.commandId.length > 0) {
          receiptStore.delete(makeReceiptKey(r.instanceId, r.commandId));
        }
      }
      for (const j of classification.archivedRecords.journal) {
        journalStore.delete(j.key ?? `${j.instance_id}::${String(j.revision).padStart(8, "0")}`);
      }

      if (deployPlan.action === "deploy" || deployPlan.action === "deploy-renamed") {
        defStore.put(deployPlan.definition);
        if (deployPlan.definition.processId && Number.isInteger(deployPlan.definition.version)) {
          const seqKey = makeDefinitionSeqKey(deployPlan.definition.processId);
          const curSeq = await reqPromise(metaStore.get(seqKey));
          const prev = Number.isInteger(curSeq?.lastVersion) ? curSeq.lastVersion : 0;
          if (deployPlan.definition.version > prev) {
            metaStore.put({
              key: seqKey,
              processId: deployPlan.definition.processId,
              lastVersion: deployPlan.definition.version,
              updatedAtMs: nowMs,
            });
          }
        }
      }

      metaStore.put({
        key: MIGRATION_META_KEY,
        status: "completed",
        schemaVersion: DB_SCHEMA_VERSION,
        initialDeployDone: true,
        migratedAtMs: nowMs,
        archivedCounts: classification.archivedCounts,
        initialDefinitionVersionId: deployPlan.definition?.definitionVersionId ?? null,
      });

      if (typeof beforeCommitHook === "function") {
        beforeCommitHook(tx);
      }

      await done;
      this.notify("migration-completed", {
        archivedDefinitions: classification.archivedCounts.definitions,
        archivedInstances: classification.archivedCounts.instances,
      });

      return {
        migrated: true,
        alreadyCompleted: false,
        archivedCounts: classification.archivedCounts,
        initialDeployAction: deployPlan.action,
        initialDefinitionVersionId: deployPlan.definition?.definitionVersionId ?? null,
      };
    }

    throw createStructuredError(
      "migration-conflict",
      "Concurrent storage updates prevented migration from completing after retries",
    );
  }

  async getArchivedSummary() {
    const db = await this.open();
    const tx = db.transaction(["archivedLegacy"], "readonly");
    const done = txDone(tx);
    const entries = await reqPromise(tx.objectStore("archivedLegacy").getAll());
    await done;
    return summarizeArchivedEntries(entries);
  }

  async exportArchivedLegacy() {
    const db = await this.open();
    const tx = db.transaction(["archivedLegacy"], "readonly");
    const done = txDone(tx);
    const entries = await reqPromise(tx.objectStore("archivedLegacy").getAll());
    await done;
    return buildLegacyArchiveExport(entries);
  }

  async purgeArchivedLegacy() {
    const db = await this.open();
    const tx = db.transaction(["archivedLegacy"], "readwrite");
    const done = txDone(tx);
    const store = tx.objectStore("archivedLegacy");
    const keys = await reqPromise(store.getAllKeys());
    store.clear();
    await done;
    this.notify("archive-purged", { count: keys.length });
    return { purged: keys.length };
  }

  /**
   * Atomically allocates the next monotonic version number and inserts a new
   * definition record inside a single readwrite transaction over `definitions`
   * and `meta`. Uses `defStore.add()` so an existing definitionVersionId can
   * never be overwritten even under concurrent multi-tab deploys.
   * Digest computation MUST occur before calling this method.
   */
  async allocateAndPutDefinition(payload) {
    const db = await this.open();
    const seqKey = makeDefinitionSeqKey(payload.processId);
    const tx = db.transaction(["definitions", "meta"], "readwrite");
    const done = txDone(tx);
    const defStore = tx.objectStore("definitions");
    const metaStore = tx.objectStore("meta");

    const [existingDefs, seqRecord] = await Promise.all([
      reqPromise(defStore.getAll()),
      reqPromise(metaStore.get(seqKey)),
    ]);
    const { record, nextSeqRecord } = allocateNextDefinitionRecord(existingDefs, seqRecord ?? null, payload);

    // Use `add` (never `put`) so IndexedDB enforces no overwrite of an existing ID.
    defStore.add(record);
    metaStore.put(nextSeqRecord);
    await done;

    this.notify("definition-deployed", { definitionVersionId: record.definitionVersionId });
    return structuredClone(record);
  }

  async putDefinition(defRecord) {
    const db = await this.open();
    const tx = db.transaction(["definitions", "meta"], "readwrite");
    const done = txDone(tx);
    tx.objectStore("definitions").put(defRecord);
    if (defRecord?.processId && Number.isInteger(defRecord.version) && defRecord.version > 0) {
      const metaStore = tx.objectStore("meta");
      const seqKey = makeDefinitionSeqKey(defRecord.processId);
      const curSeq = await reqPromise(metaStore.get(seqKey));
      const prev = Number.isInteger(curSeq?.lastVersion) ? curSeq.lastVersion : 0;
      if (defRecord.version > prev) {
        metaStore.put({
          key: seqKey,
          processId: defRecord.processId,
          lastVersion: defRecord.version,
          updatedAtMs: defRecord.deployedAtMs ?? Date.now(),
        });
      }
    }
    await done;
    this.notify("definition-deployed", { definitionVersionId: defRecord.definitionVersionId });
    return defRecord;
  }

  async getDefinition(definitionVersionId) {
    const db = await this.open();
    const tx = db.transaction(["definitions"], "readonly");
    return (await reqPromise(tx.objectStore("definitions").get(definitionVersionId))) ?? null;
  }

  async deleteDefinition(definitionVersionId) {
    const db = await this.open();
    const tx = db.transaction(["definitions", "meta"], "readwrite");
    const done = txDone(tx);
    const defStore = tx.objectStore("definitions");
    const metaStore = tx.objectStore("meta");
    const existing = await reqPromise(defStore.get(definitionVersionId));
    if (existing?.processId && Number.isInteger(existing.version) && existing.version > 0) {
      const seqKey = makeDefinitionSeqKey(existing.processId);
      const curSeq = await reqPromise(metaStore.get(seqKey));
      const prev = Number.isInteger(curSeq?.lastVersion) ? curSeq.lastVersion : 0;
      if (existing.version > prev) {
        metaStore.put({
          key: seqKey,
          processId: existing.processId,
          lastVersion: existing.version,
          updatedAtMs: Date.now(),
        });
      }
    }
    defStore.delete(definitionVersionId);
    await done;
    this.notify("definition-deleted", { definitionVersionId });
  }

  async listDefinitions() {
    const db = await this.open();
    const tx = db.transaction(["definitions"], "readonly");
    const all = await reqPromise(tx.objectStore("definitions").getAll());
    return all.sort((a, b) => (b.deployedAtMs ?? 0) - (a.deployedAtMs ?? 0));
  }

  async getInstance(instanceId) {
    const db = await this.open();
    const tx = db.transaction(["instances"], "readonly");
    return (await reqPromise(tx.objectStore("instances").get(instanceId))) ?? null;
  }

  async listInstances() {
    const db = await this.open();
    const tx = db.transaction(["instances"], "readonly");
    const all = await reqPromise(tx.objectStore("instances").getAll());
    return all.sort((a, b) => (b.updated_at_ms ?? 0) - (a.updated_at_ms ?? 0));
  }

  async listWorkItems({ role = null, status = null } = {}) {
    const db = await this.open();
    const tx = db.transaction(["workItems"], "readonly");
    const workStore = tx.objectStore("workItems");
    let rows;
    const hasRole = typeof role === "string" && role.length > 0 && role !== "admin";
    const hasStatus = typeof status === "string" && status.length > 0;
    const noRoleFilter = !role || role === "admin";
    const noStatusFilter = !status;

    if (hasRole && hasStatus && workStore.indexNames.contains("by_role_status")) {
      const range = IDBKeyRange.only([role, status]);
      rows = await reqPromise(workStore.index("by_role_status").getAll(range));
    } else if (hasRole && noStatusFilter && workStore.indexNames.contains("by_candidate_role")) {
      // Why single-field by_candidate_role instead of a by_role_status prefix range:
      // IndexedDB omits records with missing/null/non-key status from compound [candidate_role, status],
      // whereas by_candidate_role matches every record with candidate_role === role regardless of status.
      const range = IDBKeyRange.only(role);
      rows = await reqPromise(workStore.index("by_candidate_role").getAll(range));
    } else if (noRoleFilter && hasStatus && workStore.indexNames.contains("by_status")) {
      // Serves both status-only and admin+status (the UI admin inbox hot path) without scanning
      // historical completed/cancelled work items.
      const range = IDBKeyRange.only(status);
      rows = await reqPromise(workStore.index("by_status").getAll(range));
    } else {
      const all = await reqPromise(workStore.getAll());
      rows = all.filter(
        (w) => (!role || role === "admin" || w.candidate_role === role) && (!status || w.status === status),
      );
    }
    return rows.sort((a, b) => (b.created_at_ms ?? 0) - (a.created_at_ms ?? 0));
  }

  async listPendingTimers(nowMs = Infinity) {
    if (typeof nowMs !== "number" || Number.isNaN(nowMs)) {
      return [];
    }
    const db = await this.open();
    const tx = db.transaction(["timers"], "readonly");
    const timerStore = tx.objectStore("timers");
    let due;
    if (timerStore.indexNames.contains("by_status_due")) {
      // Why not bump DB_SCHEMA_VERSION: by_status_due already exists since v1/v4;
      // the else branch preserves compatibility only if a legacy DB lacks the index.
      const range = IDBKeyRange.bound(["pending", -Infinity], ["pending", nowMs]);
      due = await reqPromise(timerStore.index("by_status_due").getAll(range));
    } else {
      const all = await reqPromise(timerStore.getAll());
      due = all.filter((t) => t.status === "pending" && t.due_at_ms <= nowMs);
    }
    return due.sort(compareDueTimers);
  }

  async getReceipt(instanceId, commandId) {
    if (
      typeof instanceId !== "string" ||
      instanceId.length === 0 ||
      typeof commandId !== "string" ||
      commandId.length === 0
    ) {
      return null;
    }
    const db = await this.open();
    const tx = db.transaction(["receipts"], "readonly");
    const rec = await reqPromise(tx.objectStore("receipts").get(makeReceiptKey(instanceId, commandId)));
    return matchesReceiptIdentity(rec, instanceId, commandId) ? rec : null;
  }

  async getReceiptWithContext(instanceId, commandId) {
    if (
      typeof instanceId !== "string" ||
      instanceId.length === 0 ||
      typeof commandId !== "string" ||
      commandId.length === 0
    ) {
      return { receipt: null, instance: null, journal: [], journalLookupStatus: "ok" };
    }
    const db = await this.open();
    const tx = db.transaction(["receipts", "instances", "journal"], "readonly");
    const done = txDone(tx);
    done.catch(() => {});
    const resultPromise = new Promise((resolve, reject) => {
      const receiptReq = tx.objectStore("receipts").get(makeReceiptKey(instanceId, commandId));
      receiptReq.onerror = () => reject(receiptReq.error ?? new Error("IndexedDB receipt lookup failed"));
      receiptReq.onsuccess = () => {
        const rawReceipt = receiptReq.result;
        const matchedReceipt = matchesReceiptIdentity(rawReceipt, instanceId, commandId)
          ? rawReceipt
          : null;
        if (!matchedReceipt) {
          // Zero journal reads on the normal new-command path inside the same readonly transaction.
          resolve({ receipt: null, instance: null, journal: [], journalLookupStatus: "ok" });
          return;
        }
        // Issue follow-up reads synchronously inside onsuccess so strict IDB engines never auto-commit the tx.
        const instReq = tx.objectStore("instances").get(instanceId);
        const journalStore = tx.objectStore("journal");
        const journalReq = journalStore.indexNames.contains("by_instance_command")
          ? journalStore.index("by_instance_command").getAll([instanceId, commandId])
          : journalStore.index("by_instance").getAll(instanceId);
        let instDone = false;
        let journalDone = false;
        let instVal = null;
        let journalVal = null;
        const maybeResolve = () => {
          if (instDone && journalDone) {
            resolve({
              receipt: matchedReceipt,
              instance: instVal ?? null,
              journal: journalVal,
              journalLookupStatus: Array.isArray(journalVal) ? "ok" : "failed",
            });
          }
        };
        instReq.onerror = () => reject(instReq.error ?? new Error("IndexedDB instance lookup failed"));
        journalReq.onerror = () => reject(journalReq.error ?? new Error("IndexedDB journal lookup failed"));
        instReq.onsuccess = () => {
          instVal = instReq.result;
          instDone = true;
          maybeResolve();
        };
        journalReq.onsuccess = () => {
          journalVal = journalReq.result;
          journalDone = true;
          maybeResolve();
        };
      };
    });
    const result = await resultPromise;
    await done;
    return result;
  }

  async getReceiptWithInstance(instanceId, commandId) {
    if (
      typeof instanceId !== "string" ||
      instanceId.length === 0 ||
      typeof commandId !== "string" ||
      commandId.length === 0
    ) {
      return { receipt: null, instance: null };
    }
    const db = await this.open();
    const tx = db.transaction(["receipts", "instances"], "readonly");
    const done = txDone(tx);
    const [rawReceipt, inst] = await Promise.all([
      reqPromise(tx.objectStore("receipts").get(makeReceiptKey(instanceId, commandId))),
      reqPromise(tx.objectStore("instances").get(instanceId)),
    ]);
    await done;
    return {
      receipt: matchesReceiptIdentity(rawReceipt, instanceId, commandId) ? rawReceipt : null,
      instance: inst ?? null,
    };
  }

  async getJournal(instanceId) {
    const db = await this.open();
    const tx = db.transaction(["journal"], "readonly");
    const idx = tx.objectStore("journal").index("by_instance");
    const all = await reqPromise(idx.getAll(instanceId));
    return all.sort((a, b) => {
      const ra = typeof a?.revision === "number" && Number.isFinite(a.revision) ? a.revision : Number.POSITIVE_INFINITY;
      const rb = typeof b?.revision === "number" && Number.isFinite(b.revision) ? b.revision : Number.POSITIVE_INFINITY;
      return ra < rb ? -1 : ra > rb ? 1 : 0;
    });
  }

  async commitPlan({
    instanceId,
    commandId,
    payloadHash,
    legacyPayloadHash = null,
    expectedRevision,
    nextInstance,
    journalEntry,
    response,
  }) {
    if (
      typeof instanceId !== "string" ||
      instanceId.length === 0 ||
      typeof commandId !== "string" ||
      commandId.length === 0
    ) {
      return {
        ok: false,
        error_code: "invalid-input",
        error_message: "instanceId and commandId must be non-empty strings",
      };
    }
    const db = await this.open();
    const receiptKey = makeReceiptKey(instanceId, commandId);
    const tx = db.transaction(["instances", "workItems", "timers", "receipts", "journal"], "readwrite");
    const done = txDone(tx);
    const instStore = tx.objectStore("instances");
    const workStore = tx.objectStore("workItems");
    const timerStore = tx.objectStore("timers");
    const receiptStore = tx.objectStore("receipts");
    const journalStore = tx.objectStore("journal");
    done.catch(() => {});

    const lookup = await new Promise((resolve, reject) => {
      const receiptReq = receiptStore.get(receiptKey);
      receiptReq.onerror = () => reject(receiptReq.error ?? new Error("IndexedDB receipt lookup failed"));
      receiptReq.onsuccess = () => {
        const rawExistingReceipt = receiptReq.result;
        const existingReceipt = matchesReceiptIdentity(rawExistingReceipt, instanceId, commandId)
          ? rawExistingReceipt
          : null;
        if (existingReceipt) {
          if (!matchesReceiptPayloadHash(existingReceipt.payloadHash, payloadHash, legacyPayloadHash)) {
            resolve({ kind: "command-id-conflict" });
            return;
          }
          // Chain replay reads synchronously inside onsuccess so strict IDB engines never auto-commit the tx.
          const instReq = instStore.get(instanceId);
          const journalReq = journalStore.indexNames.contains("by_instance_command")
            ? journalStore.index("by_instance_command").getAll([instanceId, commandId])
            : journalStore.index("by_instance").getAll(instanceId);
          let instDone = false;
          let journalDone = false;
          let currentForReplay = null;
          let instJournal = null;
          const maybeResolve = () => {
            if (instDone && journalDone) {
              resolve({ kind: "replay", existingReceipt, currentForReplay, instJournal });
            }
          };
          instReq.onerror = () => reject(instReq.error ?? new Error("IndexedDB instance lookup failed"));
          journalReq.onerror = () => reject(journalReq.error ?? new Error("IndexedDB journal lookup failed"));
          instReq.onsuccess = () => {
            currentForReplay = instReq.result;
            instDone = true;
            maybeResolve();
          };
          journalReq.onsuccess = () => {
            instJournal = journalReq.result;
            journalDone = true;
            maybeResolve();
          };
          return;
        }
        // Normal new-command path: read current instance synchronously without touching journal.
        const instReq = instStore.get(instanceId);
        instReq.onerror = () => reject(instReq.error ?? new Error("IndexedDB instance lookup failed"));
        instReq.onsuccess = () => resolve({ kind: "commit", current: instReq.result });
      };
    });

    if (lookup.kind === "command-id-conflict") {
      await done;
      return {
        ok: false,
        error_code: "command-id-conflict",
        error_message: `Command ID ${commandId} reused with different payload`,
      };
    }

    if (lookup.kind === "replay") {
      const { existingReceipt, currentForReplay, instJournal } = lookup;
      await done;
      if (!currentForReplay) {
        return {
          ok: false,
          error_code: "orphan-receipt-conflict",
          error_message: `Receipt for command ${commandId} exists without parent instance ${instanceId}`,
          diagnostics: [
            {
              store: "receipts",
              code: "orphan-receipt-conflict",
              instanceId,
              commandId,
              field: "instanceId",
              reason: `Cannot replay command "${commandId}" because parent instance "${instanceId}" is missing from storage`,
            },
          ],
        };
      }
      const resCheck = validateReceiptResponseConsistency(
        existingReceipt,
        currentForReplay,
        instJournal,
        {
          storeName: "receipts",
          requireInstance: false,
          journalLookupStatus: Array.isArray(instJournal) ? "ok" : "failed",
        },
      );
      if (!resCheck.ok) {
        return {
          ok: false,
          error_code: "receipt-response-conflict",
          error_message: resCheck.diagnostics.map((d) => d.reason).join("; "),
          diagnostics: resCheck.diagnostics,
        };
      }
      return { ok: true, replayed: true, response: structuredClone(existingReceipt.response) };
    }

    const current = lookup.current;
    const actualRev = current ? current.revision : 0;
    if (actualRev !== expectedRevision) {
      tx.abort();
      try {
        await done;
      } catch {
        // Expected abort on optimistic concurrency conflict
      }
      return {
        ok: false,
        error_code: "revision-conflict",
        error_message: `Revision mismatch: expected ${expectedRevision}, actual ${actualRev}`,
      };
    }

    instStore.put(nextInstance);

    const oldWorkKeys = await reqPromise(workStore.index("by_instance").getAllKeys(instanceId));
    for (const k of oldWorkKeys) workStore.delete(k);
    for (const item of nextInstance.work_items) {
      workStore.put({ ...item, instance_id: instanceId, key: `${instanceId}::${item.activation_id}` });
    }

    const oldTimerKeys = await reqPromise(timerStore.index("by_instance").getAllKeys(instanceId));
    for (const k of oldTimerKeys) timerStore.delete(k);
    for (const tmr of nextInstance.timers) {
      timerStore.put({ ...tmr, instance_id: instanceId, key: `${instanceId}::${tmr.timer_id}` });
    }

    if (journalEntry) {
      journalStore.put({
        ...journalEntry,
        key: `${instanceId}::${String(journalEntry.revision).padStart(8, "0")}`,
      });
    }

    receiptStore.put({
      key: receiptKey,
      instanceId,
      commandId,
      payloadHash,
      hashVersion: detectPayloadHashVersion(payloadHash),
      state: "completed",
      response,
    });

    if (typeof this.onBeforeCommit === "function") {
      this.onBeforeCommit(tx, { instanceId, commandId, expectedRevision, nextInstance });
    }

    await done;
    if (typeof this.onAfterCommit === "function") {
      await this.onAfterCommit({ instanceId, commandId, expectedRevision, nextInstance });
    }
    this.notify("instance-updated", { instanceId, revision: nextInstance.revision });
    return { ok: true, replayed: false, response: structuredClone(response) };
  }

  /**
   * Exports active stores plus per-process `definitionVersionSeq` high-water marks
   * inside a single readonly transaction (excludes `archivedLegacy` and unrelated `meta`).
   */
  async exportBackup() {
    const db = await this.open();
    const tx = db.transaction(["definitions", "instances", "receipts", "journal", "meta"], "readonly");
    const done = txDone(tx);
    const [definitions, instances, receipts, journal, metaRecords] = await Promise.all([
      reqPromise(tx.objectStore("definitions").getAll()),
      reqPromise(tx.objectStore("instances").getAll()),
      reqPromise(tx.objectStore("receipts").getAll()),
      reqPromise(tx.objectStore("journal").getAll()),
      reqPromise(tx.objectStore("meta").getAll()),
    ]);
    await done;
    const definitionVersionSeq = extractDefinitionVersionSeq(definitions, metaRecords);
    return {
      format: BACKUP_FORMAT,
      exportedAtMs: Date.now(),
      definitions,
      instances,
      receipts,
      journal,
      definitionVersionSeq,
    };
  }

  async _readActiveSnapshotWithArchiveKeys(db) {
    const tx = db.transaction(ALL_STORES, "readonly");
    const done = txDone(tx);
    const [definitions, instances, workItems, timers, receipts, journal, metaRecords, archivedKeys] = await Promise.all([
      reqPromise(tx.objectStore("definitions").getAll()),
      reqPromise(tx.objectStore("instances").getAll()),
      reqPromise(tx.objectStore("workItems").getAll()),
      reqPromise(tx.objectStore("timers").getAll()),
      reqPromise(tx.objectStore("receipts").getAll()),
      reqPromise(tx.objectStore("journal").getAll()),
      reqPromise(tx.objectStore("meta").getAll()),
      reqPromise(tx.objectStore("archivedLegacy").getAllKeys()),
    ]);
    await done;
    const definitionVersionSeq = extractDefinitionVersionSeq(definitions, metaRecords);
    return {
      snapshot: { definitions, instances, workItems, timers, receipts, journal, definitionVersionSeq },
      archivedKeys: new Set(archivedKeys),
    };
  }

  async inspectBackup(bundle, options = {}) {
    // Capture an immutable snapshot of caller bundle and options synchronously before any await
    const captured = captureBackupInput(bundle, options);
    if (!captured.ok) {
      return captured.failure;
    }
    const db = await this.open();
    const { snapshot: currentSnapshot, archivedKeys } = await this._readActiveSnapshotWithArchiveKeys(db);
    return inspectBackupBundle(captured.bundle, currentSnapshot, {
      currentArchivedKeys: archivedKeys,
      testLegacyDigests: captured.options.testLegacyDigests,
      conflictPolicy: captured.options.conflictPolicy,
      alreadyCloned: true,
    });
  }

  /**
   * Non-destructive, atomic merge restore of `bpms.mbt/backup@1`.
   * Classifies previous-sample records into `archivedLegacy` without clearing active stores,
   * validates stored definition IRs against canonical XML strictly outside the write transaction,
   * and re-verifies the live snapshot fingerprint inside the write transaction to avoid TOCTOU races.
   */
  async importBackup(bundle, options = {}) {
    // Capture an immutable snapshot of caller bundle and options synchronously before any await or retry
    const captured = captureBackupInput(bundle, options);
    if (!captured.ok) {
      throw createStructuredError("invalid-backup", captured.failure.errors.join("; "), captured.failure);
    }
    const db = await this.open();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { snapshot: currentSnapshot, archivedKeys } = await this._readActiveSnapshotWithArchiveKeys(db);
      const expectedFingerprint = computeSnapshotFingerprint(currentSnapshot);

      const inspection = await inspectBackupBundle(captured.bundle, currentSnapshot, {
        currentArchivedKeys: archivedKeys,
        testLegacyDigests: captured.options.testLegacyDigests,
        conflictPolicy: captured.options.conflictPolicy,
        alreadyCloned: true,
      });
      if (!inspection.ok) {
        throw createStructuredError("invalid-backup", inspection.errors.join("; "), inspection);
      }

      const {
        activeUpserts,
        archiveEntries,
        definitionVersionSeq = [],
        replaceInstanceUnitIds = [],
      } = inspection.plan;
      const tx = db.transaction(ALL_STORES, "readwrite");
      const done = txDone(tx);
      const defStore = tx.objectStore("definitions");
      const instStore = tx.objectStore("instances");
      const workStore = tx.objectStore("workItems");
      const timerStore = tx.objectStore("timers");
      const receiptStore = tx.objectStore("receipts");
      const journalStore = tx.objectStore("journal");
      const metaStore = tx.objectStore("meta");
      const archiveStore = tx.objectStore("archivedLegacy");

      const [liveDefs, liveInsts, liveWork, liveTimers, liveReceipts, liveJournal, liveMeta] = await Promise.all([
        reqPromise(defStore.getAll()),
        reqPromise(instStore.getAll()),
        reqPromise(workStore.getAll()),
        reqPromise(timerStore.getAll()),
        reqPromise(receiptStore.getAll()),
        reqPromise(journalStore.getAll()),
        reqPromise(metaStore.getAll()),
      ]);
      const liveFingerprint = computeSnapshotFingerprint({
        definitions: liveDefs,
        instances: liveInsts,
        workItems: liveWork,
        timers: liveTimers,
        receipts: liveReceipts,
        journal: liveJournal,
        definitionVersionSeq: extractDefinitionVersionSeq(liveDefs, liveMeta),
      });

      if (liveFingerprint !== expectedFingerprint) {
        tx.abort();
        try {
          await done;
        } catch {
          // Expected abort on concurrent change; retry
        }
        continue;
      }

      const nowMs = Date.now();
      const maxVersionByProcess = new Map();
      for (const def of activeUpserts.definitions) {
        defStore.put(def);
        if (def?.processId && Number.isSafeInteger(def.version) && def.version > 0) {
          const prevMax = maxVersionByProcess.get(def.processId) ?? 0;
          if (def.version > prevMax) maxVersionByProcess.set(def.processId, def.version);
        }
      }
      for (const seqEntry of definitionVersionSeq) {
        if (seqEntry?.processId && Number.isSafeInteger(seqEntry.lastVersion) && seqEntry.lastVersion > 0) {
          const prevMax = maxVersionByProcess.get(seqEntry.processId) ?? 0;
          if (seqEntry.lastVersion > prevMax) maxVersionByProcess.set(seqEntry.processId, seqEntry.lastVersion);
        }
      }
      for (const [procId, maxVer] of maxVersionByProcess.entries()) {
        const seqKey = makeDefinitionSeqKey(procId);
        const curSeq = await reqPromise(metaStore.get(seqKey));
        const prev = Number.isSafeInteger(curSeq?.lastVersion) ? curSeq.lastVersion : 0;
        let liveDefMax = 0;
        for (const d of liveDefs) {
          if (d?.processId === procId && Number.isSafeInteger(d.version) && d.version > liveDefMax) {
            liveDefMax = d.version;
          }
        }
        const mergedMax = Math.max(prev, liveDefMax, maxVer);
        if (mergedMax > prev) {
          metaStore.put({
            key: seqKey,
            processId: procId,
            lastVersion: mergedMax,
            updatedAtMs: nowMs,
          });
        }
      }
      const replaceSet = new Set(replaceInstanceUnitIds);
      if (replaceInstanceUnitIds.length > 0) {
        for (const instId of replaceInstanceUnitIds) {
          instStore.delete(instId);
          const oldWorkKeys = await reqPromise(workStore.index("by_instance").getAllKeys(instId));
          for (const k of oldWorkKeys) workStore.delete(k);
          const oldTimerKeys = await reqPromise(timerStore.index("by_instance").getAllKeys(instId));
          for (const k of oldTimerKeys) timerStore.delete(k);
          const oldJournalKeys = await reqPromise(journalStore.index("by_instance").getAllKeys(instId));
          for (const k of oldJournalKeys) journalStore.delete(k);
        }
        for (const r of liveReceipts) {
          if (typeof r?.instanceId === "string" && replaceSet.has(r.instanceId)) {
            if (typeof r?.key === "string") receiptStore.delete(r.key);
            if (typeof r?.commandId === "string" && r.commandId.length > 0) {
              receiptStore.delete(makeReceiptKey(r.instanceId, r.commandId));
            }
          }
        }
      }
      for (const inst of activeUpserts.instances) {
        instStore.put(inst);
        if (!replaceSet.has(inst.instance_id)) {
          const oldWorkKeys = await reqPromise(workStore.index("by_instance").getAllKeys(inst.instance_id));
          for (const k of oldWorkKeys) workStore.delete(k);
          const oldTimerKeys = await reqPromise(timerStore.index("by_instance").getAllKeys(inst.instance_id));
          for (const k of oldTimerKeys) timerStore.delete(k);
        }
      }
      for (const w of activeUpserts.workItems) {
        workStore.put(w);
      }
      for (const t of activeUpserts.timers) {
        timerStore.put(t);
      }
      for (const r of activeUpserts.receipts) {
        receiptStore.put(r);
      }
      for (const j of activeUpserts.journal) {
        journalStore.put(j);
      }
      for (const entry of archiveEntries) {
        archiveStore.put(entry);
      }

      await done;
      this.notify("backup-imported", {
        definitions: inspection.counts.definitions,
        instances: inspection.counts.instances,
        archivedDefinitions: inspection.legacyArchiveCounts.definitions,
      });

      return {
        definitions: inspection.counts.definitions,
        instances: inspection.counts.instances,
        journal: inspection.counts.journal,
        archivedDefinitions: inspection.legacyArchiveCounts.definitions,
        archivedInstances: inspection.legacyArchiveCounts.instances,
        unchangedCount: inspection.unchangedCount,
        conflicts: inspection.conflicts.length,
      };
    }

    throw createStructuredError(
      "backup-conflict",
      "Concurrent storage updates prevented backup restore from completing after retries",
    );
  }

  /**
   * Clears all stores. Intended strictly for isolated test/selftest databases.
   */
  async clearAll() {
    const db = await this.open();
    const tx = db.transaction(ALL_STORES, "readwrite");
    const done = txDone(tx);
    for (const name of ALL_STORES) tx.objectStore(name).clear();
    await done;
    this.notify("cleared", {});
  }
}
