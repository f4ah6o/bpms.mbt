/**
 * Shared atomic storage contract, neutral constants, raw UTF-8 SHA-256 classification,
 * safe backup@1 validation/merge, and MemoryBpmsStore reference implementation.
 */
import { SUPPORTED_IR_VERSION, adaptCanonicalProcessIr, inspectBpmnXml } from "./bpmn-parser.mjs";

export const PRODUCTION_DB_NAME = "bpms_mbt_v1";
export const DB_SCHEMA_VERSION = 5;
export const PRODUCTION_CHANNEL_NAME = "bpms-mbt-sync";

export const SELFTEST_DB_NAME = "bpms_mbt_selftest_v2";
export const SELFTEST_CHANNEL_NAME = "bpms-selftest-v2";

export const BACKUP_FORMAT = "bpms.mbt/backup@1";
export const LEGACY_ARCHIVE_FORMAT = "bpms.mbt/legacy-archive@1";

export const MIGRATION_META_KEY = "migration_v2";
export const MIGRATION_V3_META_KEY = "migration_v3_receipt_keys";
export const MIGRATION_V4_META_KEY = "migration_v4_journal_index";
export const MIGRATION_V5_META_KEY = "migration_v5_workitems_indexes";
export const DEFINITION_VERSION_SEQ_PREFIX = "def_version_seq::";
export const QUARANTINE_REASON = "previous-sample-fingerprint-match";

export function makeDefinitionSeqKey(processId) {
  return `${DEFINITION_VERSION_SEQ_PREFIX}${processId}`;
}

/**
 * Extracts per-process definition version high-water marks strictly from
 * `def_version_seq::*` meta entries and active definitions (never exporting
 * unrelated internal `meta` keys). Preserves counters even when 0 definitions
 * remain for a process.
 */
export function extractDefinitionVersionSeq(definitions, metaRecords) {
  const maxByProcess = new Map();
  for (const rec of metaRecords ?? []) {
    if (!isPlainObject(rec)) continue;
    if (typeof rec.key !== "string" || !rec.key.startsWith(DEFINITION_VERSION_SEQ_PREFIX)) continue;
    const keyProcessId = rec.key.slice(DEFINITION_VERSION_SEQ_PREFIX.length);
    if (!keyProcessId) continue;
    if (typeof rec.processId === "string" && rec.processId.length > 0 && rec.processId !== keyProcessId) {
      continue;
    }
    const processId = keyProcessId;
    if (Number.isSafeInteger(rec.lastVersion) && rec.lastVersion >= 1) {
      const prev = maxByProcess.get(processId) ?? 0;
      if (rec.lastVersion > prev) maxByProcess.set(processId, rec.lastVersion);
    }
  }
  for (const def of definitions ?? []) {
    if (!isPlainObject(def)) continue;
    if (
      typeof def.processId === "string" &&
      def.processId.length > 0 &&
      Number.isSafeInteger(def.version) &&
      def.version >= 1
    ) {
      const prev = maxByProcess.get(def.processId) ?? 0;
      if (def.version > prev) maxByProcess.set(def.processId, def.version);
    }
  }
  return Array.from(maxByProcess.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([processId, lastVersion]) => ({ processId, lastVersion }));
}

/**
 * Unambiguously encodes a `(instanceId, commandId)` pair as a JSON 2-string array.
 * Rejects non-string or empty IDs rather than silently producing ambiguous keys.
 */
export function makeReceiptKey(instanceId, commandId) {
  if (
    typeof instanceId !== "string" ||
    instanceId.length === 0 ||
    typeof commandId !== "string" ||
    commandId.length === 0
  ) {
    throw createStructuredError(
      "invalid-receipt-key",
      "Receipt instanceId and commandId must be non-empty strings",
      {
        instanceIdType: typeof instanceId,
        commandIdType: typeof commandId,
      },
    );
  }
  return JSON.stringify([instanceId, commandId]);
}

/**
 * Decodes a canonical JSON 2-string array receipt key.
 * Returns `null` for legacy `instanceId::commandId` keys or any non-canonical format.
 */
