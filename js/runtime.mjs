/**
 * High-level BPMS runtime combining:
 *   - @f12o/bpmn for BPMN 2.0 parse, semantics/lint validation, SVG/Business Flow rendering, and FEEL evaluation
 *   - f4ah6o/bpms + f4ah6o/workflows MoonBit kernel (bpms_invoke) for deterministic transitions & durable commit plans
 *   - IndexedDB or Memory store for atomic persistence, migration, and safe backup restore
 */
import * as bpmn from "@f12o/bpmn";
import { bpms_invoke } from "../dist/bpms_core.mjs";
import { inspectBpmnXml } from "./bpmn-parser.mjs";
import { evaluateXorConditions } from "./feel-adapter.mjs";
import { FORM_REGISTRY } from "./examples.mjs";
import {
  hashCommandPayload,
  hashPayload,
  matchesReceiptPayloadHash,
  MemoryBpmsStore,
  sha256HexUtf8,
  validateReceiptResponseConsistency,
} from "./store-contract.mjs";

function invokeKernel(payload) {
  return JSON.parse(bpms_invoke(JSON.stringify(payload)));
}

async function readReceiptWithContext(store, instanceId, commandId) {
  if (typeof store.getReceiptWithContext === "function") {
    const ctx = await store.getReceiptWithContext(instanceId, commandId);
    const receipt = ctx?.receipt ?? null;
    const journalLookupError = ctx?.journalLookupError;
    const journalLookupStatus =
      journalLookupError != null
        ? "failed"
        : (ctx?.journalLookupStatus ??
            (!receipt ? "ok" : Array.isArray(ctx?.journal) ? "ok" : "failed"));
    return {
      receipt,
      instance: ctx?.instance ?? null,
      journal: ctx?.journal,
      journalLookupStatus,
      journalLookupError,
    };
  }
  if (typeof store.getReceiptWithInstance === "function") {
    const { receipt, instance } = await store.getReceiptWithInstance(instanceId, commandId);
    if (!receipt) {
      return { receipt: null, instance: instance ?? null, journal: [], journalLookupStatus: "ok" };
    }
    if (typeof store.getJournal !== "function") {
      return { receipt, instance: instance ?? null, journal: [], journalLookupStatus: "omitted" };
    }
    try {
      const journal = await store.getJournal(instanceId);
      return {
        receipt,
        instance: instance ?? null,
        journal,
        journalLookupStatus: Array.isArray(journal) ? "ok" : "failed",
      };
    } catch (err) {
      // Why not substitute []: distinguish journal lookup failure from absent history.
      return {
        receipt,
        instance: instance ?? null,
        journal: null,
        journalLookupStatus: "failed",
        journalLookupError: err,
      };
    }
  }
  const receipt = await store.getReceipt(instanceId, commandId);
  if (!receipt) return { receipt: null, instance: null, journal: [], journalLookupStatus: "ok" };
  const instance = await store.getInstance(instanceId);
  if (typeof store.getJournal !== "function") {
    return { receipt, instance: instance ?? null, journal: [], journalLookupStatus: "omitted" };
  }
  try {
    const journal = await store.getJournal(instanceId);
    return {
      receipt,
      instance: instance ?? null,
      journal,
      journalLookupStatus: Array.isArray(journal) ? "ok" : "failed",
    };
  } catch (err) {
    return {
      receipt,
      instance: instance ?? null,
      journal: null,
      journalLookupStatus: "failed",
      journalLookupError: err,
    };
  }
}

