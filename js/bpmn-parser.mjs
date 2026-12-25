/**
 * Extracts executable Process IR from BPMN 2.0 XML using @f12o/bpmn's canonical
 * Process IR exporter (`exportProcessIR`), with zero regex XML parsing and zero
 * DOMParser dependency so it runs identically in Node.js, browser, and Workers.
 */
import * as bpmn from "@f12o/bpmn";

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
    ir_version: "bpmn.mbt/process-ir@1",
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
      "@f12o/bpmn does not expose exportProcessIR(); run `node scripts/sync-pinned-upstreams.mjs` to sync the pinned bpmn.mbt commit.",
    );
  }
}

/**
 * Adapts canonical `bpmn.mbt/process-ir@1` output to the BPMS MoonBit engine's
 * ProcessIr schema while preserving `ir_version` and `canonical_ir`.
 */
export function adaptCanonicalProcessIr(canonicalIr, options = {}) {
  const processes = Array.isArray(canonicalIr?.processes) ? canonicalIr.processes : [];
  let proc = null;
  if (options.processId) {
    proc = processes.find((p) => p.id === options.processId) ?? null;
  } else {
    proc = processes.find((p) => p.is_executable) ?? processes[0] ?? null;
  }
  if (!proc) {
    return {
      ...emptyProcessIr(),
      ir_version: canonicalIr?.ir_version ?? "bpmn.mbt/process-ir@1",
      canonical_ir: canonicalIr ?? null,
    };
  }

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
    is_default: Boolean(flow.is_default),
  }));

  return {
    ir_version: canonicalIr.ir_version ?? "bpmn.mbt/process-ir@1",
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
  const exportOpts = options.processId ? { processId: options.processId } : undefined;
  try {
    const canonicalIr = bpmn.exportProcessIR(doc, exportOpts);
    return adaptCanonicalProcessIr(canonicalIr, options);
  } catch {
    return emptyProcessIr();
  }
}

/**
 * Validates BPMN XML with @f12o/bpmn (parse + validateSemantics + lint)
 * and extracts the canonical Process IR for the MoonBit BPMS engine.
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

  const exportOpts = options.processId ? { processId: options.processId } : undefined;
  let canonicalIr = null;
  try {
    canonicalIr = bpmn.exportProcessIR(doc, exportOpts);
  } catch (err) {
    bpmnDiagnostics.push({
      element_id: err?.diagnostic?.element_id ?? options.processId ?? "",
      code: err?.diagnostic?.code ?? "process-ir-error",
      reason: err?.message ?? "Failed to export canonical Process IR",
      fix: "Check processId selection and BPMN 2.0 process definitions",
    });
    return {
      ok: false,
      doc,
      ir: emptyProcessIr(),
      canonicalIr: null,
      bpmnDiagnostics,
      warnings,
    };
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
  const ir = adaptCanonicalProcessIr(canonicalIr, options);
  return {
    ok: bpmnDiagnostics.length === 0,
    doc,
    ir,
    canonicalIr,
    bpmnDiagnostics,
    warnings,
  };
}