export function parseReceiptKey(key) {
  if (typeof key !== "string" || !key.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(key);
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === "string" &&
      typeof parsed[1] === "string"
    ) {
      return { instanceId: parsed[0], commandId: parsed[1] };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifies that a stored receipt record's own `instanceId` and `commandId` match
 * the requested pair verbatim so cross-instance receipt leakage is impossible.
 */
export function matchesReceiptIdentity(record, instanceId, commandId) {
  return (
    isPlainObject(record) &&
    typeof record.instanceId === "string" &&
    typeof record.commandId === "string" &&
    record.instanceId === instanceId &&
    record.commandId === commandId
  );
}

/**
 * Pure planner for migrating legacy receipt keys to canonical JSON 2-string array keys.
 * Reconstructs every key strictly from `record.instanceId` and `record.commandId`
 * (never splitting `record.key`). Rejects missing identities, key/identity mismatches,
 * and distinct conflicting receipts for the same pair without overwriting or fabricating data.
 */
export function planReceiptKeyMigration(rawReceipts) {
  const diagnostics = [];
  const byNewKey = new Map();
  const serializedByNewKey = new Map();
  const keysToDelete = new Set();
  let migratedCount = 0;
  let unchangedCount = 0;

  for (let i = 0; i < (rawReceipts ?? []).length; i += 1) {
    const rec = rawReceipts[i];
    if (!isPlainObject(rec)) {
      diagnostics.push({
        code: "receipt-invalid-record",
        index: i,
        key: null,
        reason: `receipts[${i}] must be a plain object`,
      });
      continue;
    }
    if (
      typeof rec.instanceId !== "string" ||
      rec.instanceId.length === 0 ||
      typeof rec.commandId !== "string" ||
      rec.commandId.length === 0
    ) {
      diagnostics.push({
        code: "receipt-missing-identity",
        index: i,
        key: typeof rec.key === "string" ? rec.key : null,
        reason: `receipts[${i}] is missing non-empty string instanceId or commandId`,
      });
      continue;
    }

    const canonicalKey = makeReceiptKey(rec.instanceId, rec.commandId);
    const legacyKey = `${rec.instanceId}::${rec.commandId}`;
    const existingKey = rec.key;

    if (existingKey !== undefined) {
      if (typeof existingKey !== "string" || existingKey.length === 0) {
        diagnostics.push({
          code: "receipt-invalid-key",
          index: i,
          key: existingKey,
          instanceId: rec.instanceId,
          commandId: rec.commandId,
          reason: `receipts[${i}] has non-string or empty key`,
        });
        continue;
      }
      const parsed = parseReceiptKey(existingKey);
      if (parsed && (parsed.instanceId !== rec.instanceId || parsed.commandId !== rec.commandId)) {
        diagnostics.push({
          code: "receipt-key-identity-mismatch",
          index: i,
          key: existingKey,
          instanceId: rec.instanceId,
          commandId: rec.commandId,
          reason: `receipts[${i}] canonical key ${existingKey} disagrees with stored (instanceId=${rec.instanceId}, commandId=${rec.commandId})`,
        });
        continue;
      }
      if (existingKey !== canonicalKey && existingKey !== legacyKey) {
        diagnostics.push({
          code: "receipt-key-unexpected-format",
          index: i,
          key: existingKey,
          instanceId: rec.instanceId,
          commandId: rec.commandId,
          reason: `receipts[${i}] key "${existingKey}" does not match canonical or legacy encoding for (${rec.instanceId}, ${rec.commandId})`,
        });
        continue;
      }
    }

    const normalized = {
      ...structuredClone(rec),
      key: canonicalKey,
    };
    const serialized = canonicalJson(normalized);

    if (byNewKey.has(canonicalKey)) {
      if (serializedByNewKey.get(canonicalKey) !== serialized) {
        diagnostics.push({
          code: "receipt-duplicate-conflict",
          index: i,
          key: canonicalKey,
          instanceId: rec.instanceId,
          commandId: rec.commandId,
          reason: `Conflicting receipts exist for (${rec.instanceId}, ${rec.commandId}); refusing to overwrite`,
        });
        continue;
      }
      if (typeof existingKey === "string" && existingKey !== canonicalKey) {
        keysToDelete.add(existingKey);
        migratedCount += 1;
      }
      continue;
    }

    byNewKey.set(canonicalKey, normalized);
    serializedByNewKey.set(canonicalKey, serialized);
    if (typeof existingKey === "string" && existingKey !== canonicalKey) {
      keysToDelete.add(existingKey);
      migratedCount += 1;
    } else if (existingKey === canonicalKey) {
      unchangedCount += 1;
    } else {
      migratedCount += 1;
    }
  }

  return {
    ok: diagnostics.length === 0,
    diagnostics,
    records: Array.from(byNewKey.values()),
    keysToDelete: Array.from(keysToDelete),
    migratedCount,
    unchangedCount,
  };
}

/**
 * Computes the next strictly monotonic version number and unique definitionVersionId
 * for a process using both existing stored definitions and the persisted per-process
 * high-water mark so deletions, rollbacks, or restored gaps never reuse versions.
 */
export function allocateNextDefinitionRecord(existingDefinitions, seqRecord, payload) {
  const { processId, xmlDigest, name, xml, ir, runtimeVersion, deployedAtMs } = payload;
  let maxExisting = 0;
  const takenIds = new Set();
  for (const def of existingDefinitions ?? []) {
    if (typeof def?.definitionVersionId === "string") {
      takenIds.add(def.definitionVersionId);
    }
    if (def?.processId === processId && Number.isSafeInteger(def.version) && def.version > maxExisting) {
      maxExisting = def.version;
    }
  }
  const seqLast =
    Number.isSafeInteger(seqRecord?.lastVersion) && seqRecord.lastVersion > 0 ? seqRecord.lastVersion : 0;
  const baseMax = Math.max(maxExisting, seqLast);
  if (baseMax >= Number.MAX_SAFE_INTEGER) {
    throw createStructuredError(
      "definition-version-overflow",
      `Definition version counter for process "${processId}" reached Number.MAX_SAFE_INTEGER`,
      { processId, currentMax: baseMax },
    );
  }
  let versionNumber = baseMax + 1;
  const digestPrefix = String(xmlDigest ?? "").slice(0, 8);
  let definitionVersionId = `${processId}@v${versionNumber}-${digestPrefix}`;
  while (takenIds.has(definitionVersionId)) {
    if (versionNumber >= Number.MAX_SAFE_INTEGER) {
      throw createStructuredError(
        "definition-version-overflow",
        `Definition version counter for process "${processId}" overflowed Number.MAX_SAFE_INTEGER`,
        { processId, currentMax: versionNumber },
      );
    }
    versionNumber += 1;
    definitionVersionId = `${processId}@v${versionNumber}-${digestPrefix}`;
  }
  const record = {
    definitionVersionId,
    processId,
    name,
    version: versionNumber,
    digest: xmlDigest,
    xmlDigest,
    xml,
    ir,
    runtimeVersion,
    deployedAtMs,
  };
  const nextSeqRecord = {
    key: makeDefinitionSeqKey(processId),
    processId,
    lastVersion: versionNumber,
    updatedAtMs: deployedAtMs,
  };
  return { record, nextSeqRecord };
}

/**
 * Neutral SHA-256 fingerprint (raw UTF-8 bytes) used to identify and safely
 * quarantine records created from the previous default sample XML.
 */
export const LEGACY_DEMO_XML_SHA256 =
  "7d040ce51b47da6a70ce6be9ed89fe59d13ab53295ebc12293c14164d2747438";

export const ACTIVE_STORES = Object.freeze([
  "definitions",
  "instances",
  "workItems",
  "timers",
  "receipts",
  "journal",
]);

export const ALL_STORES = Object.freeze([
  ...ACTIVE_STORES,
  "meta",
  "archivedLegacy",
]);

export const STORE_KEY_PATHS = Object.freeze({
  definitions: "definitionVersionId",
  instances: "instance_id",
  workItems: "key",
  timers: "key",
  receipts: "key",
  journal: "key",
  meta: "key",
  archivedLegacy: "key",
});

export function createEmptyCounts() {
  return {
    definitions: 0,
    instances: 0,
    workItems: 0,
    timers: 0,
    receipts: 0,
    journal: 0,
  };
}

export function createEmptySnapshot() {
  return {
    definitions: [],
    instances: [],
    workItems: [],
    timers: [],
    receipts: [],
    journal: [],
  };
}

export function createStructuredError(code, message, details = undefined) {
  const err = new Error(message);
  err.code = code;
  if (details !== undefined) err.details = details;
  return err;
}

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export const PAYLOAD_HASH_VERSION = "sha256-v1";
const LEGACY_FNV_HASH_RE = /^[0-9a-f]{8}:\d+$/;

export function isLegacyPayloadHash(hash) {
  return typeof hash === "string" && LEGACY_FNV_HASH_RE.test(hash);
}

/**
 * Legacy 32-bit FNV-1a payload hash retained for synchronous snapshot
 * fingerprinting and backward-compatible verification of pre-existing receipts.
 * New command receipts use `hashCommandPayload` (SHA-256 over canonical JSON).
 */
export function hashPayload(value) {
  const json = canonicalJson(value ?? null);
  let h = 2166136261;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0") + ":" + json.length;
}

/**
 * Computes versioned SHA-256 (`sha256-v1:<64-hex>`) over canonical JSON UTF-8 bytes.
 * Always compute outside IndexedDB transactions to avoid premature tx auto-commit.
 */
export async function hashCommandPayload(value) {
  const json = canonicalJson(value ?? null);
  const digest = await sha256HexUtf8(json);
  return `${PAYLOAD_HASH_VERSION}:${digest}`;
}

export function detectPayloadHashVersion(hash) {
  if (isLegacyPayloadHash(hash)) return "fnv1a-32";
  if (typeof hash === "string" && hash.startsWith(`${PAYLOAD_HASH_VERSION}:`)) {
    return PAYLOAD_HASH_VERSION;
  }
  return null;
}

/**
 * Compares a persisted receipt hash against an incoming command's SHA-256 hash,
 * falling back to legacy 32-bit FNV-1a comparison ONLY when the persisted receipt
 * was recorded in the legacy `<8-hex>:<len>` format (never fabricating SHA-256
 * for unstored historical payloads).
 */
export function matchesReceiptPayloadHash(existingHash, incomingHash, legacyIncomingHash = null) {
  if (typeof existingHash !== "string" || existingHash.length === 0) return false;
  if (existingHash === incomingHash) return true;
  if (isLegacyPayloadHash(existingHash) && typeof legacyIncomingHash === "string") {
    return existingHash === legacyIncomingHash;
  }
  return false;
}

/**
 * Computes lowercase hex SHA-256 over the exact raw UTF-8 bytes of `rawText`.
 * Performs NO trimming, NO newline conversion, and NO re-serialization.
 */
export async function sha256HexUtf8(rawText) {
  if (typeof rawText !== "string") {
    throw new TypeError("Expected raw XML string for SHA-256 calculation");
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== "function") {
    throw createStructuredError(
      "crypto-unavailable",
      "Web Crypto subtle.digest is required for SHA-256 verification",
    );
  }
  const bytes = new TextEncoder().encode(rawText);
  const digestBuf = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digestBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Resolves the digest set used for quarantine matching.
 * `testLegacyDigests` is strictly a per-call test option; there is no global override.
 */
export function resolveLegacyDigestSet(testLegacyDigests) {
  if (testLegacyDigests === undefined) {
    return new Set([LEGACY_DEMO_XML_SHA256]);
  }
  const set = new Set();
  for (const digest of testLegacyDigests) {
    if (typeof digest === "string" && /^[0-9a-f]{64}$/i.test(digest.trim())) {
      set.add(digest.trim().toLowerCase());
    }
  }
  return set;
}

export function getRecordPrimaryKey(storeName, record) {
  if (!isPlainObject(record)) return undefined;
  const keyPath = STORE_KEY_PATHS[storeName];
  if (!keyPath) return undefined;
  const value = record[keyPath];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function makeArchiveKey(storeName, recordId) {
  return `${storeName}::${recordId}`;
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  const parts = [];
  for (const k of keys) {
    const desc = Object.getOwnPropertyDescriptor(value, k);
    if (!desc || !Object.hasOwn(desc, "value") || desc.value === undefined) continue;
    parts.push(`${JSON.stringify(k)}:${canonicalJson(desc.value)}`);
  }
  return `{${parts.join(",")}}`;
}

export function computeSnapshotFingerprint(snapshot) {
  const defIds = (snapshot.definitions ?? [])
    .map((d) => `${d.definitionVersionId}:${typeof d.xml === "string" ? hashPayload(d.xml) : "non-string"}`)
    .sort();
  const insts = (snapshot.instances ?? [])
    .map((i) => `${i.instance_id}:${i.revision}:${i.definition_version_id}`)
    .sort();
  const workKeys = (snapshot.workItems ?? [])
    .map((w) => `${w.key ?? `${w.instance_id}::${w.activation_id}`}:${w.status}:${w.assignee ?? ""}`)
    .sort();
  const timerKeys = (snapshot.timers ?? [])
    .map((t) => `${t.key ?? `${t.instance_id}::${t.timer_id}`}:${t.status}:${t.due_at_ms}`)
    .sort();
  const receiptKeys = (snapshot.receipts ?? [])
    .map((r) => {
      if (typeof r?.instanceId === "string" && r.instanceId.length > 0 && typeof r?.commandId === "string" && r.commandId.length > 0) {
        return makeReceiptKey(r.instanceId, r.commandId);
      }
      return typeof r?.key === "string" ? r.key : "";
    })
    .sort();
  const journalKeys = (snapshot.journal ?? [])
    .map((j) => j.key ?? `${j.instance_id}::${String(j.revision).padStart(8, "0")}`)
    .sort();
  const defSeqKeys = (snapshot.definitionVersionSeq ?? [])
    .map((s) => `${s.processId}:${s.lastVersion}`)
    .sort();
  return hashPayload({ defIds, insts, workKeys, timerKeys, receiptKeys, journalKeys, defSeqKeys });
}

/**
 * Recomputes raw UTF-8 SHA-256 digests from each definition's `xml` string.
 * Never trusts stored `def.digest` or short suffixes.
 */
export async function computeDefinitionDigests(definitions) {
  const digestByDefId = new Map();
  const unverifiableIds = new Set();
  for (const def of definitions ?? []) {
    const defId = getRecordPrimaryKey("definitions", def);
    if (!defId) continue;
    if (typeof def.xml !== "string") {
      unverifiableIds.add(defId);
      continue;
    }
    const digest = await sha256HexUtf8(def.xml);
    digestByDefId.set(defId, digest);
  }
  return { digestByDefId, unverifiableIds };
}

/**
 * Classifies records into quarantined vs. active partitions.
 * Matches linked rows strictly by exact instance ID set (never by composite key prefix).
 */
export function classifySnapshotForQuarantine(
  snapshot,
  digestByDefId,
  legacyDigestSet,
  unverifiableIds = new Set(),
) {
  const quarantinedDefIds = new Set();
  const quarantinedInstanceIds = new Set();
  const archivedRecords = createEmptySnapshot();
  const activeRecords = createEmptySnapshot();
  const archivedCounts = createEmptyCounts();
  const warnings = [];

  for (const def of snapshot.definitions ?? []) {
    const defId = getRecordPrimaryKey("definitions", def);
    if (!defId) {
      warnings.push("Skipping definition without valid definitionVersionId");
      continue;
    }
    if (unverifiableIds.has(defId)) {
      warnings.push(`Definition ${defId} has non-string xml; preserved in active store`);
      activeRecords.definitions.push(def);
      continue;
    }
    const digest = digestByDefId.get(defId);
    if (digest && legacyDigestSet.has(digest)) {
      quarantinedDefIds.add(defId);
      archivedRecords.definitions.push(def);
      archivedCounts.definitions += 1;
    } else {
      activeRecords.definitions.push(def);
    }
  }

  for (const inst of snapshot.instances ?? []) {
    const instId = getRecordPrimaryKey("instances", inst);
    if (!instId) {
      warnings.push("Instance record missing valid instance_id; preserved");
      activeRecords.instances.push(inst);
      continue;
    }
    if (
      typeof inst.definition_version_id === "string" &&
      quarantinedDefIds.has(inst.definition_version_id)
    ) {
      quarantinedInstanceIds.add(instId);
      archivedRecords.instances.push(inst);
      archivedCounts.instances += 1;
    } else {
      activeRecords.instances.push(inst);
    }
  }

  for (const item of snapshot.workItems ?? []) {
    if (typeof item.instance_id === "string" && quarantinedInstanceIds.has(item.instance_id)) {
      archivedRecords.workItems.push(item);
      archivedCounts.workItems += 1;
    } else {
      activeRecords.workItems.push(item);
    }
  }

  for (const timer of snapshot.timers ?? []) {
    if (typeof timer.instance_id === "string" && quarantinedInstanceIds.has(timer.instance_id)) {
      archivedRecords.timers.push(timer);
      archivedCounts.timers += 1;
    } else {
      activeRecords.timers.push(timer);
    }
  }

  for (const receipt of snapshot.receipts ?? []) {
    if (typeof receipt.instanceId === "string" && quarantinedInstanceIds.has(receipt.instanceId)) {
      archivedRecords.receipts.push(receipt);
      archivedCounts.receipts += 1;
    } else {
      activeRecords.receipts.push(receipt);
    }
  }

  for (const entry of snapshot.journal ?? []) {
    if (typeof entry.instance_id === "string" && quarantinedInstanceIds.has(entry.instance_id)) {
      archivedRecords.journal.push(entry);
      archivedCounts.journal += 1;
    } else {
      activeRecords.journal.push(entry);
    }
  }

  return {
    quarantinedDefIds,
    quarantinedInstanceIds,
    archivedRecords,
    activeRecords,
    archivedCounts,
    warnings,
  };
}

/**
 * Reconstructs `workItems` and `timers` index rows from `instance.work_items` and `instance.timers`.
 */
export function deriveIndexRecordsFromInstance(instance) {
  const workItems = [];
  const timers = [];
  const instId = instance?.instance_id;
  if (typeof instId !== "string" || !instId) return { workItems, timers };

  if (Array.isArray(instance.work_items)) {
    for (const raw of instance.work_items) {
      if (!isPlainObject(raw)) continue;
      const itemId = raw.activation_id ?? raw.work_item_id ?? raw.id ?? raw.key;
      if (typeof itemId !== "string" || !itemId) continue;
      const key = typeof raw.key === "string" && raw.key.length > 0 ? raw.key : `${instId}::${itemId}`;
      workItems.push({
        ...structuredClone(raw),
        key,
        instance_id: typeof raw.instance_id === "string" ? raw.instance_id : instId,
      });
    }
  }

  if (Array.isArray(instance.timers)) {
    for (const raw of instance.timers) {
      if (!isPlainObject(raw)) continue;
      const timerId = raw.timer_id ?? raw.timerId ?? raw.id ?? raw.key;
      if (typeof timerId !== "string" || !timerId) continue;
      const key = typeof raw.key === "string" && raw.key.length > 0 ? raw.key : `${instId}::${timerId}`;
      timers.push({
        ...structuredClone(raw),
        key,
        instance_id: typeof raw.instance_id === "string" ? raw.instance_id : instId,
      });
    }
  }

  return { workItems, timers };
}

/**
 * Resolves initial library definition deployment without duplicating identical XML
 * or overwriting user definitions on ID collision.
 */
export function resolveInitialLibraryDeployment({
  initialDef,
  initialDigest,
  existingDefinitions,
  existingDigestByDefId,
}) {
  if (!initialDef) {
    return { action: "none", definition: null };
  }
  const baseId = initialDef.definitionVersionId;
  if (typeof baseId !== "string" || !baseId) {
    throw createStructuredError("invalid-initial-definition", "Initial definition is missing definitionVersionId");
  }

  for (const existing of existingDefinitions) {
    const existingId = existing.definitionVersionId;
    if (
      existingDigestByDefId.get(existingId) === initialDigest &&
      (!initialDef.processId || existing.processId === initialDef.processId)
    ) {
      return { action: "skip-existing-digest", definition: existing };
    }
  }

  const takenIds = new Set(existingDefinitions.map((d) => d.definitionVersionId));
  if (!takenIds.has(baseId)) {
    return { action: "deploy", definition: structuredClone(initialDef) };
  }

  const processId = initialDef.processId || "library_batch_reservation";
  let version = (typeof initialDef.version === "number" ? initialDef.version : 1) + 1;
  const suffix = initialDigest.slice(0, 8);
  let candidateId = `${processId}@v${version}-${suffix}`;
  while (takenIds.has(candidateId)) {
    version += 1;
    candidateId = `${processId}@v${version}-${suffix}`;
  }
  const renamed = {
    ...structuredClone(initialDef),
    definitionVersionId: candidateId,
    version,
  };
  return { action: "deploy-renamed", definition: renamed, collidedWithId: baseId };
}

export function buildArchiveEntries(archivedRecords, nowMs = Date.now(), reason = QUARANTINE_REASON) {
  const entries = [];
  for (const storeName of ACTIVE_STORES) {
    for (const record of archivedRecords[storeName] ?? []) {
      const id = getRecordPrimaryKey(storeName, record);
      if (!id) continue;
      entries.push({
        key: makeArchiveKey(storeName, id),
        store: storeName,
        record: structuredClone(record),
        archivedAtMs: nowMs,
        reason,
      });
    }
  }
  return entries;
}

export function summarizeArchivedEntries(entries) {
  const counts = createEmptyCounts();
  let total = 0;
  for (const entry of entries ?? []) {
    if (entry && typeof entry.store === "string" && entry.store in counts) {
      counts[entry.store] += 1;
      total += 1;
    }
  }
  return { total, counts };
}

export function buildLegacyArchiveExport(entries, exportedAtMs = Date.now()) {
  const summary = summarizeArchivedEntries(entries);
  const out = {
    format: LEGACY_ARCHIVE_FORMAT,
    exportedAtMs,
    total: summary.total,
    counts: summary.counts,
    ...createEmptySnapshot(),
  };
  for (const entry of entries ?? []) {
    if (entry && typeof entry.store === "string" && entry.store in out) {
      out[entry.store].push(structuredClone(entry.record));
    }
  }
  return out;
}

function createInvalidBackupInspection(
  errors,
  {
    format = null,
    warnings = [],
    duplicates = [],
    conflicts = [],
    missingReferences = [],
    definitionDiagnostics = [],
    receiptDiagnostics = [],
    versionCollisions = [],
  } = {},
) {
  return {
    ok: false,
    format,
    errors,
    warnings,
    counts: createEmptyCounts(),
    legacyArchiveCounts: createEmptyCounts(),
    unchangedCount: 0,
    duplicates,
    conflicts,
    missingReferences,
    definitionDiagnostics,
    receiptDiagnostics,
    versionCollisions,
    plan: null,
  };
}

const RUNTIME_SNAPSHOT_MARKER_KEYS = [
  "status",
  "work_items",
  "timers",
  "tokens",
  "active_nodes",
  "variables",
];

function describeJournalRevision(rev) {
  if (typeof rev === "number") {
    if (Number.isNaN(rev)) return "invalid:nan";
    if (!Number.isFinite(rev)) return "invalid:non-finite";
    if (!Number.isSafeInteger(rev)) return "invalid:non-integer";
    if (rev < 0) return "invalid:negative";
    return rev === 0 ? 0 : rev;
  }
  if (rev === null) return "invalid:null";
  if (rev === undefined) return "invalid:undefined";
  if (typeof rev === "string") return "invalid:string";
  return "invalid:other";
}

function sortJournalRevisions(revs) {
  return revs.slice().sort((a, b) => {
    const aNum = typeof a === "number";
    const bNum = typeof b === "number";
    if (aNum && bNum) return a - b;
    if (aNum) return -1;
    if (bNum) return 1;
    return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  });
}

/**
 * Shared pure consistency validator for a saved command receipt's `response` against its
 * associated parent `instance` and retained `journal` entries.
 *
 * Contract across supported formats:
 * - `receipt.response` must be a plain object.
 * - Runtime responses (`response.instance` present, or `requireInstance: true`, or runtime
 *   envelope carrying `transitions`):
 *   - `response.instance` must be a plain object.
 *   - `response.instance.instance_id` must be a non-empty string matching both `receipt.instanceId`
 *     and `parentInstance.instance_id`.
 *   - `response.instance.definition_version_id`, when present (or when `response.instance` is a
 *     runtime snapshot carrying runtime fields while `parentInstance.definition_version_id` is set),
 *     must be a non-empty string matching `parentInstance.definition_version_id`.
 *     Minimal legacy receipts `{ instance: { instance_id, revision }, transitions: [] }` that omit
 *     runtime snapshot fields remain backward-compatible when `definition_version_id` is omitted.
 *   - `response.instance.revision` must be a safe non-negative integer `<= parentInstance.revision`
 *     (never future, never non-integer/negative; older historical revisions are preserved).
 *   - Command journal matching (MoonBit kernel emits at most one `journal_entry` per committed
 *     `(instance_id, command_id)`):
 *     - Distinguishes omitted/empty journal (`[]`) from lookup failures (`journalLookupStatus: "failed"`,
 *       `journalLookupError`, or non-array `journalEntries`).
 *     - 0 matching entries: valid (legacy backup or store-direct commit without journal).
 *     - 1 matching entry: `revision` must be a valid safe non-negative integer equal to
 *       `response.instance.revision` (otherwise `receipt-response-journal-invalid-revision` or
 *       `receipt-response-journal-mismatch`).
 *     - >=2 matching entries: rejected order-independently as `receipt-response-journal-duplicate`
 *       (never picking first/last row and never silently skipping validation).
 * - Store-direct custom responses (no `instance`, no `transitions`, `requireInstance: false`):
 *   - Allowed unless top-level `response.instanceId` / `response.commandId` contradicts the receipt.
 *
 * Diagnostics never include response variables, payloads, raw invalid values, or PII.
 */
export function validateReceiptResponseConsistency(
  receipt,
  parentInstance,
  journalEntries = [],
  {
    storeName = "receipts",
    requireInstance = false,
    journalLookupStatus = undefined,
    journalLookupError = undefined,
  } = {},
) {
  const diagnostics = [];
  const receiptInstanceId = typeof receipt?.instanceId === "string" ? receipt.instanceId : "";
  const receiptCommandId = typeof receipt?.commandId === "string" ? receipt.commandId : "";
  const parentInstId = typeof parentInstance?.instance_id === "string" ? parentInstance.instance_id : "";

  const pushDiag = (code, field, reason, extra = undefined) => {
    diagnostics.push({
      store: storeName,
      instanceId: receiptInstanceId,
      commandId: receiptCommandId,
      code,
      field,
      reason,
      ...(extra ?? {}),
    });
  };

  if (!isPlainObject(receipt?.response)) {
    pushDiag(
      "receipt-response-invalid",
      "response",
      `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" has a non-object response`,
    );
    return { ok: false, diagnostics };
  }

  const response = receipt.response;
  const hasInstanceField = Object.hasOwn(response, "instance");

  if (!hasInstanceField) {
    if (requireInstance || Object.hasOwn(response, "transitions")) {
      pushDiag(
        "receipt-response-instance-missing",
        "response.instance",
        `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" is missing response.instance`,
      );
      return { ok: false, diagnostics };
    }
    // Store-direct custom response (without `instance` or `transitions`): validate explicit IDs if present
    if (Object.hasOwn(response, "instanceId")) {
      if (typeof response.instanceId !== "string" || response.instanceId.length === 0) {
        pushDiag(
          "receipt-response-instance-invalid",
          "response.instanceId",
          `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" has invalid response.instanceId`,
        );
      } else if (response.instanceId !== receiptInstanceId) {
        pushDiag(
          "receipt-response-instance-mismatch",
          "response.instanceId",
          `Receipt response.instanceId "${response.instanceId}" does not match receipt instance "${receiptInstanceId}"`,
        );
      }
    }
    if (Object.hasOwn(response, "commandId")) {
      if (typeof response.commandId !== "string" || response.commandId.length === 0) {
        pushDiag(
          "receipt-response-command-invalid",
          "response.commandId",
          `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" has invalid response.commandId`,
        );
      } else if (response.commandId !== receiptCommandId) {
        pushDiag(
          "receipt-response-command-mismatch",
          "response.commandId",
          `Receipt response.commandId "${response.commandId}" does not match receipt command "${receiptCommandId}"`,
        );
      }
    }
    return { ok: diagnostics.length === 0, diagnostics };
  }

  const respInst = response.instance;
  if (!isPlainObject(respInst)) {
    pushDiag(
      "receipt-response-invalid",
      "response.instance",
      `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" has a non-object response.instance`,
    );
    return { ok: false, diagnostics };
  }

  // 1. instance_id must be present and match both receipt and parent instance
  if (typeof respInst.instance_id !== "string" || respInst.instance_id.length === 0) {
    pushDiag(
      "receipt-response-instance-missing",
      "response.instance.instance_id",
      `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" is missing response.instance.instance_id`,
    );
  } else if (
    respInst.instance_id !== receiptInstanceId ||
    (parentInstId.length > 0 && respInst.instance_id !== parentInstId)
  ) {
    pushDiag(
      "receipt-response-instance-mismatch",
      "response.instance.instance_id",
      `Receipt response.instance.instance_id "${respInst.instance_id}" does not match parent instance "${parentInstId || receiptInstanceId}"`,
    );
  }

  // 2. definition_version_id must match parent's pinned definition when present or on runtime snapshots
  const parentDefId =
    typeof parentInstance?.definition_version_id === "string" &&
    parentInstance.definition_version_id.length > 0
      ? parentInstance.definition_version_id
      : null;
  const isRuntimeSnapshot = RUNTIME_SNAPSHOT_MARKER_KEYS.some((k) => Object.hasOwn(respInst, k));

  if (Object.hasOwn(respInst, "definition_version_id")) {
    if (typeof respInst.definition_version_id !== "string" || respInst.definition_version_id.length === 0) {
      pushDiag(
        "receipt-response-definition-invalid",
        "response.instance.definition_version_id",
        `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" has invalid response.instance.definition_version_id`,
      );
    } else if (parentDefId && respInst.definition_version_id !== parentDefId) {
      pushDiag(
        "receipt-response-definition-mismatch",
        "response.instance.definition_version_id",
        `Receipt response.instance.definition_version_id "${respInst.definition_version_id}" does not match parent definition "${parentDefId}"`,
      );
    }
  } else if (parentDefId && isRuntimeSnapshot) {
    pushDiag(
      "receipt-response-definition-missing",
      "response.instance.definition_version_id",
      `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" is missing response.instance.definition_version_id`,
    );
  }

  // 3. revision must be a safe non-negative integer <= parentInstance.revision,
  //    and match unique journal entry revision when retained journal matches (instanceId, commandId)
  const respRevValid =
    typeof respInst.revision === "number" &&
    Number.isSafeInteger(respInst.revision) &&
    respInst.revision >= 0;
  const responseRevisionForDiag = respRevValid ? (respInst.revision === 0 ? 0 : respInst.revision) : null;

  if (!respRevValid) {
    pushDiag(
      "receipt-response-revision-invalid",
      "response.instance.revision",
      `Receipt for command "${receiptCommandId}" on instance "${receiptInstanceId}" has invalid response.instance.revision`,
    );
  } else {
    const parentRev = parentInstance?.revision;
    if (
      typeof parentRev === "number" &&
      Number.isSafeInteger(parentRev) &&
      parentRev >= 0 &&
      respInst.revision > parentRev
    ) {
      pushDiag(
        "receipt-response-revision-future",
        "response.instance.revision",
        `Receipt response.instance.revision (${respInst.revision}) exceeds parent instance revision (${parentRev})`,
      );
    }
  }

  if (receiptCommandId.length > 0) {
    if (journalLookupStatus === "failed" || journalLookupError != null) {
      pushDiag(
        "receipt-response-journal-lookup-failed",
        "journal",
        `Journal lookup failed while validating command "${receiptCommandId}" on instance "${receiptInstanceId}"`,
        { responseRevision: responseRevisionForDiag, journalRevisions: [] },
      );
    } else if (journalLookupStatus !== "omitted") {
      if (!Array.isArray(journalEntries)) {
        pushDiag(
          "receipt-response-journal-lookup-failed",
          "journal",
          `Journal lookup for command "${receiptCommandId}" on instance "${receiptInstanceId}" returned a non-array result`,
          { responseRevision: responseRevisionForDiag, journalRevisions: [] },
        );
      } else if (journalEntries.length > 0) {
        // Why filter and count malformed rows even on pre-filtered callers: guards against
        // index bugs, cross-instance leakage, and corrupted non-object/identityless rows.
        let malformedRowCount = 0;
        const matchingJournal = [];
        for (const j of journalEntries) {
          if (!isPlainObject(j)) {
            malformedRowCount += 1;
            continue;
          }
          if (
            typeof j.command_id === "string" &&
            j.command_id === receiptCommandId &&
            (typeof j.instance_id !== "string" || j.instance_id.length === 0)
          ) {
            malformedRowCount += 1;
            continue;
          }
          if (
            j.instance_id === receiptInstanceId &&
            typeof j.command_id === "string" &&
            j.command_id === receiptCommandId
          ) {
            matchingJournal.push(j);
          }
        }
        if (malformedRowCount > 0) {
          pushDiag(
            "receipt-response-journal-malformed",
            "journal",
            `Journal lookup for command "${receiptCommandId}" on instance "${receiptInstanceId}" contained ${malformedRowCount} malformed row(s)`,
            {
              responseRevision: responseRevisionForDiag,
              journalRevisions: [],
              malformedCount: malformedRowCount,
            },
          );
        }
        if (matchingJournal.length === 1) {
          const jRevDesc = describeJournalRevision(matchingJournal[0].revision);
          if (typeof jRevDesc !== "number") {
            pushDiag(
              "receipt-response-journal-invalid-revision",
              "journal",
              `Journal entry for command "${receiptCommandId}" on instance "${receiptInstanceId}" has invalid revision (${jRevDesc})`,
              {
                responseRevision: responseRevisionForDiag,
                journalRevisions: [jRevDesc],
                matchingCount: 1,
              },
            );
          } else if (respRevValid && respInst.revision !== jRevDesc) {
            pushDiag(
              "receipt-response-journal-mismatch",
              "response.instance.revision",
              `Receipt response.instance.revision (${respInst.revision}) disagrees with journal revision (${jRevDesc}) for command "${receiptCommandId}"`,
              {
                responseRevision: respInst.revision,
                journalRevisions: [jRevDesc],
                matchingCount: 1,
              },
            );
          }
        } else if (matchingJournal.length >= 2) {
          // Why not pick first/last: CommitPlan emits at most one journal_entry per (instance_id, command_id).
          const describedRevs = sortJournalRevisions(
            matchingJournal.map((j) => describeJournalRevision(j.revision)),
          );
          const hasInvalid = describedRevs.some((r) => typeof r !== "number");
          const validRevs = describedRevs.filter((r) => typeof r === "number");
          const uniqueValid = new Set(validRevs);
          const hasMatch = respRevValid && validRevs.includes(respInst.revision);
          const duplicateKind = hasInvalid
            ? "duplicate_with_invalid_revision"
            : uniqueValid.size === 1 && hasMatch
              ? "duplicate_exact_revision"
              : hasMatch
                ? "duplicate_mixed_revisions"
                : "duplicate_all_mismatched";
          pushDiag(
            "receipt-response-journal-duplicate",
            "journal",
            `Command "${receiptCommandId}" on instance "${receiptInstanceId}" has ${matchingJournal.length} journal entries (revisions: [${describedRevs.join(", ")}], response revision: ${responseRevisionForDiag}, kind: ${duplicateKind})`,
            {
              responseRevision: responseRevisionForDiag,
              journalRevisions: describedRevs,
              matchingCount: matchingJournal.length,
              duplicateKind,
            },
          );
        }
      }
    }
  }

  return { ok: diagnostics.length === 0, diagnostics };
}

/**
 * Synchronously captures an immutable deep snapshot of both `rawBundle` and
 * mutable caller `options` before any `await`, converting clone/getter errors
 * into a structured `{ ok: false, failure }` result so `inspectBackup` never
 * throws on uncloneable inputs and both stores behave identically.
 */
export function captureBackupInput(rawBundle, options = {}) {
  try {
    const frozenBundle =
      rawBundle !== null && typeof rawBundle === "object" ? structuredClone(rawBundle) : rawBundle;
    const rawConflictPolicy = options?.conflictPolicy;
    const rawTestLegacyDigests = options?.testLegacyDigests;
    const frozenOptions = {
      conflictPolicy: rawConflictPolicy,
      testLegacyDigests:
        rawTestLegacyDigests !== undefined ? structuredClone(rawTestLegacyDigests) : undefined,
    };
    return { ok: true, bundle: frozenBundle, options: frozenOptions };
  } catch (err) {
    return {
      ok: false,
      failure: createInvalidBackupInspection([
        `Backup payload could not be cloned: ${err?.message ?? "unsupported value"}`,
      ]),
    };
  }
}

function verifyIrNodesAndFlows(candidateIr, expectedIr, defId, pushDiag, { collectRecoveredFlowLangs = false, labelPrefix = "ir" } = {}) {
  if (candidateIr.ir_version !== undefined && candidateIr.ir_version !== SUPPORTED_IR_VERSION) {
    pushDiag(
      "unsupported-ir-version",
      typeof candidateIr.process_id === "string" ? candidateIr.process_id : "",
      `Definition "${defId}" ${labelPrefix}.ir_version "${candidateIr.ir_version}" is unsupported (expected "${SUPPORTED_IR_VERSION}")`,
    );
  }

  if (typeof candidateIr.process_id !== "string" || candidateIr.process_id !== expectedIr.process_id) {
    pushDiag(
      "ir-process-id-mismatch",
      typeof candidateIr.process_id === "string" ? candidateIr.process_id : "",
      `Definition "${defId}" ${labelPrefix}.process_id "${candidateIr.process_id}" does not match XML process "${expectedIr.process_id}"`,
    );
  }

  if (candidateIr.is_executable !== undefined) {
    if (
      typeof candidateIr.is_executable !== "boolean" ||
      candidateIr.is_executable !== Boolean(expectedIr.is_executable)
    ) {
      pushDiag(
        "ir-non-executable",
        expectedIr.process_id ?? "",
        `Definition "${defId}" ${labelPrefix}.is_executable (${String(candidateIr.is_executable)}) disagrees with executable XML process "${expectedIr.process_id}"`,
      );
    }
  }

  // Order-independent node semantic verification
  if (!Array.isArray(candidateIr.nodes)) {
    pushDiag("invalid-definition-ir", expectedIr.process_id ?? "", `Definition "${defId}" ${labelPrefix}.nodes must be an array`);
  } else {
    const expectedNodes = new Map(expectedIr.nodes.map((n) => [n.id, n]));
    const storedNodes = new Map();
    for (let i = 0; i < candidateIr.nodes.length; i += 1) {
      const n = candidateIr.nodes[i];
      if (!isPlainObject(n) || typeof n.id !== "string" || n.id.length === 0) {
        pushDiag("invalid-ir-node", `nodes[${i}]`, `Definition "${defId}" ${labelPrefix}.nodes[${i}] must be an object with non-empty string id`);
        continue;
      }
      if (storedNodes.has(n.id)) {
        pushDiag("duplicate-ir-node", n.id, `Definition "${defId}" has duplicate ${labelPrefix} node "${n.id}"`);
        continue;
      }
      storedNodes.set(n.id, n);
    }
    for (const [id, exp] of expectedNodes.entries()) {
      const got = storedNodes.get(id);
      if (!got) {
        pushDiag("ir-node-missing", id, `Definition "${defId}" ${labelPrefix} is missing XML node "${id}"`);
        continue;
      }
      if (got.kind !== exp.kind) {
        pushDiag(
          "ir-node-kind-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} node "${id}" kind "${got.kind}" disagrees with XML kind "${exp.kind}"`,
        );
      }
      if (got.candidate_role !== undefined && typeof got.candidate_role !== "string") {
        pushDiag("ir-node-candidate-role-mismatch", id, `Definition "${defId}" ${labelPrefix} node "${id}" candidate_role must be a string`);
      } else if (String(got.candidate_role ?? "").trim() !== String(exp.candidate_role ?? "").trim()) {
        pushDiag(
          "ir-node-candidate-role-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} node "${id}" candidate_role "${got.candidate_role ?? ""}" disagrees with XML "${exp.candidate_role ?? ""}"`,
        );
      }
      if (got.form_ref !== undefined && typeof got.form_ref !== "string") {
        pushDiag("ir-node-form-ref-mismatch", id, `Definition "${defId}" ${labelPrefix} node "${id}" form_ref must be a string`);
      } else if (String(got.form_ref ?? "").trim() !== String(exp.form_ref ?? "").trim()) {
        pushDiag(
          "ir-node-form-ref-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} node "${id}" form_ref "${got.form_ref ?? ""}" disagrees with XML "${exp.form_ref ?? ""}"`,
        );
      }
      if (got.default_flow !== undefined && typeof got.default_flow !== "string") {
        pushDiag("ir-node-default-flow-mismatch", id, `Definition "${defId}" ${labelPrefix} node "${id}" default_flow must be a string`);
      } else if (String(got.default_flow ?? "").trim() !== String(exp.default_flow ?? "").trim()) {
        pushDiag(
          "ir-node-default-flow-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} node "${id}" default_flow "${got.default_flow ?? ""}" disagrees with XML "${exp.default_flow ?? ""}"`,
        );
      }
      const gotTimer = got.timer_duration_ms === undefined ? 0 : got.timer_duration_ms;
      const expTimer = exp.timer_duration_ms ?? 0;
      if (typeof gotTimer !== "number" || !Number.isFinite(gotTimer) || gotTimer !== expTimer) {
        pushDiag(
          "ir-node-timer-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} node "${id}" timer_duration_ms ${gotTimer} disagrees with XML ${expTimer}`,
        );
      }
    }
    for (const id of storedNodes.keys()) {
      if (!expectedNodes.has(id)) {
        pushDiag("ir-node-unexpected", id, `Definition "${defId}" ${labelPrefix} contains node "${id}" absent from XML`);
      }
    }
  }

  // Order-independent flow semantic verification + unique legacy condition_language recovery
  const recoveredFlowLangs = new Map();
  if (!Array.isArray(candidateIr.flows)) {
    pushDiag("invalid-definition-ir", expectedIr.process_id ?? "", `Definition "${defId}" ${labelPrefix}.flows must be an array`);
  } else {
    const expectedFlows = new Map(expectedIr.flows.map((f) => [f.id, f]));
    const storedFlows = new Map();
    for (let i = 0; i < candidateIr.flows.length; i += 1) {
      const f = candidateIr.flows[i];
      if (!isPlainObject(f) || typeof f.id !== "string" || f.id.length === 0) {
        pushDiag("invalid-ir-flow", `flows[${i}]`, `Definition "${defId}" ${labelPrefix}.flows[${i}] must be an object with non-empty string id`);
        continue;
      }
      if (storedFlows.has(f.id)) {
        pushDiag("duplicate-ir-flow", f.id, `Definition "${defId}" has duplicate ${labelPrefix} flow "${f.id}"`);
        continue;
      }
      storedFlows.set(f.id, f);
    }
    for (const [id, exp] of expectedFlows.entries()) {
      const got = storedFlows.get(id);
      if (!got) {
        pushDiag("ir-flow-missing", id, `Definition "${defId}" ${labelPrefix} is missing XML flow "${id}"`);
        continue;
      }
      if (got.source !== exp.source) {
        pushDiag(
          "ir-flow-source-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" source "${got.source}" disagrees with XML "${exp.source}"`,
        );
      }
      if (got.target !== exp.target) {
        pushDiag(
          "ir-flow-target-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" target "${got.target}" disagrees with XML "${exp.target}"`,
        );
      }
      if (got.condition_expr !== undefined && typeof got.condition_expr !== "string") {
        pushDiag("ir-flow-condition-expr-mismatch", id, `Definition "${defId}" ${labelPrefix} flow "${id}" condition_expr must be a string`);
      } else if (String(got.condition_expr ?? "").trim() !== String(exp.condition_expr ?? "").trim()) {
        pushDiag(
          "ir-flow-condition-expr-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" condition_expr "${got.condition_expr ?? ""}" disagrees with XML "${exp.condition_expr ?? ""}"`,
        );
      }
      if (got.is_default !== undefined && typeof got.is_default !== "boolean") {
        pushDiag(
          "ir-flow-default-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" is_default must be a boolean`,
        );
      } else if ((got.is_default ?? false) !== Boolean(exp.is_default)) {
        pushDiag(
          "ir-flow-default-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" is_default (${Boolean(got.is_default)}) disagrees with XML (${Boolean(exp.is_default)})`,
        );
      }
      if (got.condition_language === undefined) {
        if (collectRecoveredFlowLangs) {
          recoveredFlowLangs.set(id, exp.condition_language ?? "");
        }
      } else if (typeof got.condition_language !== "string") {
        pushDiag(
          "ir-flow-condition-language-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" condition_language must be a string`,
        );
      } else if (got.condition_language.trim() !== String(exp.condition_language ?? "").trim()) {
        pushDiag(
          "ir-flow-condition-language-mismatch",
          id,
          `Definition "${defId}" ${labelPrefix} flow "${id}" condition_language "${got.condition_language}" disagrees with XML "${exp.condition_language ?? ""}"`,
        );
      }
    }
    for (const id of storedFlows.keys()) {
      if (!expectedFlows.has(id)) {
        pushDiag("ir-flow-unexpected", id, `Definition "${defId}" ${labelPrefix} contains flow "${id}" absent from XML`);
      }
    }
  }
  return recoveredFlowLangs;
}

/**
 * Verifies an active (executable) backup definition's stored `ir`, `canonical_ir`,
 * `digest`, and `xmlDigest` against canonical BPMN XML re-exported via `@f12o/bpmn`
 * using the explicit `processId`.
 *
 * - Rejects execution-semantic mismatches (`process_id`, `is_executable`,
 *   `expression_language`, node IDs/kinds/candidate_role/form_ref/default_flow/timer_duration_ms,
 *   flow IDs/source/target/condition_expr/condition_language/is_default), tampered `canonical_ir`,
 *   unknown IR schema versions, malformed/ambiguous XML, and XML/digest mismatches.
 * - Allows display-only / normalizable differences (`ir.name`, `node.name`, array order,
 *   trimmed `condition_expr` whitespace) without silently rewriting valid stored IRs.
 * - Uniquely recovers omitted legacy IR fields (`ir_version`, `condition_language`,
 *   document-level `expression_language`) from the canonical XML when unambiguous.
 */
export function validateDefinitionIrAgainstXml(def, actualDigest) {
  const defId = def?.definitionVersionId ?? "";
  const diagnostics = [];
  const pushDiag = (code, elementId, reason) => {
    diagnostics.push({
      definitionVersionId: defId,
      element_id: elementId ?? "",
      code,
      reason,
    });
  };

  if (def.digest !== undefined) {
    if (typeof def.digest !== "string" || def.digest.trim().toLowerCase() !== actualDigest) {
      pushDiag(
        "xml-digest-mismatch",
        typeof def.processId === "string" ? def.processId : "",
        `Definition "${defId}" stored digest does not match raw UTF-8 SHA-256 of xml`,
      );
    }
  }
  if (def.xmlDigest !== undefined) {
    if (typeof def.xmlDigest !== "string" || def.xmlDigest.trim().toLowerCase() !== actualDigest) {
      pushDiag(
        "xml-digest-mismatch",
        typeof def.processId === "string" ? def.processId : "",
        `Definition "${defId}" stored xmlDigest does not match raw UTF-8 SHA-256 of xml`,
      );
    }
  }

  let explicitProcessId = null;
  if (def.processId !== undefined) {
    if (typeof def.processId !== "string" || def.processId.trim().length === 0) {
      pushDiag(
        "ir-process-id-mismatch",
        "",
        `Definition "${defId}" processId must be a non-empty string when present`,
      );
    } else {
      explicitProcessId = def.processId.trim();
    }
  }

  const inspected = inspectBpmnXml(def.xml, explicitProcessId ? { processId: explicitProcessId } : {});
  if (!inspected.ok) {
    for (const d of inspected.bpmnDiagnostics ?? []) {
      pushDiag(
        d.code ?? "invalid-bpmn-xml",
        d.element_id ?? "",
        `Definition "${defId}": ${d.reason ?? "Failed to validate BPMN XML"}`,
      );
    }
    return { ok: false, normalizedDefinition: null, diagnostics };
  }

  const expectedIr = inspected.ir;
  if (def.processId !== undefined && def.processId !== expectedIr.process_id) {
    pushDiag(
      "ir-process-id-mismatch",
      typeof def.processId === "string" ? def.processId : "",
      `Definition "${defId}" processId "${def.processId}" does not match XML process "${expectedIr.process_id}"`,
    );
  }
  const idMatch = /^(.+)@v(\d+)-[0-9a-f]+$/i.exec(defId);
  if (idMatch && idMatch[1] !== expectedIr.process_id) {
    pushDiag(
      "ir-process-id-mismatch",
      idMatch[1],
      `Definition "${defId}" ID process prefix "${idMatch[1]}" does not match XML process "${expectedIr.process_id}"`,
    );
  }

  if (!isPlainObject(def.ir)) {
    pushDiag(
      "invalid-definition-ir",
      expectedIr.process_id ?? "",
      `Definition "${defId}" is missing a valid plain-object "ir"`,
    );
    return { ok: false, normalizedDefinition: null, diagnostics };
  }

  const storedIr = def.ir;
  const expectedDocLang =
    typeof inspected.canonicalIr?.expression_language === "string"
      ? inspected.canonicalIr.expression_language.trim()
      : "";
  if (storedIr.expression_language !== undefined) {
    if (storedIr.expression_language === null) {
      if (expectedDocLang !== "") {
        pushDiag(
          "ir-expression-language-mismatch",
          expectedIr.process_id ?? "",
          `Definition "${defId}" ir.expression_language is null but XML specifies expressionLanguage "${expectedDocLang}"`,
        );
      }
    } else if (
      typeof storedIr.expression_language !== "string" ||
      storedIr.expression_language.trim() !== expectedDocLang
    ) {
      pushDiag(
        "ir-expression-language-mismatch",
        expectedIr.process_id ?? "",
        `Definition "${defId}" ir.expression_language "${storedIr.expression_language}" does not match XML expressionLanguage "${expectedDocLang}"`,
      );
    }
  }

  const recoveredFlowLangs = verifyIrNodesAndFlows(storedIr, expectedIr, defId, pushDiag, {
    collectRecoveredFlowLangs: true,
    labelPrefix: "ir",
  });

  // Verify storedIr.canonical_ir whenever present so tampered embedded canonical IR cannot bypass validation
  if (storedIr.canonical_ir !== undefined && storedIr.canonical_ir !== null) {
    if (!isPlainObject(storedIr.canonical_ir)) {
      pushDiag(
        "invalid-canonical-ir",
        expectedIr.process_id ?? "",
        `Definition "${defId}" ir.canonical_ir must be a plain object when present`,
      );
    } else {
      const can = storedIr.canonical_ir;
      if (can.ir_version !== undefined && can.ir_version !== SUPPORTED_IR_VERSION) {
        pushDiag(
          "unsupported-ir-version",
          expectedIr.process_id ?? "",
          `Definition "${defId}" ir.canonical_ir.ir_version "${can.ir_version}" is unsupported (expected "${SUPPORTED_IR_VERSION}")`,
        );
      }
      if (can.expression_language !== undefined) {
        if (can.expression_language === null) {
          if (expectedDocLang !== "") {
            pushDiag(
              "ir-expression-language-mismatch",
              expectedIr.process_id ?? "",
              `Definition "${defId}" ir.canonical_ir.expression_language is null but XML specifies expressionLanguage "${expectedDocLang}"`,
            );
          }
        } else if (
          typeof can.expression_language !== "string" ||
          can.expression_language.trim() !== expectedDocLang
        ) {
          pushDiag(
            "ir-expression-language-mismatch",
            expectedIr.process_id ?? "",
            `Definition "${defId}" ir.canonical_ir.expression_language "${can.expression_language}" does not match XML expressionLanguage "${expectedDocLang}"`,
          );
        }
      }
      if (can.processes !== undefined) {
        if (!Array.isArray(can.processes)) {
          pushDiag(
            "invalid-canonical-ir",
            expectedIr.process_id ?? "",
            `Definition "${defId}" ir.canonical_ir.processes must be an array`,
          );
        } else {
          try {
            const adaptedCanonical = adaptCanonicalProcessIr(can, { processId: expectedIr.process_id });
            verifyIrNodesAndFlows(adaptedCanonical, expectedIr, defId, pushDiag, {
              collectRecoveredFlowLangs: false,
              labelPrefix: "ir.canonical_ir",
            });
          } catch (err) {
            pushDiag(
              err?.code ?? "invalid-canonical-ir",
              expectedIr.process_id ?? "",
              `Definition "${defId}" ir.canonical_ir failed semantic check: ${err?.message ?? "invalid canonical_ir"}`,
            );
          }
        }
      }
    }
  }

  if (diagnostics.length > 0) {
    return { ok: false, normalizedDefinition: null, diagnostics };
  }

  // Preserve valid stored IR without mutating display fields; only fill uniquely recoverable legacy omissions.
  const normalizedDef = structuredClone(def);
  if (normalizedDef.ir.ir_version === undefined) {
    normalizedDef.ir.ir_version = SUPPORTED_IR_VERSION;
  }
  if (
    expectedDocLang.length > 0 &&
    normalizedDef.ir.expression_language === undefined &&
    !(
      isPlainObject(normalizedDef.ir.canonical_ir) &&
      typeof normalizedDef.ir.canonical_ir.expression_language === "string" &&
      normalizedDef.ir.canonical_ir.expression_language.trim().length > 0
    )
  ) {
    normalizedDef.ir.expression_language = expectedDocLang;
  }
  if (recoveredFlowLangs.size > 0) {
    normalizedDef.ir.flows = normalizedDef.ir.flows.map((f) =>
      recoveredFlowLangs.has(f.id)
        ? { ...f, condition_language: recoveredFlowLangs.get(f.id) }
        : f,
    );
  }
  return { ok: true, normalizedDefinition: normalizedDef, diagnostics: [] };
}

/**
 * Pre-validates and classifies a `bpms.mbt/backup@1` bundle against the current DB state.
 * Captures an immutable deep clone of `rawBundle` synchronously before any async SHA-256
 * or canonical BPMN XML->IR verification so caller mutations mid-flight cannot diverge
 * inspected vs. written records.
 */
export async function inspectBackupBundle(
  rawBundle,
  currentSnapshot,
  { currentArchivedKeys = new Set(), testLegacyDigests = undefined, conflictPolicy = "keep-existing", alreadyCloned = false, __metrics = null } = {},
) {
  const errors = [];
  const warnings = [];
  const duplicates = [];
  const conflicts = [];
  const missingReferences = [];
  const definitionDiagnostics = [];
  const receiptDiagnostics = [];
  const versionCollisions = [];

  if (!isPlainObject(rawBundle)) {
    return createInvalidBackupInspection(["Backup payload must be a JSON object"]);
  }

  let bundle;
  if (alreadyCloned) {
    bundle = rawBundle;
  } else {
    try {
      bundle = structuredClone(rawBundle);
    } catch (err) {
      return createInvalidBackupInspection([
        `Backup payload could not be cloned: ${err?.message ?? "unsupported value"}`,
      ]);
    }
  }

  if (bundle.format !== BACKUP_FORMAT) {
    errors.push(`Invalid backup format (expected ${BACKUP_FORMAT})`);
  }

  for (const field of ["definitions", "instances", "receipts", "journal"]) {
    if (!Array.isArray(bundle[field])) {
      errors.push(`Missing or invalid required array "${field}"`);
    }
  }
  for (const optionalField of ["workItems", "timers", "definitionVersionSeq"]) {
    if (bundle[optionalField] !== undefined && !Array.isArray(bundle[optionalField])) {
      errors.push(`Invalid optional array "${optionalField}"`);
    }
  }

  const validatedSeqByProcess = new Map();
  if (Array.isArray(bundle.definitionVersionSeq)) {
    for (let i = 0; i < bundle.definitionVersionSeq.length; i += 1) {
      const entry = bundle.definitionVersionSeq[i];
      if (!isPlainObject(entry)) {
        errors.push(`definitionVersionSeq[${i}] must be a plain object`);
        continue;
      }
      if (typeof entry.processId !== "string" || entry.processId.length === 0) {
        errors.push(`definitionVersionSeq[${i}] must have a non-empty string "processId"`);
        continue;
      }
      if (!Number.isSafeInteger(entry.lastVersion) || entry.lastVersion < 1) {
        errors.push(
          `definitionVersionSeq[${i}] (${entry.processId}) must have a safe positive integer "lastVersion"`,
        );
        continue;
      }
      if (validatedSeqByProcess.has(entry.processId)) {
        errors.push(`Duplicate definitionVersionSeq entry for process "${entry.processId}"`);
        continue;
      }
      validatedSeqByProcess.set(entry.processId, entry.lastVersion);
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      format: bundle.format ?? null,
      errors,
      warnings,
      counts: createEmptyCounts(),
      legacyArchiveCounts: createEmptyCounts(),
      unchangedCount: 0,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      receiptDiagnostics,
      plan: null,
    };
  }

  const deduped = createEmptySnapshot();
  for (const storeName of ACTIVE_STORES) {
    const rawList = Array.isArray(bundle[storeName]) ? bundle[storeName] : [];
    const seen = new Map();
    for (let i = 0; i < rawList.length; i += 1) {
      const rec = rawList[i];
      if (!isPlainObject(rec)) {
        errors.push(`${storeName}[${i}] must be a plain object`);
        continue;
      }
      const normalized = structuredClone(rec);
      if (storeName === "receipts") {
        if (
          typeof normalized.instanceId !== "string" ||
          normalized.instanceId.length === 0 ||
          typeof normalized.commandId !== "string" ||
          normalized.commandId.length === 0
        ) {
          errors.push(`receipts[${i}] must include non-empty string "instanceId" and "commandId"`);
          continue;
        }
        const canonicalKey = makeReceiptKey(normalized.instanceId, normalized.commandId);
        const legacyKey = `${normalized.instanceId}::${normalized.commandId}`;
        if (normalized.key !== undefined) {
          if (typeof normalized.key !== "string" || normalized.key.length === 0) {
            errors.push(`receipts[${i}] has invalid "key"`);
            continue;
          }
          const parsed = parseReceiptKey(normalized.key);
          if (parsed && (parsed.instanceId !== normalized.instanceId || parsed.commandId !== normalized.commandId)) {
            errors.push(
              `receipts[${i}] key ${normalized.key} disagrees with (${normalized.instanceId}, ${normalized.commandId})`,
            );
            continue;
          }
          if (normalized.key !== canonicalKey && normalized.key !== legacyKey) {
            errors.push(
              `receipts[${i}] key "${normalized.key}" does not match (${normalized.instanceId}, ${normalized.commandId})`,
            );
            continue;
          }
        }
        normalized.key = canonicalKey;
      }
      if (
        storeName === "journal" &&
        !normalized.key &&
        normalized.instance_id &&
        typeof normalized.revision === "number"
      ) {
        normalized.key = `${normalized.instance_id}::${String(normalized.revision).padStart(8, "0")}`;
      }

      const id = getRecordPrimaryKey(storeName, normalized);
      if (!id) {
        errors.push(`${storeName}[${i}] is missing string primary key "${STORE_KEY_PATHS[storeName]}"`);
        continue;
      }
      if (storeName === "definitions" && typeof normalized.xml !== "string") {
        errors.push(`definitions[${i}] (${id}) is missing string "xml"`);
        continue;
      }
      if (storeName === "definitions") {
        if (normalized.version !== undefined) {
          if (!Number.isSafeInteger(normalized.version) || normalized.version < 1) {
            errors.push(`definitions[${i}] (${id}) has invalid "version" (must be a safe positive integer)`);
            continue;
          }
        }
        const idMatch = /^(.+)@v(\d+)-[0-9a-f]+$/i.exec(id);
        if (idMatch) {
          const idProc = idMatch[1];
          const idVer = Number(idMatch[2]);
          if (!Number.isSafeInteger(idVer) || idVer < 1) {
            errors.push(
              `definitions[${i}] (${id}) has out-of-range or invalid ID version v${idMatch[2]}`,
            );
            continue;
          }
          if (typeof normalized.processId === "string" && normalized.processId.length > 0 && normalized.processId !== idProc) {
            errors.push(
              `definitions[${i}] (${id}) processId "${normalized.processId}" does not match ID prefix "${idProc}"`,
            );
            continue;
          }
          if (normalized.version !== undefined && normalized.version !== idVer) {
            errors.push(
              `definitions[${i}] (${id}) version ${normalized.version} does not match ID version v${idVer}`,
            );
            continue;
          }
        }
      }
      if (storeName === "instances" && typeof normalized.definition_version_id !== "string") {
        errors.push(`instances[${i}] (${id}) is missing string "definition_version_id"`);
        continue;
      }
      if (storeName === "journal" && typeof normalized.instance_id !== "string") {
        errors.push(`journal[${i}] (${id}) is missing string "instance_id"`);
        continue;
      }
      if ((storeName === "workItems" || storeName === "timers") && typeof normalized.instance_id !== "string") {
        errors.push(`${storeName}[${i}] (${id}) is missing string "instance_id"`);
        continue;
      }

      const serialized = canonicalJson(normalized);
      if (seen.has(id)) {
        if (seen.get(id) === serialized) {
          duplicates.push({ store: storeName, id, kind: "identical-in-bundle" });
        } else {
          errors.push(`Conflicting duplicate records in bundle for ${storeName} key "${id}"`);
        }
        continue;
      }
      seen.set(id, serialized);
      deduped[storeName].push(normalized);
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      format: bundle.format,
      errors,
      warnings,
      counts: createEmptyCounts(),
      legacyArchiveCounts: createEmptyCounts(),
      unchangedCount: 0,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      receiptDiagnostics,
      plan: null,
    };
  }

  // Reconstruct workItems and timers from instance arrays
  const workItemKeys = new Set(deduped.workItems.map((w) => w.key));
  const timerKeys = new Set(deduped.timers.map((t) => t.key));
  for (const inst of deduped.instances) {
    const derived = deriveIndexRecordsFromInstance(inst);
    for (const w of derived.workItems) {
      if (!workItemKeys.has(w.key)) {
        workItemKeys.add(w.key);
        deduped.workItems.push(w);
      }
    }
    for (const t of derived.timers) {
      if (!timerKeys.has(t.key)) {
        timerKeys.add(t.key);
        deduped.timers.push(t);
      }
    }
  }

  const knownDefIds = new Set([
    ...deduped.definitions.map((d) => d.definitionVersionId),
    ...(currentSnapshot?.definitions ?? []).map((d) => d.definitionVersionId),
  ]);
  for (const inst of deduped.instances) {
    if (!knownDefIds.has(inst.definition_version_id)) {
      missingReferences.push({
        store: "instances",
        id: inst.instance_id,
        missingDefinitionVersionId: inst.definition_version_id,
      });
      warnings.push(
        `Instance "${inst.instance_id}" references missing definition "${inst.definition_version_id}"`,
      );
    }
  }

  const legacyDigestSet = resolveLegacyDigestSet(testLegacyDigests);
  const { digestByDefId, unverifiableIds } = await computeDefinitionDigests(deduped.definitions);
  const classification = classifySnapshotForQuarantine(
    deduped,
    digestByDefId,
    legacyDigestSet,
    unverifiableIds,
  );
  warnings.push(...classification.warnings);

  // Verify every active (executable) definition's stored IR and digests against canonical XML.
  // Quarantined legacy definitions are excluded from executable stores and preserved in archivedLegacy.
  const validatedActiveDefinitions = [];
  for (const def of classification.activeRecords.definitions) {
    const actualDigest = digestByDefId.get(def.definitionVersionId);
    const irCheck = validateDefinitionIrAgainstXml(def, actualDigest);
    if (!irCheck.ok) {
      definitionDiagnostics.push(...irCheck.diagnostics);
      for (const diag of irCheck.diagnostics) {
        errors.push(diag.reason);
      }
    } else {
      validatedActiveDefinitions.push(irCheck.normalizedDefinition);
    }
  }
  if (errors.length > 0) {
    return createInvalidBackupInspection(errors, {
      format: bundle.format,
      warnings,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      versionCollisions,
    });
  }
  classification.activeRecords.definitions = validatedActiveDefinitions;

  // Enforce post-quarantine parent-instance referential integrity for all active child stores.
  // Orphan child records must never be imported into an empty DB or mechanically attached to
  // an existing DB's unrelated instance history under either keep-existing or overwrite.
  const activeInstanceIds = new Set(
    classification.activeRecords.instances
      .map((inst) => getRecordPrimaryKey("instances", inst))
      .filter((id) => typeof id === "string" && id.length > 0),
  );
  const CHILD_INSTANCE_STORES = [
    { storeName: "receipts", idField: "instanceId", label: "Receipt" },
    { storeName: "journal", idField: "instance_id", label: "Journal entry" },
    { storeName: "workItems", idField: "instance_id", label: "Work item" },
    { storeName: "timers", idField: "instance_id", label: "Timer" },
  ];
  for (const { storeName, idField, label } of CHILD_INSTANCE_STORES) {
    for (const rec of classification.activeRecords[storeName]) {
      const parentInstId = typeof rec?.[idField] === "string" ? rec[idField] : "";
      const recId = getRecordPrimaryKey(storeName, rec) ?? "";
      if (!parentInstId || !activeInstanceIds.has(parentInstId)) {
        const reason = `${label} "${recId}" references missing parent instance "${parentInstId}" in backup`;
        missingReferences.push({
          store: storeName,
          id: recId,
          instanceId: parentInstId,
          code: "missing-parent-instance",
          reason,
        });
        errors.push(reason);
      }
    }
  }
  if (errors.length > 0) {
    return createInvalidBackupInspection(errors, {
      format: bundle.format,
      warnings,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      receiptDiagnostics,
      versionCollisions,
    });
  }

  // Enforce saved receipt response consistency against each active receipt's parent instance
  // and uniquely matching active journal entry before conflict resolution or any store write.
  // Build a 2-level Map<instanceId, Map<commandId, Array<entry>>> in a single O(J) pass
  // (no delimiter concatenation, no overwriting duplicates) so validation stays O(R + J).
  const activeInstanceById = new Map();
  for (const inst of classification.activeRecords.instances) {
    const instId = getRecordPrimaryKey("instances", inst);
    if (instId) activeInstanceById.set(instId, inst);
  }
  const activeJournalByInstCmd = new Map();
  for (const entry of classification.activeRecords.journal) {
    if (
      typeof entry?.instance_id === "string" &&
      entry.instance_id.length > 0 &&
      typeof entry?.command_id === "string" &&
      entry.command_id.length > 0
    ) {
      let byCmd = activeJournalByInstCmd.get(entry.instance_id);
      if (!byCmd) {
        byCmd = new Map();
        activeJournalByInstCmd.set(entry.instance_id, byCmd);
      }
      let bucket = byCmd.get(entry.command_id);
      if (!bucket) {
        bucket = [];
        byCmd.set(entry.command_id, bucket);
      }
      bucket.push(entry);
      if (__metrics) __metrics.journalIndexed = (__metrics.journalIndexed ?? 0) + 1;
    }
  }
  const EMPTY_JOURNAL = Object.freeze([]);
  for (const rec of classification.activeRecords.receipts) {
    const parentInst = activeInstanceById.get(rec.instanceId) ?? null;
    const matchingJournal =
      activeJournalByInstCmd.get(rec.instanceId)?.get(rec.commandId) ?? EMPTY_JOURNAL;
    if (__metrics) {
      __metrics.receiptsChecked = (__metrics.receiptsChecked ?? 0) + 1;
      __metrics.journalRowsVisited = (__metrics.journalRowsVisited ?? 0) + matchingJournal.length;
    }
    const resCheck = validateReceiptResponseConsistency(rec, parentInst, matchingJournal, {
      storeName: "receipts",
      requireInstance: false,
    });
    if (!resCheck.ok) {
      receiptDiagnostics.push(...resCheck.diagnostics);
      for (const diag of resCheck.diagnostics) {
        errors.push(diag.reason);
      }
    }
  }
  if (errors.length > 0) {
    return createInvalidBackupInspection(errors, {
      format: bundle.format,
      warnings,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      receiptDiagnostics,
      versionCollisions,
    });
  }

  // Detect cross-DB same (processId, version) coexistence with distinct definitionVersionId
  const existingDefs = currentSnapshot?.definitions ?? [];
  const seenVersionCollisionKeys = new Set();
  for (const incomingDef of validatedActiveDefinitions) {
    if (
      typeof incomingDef.processId !== "string" ||
      incomingDef.processId.length === 0 ||
      !Number.isSafeInteger(incomingDef.version) ||
      incomingDef.version < 1
    ) {
      continue;
    }
    const incomingDigest =
      digestByDefId.get(incomingDef.definitionVersionId) ?? incomingDef.digest ?? incomingDef.xmlDigest ?? "";
    for (const existingDef of existingDefs) {
      if (
        typeof existingDef?.definitionVersionId === "string" &&
        existingDef.definitionVersionId.length > 0 &&
        existingDef?.processId === incomingDef.processId &&
        existingDef?.version === incomingDef.version &&
        existingDef.definitionVersionId !== incomingDef.definitionVersionId
      ) {
        const key = `existing::${incomingDef.definitionVersionId}::${existingDef.definitionVersionId}`;
        if (!seenVersionCollisionKeys.has(key)) {
          seenVersionCollisionKeys.add(key);
          versionCollisions.push({
            processId: incomingDef.processId,
            version: incomingDef.version,
            incomingDefinitionVersionId: incomingDef.definitionVersionId,
            existingDefinitionVersionId: existingDef.definitionVersionId,
            incomingDigest,
            existingDigest: existingDef.digest ?? existingDef.xmlDigest ?? "",
            scope: "existing-vs-incoming",
          });
          warnings.push(
            `Process "${incomingDef.processId}" v${incomingDef.version} coexists across DBs (${incomingDef.definitionVersionId} vs ${existingDef.definitionVersionId}); both are preserved by full definitionVersionId`,
          );
        }
      }
    }
  }
  for (let i = 0; i < validatedActiveDefinitions.length; i += 1) {
    const a = validatedActiveDefinitions[i];
    if (
      typeof a.processId !== "string" ||
      a.processId.length === 0 ||
      !Number.isSafeInteger(a.version) ||
      a.version < 1
    ) {
      continue;
    }
    for (let j = i + 1; j < validatedActiveDefinitions.length; j += 1) {
      const b = validatedActiveDefinitions[j];
      if (
        b.processId === a.processId &&
        b.version === a.version &&
        b.definitionVersionId !== a.definitionVersionId
      ) {
        const [firstDef, secondDef] =
          a.definitionVersionId < b.definitionVersionId ? [a, b] : [b, a];
        const key = `bundle::${firstDef.definitionVersionId}::${secondDef.definitionVersionId}`;
        if (!seenVersionCollisionKeys.has(key)) {
          seenVersionCollisionKeys.add(key);
          versionCollisions.push({
            processId: firstDef.processId,
            version: firstDef.version,
            incomingDefinitionVersionId: firstDef.definitionVersionId,
            existingDefinitionVersionId: secondDef.definitionVersionId,
            incomingDigest:
              digestByDefId.get(firstDef.definitionVersionId) ?? firstDef.digest ?? firstDef.xmlDigest ?? "",
            existingDigest:
              digestByDefId.get(secondDef.definitionVersionId) ?? secondDef.digest ?? secondDef.xmlDigest ?? "",
            scope: "within-bundle",
          });
          warnings.push(
            `Backup contains multiple distinct definitions for "${firstDef.processId}" v${firstDef.version} (${firstDef.definitionVersionId} vs ${secondDef.definitionVersionId}); both are preserved by full definitionVersionId`,
          );
        }
      }
    }
  }

  versionCollisions.sort(
    (a, b) =>
      a.scope.localeCompare(b.scope) ||
      a.processId.localeCompare(b.processId) ||
      a.version - b.version ||
      a.incomingDefinitionVersionId.localeCompare(b.incomingDefinitionVersionId) ||
      a.existingDefinitionVersionId.localeCompare(b.existingDefinitionVersionId),
  );

  // P1 conflict-unit integrity for definitions:
  // Refuse attaching incoming instances to a semantically conflicting existing definitionVersionId
  // under keep-existing, and refuse overwriting a pinned existing definitionVersionId with different
  // content under overwrite.
  const existingDefById = new Map(existingDefs.map((d) => [d.definitionVersionId, d]));
  const existingInstancesByDefId = new Map();
  for (const inst of currentSnapshot?.instances ?? []) {
    if (typeof inst?.definition_version_id === "string") {
      const list = existingInstancesByDefId.get(inst.definition_version_id) ?? [];
      list.push(inst.instance_id);
      existingInstancesByDefId.set(inst.definition_version_id, list);
    }
  }
  const incomingInstancesByDefId = new Map();
  for (const inst of classification.activeRecords.instances) {
    if (typeof inst?.definition_version_id === "string") {
      const list = incomingInstancesByDefId.get(inst.definition_version_id) ?? [];
      list.push(inst.instance_id);
      incomingInstancesByDefId.set(inst.definition_version_id, list);
    }
  }
  for (const incomingDef of validatedActiveDefinitions) {
    const existingDef = existingDefById.get(incomingDef.definitionVersionId);
    if (!existingDef) continue;
    const semanticDiff =
      existingDef.xml !== incomingDef.xml ||
      existingDef.processId !== incomingDef.processId ||
      (Number.isSafeInteger(existingDef.version) &&
        Number.isSafeInteger(incomingDef.version) &&
        existingDef.version !== incomingDef.version) ||
      (existingDef.ir != null &&
        incomingDef.ir != null &&
        existingDef.ir.canonical_ir != null &&
        incomingDef.ir.canonical_ir != null &&
        canonicalJson(existingDef.ir) !== canonicalJson(incomingDef.ir));
    if (!semanticDiff) continue;
    if (conflictPolicy !== "overwrite") {
      const incomingRefs = incomingInstancesByDefId.get(incomingDef.definitionVersionId) ?? [];
      if (incomingRefs.length > 0) {
        const reason = `Definition "${incomingDef.definitionVersionId}" conflicts with existing content while backup attaches ${incomingRefs.length} incoming instance(s) under keep-existing`;
        definitionDiagnostics.push({
          definitionVersionId: incomingDef.definitionVersionId,
          element_id: incomingDef.processId ?? "",
          code: "definition-content-conflict",
          reason,
        });
        errors.push(reason);
      }
    } else {
      const existingRefs = existingInstancesByDefId.get(incomingDef.definitionVersionId) ?? [];
      if (existingRefs.length > 0) {
        const reason = `Definition "${incomingDef.definitionVersionId}" has ${existingRefs.length} pinned existing instance(s); refusing overwrite with different content`;
        definitionDiagnostics.push({
          definitionVersionId: incomingDef.definitionVersionId,
          element_id: incomingDef.processId ?? "",
          code: "definition-pinned-overwrite-conflict",
          reason,
        });
        errors.push(reason);
      }
    }
  }
  if (errors.length > 0) {
    return createInvalidBackupInspection(errors, {
      format: bundle.format,
      warnings,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      versionCollisions,
    });
  }

  // P1 conflict-unit integrity for instances:
  // Treat each instance_id together with its workItems, timers, journal, and receipts as an atomic unit
  // so divergent histories for the same instance_id are never mixed across keep-existing or overwrite.
  const INSTANCE_SCOPED_STORES = ["instances", "workItems", "timers", "journal", "receipts"];
  const getInstanceUnitId = (storeName, rec) =>
    storeName === "receipts"
      ? typeof rec?.instanceId === "string" && rec.instanceId.length > 0
        ? rec.instanceId
        : null
      : typeof rec?.instance_id === "string" && rec.instance_id.length > 0
        ? rec.instance_id
        : null;
  const normalizeForUnitCompare = (storeName, rec) => {
    if (
      storeName === "receipts" &&
      typeof rec?.instanceId === "string" &&
      rec.instanceId.length > 0 &&
      typeof rec?.commandId === "string" &&
      rec.commandId.length > 0
    ) {
      return { ...rec, key: makeReceiptKey(rec.instanceId, rec.commandId) };
    }
    return rec;
  };
  const collectInstanceUnits = (sourceSnapshot) => {
    const units = new Map();
    for (const storeName of INSTANCE_SCOPED_STORES) {
      for (const rawRec of sourceSnapshot?.[storeName] ?? []) {
        const instId = getInstanceUnitId(storeName, rawRec);
        if (!instId) continue;
        const rec = normalizeForUnitCompare(storeName, rawRec);
        const id = getRecordPrimaryKey(storeName, rec);
        if (!id) continue;
        let unit = units.get(instId);
        if (!unit) {
          unit = {
            instances: new Map(),
            workItems: new Map(),
            timers: new Map(),
            journal: new Map(),
            receipts: new Map(),
          };
          units.set(instId, unit);
        }
        unit[storeName].set(id, canonicalJson(rec));
      }
    }
    return units;
  };
  const serializeInstanceUnit = (unit) => {
    const out = {};
    for (const storeName of INSTANCE_SCOPED_STORES) {
      out[storeName] = Array.from(unit[storeName].entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    }
    return canonicalJson(out);
  };

  const existingUnits = collectInstanceUnits(currentSnapshot);
  const incomingUnits = collectInstanceUnits(classification.activeRecords);
  const conflictingInstanceIds = new Set();
  const replaceInstanceUnitIds = [];
  for (const [instId, incomingUnit] of incomingUnits.entries()) {
    const existingUnit = existingUnits.get(instId);
    if (!existingUnit) continue;
    if (serializeInstanceUnit(existingUnit) !== serializeInstanceUnit(incomingUnit)) {
      if (conflictPolicy === "overwrite" && incomingUnit.instances.size === 0 && existingUnit.instances.size > 0) {
        errors.push(
          `Backup contains partial/orphan records for existing instance "${instId}" without an instance record; refusing destructive overwrite`,
        );
        continue;
      }
      conflictingInstanceIds.add(instId);
      if (conflictPolicy === "overwrite" && incomingUnit.instances.size > 0) {
        replaceInstanceUnitIds.push(instId);
      }
    }
  }
  if (errors.length > 0) {
    return createInvalidBackupInspection(errors, {
      format: bundle.format,
      warnings,
      duplicates,
      conflicts,
      missingReferences,
      definitionDiagnostics,
      versionCollisions,
    });
  }
  replaceInstanceUnitIds.sort();

  const activeUpserts = createEmptySnapshot();
  const activeCounts = createEmptyCounts();
  let unchangedCount = 0;

  for (const storeName of ACTIVE_STORES) {
    const existingById = new Map();
    for (const rec of currentSnapshot?.[storeName] ?? []) {
      if (
        storeName === "receipts" &&
        typeof rec?.instanceId === "string" &&
        rec.instanceId.length > 0 &&
        typeof rec?.commandId === "string" &&
        rec.commandId.length > 0
      ) {
        const canonicalId = makeReceiptKey(rec.instanceId, rec.commandId);
        existingById.set(canonicalId, { ...rec, key: canonicalId });
      } else {
        const id = getRecordPrimaryKey(storeName, rec);
        if (id) existingById.set(id, rec);
      }
    }
    const isInstanceScoped = INSTANCE_SCOPED_STORES.includes(storeName);
    for (const incoming of classification.activeRecords[storeName]) {
      const id = getRecordPrimaryKey(storeName, incoming);
      if (!id) continue;
      const instId = isInstanceScoped ? getInstanceUnitId(storeName, incoming) : null;
      if (instId && conflictingInstanceIds.has(instId)) {
        conflicts.push({ store: storeName, id, scope: "instance-unit", instanceId: instId });
        if (conflictPolicy === "overwrite") {
          activeUpserts[storeName].push(incoming);
          activeCounts[storeName] += 1;
        }
        continue;
      }
      if (existingById.has(id)) {
        const existing = existingById.get(id);
        if (canonicalJson(existing) === canonicalJson(incoming)) {
          unchangedCount += 1;
          duplicates.push({ store: storeName, id, kind: "already-present" });
        } else {
          conflicts.push({ store: storeName, id });
          if (conflictPolicy === "overwrite") {
            activeUpserts[storeName].push(incoming);
            activeCounts[storeName] += 1;
          }
        }
      } else {
        activeUpserts[storeName].push(incoming);
        activeCounts[storeName] += 1;
      }
    }
  }

  const archiveCandidates = buildArchiveEntries(
    classification.archivedRecords,
    Date.now(),
    QUARANTINE_REASON,
  );
  const archiveEntries = [];
  const legacyArchiveCounts = createEmptyCounts();
  for (const entry of archiveCandidates) {
    if (currentArchivedKeys.has(entry.key)) {
      duplicates.push({ store: "archivedLegacy", id: entry.key, kind: "already-archived" });
      continue;
    }
    archiveEntries.push(entry);
    legacyArchiveCounts[entry.store] += 1;
  }

  const mergedSeqByProcess = new Map(validatedSeqByProcess);
  for (const def of classification.activeRecords.definitions) {
    if (
      typeof def?.processId === "string" &&
      def.processId.length > 0 &&
      Number.isSafeInteger(def.version) &&
      def.version >= 1
    ) {
      const prev = mergedSeqByProcess.get(def.processId) ?? 0;
      if (def.version > prev) mergedSeqByProcess.set(def.processId, def.version);
    }
  }
  const definitionVersionSeqPlan = Array.from(mergedSeqByProcess.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([processId, lastVersion]) => ({ processId, lastVersion }));

  return {
    ok: true,
    format: bundle.format,
    errors,
    warnings,
    counts: activeCounts,
    legacyArchiveCounts,
    unchangedCount,
    duplicates,
    conflicts,
    missingReferences,
    definitionDiagnostics,
    receiptDiagnostics,
    versionCollisions,
    plan: {
      activeUpserts,
      archiveEntries,
      definitionVersionSeq: definitionVersionSeqPlan,
      replaceInstanceUnitIds,
      quarantinedDefIds: [...classification.quarantinedDefIds],
      quarantinedInstanceIds: [...classification.quarantinedInstanceIds],
    },
  };
}

/**
 * Secondary-indexed Map for `MemoryBpmsStore.journal`.
 * Maintains O(1)-updated `#byInstance` and `#byInstanceCommand` indices across all write
 * paths (`commitPlan`, `importBackup`, `runMigration`, `clearAll`) and direct test
 * mutations (`store.journal.set/delete/clear`), while preserving `instanceof Map` and
 * duplicate `(instance_id, command_id)` entries for P1 integrity validation.
 */
class IndexedJournalMap extends Map {
  #byInstance = new Map();
  #byInstanceCommand = new Map();
  #malformedRows = new Map();
  #byCommandMissingInst = new Map();
  #indexedCoords = new Map();

  constructor(entries = undefined) {
    // Call super() with no args so private fields initialize before set() runs.
    super();
    if (entries != null) {
      for (const [k, v] of entries) {
        this.set(k, v);
      }
    }
  }

  set(key, value) {
    if (super.has(key)) {
      this.#unindex(key);
    }
    super.set(key, value);
    this.#index(key, value);
    return this;
  }

  delete(key) {
    if (!super.has(key)) return false;
    this.#unindex(key);
    return super.delete(key);
  }

  clear() {
    this.#byInstance.clear();
    this.#byInstanceCommand.clear();
    this.#malformedRows.clear();
    this.#byCommandMissingInst.clear();
    this.#indexedCoords.clear();
    super.clear();
  }

  getByInstance(instanceId) {
    const instMap = this.#byInstance.get(instanceId);
    return instMap ? Array.from(instMap.values()) : [];
  }

  deleteByInstance(instanceId) {
    const instMap = this.#byInstance.get(instanceId);
    if (!instMap) return 0;
    const keys = Array.from(instMap.keys());
    for (const key of keys) {
      this.#unindex(key);
      super.delete(key);
    }
    return keys.length;
  }

  getByInstanceCommand(instanceId, commandId) {
    const cmdMap = this.#byInstanceCommand.get(instanceId)?.get(commandId);
    const matches = cmdMap ? Array.from(cmdMap.values()) : [];
    if (this.#malformedRows.size > 0) {
      for (const bad of this.#malformedRows.values()) matches.push(bad);
    }
    const missingInstMap = this.#byCommandMissingInst.get(commandId);
    if (missingInstMap) {
      for (const bad of missingInstMap.values()) matches.push(bad);
    }
    return matches;
  }

  #index(key, entry) {
    if (!isPlainObject(entry)) {
      this.#malformedRows.set(key, entry);
      this.#indexedCoords.set(key, { malformed: true, instId: null, cmdId: null });
      return;
    }
    const instId = entry.instance_id;
    const cmdId = entry.command_id;
    const hasInst = typeof instId === "string" && instId.length > 0;
    const hasCmd = typeof cmdId === "string" && cmdId.length > 0;

    if (hasInst) {
      let instMap = this.#byInstance.get(instId);
      if (!instMap) {
        instMap = new Map();
        this.#byInstance.set(instId, instMap);
      }
      instMap.set(key, entry);
    }

    if (hasInst && hasCmd) {
      let byCmd = this.#byInstanceCommand.get(instId);
      if (!byCmd) {
        byCmd = new Map();
        this.#byInstanceCommand.set(instId, byCmd);
      }
      let bucket = byCmd.get(cmdId);
      if (!bucket) {
        bucket = new Map();
        byCmd.set(cmdId, bucket);
      }
      bucket.set(key, entry);
    } else if (!hasInst && hasCmd) {
      let bucket = this.#byCommandMissingInst.get(cmdId);
      if (!bucket) {
        bucket = new Map();
        this.#byCommandMissingInst.set(cmdId, bucket);
      }
      bucket.set(key, entry);
    }

    this.#indexedCoords.set(key, {
      malformed: false,
      instId: hasInst ? instId : null,
      cmdId: hasCmd ? cmdId : null,
    });
  }

  #unindex(key) {
    // Use recorded coordinates rather than live entry fields so in-place mutations cannot leak phantom index entries.
    const coords = this.#indexedCoords.get(key);
    this.#indexedCoords.delete(key);
    if (!coords) return;

    if (coords.malformed) {
      this.#malformedRows.delete(key);
      return;
    }

    const { instId, cmdId } = coords;
    if (instId !== null) {
      const instMap = this.#byInstance.get(instId);
      if (instMap) {
        instMap.delete(key);
        if (instMap.size === 0) this.#byInstance.delete(instId);
      }
    }

    if (instId !== null && cmdId !== null) {
      const byCmd = this.#byInstanceCommand.get(instId);
      if (byCmd) {
        const bucket = byCmd.get(cmdId);
        if (bucket) {
          bucket.delete(key);
          if (bucket.size === 0) byCmd.delete(cmdId);
        }
        if (byCmd.size === 0) this.#byInstanceCommand.delete(instId);
      }
    } else if (instId === null && cmdId !== null) {
      const bucket = this.#byCommandMissingInst.get(cmdId);
      if (bucket) {
        bucket.delete(key);
        if (bucket.size === 0) this.#byCommandMissingInst.delete(cmdId);
      }
    }
  }
}

/**
 * Secondary-indexed Map for `MemoryBpmsStore.workItems` and `MemoryBpmsStore.timers`
 * keyed by `instance_id`. Maintains `#byInstance: Map<instanceId, Set<key>>` and
 * `#indexedInstance: Map<key, instanceId>` across all write paths (`commitPlan`,
 * `importBackup`, `runMigration`, `clearAll`) and direct `set`/`delete`/`clear`
 * mutations while preserving `instanceof Map`, insertion order, and primary keys.
 */
class IndexedInstanceChildMap extends Map {
  #byInstance = new Map();
  #indexedInstance = new Map();

  constructor(entries = undefined) {
    // Call super() with no args so private fields initialize before set() runs.
    super();
    if (entries != null) {
      for (const [k, v] of entries) {
        this.set(k, v);
      }
    }
  }

  set(key, value) {
    if (super.has(key)) {
      this.#unindex(key);
    }
    super.set(key, value);
    this.#index(key, value);
    return this;
  }

  delete(key) {
    if (!super.has(key)) return false;
    this.#unindex(key);
    return super.delete(key);
  }

  clear() {
    this.#byInstance.clear();
    this.#indexedInstance.clear();
    super.clear();
  }

  getKeysByInstance(instanceId) {
    const bucket = this.#byInstance.get(instanceId);
    return bucket ? Array.from(bucket) : [];
  }

  getIndexedBucketCount() {
    return this.#byInstance.size;
  }

  deleteByInstance(instanceId) {
    const bucket = this.#byInstance.get(instanceId);
    if (!bucket) return 0;
    const count = bucket.size;
    for (const key of bucket) {
      this.#indexedInstance.delete(key);
      super.delete(key);
    }
    this.#byInstance.delete(instanceId);
    return count;
  }

  #index(key, row) {
    if (!isPlainObject(row)) return;
    const instId = row.instance_id;
    if (typeof instId !== "string" || instId.length === 0) return;
    let bucket = this.#byInstance.get(instId);
    if (!bucket) {
      bucket = new Set();
      this.#byInstance.set(instId, bucket);
    }
    bucket.add(key);
    this.#indexedInstance.set(key, instId);
  }

  #unindex(key) {
    // Use recorded instanceId rather than live row.instance_id so in-place mutations cannot leak phantom buckets.
    const instId = this.#indexedInstance.get(key);
    if (instId === undefined) return;
    this.#indexedInstance.delete(key);
    const bucket = this.#byInstance.get(instId);
    if (bucket) {
      bucket.delete(key);
      if (bucket.size === 0) {
        this.#byInstance.delete(instId);
      }
    }
  }
}