function resolveExistingReceiptReplay(
  instanceId,
  commandId,
  existingReceipt,
  existingInst,
  journalEntries,
  payloadHash,
  legacyPayloadHash,
  journalLookupStatus = undefined,
  journalLookupError = undefined,
) {
  const matched = matchesReceiptPayloadHash(existingReceipt.payloadHash, payloadHash, legacyPayloadHash);
  const check = invokeKernel({
    op: "check_receipt",
    existing_state: existingReceipt.state,
    existing_hash: existingReceipt.payloadHash,
    incoming_hash: matched ? existingReceipt.payloadHash : payloadHash,
  });
  if (check.status === "replay") {
    if (!existingInst) {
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
      existingInst,
      journalEntries,
      { storeName: "receipts", requireInstance: true, journalLookupStatus, journalLookupError },
    );
    if (!resCheck.ok) {
      return {
        ok: false,
        error_code: "receipt-response-conflict",
        error_message: resCheck.diagnostics.map((d) => d.reason).join("; "),
        diagnostics: resCheck.diagnostics,
      };
    }
    return { ...structuredClone(existingReceipt.response), ok: true, replayed: true };
  }
  return {
    ok: false,
    error_code: "command-id-conflict",
    error_message: `Command ${commandId} reused with different payload`,
  };
}

function deepFreeze(value) {
  if (value === null || typeof value !== "object") return value;
  Object.freeze(value);
  if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item);
  } else {
    for (const key of Object.keys(value)) {
      const desc = Object.getOwnPropertyDescriptor(value, key);
      if (desc && Object.hasOwn(desc, "value")) {
        deepFreeze(desc.value);
      }
    }
  }
  return value;
}

/**
 * Synchronously validates and deep-clones a mutable caller JSON object before any `await`,
 * returning an immutable frozen snapshot so receipt hashing, FEEL evaluation, retries,
 * persistence, and response construction all observe the exact same data.
 *
 * Uses `Object.defineProperty` so own data keys such as `"__proto__"` from `JSON.parse`
 * are preserved as own enumerable data properties instead of triggering prototype mutation
 * or silent key loss, and rejects accessor properties before any side effects.
 */
