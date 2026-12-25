/**
 * Extracts executable Process IR from BPMN 2.0 XML using @f12o/bpmn's canonical
 * Process IR exporter (`exportProcessIR`), with zero regex XML parsing and zero
 * DOMParser dependency so it runs identically in Node.js, browser, and Workers.
 */
import * as bpmn from "@f12o/bpmn";

export const SUPPORTED_IR_VERSION = "bpmn.mbt/process-ir@1";

export function parseIsoDurationMs(text) {
  const trimmed = String(text ?? "").trim();
  const m = /^PT([1-9]\d*)([SMH])$/.exec(trimmed);
  if (!m) return 0;
  const n = Number(m[1]);
  const unit = m[2];
  if (unit === "S") return n * 1000;
  if (unit === "M") return n * 60000;
  if (unit === "H") return n * 3600000;
  return 0;
}

function emptyProcessIr() {
  return {
    ir_version: SUPPORTED_IR_VERSION,
    process_id: "",
    name: "",
    is_executable: false,
    nodes: [],
    flows: [],
    canonical_ir: null,
  };
}

function assertCanonicalExporter() {
  if (typeof bpmn.exportProcessIR !== "function") {
    throw new Error(
      "@f12o/bpmn does not expose exportProcessIR(); run `npm run bootstrap` to sync the pinned bpmn.mbt commit.",
    );
  }
}

/**
 * Lists all `<bpmn:process>` entries present in a BPMN 2.0 XML document.
 */
export function listBpmnProcesses(xml) {
  assertCanonicalExporter();
  const doc = bpmn.parse(xml);
  const canonicalIr = bpmn.exportProcessIR(doc);
  return (canonicalIr?.processes ?? []).map((p) => ({
    id: p.id ?? "",
    name: p.name || p.id || "",
    is_executable: Boolean(p.is_executable),
  }));
}

function createProcessSelectionError(diag, availableProcesses = []) {
  const err = new Error(diag.reason || diag.code);
  err.code = diag.code;
  err.diagnostics = [diag];
  err.availableProcesses = availableProcesses;
  return err;
}

/**
 * Shared process selection contract used consistently across `adaptCanonicalProcessIr`,
 * `parseProcessIr`, `inspectBpmnXml`, `validateDefinition`, and `deployDefinition`.
 * Never silently picks the first executable process when multiple executable processes exist.
 */