/**
 * Secondary-indexed Map for `MemoryBpmsStore.workItems`.
 * Extends Round 9 `IndexedInstanceChildMap` with a 2-level `#byRole` map
 * (`Map<role, Map<status | null, Set<key>>>`), `#byStatus` (`Map<status, Set<key>>`),
 * and compact `#indexedMeta` tuples (`[role, status, seq]`) so equal-`created_at_ms`
 * ties preserve primary `Map` insertion order even after in-place role/status updates.
 *
 * Why nested `#byRole` + unified `#indexedMeta` (Round 12 B2):
 * - Eliminates the duplicate `#byRoleStatus` Map, duplicate per-item `Set` membership,
 *   `JSON.stringify([role, status])` pairKey allocations, and separate `#insertSeq` Map.
 * - Keeps `(role, status)` at O(1) bucket lookup, `role`-only across the tiny per-role
 *   status sub-map (including `null` for missing/empty status), and `status`-only /
 *   `admin+status` at O(1) bucket lookup with 0 primary Map iterations and 0 wasted clones.
 * - Unchanged `(role, status)` updates (e.g., `claimWorkItem`) take a zero-allocation
 *   fast path without mutating secondary buckets.
 * Write-through invariant: external callers mutating a stored row must write
 * back via `.set(key, row)` so secondary buckets stay synchronized (runtime
 * `commitPlan` and `importBackup` always clone).
 */