function snapshotJsonObject(raw, fieldName) {
  if (raw === undefined) {
    return { ok: true, value: deepFreeze({}) };
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ok: false,
      error_code: "invalid-input",
      error_message: `${fieldName} must be a plain JSON object`,
    };
  }
  const seen = new Set();
  function cloneValue(val, path) {
    if (val === null || typeof val === "boolean" || typeof val === "string") {
      return val;
    }
    if (typeof val === "number") {
      if (!Number.isFinite(val)) {
        throw new Error(`${path} contains non-finite number (${val})`);
      }
      return val;
    }
    if (typeof val === "bigint" || typeof val === "symbol" || typeof val === "function") {
      throw new Error(`${path} contains unsupported type (${typeof val})`);
    }
    if (typeof val !== "object") {
      throw new Error(`${path} contains unsupported value`);
    }
    if (seen.has(val)) {
      throw new Error(`${path} contains a circular reference`);
    }
    if (Array.isArray(val)) {
      seen.add(val);
      const out = [];
      for (let i = 0; i < val.length; i += 1) {
        const desc = Object.getOwnPropertyDescriptor(val, i);
        if (!desc || !Object.hasOwn(desc, "value") || desc.value === undefined) {
          throw new Error(`${path}[${i}] must be a defined JSON data element`);
        }
        out.push(cloneValue(desc.value, `${path}[${i}]`));
      }
      seen.delete(val);
      return out;
    }
    const proto = Object.getPrototypeOf(val);
    if (proto !== Object.prototype && proto !== null) {
      const ctorName = val.constructor?.name || "non-plain object";
      throw new Error(`${path} must be a plain JSON object (got ${ctorName})`);
    }
    seen.add(val);
    const out = {};
    for (const key of Object.keys(val)) {
      const desc = Object.getOwnPropertyDescriptor(val, key);
      if (!desc || !Object.hasOwn(desc, "value")) {
        throw new Error(`${path}.${key} must be a plain data property (accessors are not supported)`);
      }
      const propVal = desc.value;
      if (propVal === undefined) continue;
      Object.defineProperty(out, key, {
        value: cloneValue(propVal, `${path}.${key}`),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    seen.delete(val);
    return out;
  }
  try {
    const cloned = cloneValue(raw, fieldName);
    return { ok: true, value: deepFreeze(cloned) };
  } catch (err) {
    return {
      ok: false,
      error_code: "invalid-input",
      error_message: err?.message || `Invalid ${fieldName}`,
    };
  }
}

function withActiveNodes(snapshot, variables) {
  const activeNodes = [...new Set((snapshot.tokens ?? []).map((t) => t.node_id))];
  return {
    ...snapshot,
    active_nodes: activeNodes,
    variables: structuredClone(variables ?? {}),
  };
}

function makeId(prefix) {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

const SAFE_SVG_TAGS = new Set([
  "svg",
  "g",
  "defs",
  "marker",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "title",
  "desc",
  "clipPath",
  "linearGradient",
  "radialGradient",
  "stop",
]);

function isUnsafeUriValue(value) {
  const normalized = String(value ?? "")
    .replace(/[\u0000-\u0020]+/g, "")
    .toLowerCase();
  return (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("data:")
  );
}

/**
 * Strips active script, animation, foreignObject, and unsafe URI constructs from rendered SVG markup
 * so arbitrary user-provided BPMN XML can be previewed safely in the browser.
 * Uses a strict DOM allowlist when DOMParser is available, with regex fallback in non-DOM runtimes.
 */
export function sanitizeSvgMarkup(markup) {
  const raw = String(markup ?? "");
  if (typeof DOMParser !== "undefined" && typeof XMLSerializer !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
      const root = doc.documentElement;
      if (root && root.nodeName.toLowerCase() === "svg" && !doc.querySelector("parsererror")) {
        const walk = (el) => {
          for (const child of Array.from(el.children)) {
            const tag = child.localName || child.nodeName;
            if (!SAFE_SVG_TAGS.has(tag)) {
              child.remove();
              continue;
            }
            for (const attr of Array.from(child.attributes)) {
              const name = attr.name.toLowerCase();
              if (name.startsWith("on")) {
                child.removeAttribute(attr.name);
                continue;
              }
              if (name === "style" && /(?:url\s*\(|@import|expression\s*\()/i.test(attr.value)) {
                child.removeAttribute(attr.name);
                continue;
              }
              if ((name === "href" || name === "xlink:href" || name === "src") && isUnsafeUriValue(attr.value)) {
                child.removeAttribute(attr.name);
              }
            }
            walk(child);
          }
        };
        for (const attr of Array.from(root.attributes)) {
          if (attr.name.toLowerCase().startsWith("on")) {
            root.removeAttribute(attr.name);
          }
        }
        walk(root);
        return new XMLSerializer().serializeToString(root);
      }
    } catch {
      // Fall through to regex sanitization
    }
  }
  return raw
    .replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*'|[^\s>]*(?:javascript|vbscript|data):[^\s>]*)/gi, "");
}

export class BpmsRuntime {
  constructor({ store = new MemoryBpmsStore(), clock = () => Date.now(), forms = FORM_REGISTRY } = {}) {
    this.store = store;
    this.clock = clock;
    this.forms = forms;
  }

  validateDefinition(xml, options = {}) {
    const inspected = inspectBpmnXml(xml, options);
    const kernel = inspected.ok
      ? invokeKernel({ op: "validate_definition", ir: inspected.ir })
      : { diagnostics: [] };
    const diagnostics = [...inspected.bpmnDiagnostics, ...(kernel.diagnostics ?? [])];
    for (const node of inspected.ir.nodes) {
      if (node.kind === "UserTask" && node.form_ref && !this.forms[node.form_ref]) {
        diagnostics.push({
          element_id: node.id,
          code: "unknown-form-ref",
          reason: `Form reference '${node.form_ref}' is not registered`,
          fix: `Use a registered formRef (${Object.keys(this.forms).join(", ")})`,
        });
      }
    }
    return {
      ok: diagnostics.length === 0,
      ir: inspected.ir,
      availableProcesses: inspected.availableProcesses ?? [],
      diagnostics,
      warnings: inspected.warnings ?? [],
    };
  }

  /**
   * Validates and prepares a definition record without writing to storage.
   * Used during two-phase migration so async SHA-256 work runs outside IDB transactions.
   */
  async prepareDefinitionRecord({ xml, label = "", versionNumber = 1, processId = undefined }) {
    const validation = this.validateDefinition(xml, { processId });
    if (!validation.ok) {
      return {
        ok: false,
        diagnostics: validation.diagnostics,
        warnings: validation.warnings,
        availableProcesses: validation.availableProcesses,
      };
    }
    const xmlDigest = await sha256HexUtf8(xml);
    const selectedProcessId = validation.ir.process_id;
    const definitionVersionId = `${selectedProcessId}@v${versionNumber}-${xmlDigest.slice(0, 8)}`;
    const definition = {
      definitionVersionId,
      processId: selectedProcessId,
      name: label || validation.ir.name || selectedProcessId,
      version: versionNumber,
      digest: xmlDigest,
      xmlDigest,
      xml,
      ir: validation.ir,
      runtimeVersion: "bpms.mbt@0.1.0",
      deployedAtMs: this.clock(),
    };
    return { ok: true, definition, warnings: validation.warnings };
  }

  async deployDefinition({ xml, label = "", processId = undefined }) {
    const validation = this.validateDefinition(xml, { processId });
    if (!validation.ok) {
      return {
        ok: false,
        diagnostics: validation.diagnostics,
        warnings: validation.warnings,
        availableProcesses: validation.availableProcesses,
      };
    }
    if (typeof this.store.allocateAndPutDefinition !== "function") {
      return {
        ok: false,
        error_code: "store-unsupported-atomic-deploy",
        error_message:
          "Store must implement allocateAndPutDefinition() for atomic definition version allocation",
      };
    }
    // Compute SHA-256 strictly outside any storage transaction.
    const xmlDigest = await sha256HexUtf8(xml);
    const selectedProcessId = validation.ir.process_id;
    const record = await this.store.allocateAndPutDefinition({
      processId: selectedProcessId,
      xmlDigest,
      name: label || validation.ir.name || selectedProcessId,
      xml,
      ir: validation.ir,
      runtimeVersion: "bpms.mbt@0.1.0",
      deployedAtMs: this.clock(),
    });
    return { ok: true, definition: structuredClone(record), warnings: validation.warnings };
  }

  inspectInstanceCompatibility(instance, definition) {
    const missingForms = [];
    if (!definition) {
      return { compatible: false, missingDefinition: true, missingForms };
    }
    for (const item of instance.work_items ?? []) {
      if (item.status === "open" && item.form_ref && !this.forms[item.form_ref]) {
        missingForms.push(item.form_ref);
      }
    }
    return {
      compatible: missingForms.length === 0,
      missingDefinition: false,
      missingForms: [...new Set(missingForms)],
    };
  }

  async startInstance({
    definitionVersionId,
    instanceId = makeId("case"),
    commandId = makeId("cmd"),
    actor = "local-user",
    variables = {},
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
    const varsSnap = snapshotJsonObject(variables, "variables");
    if (!varsSnap.ok) {
      return {
        ok: false,
        error_code: varsSnap.error_code,
        error_message: varsSnap.error_message,
      };
    }
    const immutableVariables = varsSnap.value;
    const commandPayload = deepFreeze({
      op: "start",
      definitionVersionId,
      instanceId,
      actor,
      variables: immutableVariables,
    });

    const def = await this.store.getDefinition(definitionVersionId);
    if (!def) {
      return {
        ok: false,
        error_code: "definition-not-found",
        error_message: `Definition not found: ${definitionVersionId}`,
      };
    }
    const observedTimeMs = this.clock();
    const payloadHash = await hashCommandPayload(commandPayload);
    const legacyPayloadHash = hashPayload(commandPayload);
    const {
      receipt: existingReceipt,
      instance: existingInstForReplay,
      journal: existingJournalForReplay,
      journalLookupStatus: existingJournalStatus,
      journalLookupError: existingJournalError,
    } = await readReceiptWithContext(this.store, instanceId, commandId);
    if (existingReceipt) {
      return resolveExistingReceiptReplay(
        instanceId,
        commandId,
        existingReceipt,
        existingInstForReplay,
        existingJournalForReplay,
        payloadHash,
        legacyPayloadHash,
        existingJournalStatus,
        existingJournalError,
      );
    }

    const selectedFlows = (def.ir?.flows ?? []).map((f) => f.id);
    const conditions = evaluateXorConditions(def.xml, immutableVariables, selectedFlows, def.ir);
    const plan = invokeKernel({
      op: "start_instance",
      ir: def.ir,
      instance_id: instanceId,
      definition_version_id: definitionVersionId,
      command_id: commandId,
      actor,
      conditions,
      observed_time_ms: observedTimeMs,
    });
    if (!plan.ok) {
      return {
        ok: false,
        error_code: plan.error_code,
        error_message: plan.error_message,
        diagnostics: plan.snapshot?.diagnostics ?? [],
      };
    }

    const nextInstance = withActiveNodes(plan.snapshot, immutableVariables);
    const response = { instance: nextInstance, transitions: plan.transitions };
    const commit = await this.store.commitPlan({
      instanceId,
      commandId,
      payloadHash,
      legacyPayloadHash,
      expectedRevision: 0,
      nextInstance,
      journalEntry: plan.journal_entry,
      response,
    });
    if (!commit.ok) return commit;
    return { ok: true, replayed: commit.replayed, ...structuredClone(commit.response) };
  }

  async claimWorkItem({ instanceId, activationId, actor, actorRole, commandId = makeId("cmd"), expectedRevision = null }) {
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
    const commandPayload = deepFreeze({ op: "claim", instanceId, activationId, actor, actorRole });
    const payloadHash = await hashCommandPayload(commandPayload);
    const legacyPayloadHash = hashPayload(commandPayload);
    const {
      receipt: existingReceipt,
      instance: existingInstForReplay,
      journal: existingJournalForReplay,
      journalLookupStatus: existingJournalStatus,
      journalLookupError: existingJournalError,
    } = await readReceiptWithContext(this.store, instanceId, commandId);
    if (existingReceipt) {
      return resolveExistingReceiptReplay(
        instanceId,
        commandId,
        existingReceipt,
        existingInstForReplay,
        existingJournalForReplay,
        payloadHash,
        legacyPayloadHash,
        existingJournalStatus,
        existingJournalError,
      );
    }

    const inst = await this.store.getInstance(instanceId);
    if (!inst) {
      return { ok: false, error_code: "instance-not-found", error_message: `Instance not found: ${instanceId}` };
    }
    const def = await this.store.getDefinition(inst.definition_version_id);
    if (!def) {
      return {
        ok: false,
        error_code: "definition-missing",
        error_message: `Pinned definition missing: ${inst.definition_version_id}`,
      };
    }
    const targetRev = expectedRevision ?? inst.revision;
    const observedTimeMs = this.clock();
    const plan = invokeKernel({
      op: "claim_work_item",
      snapshot: inst,
      expected_revision: targetRev,
      activation_id: activationId,
      command_id: commandId,
      actor,
      actor_role: actorRole,
      observed_time_ms: observedTimeMs,
    });
    if (!plan.ok) return plan;

    const nextInstance = withActiveNodes(plan.snapshot, inst.variables ?? {});
    const response = { instance: nextInstance };
    const commit = await this.store.commitPlan({
      instanceId,
      commandId,
      payloadHash,
      legacyPayloadHash,
      expectedRevision: targetRev,
      nextInstance,
      journalEntry: plan.journal_entry,
      response,
    });
    if (!commit.ok) return commit;
    return { ok: true, replayed: commit.replayed, ...structuredClone(commit.response) };
  }

  async completeWorkItem({
    instanceId,
    activationId,
    actor,
    actorRole,
    input = {},
    commandId = makeId("cmd"),
    expectedRevision = null,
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
    const inputSnap = snapshotJsonObject(input, "input");
    if (!inputSnap.ok) {
      return {
        ok: false,
        error_code: inputSnap.error_code,
        error_message: inputSnap.error_message,
      };
    }
    const immutableInput = inputSnap.value;
    const commandPayload = deepFreeze({
      op: "complete",
      instanceId,
      activationId,
      actor,
      actorRole,
      input: immutableInput,
    });
    const payloadHash = await hashCommandPayload(commandPayload);
    const legacyPayloadHash = hashPayload(commandPayload);
    const {
      receipt: existingReceipt,
      instance: existingInstForReplay,
      journal: existingJournalForReplay,
      journalLookupStatus: existingJournalStatus,
      journalLookupError: existingJournalError,
    } = await readReceiptWithContext(this.store, instanceId, commandId);
    if (existingReceipt) {
      return resolveExistingReceiptReplay(
        instanceId,
        commandId,
        existingReceipt,
        existingInstForReplay,
        existingJournalForReplay,
        payloadHash,
        legacyPayloadHash,
        existingJournalStatus,
        existingJournalError,
      );
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const inst = await this.store.getInstance(instanceId);
      if (!inst) {
        return { ok: false, error_code: "instance-not-found", error_message: `Instance not found: ${instanceId}` };
      }
      const def = await this.store.getDefinition(inst.definition_version_id);
      if (!def) {
        return {
          ok: false,
          error_code: "definition-missing",
          error_message: `Pinned definition missing: ${inst.definition_version_id}`,
        };
      }

      const targetRev = expectedRevision ?? inst.revision;
      const observedTimeMs = this.clock();

      const item = inst.work_items.find((w) => w.activation_id === activationId);
      const clonedInput = structuredClone(immutableInput);
      const nextVariables = {
        ...(inst.variables ?? {}),
        ...clonedInput,
        ...(item ? { [`branch_${item.node_id}`]: structuredClone(immutableInput) } : {}),
      };

      const selectedFlows = (def.ir?.flows ?? []).map((f) => f.id);
      const conditions = evaluateXorConditions(def.xml, nextVariables, selectedFlows, def.ir);
      const plan = invokeKernel({
        op: "complete_work_item",
        ir: def.ir,
        snapshot: inst,
        expected_revision: targetRev,
        activation_id: activationId,
        command_id: commandId,
        actor,
        actor_role: actorRole,
        conditions,
        observed_time_ms: observedTimeMs,
      });

      if (!plan.ok) {
        if (plan.error_code === "deadline-preempted") {
          await this.tickDueTimers();
          if (expectedRevision === null) continue;
        }
        return {
          ok: false,
          error_code: plan.error_code,
          error_message: plan.error_message,
          diagnostics: plan.snapshot?.diagnostics ?? [],
        };
      }

      const nextInstance = withActiveNodes(plan.snapshot, nextVariables);
      const response = { instance: nextInstance, transitions: plan.transitions };
      const commit = await this.store.commitPlan({
        instanceId,
        commandId,
        payloadHash,
        legacyPayloadHash,
        expectedRevision: targetRev,
        nextInstance,
        journalEntry: plan.journal_entry,
        response,
      });

      if (commit.ok) {
        return { ok: true, replayed: commit.replayed, ...structuredClone(commit.response) };
      }
      if (commit.error_code === "revision-conflict" && expectedRevision === null) {
        continue;
      }
      return commit;
    }

    return { ok: false, error_code: "revision-conflict", error_message: "Concurrent update conflict after retries" };
  }

  async tickDueTimers() {
    const observedTimeMs = this.clock();
    const dueTimers = await this.store.listPendingTimers(observedTimeMs);
    const fired = [];
    const conflicts = [];
    for (const timer of dueTimers) {
      const commandId = `timer:${timer.step_key}`;
      const timerPayload = { op: "fire_timer", timerId: timer.timer_id, stepKey: timer.step_key };
      const payloadHash = await hashCommandPayload(timerPayload);
      const legacyPayloadHash = hashPayload(timerPayload);
      const {
        receipt: existingReceipt,
        instance: existingInstForReplay,
        journal: existingJournalForReplay,
        journalLookupStatus: existingJournalStatus,
        journalLookupError: existingJournalError,
      } = await readReceiptWithContext(this.store, timer.instance_id, commandId);
      if (existingReceipt) {
        const replayCheck = resolveExistingReceiptReplay(
          timer.instance_id,
          commandId,
          existingReceipt,
          existingInstForReplay,
          existingJournalForReplay,
          payloadHash,
          legacyPayloadHash,
          existingJournalStatus,
          existingJournalError,
        );
        if (!replayCheck.ok) {
          conflicts.push({
            instanceId: timer.instance_id,
            timerId: timer.timer_id,
            commandId,
            error_code: replayCheck.error_code,
            error_message: replayCheck.error_message,
            diagnostics: replayCheck.diagnostics ?? [],
          });
        }
        continue;
      }

      const inst = existingInstForReplay ?? (await this.store.getInstance(timer.instance_id));
      if (!inst) continue;
      const def = await this.store.getDefinition(inst.definition_version_id);
      if (!def) continue;

      const selectedFlows = (def.ir?.flows ?? []).map((f) => f.id);
      const conditions = evaluateXorConditions(def.xml, inst.variables ?? {}, selectedFlows, def.ir);
      const plan = invokeKernel({
        op: "fire_timer",
        ir: def.ir,
        snapshot: inst,
        expected_revision: inst.revision,
        timer_id: timer.timer_id,
        command_id: commandId,
        conditions,
        observed_time_ms: observedTimeMs,
      });
      if (!plan.ok) continue;

      const nextInstance = withActiveNodes(plan.snapshot, inst.variables ?? {});
      const response = { instance: nextInstance, transitions: plan.transitions };
      const commit = await this.store.commitPlan({
        instanceId: timer.instance_id,
        commandId,
        payloadHash,
        legacyPayloadHash,
        expectedRevision: inst.revision,
        nextInstance,
        journalEntry: plan.journal_entry,
        response,
      });
      if (!commit.ok && commit.error_code && commit.error_code !== "revision-conflict") {
        conflicts.push({
          instanceId: timer.instance_id,
          timerId: timer.timer_id,
          commandId,
          error_code: commit.error_code,
          error_message: commit.error_message,
          diagnostics: commit.diagnostics ?? [],
        });
      } else if (commit.ok && !commit.replayed) {
        fired.push({ instanceId: timer.instance_id, timerId: timer.timer_id, stepKey: timer.step_key });
      }
    }
    return conflicts.length > 0 ? { observedTimeMs, fired, conflicts } : { observedTimeMs, fired };
  }

  renderDiagramSvg(xml) {
    const doc = bpmn.parse(xml);
    return sanitizeSvgMarkup(bpmn.renderSvg(doc));
  }

  renderBusinessFlowView(xml) {
    const doc = bpmn.parse(xml);
    return sanitizeSvgMarkup(bpmn.renderView(doc));
  }

  diffDefinitions(beforeXml, afterXml) {
    const a = bpmn.parse(beforeXml);
    const b = bpmn.parse(afterXml);
    return bpmn.diff(a, b);
  }
}