function selectProcessFromCanonicalIr(canonicalIr, options = {}) {
  const diagnostics = [];
  const irVersion = canonicalIr?.ir_version ?? SUPPORTED_IR_VERSION;
  if (irVersion !== SUPPORTED_IR_VERSION) {
    diagnostics.push({
      element_id: "",
      code: "unsupported-ir-version",
      reason: `Unsupported Process IR version '${irVersion}' (expected '${SUPPORTED_IR_VERSION}')`,
      fix: `Sync a compatible @f12o/bpmn exporter producing '${SUPPORTED_IR_VERSION}'`,
    });
    return { ok: false, irVersion, proc: null, availableProcesses: [], diagnostics };
  }

  const allProcesses = Array.isArray(canonicalIr?.processes) ? canonicalIr.processes : [];
  const availableProcesses = allProcesses.map((p) => ({
    id: p.id ?? "",
    name: p.name || p.id || "",
    is_executable: Boolean(p.is_executable),
  }));

  const idCounts = new Map();
  for (const p of allProcesses) {
    const pid = p.id ?? "";
    if (!pid) continue;
    idCounts.set(pid, (idCounts.get(pid) ?? 0) + 1);
  }
  for (const [dupId, count] of idCounts.entries()) {
    if (count > 1) {
      diagnostics.push({
        element_id: dupId,
        code: "duplicate-process-id",
        reason: `Duplicate BPMN process ID '${dupId}' appears ${count} times in the same definitions document`,
        fix: "Assign a unique id attribute to every <bpmn:process> element",
      });
    }
  }

  const requestedProcessId =
    typeof options.processId === "string" && options.processId.trim().length > 0
      ? options.processId.trim()
      : null;
  const allowNonExecutable = Boolean(options.allowNonExecutable);

  let proc = null;
  if (requestedProcessId) {
    const matched = allProcesses.find((p) => p.id === requestedProcessId) ?? null;
    if (!matched) {
      const availableList = availableProcesses.map((p) => p.id).filter(Boolean).join(", ") || "(none)";
      diagnostics.push({
        element_id: requestedProcessId,
        code: "unknown-process",
        reason: `Process '${requestedProcessId}' was not found in BPMN definitions (available: ${availableList})`,
        fix: `Select one of the available executable processes: ${availableList}`,
      });
    } else if (!matched.is_executable && !allowNonExecutable) {
      diagnostics.push({
        element_id: requestedProcessId,
        code: "non-executable-process",
        reason: `Selected process '${requestedProcessId}' has isExecutable="false" and cannot be deployed`,
        fix: `Set isExecutable="true" on <bpmn:process id="${requestedProcessId}"> or select an executable process`,
      });
    } else {
      proc = matched;
    }
  } else {
    const executables = allProcesses.filter((p) => p.is_executable);
    if (executables.length === 0) {
      diagnostics.push({
        element_id: "",
        code: "no-executable-process",
        reason: 'No executable <bpmn:process isExecutable="true"> found in BPMN definitions',
        fix: 'Mark a process with isExecutable="true" before deploying',
      });
    } else if (executables.length > 1) {
      const ids = executables.map((p) => p.id).filter(Boolean).join(", ");
      diagnostics.push({
        element_id: "",
        code: "ambiguous-process-selection",
        reason: `Multiple executable processes found (${ids}); explicit processId is required`,
        fix: `Pass processId explicitly (one of: ${ids})`,
      });
    } else {
      proc = executables[0];
    }
  }

  return {
    ok: diagnostics.length === 0 && proc !== null,
    irVersion,
    proc: diagnostics.length === 0 ? proc : null,
    availableProcesses,
    diagnostics,
  };
}

/**
 * Adapts canonical `bpmn.mbt/process-ir@1` output to the BPMS MoonBit engine's
 * ProcessIr schema while preserving `ir_version` and `canonical_ir`.
 * Enforces explicit multi-process selection consistently with `inspectBpmnXml`.
 */
export function adaptCanonicalProcessIr(canonicalIr, options = {}) {
  const selection = selectProcessFromCanonicalIr(canonicalIr, options);
  if (!selection.ok) {
    throw createProcessSelectionError(selection.diagnostics[0], selection.availableProcesses);
  }
  const { irVersion, proc } = selection;

  const nodes = (proc.nodes ?? []).map((node) => {
    let candidate_role = "";
    let form_ref = "";
    for (const ext of node.extensions ?? []) {
      if (ext.local_name === "work") {
        candidate_role = ext.attributes?.candidateRole ?? candidate_role;
        form_ref = ext.attributes?.formRef ?? form_ref;
      }
    }

    let timer_duration_ms = 0;
    if (node.kind === "IntermediateCatchEvent") {
      for (const ed of node.event_definitions ?? []) {
        if ((ed.kind === "TimerEventDefinition" || ed.kind === "timer") && ed.time_duration) {
          timer_duration_ms = parseIsoDurationMs(ed.time_duration);
          break;
        }
      }
    }

    return {
      id: node.id ?? "",
      kind: node.kind ?? "",
      name: node.name || node.id || "",
      candidate_role,
      form_ref,
      default_flow: node.default_flow ?? "",
      timer_duration_ms,
    };
  });

  const flows = (proc.flows ?? []).map((flow) => ({
    id: flow.id ?? "",
    source: flow.source ?? "",
    target: flow.target ?? "",
    condition_expr: flow.condition?.expression ? String(flow.condition.expression).trim() : "",
    condition_language: flow.condition?.language ? String(flow.condition.language).trim() : "",
    is_default: Boolean(flow.is_default),
  }));

  return {
    ir_version: irVersion,
    process_id: proc.id ?? "",
    name: proc.name || proc.id || "",
    is_executable: Boolean(proc.is_executable),
    nodes,
    flows,
    canonical_ir: canonicalIr,
  };
}