class IndexedWorkItemMap extends IndexedInstanceChildMap {
  #byRole = new Map();
  #byStatus = new Map();
  #indexedMeta = new Map();
  #nextSeq = 0;

  constructor(entries = undefined) {
    // Call super() with no args so subclass private fields initialize before set() runs.
    super();
    if (entries != null) {
      for (const [k, v] of entries) {
        this.set(k, v);
      }
    }
  }

  set(key, value) {
    const validRow = isPlainObject(value);
    const nextRole =
      validRow && typeof value.candidate_role === "string" && value.candidate_role.length > 0
        ? value.candidate_role
        : null;
    const nextStatus =
      validRow && typeof value.status === "string" && value.status.length > 0 ? value.status : null;

    const prev = this.#indexedMeta.get(key);
    super.set(key, value);

    if (prev === undefined) {
      this.#indexedMeta.set(key, [nextRole, nextStatus, this.#nextSeq++]);
      if (nextRole !== null) {
        this.#addToRoleBucket(nextRole, nextStatus, key);
      }
      if (nextStatus !== null) {
        this.#addToBucket(this.#byStatus, nextStatus, key);
      }
      return this;
    }

    const oldRole = prev[0];
    const oldStatus = prev[1];
    if (oldRole === nextRole && oldStatus === nextStatus) {
      return this;
    }

    if (oldRole !== null) {
      this.#removeFromRoleBucket(oldRole, oldStatus, key);
    }
    if (oldStatus !== null && oldStatus !== nextStatus) {
      this.#removeFromBucket(this.#byStatus, oldStatus, key);
    }
    if (nextRole !== null) {
      this.#addToRoleBucket(nextRole, nextStatus, key);
    }
    if (nextStatus !== null && oldStatus !== nextStatus) {
      this.#addToBucket(this.#byStatus, nextStatus, key);
    }
    prev[0] = nextRole;
    prev[1] = nextStatus;
    return this;
  }

  delete(key) {
    if (!this.has(key)) return false;
    this.#unindexWorkItem(key);
    return super.delete(key);
  }

  clear() {
    this.#byRole.clear();
    this.#byStatus.clear();
    this.#indexedMeta.clear();
    this.#nextSeq = 0;
    super.clear();
  }

  deleteByInstance(instanceId) {
    // Base deleteByInstance() calls Map.prototype.delete directly, so unindex work-item buckets first.
    const keys = this.getKeysByInstance(instanceId);
    if (keys.length === 0) return 0;
    for (const key of keys) {
      this.#unindexWorkItem(key);
    }
    return super.deleteByInstance(instanceId);
  }

  getWorkItemIndexStats() {
    let byRoleStatusBuckets = 0;
    for (const statusMap of this.#byRole.values()) {
      for (const st of statusMap.keys()) {
        if (st !== null) byRoleStatusBuckets += 1;
      }
    }
    return {
      byRoleBuckets: this.#byRole.size,
      byStatusBuckets: this.#byStatus.size,
      byRoleStatusBuckets,
      indexedCount: this.#indexedMeta.size,
      insertSeqCount: this.#indexedMeta.size,
    };
  }

  queryWorkItems({ role = null, status = null } = {}) {
    const hasRole = Boolean(role) && role !== "admin";
    const hasStatus = Boolean(status);

    // Unfiltered (or admin without status) needs every work item; avoid unnecessary index overhead.
    if (!hasRole && !hasStatus) {
      return Array.from(super.values())
        .sort((a, b) => (b.created_at_ms ?? 0) - (a.created_at_ms ?? 0))
        .map((w) => structuredClone(w));
    }

    // Preserve exact JS `===` behavior for unusual truthy non-string filter inputs.
    if ((hasRole && typeof role !== "string") || (hasStatus && typeof status !== "string")) {
      return Array.from(super.values())
        .filter((w) => (!hasRole || w.candidate_role === role) && (!hasStatus || w.status === status))
        .sort((a, b) => (b.created_at_ms ?? 0) - (a.created_at_ms ?? 0))
        .map((w) => structuredClone(w));
    }

    const pairs = [];
    const collectBucket = (bucket) => {
      if (!bucket || bucket.size === 0) return;
      for (const key of bucket) {
        const row = super.get(key);
        if (!isPlainObject(row)) continue;
        if (hasRole && row.candidate_role !== role) continue;
        if (hasStatus && row.status !== status) continue;
        const meta = this.#indexedMeta.get(key);
        pairs.push({ row, seq: meta ? meta[2] : 0 });
      }
    };

    if (hasRole && hasStatus) {
      collectBucket(this.#byRole.get(role)?.get(status));
    } else if (hasRole) {
      const statusMap = this.#byRole.get(role);
      if (statusMap) {
        for (const bucket of statusMap.values()) {
          collectBucket(bucket);
        }
      }
    } else {
      collectBucket(this.#byStatus.get(status));
    }

    if (pairs.length === 0) {
      return [];
    }

    // Restore exact primary-Map insertion order (O(K log K), zero full scan)
    // before applying the exact R11/naive stable timestamp comparator so that
    // non-transitive created_at_ms values (e.g. NaN) match full-scan parity.
    pairs.sort((a, b) => a.seq - b.seq);
    pairs.sort((a, b) => (b.row.created_at_ms ?? 0) - (a.row.created_at_ms ?? 0));
    return pairs.map((p) => structuredClone(p.row));
  }

  #addToBucket(map, bucketKey, key) {
    let bucket = map.get(bucketKey);
    if (!bucket) {
      bucket = new Set();
      map.set(bucketKey, bucket);
    }
    bucket.add(key);
  }

  #removeFromBucket(map, bucketKey, key) {
    const bucket = map.get(bucketKey);
    if (!bucket) return;
    bucket.delete(key);
    if (bucket.size === 0) {
      map.delete(bucketKey);
    }
  }