export function parseProcessIr(xml, options = {}) {
  assertCanonicalExporter();
  let doc;
  try {
    doc = bpmn.parse(xml);
  } catch {
    return emptyProcessIr();
  }
  // Export all processes first so selection rules (ambiguous-process-selection,
  // duplicate-process-id, unknown-process, non-executable-process) match inspectBpmnXml.
  const allIr = bpmn.exportProcessIR(doc);
  const selection = selectProcessFromCanonicalIr(allIr, options);
  if (!selection.ok) {
    throw createProcessSelectionError(selection.diagnostics[0], selection.availableProcesses);
  }
  const canonicalIr = bpmn.exportProcessIR(doc, { processId: selection.proc.id });
  return adaptCanonicalProcessIr(canonicalIr, {
    ...options,
    processId: selection.proc.id,
  });
}

/**
 * Validates BPMN XML with @f12o/bpmn (parse + validateSemantics + lint),
 * enforces explicit multi-process selection rules, and extracts the canonical
 * Process IR for the MoonBit BPMS engine.
 */
export function inspectBpmnXml(xml, options = {}) {
  assertCanonicalExporter();
  let doc;
  const bpmnDiagnostics = [];
  try {
    doc = bpmn.parse(xml);
  } catch (err) {
    return {
      ok: false,
      doc: null,
      ir: emptyProcessIr(),
      availableProcesses: [],
      bpmnDiagnostics: [
        {
          element_id: err?.diagnostic?.element_id ?? "",
          code: err?.diagnostic?.code ?? "xml-parse-error",
          reason: err?.message ?? "Failed to parse BPMN XML",
          fix: "Check BPMN 2.0 XML syntax and namespaces",
        },
      ],
    };
  }

  const semIssues = bpmn.validateSemantics(doc) ?? [];
  for (const issue of semIssues) {
    if (issue.severity === "error") {
      bpmnDiagnostics.push({
        element_id: issue.element_id ?? issue.id ?? "",
        code: issue.code ?? "bpmn-semantics",
        reason: issue.message ?? "BPMN semantic error",
        fix: "Fix the BPMN semantic violation reported by @f12o/bpmn",
      });
    }
  }
  const lintIssues = bpmn.lint(doc) ?? [];
  const warnings = lintIssues.filter((i) => i.severity !== "error");

  let allIr = null;
  try {
    allIr = bpmn.exportProcessIR(doc);
  } catch (err) {
    bpmnDiagnostics.push({
      element_id: err?.diagnostic?.element_id ?? "",
      code: err?.diagnostic?.code ?? "process-ir-error",
      reason: err?.message ?? "Failed to export canonical Process IR",
      fix: "Check BPMN 2.0 process definitions",
    });
    return {
      ok: false,
      doc,
      ir: emptyProcessIr(),
      canonicalIr: null,
      availableProcesses: [],
      bpmnDiagnostics,
      warnings,
    };
  }

  if (allIr.ir_version && allIr.ir_version !== SUPPORTED_IR_VERSION) {
    bpmnDiagnostics.push({
      element_id: "",
      code: "unsupported-ir-version",
      reason: `Unsupported Process IR version '${allIr.ir_version}' (expected '${SUPPORTED_IR_VERSION}')`,
      fix: `Sync a compatible @f12o/bpmn exporter producing '${SUPPORTED_IR_VERSION}'`,
    });
    return {
      ok: false,
      doc,
      ir: emptyProcessIr(),
      canonicalIr: allIr,
      availableProcesses: [],
      bpmnDiagnostics,
      warnings,
    };
  }

  const allProcesses = Array.isArray(allIr.processes) ? allIr.processes : [];
  const availableProcesses = allProcesses.map((p) => ({
    id: p.id ?? "",
    name: p.name || p.id || "",
    is_executable: Boolean(p.is_executable),
  }));

  // Detect duplicate <bpmn:process id="..."> definitions
  const idCounts = new Map();
  for (const p of allProcesses) {
    const pid = p.id ?? "";
    if (!pid) continue;
    idCounts.set(pid, (idCounts.get(pid) ?? 0) + 1);
  }
  for (const [dupId, count] of idCounts.entries()) {
    if (count > 1) {
      bpmnDiagnostics.push({
        element_id: dupId,
        code: "duplicate-process-id",
        reason: `Duplicate BPMN process ID '${dupId}' appears ${count} times in the same definitions document`,
        fix: "Assign a unique id attribute to every <bpmn:process> element",
      });
    }
  }

  const requestedProcessId =
    typeof options.processId === "string" && options.processId.trim().length > 0
      ? options.processId.trim()
      : null;

  let selectedProcessId = requestedProcessId;
  if (requestedProcessId) {
    const matched = allProcesses.find((p) => p.id === requestedProcessId);
    if (!matched) {
      const availableList = availableProcesses.map((p) => p.id).filter(Boolean).join(", ") || "(none)";
      bpmnDiagnostics.push({
        element_id: requestedProcessId,
        code: "unknown-process",
        reason: `Process '${requestedProcessId}' was not found in BPMN definitions (available: ${availableList})`,
        fix: `Select one of the available executable processes: ${availableList}`,
      });
    } else if (!matched.is_executable) {
      bpmnDiagnostics.push({
        element_id: requestedProcessId,
        code: "non-executable-process",
        reason: `Selected process '${requestedProcessId}' has isExecutable="false" and cannot be deployed`,
        fix: `Set isExecutable="true" on <bpmn:process id="${requestedProcessId}"> or select an executable process`,
      });
    }
  } else {
    const executables = allProcesses.filter((p) => p.is_executable);
    if (executables.length === 0) {
      bpmnDiagnostics.push({
        element_id: "",
        code: "no-executable-process",
        reason: "No executable <bpmn:process isExecutable=\"true\"> found in BPMN definitions",
        fix: "Mark a process with isExecutable=\"true\" before deploying",
      });
    } else if (executables.length > 1) {
      const ids = executables.map((p) => p.id).filter(Boolean).join(", ");
      bpmnDiagnostics.push({
        element_id: "",
        code: "ambiguous-process-selection",
        reason: `Multiple executable processes found (${ids}); explicit processId is required`,
        fix: `Pass processId explicitly (one of: ${ids})`,
      });
    } else {
      selectedProcessId = executables[0].id;
    }
  }

  if (bpmnDiagnostics.length > 0) {
    return {
      ok: false,
      doc,
      ir: emptyProcessIr(),
      canonicalIr: allIr,
      availableProcesses,
      bpmnDiagnostics,
      warnings,
    };
  }

  let canonicalIr = allIr;
  if (selectedProcessId) {
    try {
      canonicalIr = bpmn.exportProcessIR(doc, { processId: selectedProcessId });
    } catch (err) {
      bpmnDiagnostics.push({
        element_id: err?.diagnostic?.element_id ?? selectedProcessId,
        code: err?.diagnostic?.code ?? "process-ir-error",
        reason: err?.message ?? "Failed to export canonical Process IR",
        fix: "Check processId selection and BPMN 2.0 process definitions",
      });
      return {
        ok: false,
        doc,
        ir: emptyProcessIr(),
        canonicalIr: null,
        availableProcesses,
        bpmnDiagnostics,
        warnings,
      };
    }
  }

  for (const diag of canonicalIr.diagnostics ?? []) {
    if (diag.severity === "error") {
      bpmnDiagnostics.push({
        element_id: diag.element_id ?? "",
        code: diag.code ?? "process-ir-error",
        reason: diag.message ?? "Process IR export error",
        fix: "Check processId selection and BPMN 2.0 process definitions",
      });
    }
  }

  const ir = adaptCanonicalProcessIr(canonicalIr, { processId: selectedProcessId });
  return {
    ok: bpmnDiagnostics.length === 0,
    doc,
    ir,
    canonicalIr,
    availableProcesses,
    bpmnDiagnostics,
    warnings,
  };
}