  #addToRoleBucket(role, status, key) {
    let statusMap = this.#byRole.get(role);
    if (!statusMap) {
      statusMap = new Map();
      this.#byRole.set(role, statusMap);
    }
    this.#addToBucket(statusMap, status, key);
  }

  #removeFromRoleBucket(role, status, key) {
    const statusMap = this.#byRole.get(role);
    if (!statusMap) return;
    this.#removeFromBucket(statusMap, status, key);
    if (statusMap.size === 0) {
      this.#byRole.delete(role);
    }
  }

  #unindexWorkItem(key) {
    // Use recorded coordinates rather than live row fields so in-place mutations cannot leak buckets.
    const meta = this.#indexedMeta.get(key);
    if (!meta) return;
    this.#indexedMeta.delete(key);
    if (meta[0] !== null) {
      this.#removeFromRoleBucket(meta[0], meta[1], key);
    }
    if (meta[1] !== null) {
      this.#removeFromBucket(this.#byStatus, meta[1], key);
    }
  }
}

export function compareDueTimers(a, b) {
  const da = a.due_at_ms;
  const db = b.due_at_ms;
  if (da !== db) {
    if (da < db) return -1;
    if (da > db) return 1;
    const diff = da - db;
    if (diff !== 0 && !Number.isNaN(diff)) return diff;
  }
  const tidA = typeof a.timer_id === "string" ? a.timer_id : "";
  const tidB = typeof b.timer_id === "string" ? b.timer_id : "";
  const byId = tidA.localeCompare(tidB);
  if (byId !== 0) return byId;
  const keyA = typeof a.key === "string" ? a.key : "";
  const keyB = typeof b.key === "string" ? b.key : "";
  return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
}

/**
 * Secondary-indexed Map for `MemoryBpmsStore.timers`.
 * Extends Round 9 `IndexedInstanceChildMap` with an indexed binary min-heap
 * (`#heap` + `#heapPos`) over pending timers with non-NaN numeric `due_at_ms`,
 * plus `#coerciblePending` for rare non-number values that coerce via `<=`.
 *
 * Why not lazy deletion: immediate O(log P) swap-with-last removal guarantees
 * zero unbounded tombstone growth under repeated reschedules and cancellations.
 * Why not popping during read: non-mutating branch-pruned DFS ensures reads are
 * exception-safe and cannot lose timers under concurrent access.
 */
class IndexedTimerMap extends IndexedInstanceChildMap {
  #heap = [];
  #heapPos = new Map();

  constructor(entries = undefined) {
    // Call super() with no args so subclass private fields initialize before set() runs.
    super();
    if (entries != null) {
      for (const [k, v] of entries) {
        this.set(k, v);
      }
    }
  }

  set(key, value) {
    if (this.has(key)) {
      this.#unindexDue(key);
    }
    super.set(key, value);
    this.#indexDue(key, value);
    return this;
  }

  delete(key) {
    if (!this.has(key)) return false;
    this.#unindexDue(key);
    return super.delete(key);
  }

  clear() {
    this.#heap.length = 0;
    this.#heapPos.clear();
    super.clear();
  }

  deleteByInstance(instanceId) {
    // Base deleteByInstance() calls Map.prototype.delete directly, so unindex due entries first.
    const keys = this.getKeysByInstance(instanceId);
    if (keys.length === 0) return 0;
    for (const key of keys) {
      this.#unindexDue(key);
    }
    return super.deleteByInstance(instanceId);
  }

  getPendingIndexedCount() {
    return this.#heap.length;
  }

  getDueRows(nowMs = Infinity) {
    if (typeof nowMs !== "number" || Number.isNaN(nowMs)) return [];
    const results = [];
    const heap = this.#heap;
    if (heap.length > 0 && heap[0].dueAtMs <= nowMs) {
      const stack = [0];
      while (stack.length > 0) {
        const i = stack.pop();
        const node = heap[i];
        if (node.dueAtMs > nowMs) continue;
        const row = super.get(node.key);
        if (
          isPlainObject(row) &&
          row.status === "pending" &&
          typeof row.due_at_ms === "number" &&
          !Number.isNaN(row.due_at_ms) &&
          row.due_at_ms <= nowMs
        ) {
          results.push(row);
        }
        const left = (i << 1) + 1;
        if (left < heap.length && heap[left].dueAtMs <= nowMs) {
          stack.push(left);
        }
        const right = left + 1;
        if (right < heap.length && heap[right].dueAtMs <= nowMs) {
          stack.push(right);
        }
      }
    }
    return results;
  }

  #indexDue(key, row) {
    // Why numeric-only: matches IndexedDB by_status_due numeric range semantics and
    // avoids TypeError on Symbol due_at_ms or linear scans of coercible non-numbers.
    if (!isPlainObject(row) || row.status !== "pending") return;
    const due = row.due_at_ms;
    if (typeof due !== "number" || Number.isNaN(due)) return;
    const idx = this.#heap.length;
    this.#heap.push({ key, dueAtMs: due });
    this.#heapPos.set(key, idx);
    this.#siftUp(idx);
  }

  #unindexDue(key) {
    const idx = this.#heapPos.get(key);
    if (idx === undefined) return;
    this.#heapPos.delete(key);
    const lastIdx = this.#heap.length - 1;
    const last = this.#heap.pop();
    if (idx === lastIdx) return;
    this.#heap[idx] = last;
    this.#heapPos.set(last.key, idx);
    this.#siftUp(idx);
    this.#siftDown(idx);
  }

  #siftUp(idx) {
    const heap = this.#heap;
    const pos = this.#heapPos;
    const item = heap[idx];
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      const parent = heap[parentIdx];
      if (item.dueAtMs >= parent.dueAtMs) break;
      heap[idx] = parent;
      pos.set(parent.key, idx);
      idx = parentIdx;
    }
    heap[idx] = item;
    pos.set(item.key, idx);
  }

  #siftDown(idx) {
    const heap = this.#heap;
    const pos = this.#heapPos;
    const n = heap.length;
    const item = heap[idx];
    while (true) {
      const left = (idx << 1) + 1;
      if (left >= n) break;
      let smallest = left;
      const right = left + 1;
      if (right < n && heap[right].dueAtMs < heap[left].dueAtMs) {
        smallest = right;
      }
      if (item.dueAtMs <= heap[smallest].dueAtMs) break;
      const child = heap[smallest];
      heap[idx] = child;
      pos.set(child.key, idx);
      idx = smallest;
    }
    heap[idx] = item;
    pos.set(item.key, idx);
  }
}

export class MemoryBpmsStore {
  constructor() {
    this.definitions = new Map();
    this.instances = new Map();
    this.workItems = new IndexedWorkItemMap();
    this.timers = new IndexedTimerMap();
    this.receipts = new Map();
    this.journal = new IndexedJournalMap();
    this.meta = new Map();
    this.archivedLegacy = new Map();
    this.onBeforeCommit = null;
  }

  async open() {
    return this;
  }

  close() {}

  notify() {}

  onSync() {
    return () => {};
  }

  _raiseDefinitionSeq(processId, version, nowMs = Date.now()) {
    if (typeof processId !== "string" || !processId || !Number.isSafeInteger(version) || version <= 0) {
      return;
    }
    const seqKey = makeDefinitionSeqKey(processId);
    const existing = this.meta.get(seqKey);
    const prev = Number.isSafeInteger(existing?.lastVersion) ? existing.lastVersion : 0;
    if (version > prev) {
      this.meta.set(seqKey, {
        key: seqKey,
        processId,
        lastVersion: version,
        updatedAtMs: nowMs,
      });
    }
  }

  async allocateAndPutDefinition(payload) {
    const seqKey = makeDefinitionSeqKey(payload.processId);
    const { record, nextSeqRecord } = allocateNextDefinitionRecord(
      Array.from(this.definitions.values()),
      this.meta.get(seqKey) ?? null,
      payload,
    );
    if (this.definitions.has(record.definitionVersionId)) {
      throw createStructuredError(
        "definition-id-conflict",
        `Definition ID already exists: ${record.definitionVersionId}`,
      );
    }
    this.definitions.set(record.definitionVersionId, structuredClone(record));
    this.meta.set(nextSeqRecord.key, structuredClone(nextSeqRecord));
    return structuredClone(record);
  }

  async putDefinition(defRecord) {
    this.definitions.set(defRecord.definitionVersionId, structuredClone(defRecord));
    this._raiseDefinitionSeq(defRecord.processId, defRecord.version, defRecord.deployedAtMs ?? Date.now());
    return defRecord;
  }

  async getDefinition(definitionVersionId) {
    const rec = this.definitions.get(definitionVersionId);
    return rec ? structuredClone(rec) : null;
  }

  async deleteDefinition(definitionVersionId) {
    const existing = this.definitions.get(definitionVersionId);
    if (existing) {
      this._raiseDefinitionSeq(existing.processId, existing.version);
    }
    this.definitions.delete(definitionVersionId);
  }

  async listDefinitions() {
    return Array.from(this.definitions.values())
      .map((d) => structuredClone(d))
      .sort((a, b) => (b.deployedAtMs ?? 0) - (a.deployedAtMs ?? 0));
  }

  async getInstance(instanceId) {
    const rec = this.instances.get(instanceId);
    return rec ? structuredClone(rec) : null;
  }

  async listInstances() {
    return Array.from(this.instances.values())
      .map((i) => structuredClone(i))
      .sort((a, b) => (b.updated_at_ms ?? 0) - (a.updated_at_ms ?? 0));
  }

  async listWorkItems({ role = null, status = null } = {}) {
    return this.workItems.queryWorkItems({ role, status });
  }

  async listPendingTimers(nowMs = Infinity) {
    return this.timers
      .getDueRows(nowMs)
      .map((t) => structuredClone(t))
      .sort(compareDueTimers);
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
    const key = makeReceiptKey(instanceId, commandId);
    const rec = this.receipts.get(key);
    if (matchesReceiptIdentity(rec, instanceId, commandId)) {
      return structuredClone(rec);
    }
    // Safe fallback for unmigrated legacy records: always verify stored pair matches verbatim
    const legacyRec = this.receipts.get(`${instanceId}::${commandId}`);
    if (matchesReceiptIdentity(legacyRec, instanceId, commandId)) {
      return structuredClone(legacyRec);
    }
    return null;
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
    const key = makeReceiptKey(instanceId, commandId);
    const rec = this.receipts.get(key);
    const legacyRec = this.receipts.get(`${instanceId}::${commandId}`);
    const matchedReceipt = matchesReceiptIdentity(rec, instanceId, commandId)
      ? rec
      : matchesReceiptIdentity(legacyRec, instanceId, commandId)
        ? legacyRec
        : null;
    if (!matchedReceipt) {
      // Zero journal reads and zero clones on the normal new-command path.
      return { receipt: null, instance: null, journal: [], journalLookupStatus: "ok" };
    }
    const inst = this.instances.get(instanceId) ?? null;
    const journal = this.journal
      .getByInstanceCommand(instanceId, commandId)
      .map((j) => structuredClone(j));
    return {
      receipt: structuredClone(matchedReceipt),
      instance: inst ? structuredClone(inst) : null,
      journal,
      journalLookupStatus: "ok",
    };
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
    const key = makeReceiptKey(instanceId, commandId);
    const rec = this.receipts.get(key);
    const legacyRec = this.receipts.get(`${instanceId}::${commandId}`);
    const matchedReceipt = matchesReceiptIdentity(rec, instanceId, commandId)
      ? rec
      : matchesReceiptIdentity(legacyRec, instanceId, commandId)
        ? legacyRec
        : null;
    const inst = this.instances.get(instanceId) ?? null;
    return {
      receipt: matchedReceipt ? structuredClone(matchedReceipt) : null,
      instance: inst ? structuredClone(inst) : null,
    };
  }

  async migrateReceiptKeys() {
    const plan = planReceiptKeyMigration(Array.from(this.receipts.values()));
    if (!plan.ok) {
      throw createStructuredError(
        "receipt-migration-failed",
        `Failed to migrate legacy receipt keys: ${plan.diagnostics.map((d) => d.reason).join("; ")}`,
        { diagnostics: plan.diagnostics },
      );
    }
    for (const oldKey of plan.keysToDelete) {
      this.receipts.delete(oldKey);
    }
    for (const rec of plan.records) {
      this.receipts.set(rec.key, structuredClone(rec));
    }
    const metaRecord = {
      key: MIGRATION_V3_META_KEY,
      status: "completed",
      schemaVersion: DB_SCHEMA_VERSION,
      migratedCount: plan.migratedCount,
      unchangedCount: plan.unchangedCount,
      updatedAtMs: Date.now(),
    };
    this.meta.set(MIGRATION_V3_META_KEY, metaRecord);
    return {
      migrated: plan.migratedCount > 0,
      migratedCount: plan.migratedCount,
      unchangedCount: plan.unchangedCount,
    };
  }

  async getJournal(instanceId) {
    return this.journal
      .getByInstance(instanceId)
      .map((j) => structuredClone(j))
      .sort((a, b) => {
        const ra = typeof a?.revision === "number" && Number.isFinite(a.revision) ? a.revision : Number.POSITIVE_INFINITY;
        const rb = typeof b?.revision === "number" && Number.isFinite(b.revision) ? b.revision : Number.POSITIVE_INFINITY;
        return ra < rb ? -1 : ra > rb ? 1 : 0;
      });
  }

  async getMeta(key) {
    const rec = this.meta.get(key);
    return rec ? structuredClone(rec) : null;
  }

  async putMeta(record) {
    this.meta.set(record.key, structuredClone(record));
    return record;
  }

  _readActiveSnapshotSync() {
    const definitions = Array.from(this.definitions.values()).map((x) => structuredClone(x));
    const definitionVersionSeq = extractDefinitionVersionSeq(definitions, Array.from(this.meta.values()));
    return {
      definitions,
      instances: Array.from(this.instances.values()).map((x) => structuredClone(x)),
      workItems: Array.from(this.workItems.values()).map((x) => structuredClone(x)),
      timers: Array.from(this.timers.values()).map((x) => structuredClone(x)),
      receipts: Array.from(this.receipts.values()).map((x) => structuredClone(x)),
      journal: Array.from(this.journal.values()).map((x) => structuredClone(x)),
      definitionVersionSeq,
    };
  }

  async _readActiveSnapshot() {
    return this._readActiveSnapshotSync();
  }

  async runMigration({ initialDefinition = null, testLegacyDigests = undefined } = {}) {
    const v3Meta = await this.getMeta(MIGRATION_V3_META_KEY);
    if (v3Meta?.status !== "completed" && this.receipts.size > 0) {
      await this.migrateReceiptKeys();
    }
    const existingMeta = await this.getMeta(MIGRATION_META_KEY);
    if (existingMeta?.status === "completed") {
      return {
        migrated: false,
        alreadyCompleted: true,
        archivedCounts: existingMeta.archivedCounts ?? createEmptyCounts(),
        initialDeployAction: "already-completed",
      };
    }

    const snapshot = await this._readActiveSnapshot();
    const legacyDigestSet = resolveLegacyDigestSet(testLegacyDigests);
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
    for (const entry of archiveEntries) {
      this.archivedLegacy.set(entry.key, entry);
    }

    for (const def of classification.archivedRecords.definitions) {
      this.definitions.delete(def.definitionVersionId);
    }
    for (const inst of classification.archivedRecords.instances) {
      this.instances.delete(inst.instance_id);
    }
    for (const w of classification.archivedRecords.workItems) {
      this.workItems.delete(w.key);
    }
    for (const t of classification.archivedRecords.timers) {
      this.timers.delete(t.key);
    }
    for (const r of classification.archivedRecords.receipts) {
      if (typeof r.key === "string") this.receipts.delete(r.key);
      if (typeof r.instanceId === "string" && r.instanceId.length > 0 && typeof r.commandId === "string" && r.commandId.length > 0) {
        this.receipts.delete(makeReceiptKey(r.instanceId, r.commandId));
      }
    }
    for (const j of classification.archivedRecords.journal) {
      this.journal.delete(j.key ?? `${j.instance_id}::${String(j.revision).padStart(8, "0")}`);
    }

    if (deployPlan.action === "deploy" || deployPlan.action === "deploy-renamed") {
      this.definitions.set(deployPlan.definition.definitionVersionId, structuredClone(deployPlan.definition));
      this._raiseDefinitionSeq(deployPlan.definition.processId, deployPlan.definition.version, nowMs);
    }

    const metaRecord = {
      key: MIGRATION_META_KEY,
      status: "completed",
      schemaVersion: DB_SCHEMA_VERSION,
      initialDeployDone: true,
      migratedAtMs: nowMs,
      archivedCounts: classification.archivedCounts,
      initialDefinitionVersionId: deployPlan.definition?.definitionVersionId ?? null,
    };
    this.meta.set(MIGRATION_META_KEY, metaRecord);

    return {
      migrated: true,
      alreadyCompleted: false,
      archivedCounts: classification.archivedCounts,
      initialDeployAction: deployPlan.action,
      initialDefinitionVersionId: deployPlan.definition?.definitionVersionId ?? null,
    };
  }

  async getArchivedSummary() {
    return summarizeArchivedEntries(Array.from(this.archivedLegacy.values()));
  }

  async exportArchivedLegacy() {
    return buildLegacyArchiveExport(Array.from(this.archivedLegacy.values()));
  }

  async purgeArchivedLegacy() {
    const count = this.archivedLegacy.size;
    this.archivedLegacy.clear();
    return { purged: count };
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
    const receiptKey = makeReceiptKey(instanceId, commandId);
    const rawExisting = this.receipts.get(receiptKey);
    const legacyExisting = this.receipts.get(`${instanceId}::${commandId}`);
    const existingReceipt = matchesReceiptIdentity(rawExisting, instanceId, commandId)
      ? rawExisting
      : matchesReceiptIdentity(legacyExisting, instanceId, commandId)
        ? legacyExisting
        : null;
    if (existingReceipt) {
      if (!matchesReceiptPayloadHash(existingReceipt.payloadHash, payloadHash, legacyPayloadHash)) {
        return {
          ok: false,
          error_code: "command-id-conflict",
          error_message: `Command ID ${commandId} reused with different payload`,
        };
      }
      const currentForReplay = this.instances.get(instanceId);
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
      const instJournal = this.journal.getByInstanceCommand(instanceId, commandId);
      const resCheck = validateReceiptResponseConsistency(existingReceipt, currentForReplay, instJournal, {
        storeName: "receipts",
        requireInstance: false,
        journalLookupStatus: "ok",
      });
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

    const current = this.instances.get(instanceId);
    const actualRev = current ? current.revision : 0;
    if (actualRev !== expectedRevision) {
      return {
        ok: false,
        error_code: "revision-conflict",
        error_message: `Revision mismatch: expected ${expectedRevision}, actual ${actualRev}`,
      };
    }

    if (typeof this.onBeforeCommit === "function") {
      this.onBeforeCommit({ instanceId, commandId, expectedRevision, nextInstance });
    }

    // Pre-clone all new records before mutating any Map so clone errors cannot leave partial writes.
    // Normalize child instance_id to the committed instanceId so omitted/mismatched fields cannot
    // orphan keys or corrupt another instance's secondary index bucket.
    const clonedNextInstance = structuredClone(nextInstance);
    const stagedWorkItems = [];
    for (const item of nextInstance.work_items) {
      const key = `${instanceId}::${item.activation_id}`;
      stagedWorkItems.push([key, { ...structuredClone(item), instance_id: instanceId, key }]);
    }
    const stagedTimers = [];
    for (const tmr of nextInstance.timers) {
      const key = `${instanceId}::${tmr.timer_id}`;
      stagedTimers.push([key, { ...structuredClone(tmr), instance_id: instanceId, key }]);
    }
    const stagedJournal = journalEntry
      ? {
          ...structuredClone(journalEntry),
          key: `${instanceId}::${String(journalEntry.revision).padStart(8, "0")}`,
        }
      : null;
    const clonedReceiptResponse = structuredClone(response);
    const clonedReturnResponse = structuredClone(response);

    this.instances.set(instanceId, clonedNextInstance);

    this.workItems.deleteByInstance(instanceId);
    for (const [key, item] of stagedWorkItems) {
      this.workItems.set(key, item);
    }

    this.timers.deleteByInstance(instanceId);
    for (const [key, tmr] of stagedTimers) {
      this.timers.set(key, tmr);
    }

    if (stagedJournal) {
      this.journal.set(stagedJournal.key, stagedJournal);
    }

    this.receipts.set(receiptKey, {
      key: receiptKey,
      instanceId,
      commandId,
      payloadHash,
      hashVersion: detectPayloadHashVersion(payloadHash),
      state: "completed",
      response: clonedReceiptResponse,
    });

    return { ok: true, replayed: false, response: clonedReturnResponse };
  }

  async exportBackup() {
    // Capture all stores + per-process definition version high-water marks synchronously
    // (zero awaits between reads) so concurrent deploy/delete calls cannot interleave.
    const definitions = Array.from(this.definitions.values())
      .map((d) => structuredClone(d))
      .sort((a, b) => (b.deployedAtMs ?? 0) - (a.deployedAtMs ?? 0));
    const instances = Array.from(this.instances.values())
      .map((i) => structuredClone(i))
      .sort((a, b) => (b.updated_at_ms ?? 0) - (a.updated_at_ms ?? 0));
    const journal = Array.from(this.journal.values()).map((j) => structuredClone(j));
    const receipts = Array.from(this.receipts.values()).map((r) => structuredClone(r));
    const definitionVersionSeq = extractDefinitionVersionSeq(
      definitions,
      Array.from(this.meta.values()),
    );
    return {
      format: BACKUP_FORMAT,
      exportedAtMs: Date.now(),
      definitions,
      instances,
      journal,
      receipts,
      definitionVersionSeq,
    };
  }

  async inspectBackup(bundle, options = {}) {
    // Capture an immutable snapshot of caller bundle and options synchronously before any await
    const captured = captureBackupInput(bundle, options);
    if (!captured.ok) {
      return captured.failure;
    }
    const currentSnapshot = await this._readActiveSnapshot();
    const currentArchivedKeys = new Set(this.archivedLegacy.keys());
    return inspectBackupBundle(captured.bundle, currentSnapshot, {
      currentArchivedKeys,
      conflictPolicy: captured.options.conflictPolicy,
      testLegacyDigests: captured.options.testLegacyDigests,
      alreadyCloned: true,
    });
  }

  async importBackup(bundle, options = {}) {
    // Capture an immutable snapshot of caller bundle and options synchronously before any await or retry
    const captured = captureBackupInput(bundle, options);
    if (!captured.ok) {
      throw createStructuredError("invalid-backup", captured.failure.errors.join("; "), captured.failure);
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const currentSnapshot = await this._readActiveSnapshot();
      const expectedFingerprint = computeSnapshotFingerprint(currentSnapshot);
      const currentArchivedKeys = new Set(this.archivedLegacy.keys());
      const inspection = await inspectBackupBundle(captured.bundle, currentSnapshot, {
        currentArchivedKeys,
        conflictPolicy: captured.options.conflictPolicy,
        testLegacyDigests: captured.options.testLegacyDigests,
        alreadyCloned: true,
      });
      if (!inspection.ok) {
        throw createStructuredError("invalid-backup", inspection.errors.join("; "), inspection);
      }

      // Re-verify live snapshot synchronously (zero awaits before mutation) to prevent TOCTOU races
      const liveSnapshot = this._readActiveSnapshotSync();
      if (computeSnapshotFingerprint(liveSnapshot) !== expectedFingerprint) {
        continue;
      }

      const {
        activeUpserts,
        archiveEntries,
        definitionVersionSeq = [],
        replaceInstanceUnitIds = [],
      } = inspection.plan;
      const nowMs = Date.now();

      // Pre-clone all records before mutating any live Map so clone failures cannot leave partial updates.
      const stagedDefinitions = activeUpserts.definitions.map((def) => structuredClone(def));
      const stagedInstances = activeUpserts.instances.map((inst) => structuredClone(inst));
      const stagedWorkItems = activeUpserts.workItems.map((w) => structuredClone(w));
      const stagedTimers = activeUpserts.timers.map((t) => structuredClone(t));
      const stagedReceipts = activeUpserts.receipts.map((r) => structuredClone(r));
      const stagedJournal = activeUpserts.journal.map((j) => structuredClone(j));
      const stagedArchiveEntries = archiveEntries.map((entry) => structuredClone(entry));

      const replaceSet = new Set(replaceInstanceUnitIds);
      if (replaceSet.size > 0) {
        for (const instId of replaceSet) {
          this.instances.delete(instId);
          this.workItems.deleteByInstance(instId);
          this.timers.deleteByInstance(instId);
          this.journal.deleteByInstance(instId);
        }
        for (const [key, r] of this.receipts.entries()) {
          if (replaceSet.has(r.instanceId)) this.receipts.delete(key);
        }
      }

      for (const def of stagedDefinitions) {
        this.definitions.set(def.definitionVersionId, def);
        this._raiseDefinitionSeq(def.processId, def.version, def.deployedAtMs ?? nowMs);
      }
      for (const seqEntry of definitionVersionSeq) {
        this._raiseDefinitionSeq(seqEntry.processId, seqEntry.lastVersion, nowMs);
      }
      for (const inst of stagedInstances) {
        this.instances.set(inst.instance_id, inst);
        if (!replaceSet.has(inst.instance_id)) {
          this.workItems.deleteByInstance(inst.instance_id);
          this.timers.deleteByInstance(inst.instance_id);
        }
      }
      for (const w of stagedWorkItems) {
        this.workItems.set(w.key, w);
      }
      for (const t of stagedTimers) {
        this.timers.set(t.key, t);
      }
      for (const r of stagedReceipts) {
        this.receipts.set(r.key, r);
      }
      for (const j of stagedJournal) {
        this.journal.set(j.key, j);
      }
      for (const entry of stagedArchiveEntries) {
        this.archivedLegacy.set(entry.key, entry);
      }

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

  async clearAll() {
    this.definitions.clear();
    this.instances.clear();
    this.workItems.clear();
    this.timers.clear();
    this.receipts.clear();
    this.journal.clear();
    this.meta.clear();
    this.archivedLegacy.clear();
  }
}
