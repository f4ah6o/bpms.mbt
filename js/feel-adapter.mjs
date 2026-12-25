/**
 * Evaluates BPMN XOR condition expressions using @f12o/bpmn/expressions (FEEL).
 *   - Undefined variables are never coerced to false (returns ok: false).
 *   - Non-boolean results return ok: false.
 *   - Propagates structured `error_kind` diagnostics from @f12o/bpmn/expressions.
 *   - When canonical Process IR (`ir`) is provided, synthesizes a minimal single-process
 *     BPMN XML strictly from `ir.flows` (zero regex XML re-parsing) so non-selected
 *     processes can never leak errors or exhaust the document expression budget.
 *   - Preserves document-level `<bpmn:definitions expressionLanguage="...">` from
 *     canonical IR (or recovered XML) instead of overwriting it with FEEL.
 *   - For legacy persisted definitions whose IR flows omit `condition_language`
 *     or lack document-level `expression_language` metadata, recovers languages from
 *     `xml` via @f12o/bpmn's canonical `exportProcessIR` (strictly scoped to
 *     `ir.process_id`) and fails closed (never defaulting to FEEL and never falling
 *     back to unscoped raw XML) for any flow whose effective language cannot be verified.
 *   - No eval, arbitrary script execution, or variable mutation.
 */
import * as bpmn from "@f12o/bpmn";
import { evaluateExpressions } from "@f12o/bpmn/expressions";

const DEFAULT_FEEL_LANGUAGE = "https://www.omg.org/spec/DMN/20191111/FEEL/";

function escapeXmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXmlText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function recoverConditionLanguagesFromXml(xml, processId) {
  if (typeof xml !== "string" || xml.length === 0) return null;
  if (typeof bpmn.parse !== "function" || typeof bpmn.exportProcessIR !== "function") {
    return null;
  }
  try {
    const doc = bpmn.parse(xml);
    const hasProcessId = typeof processId === "string" && processId.length > 0;
    const canonicalIr = bpmn.exportProcessIR(
      doc,
      hasProcessId ? { processId } : undefined,
    );
    const processes = Array.isArray(canonicalIr?.processes) ? canonicalIr.processes : [];
    const proc = hasProcessId
      ? processes.find((p) => p.id === processId) ?? null
      : processes[0] ?? null;
    if (!proc || !Array.isArray(proc.flows)) return null;
    const langByFlowId = new Map();
    for (const f of proc.flows) {
      if (typeof f?.id === "string") {
        langByFlowId.set(f.id, f.condition?.language ? String(f.condition.language).trim() : "");
      }
    }
    const docExpressionLanguage =
      typeof canonicalIr?.expression_language === "string"
        ? canonicalIr.expression_language.trim()
        : "";
    return { langByFlowId, docExpressionLanguage };
  } catch {
    return null;
  }
}

function hasAuthoritativeDocLangMetadata(ir) {
  if (typeof ir?.expression_language === "string" && ir.expression_language.trim().length > 0) {
    return true;
  }
  if (
    ir?.canonical_ir &&
    typeof ir.canonical_ir === "object" &&
    Object.hasOwn(ir.canonical_ir, "expression_language")
  ) {
    return true;
  }
  return false;
}

function resolveDocumentExpressionLanguage(ir, recovered) {
  if (typeof ir?.expression_language === "string" && ir.expression_language.trim().length > 0) {
    return ir.expression_language.trim();
  }
  if (
    typeof ir?.canonical_ir?.expression_language === "string" &&
    ir.canonical_ir.expression_language.trim().length > 0
  ) {
    return ir.canonical_ir.expression_language.trim();
  }
  if (recovered && typeof recovered.docExpressionLanguage === "string" && recovered.docExpressionLanguage.length > 0) {
    return recovered.docExpressionLanguage;
  }
  return DEFAULT_FEEL_LANGUAGE;
}

function buildScopedConditionXml(ir, flowSet, rawXml) {
  const flows = (ir?.flows ?? []).filter((f) => {
    if (!f?.condition_expr) return false;
    if (flowSet && !flowSet.has(f.id)) return false;
    return true;
  });
  if (flows.length === 0) {
    return { xml: null, missingLanguageFlowIds: [] };
  }

  const needsFlowRecovery = flows.some((f) => typeof f.condition_language !== "string");
  const hasDocLangMetadata = hasAuthoritativeDocLangMetadata(ir);
  const needsDocLangRecovery =
    !hasDocLangMetadata &&
    flows.some((f) => typeof f.condition_language !== "string" || f.condition_language.trim() === "");

  let recovered = null;
  if (needsFlowRecovery || needsDocLangRecovery) {
    recovered = recoverConditionLanguagesFromXml(rawXml, ir?.process_id);
  }

  const missingLanguageFlowIds = [];
  const evaluableFlows = [];
  for (const f of flows) {
    if (typeof f.condition_language === "string") {
      const explicitLang = f.condition_language.trim();
      if (explicitLang.length === 0 && needsDocLangRecovery && !recovered) {
        // Flow inherits document-level expressionLanguage, which could not be verified from XML.
        missingLanguageFlowIds.push(f.id);
      } else {
        evaluableFlows.push({ flow: f, resolvedLang: explicitLang });
      }
    } else if (recovered && recovered.langByFlowId.has(f.id)) {
      evaluableFlows.push({ flow: f, resolvedLang: recovered.langByFlowId.get(f.id) });
    } else {
      // Fail closed: never assume FEEL and never fall back to unscoped raw XML.
      missingLanguageFlowIds.push(f.id);
    }
  }

  if (evaluableFlows.length === 0) {
    return { xml: null, missingLanguageFlowIds };
  }

  const docExprLang = resolveDocumentExpressionLanguage(ir, recovered);
  const flowXml = evaluableFlows
    .map(({ flow: f, resolvedLang }) => {
      const langAttr = resolvedLang ? ` language="${escapeXmlAttr(resolvedLang)}"` : "";
      return `    <bpmn:sequenceFlow id="${escapeXmlAttr(f.id)}" sourceRef="${escapeXmlAttr(f.source || "s")}" targetRef="${escapeXmlAttr(f.target || "t")}"><bpmn:conditionExpression${langAttr}>${escapeXmlText(f.condition_expr)}</bpmn:conditionExpression></bpmn:sequenceFlow>`;
    })
    .join("\n");

  const procId = escapeXmlAttr(ir?.process_id || "selected_process");
  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" expressionLanguage="${escapeXmlAttr(docExprLang)}" id="ScopedFeelDefs">\n  <bpmn:process id="${procId}" isExecutable="true">\n${flowXml}\n  </bpmn:process>\n</bpmn:definitions>`,
    missingLanguageFlowIds,
  };
}

export function evaluateXorConditions(xml, variables = {}, allowedFlowIds = null, ir = null) {
  const flowSet =
    allowedFlowIds instanceof Set
      ? allowedFlowIds
      : Array.isArray(allowedFlowIds)
        ? new Set(allowedFlowIds)
        : null;

  let targetXml = xml;
  const conditions = [];
  if (ir && Array.isArray(ir.flows)) {
    const scoped = buildScopedConditionXml(ir, flowSet, xml);
    for (const flowId of scoped.missingLanguageFlowIds) {
      conditions.push({
        flow_id: flowId,
        ok: false,
        matched: false,
        error: `Legacy IR for flow ${flowId} is missing condition_language and could not be recovered from source XML`,
        error_kind: "missing-condition-language",
      });
    }
    if (!scoped.xml) {
      return conditions;
    }
    targetXml = scoped.xml;
  }

  let results;
  try {
    results = evaluateExpressions({ xml: targetXml }, variables);
  } catch (err) {
    return [
      ...conditions,
      {
        flow_id: "*",
        ok: false,
        matched: false,
        error: err?.message ?? "Failed to evaluate BPMN expressions",
        error_kind: err?.diagnostic?.code ?? "parse-error",
      },
    ];
  }

  for (const row of results) {
    if (row.role !== "conditionExpression") continue;
    if (flowSet && !flowSet.has(row.element_id)) continue;
    if (row.status === "evaluated" && typeof row.value === "boolean") {
      conditions.push({
        flow_id: row.element_id,
        ok: true,
        matched: row.value,
        error: "",
        error_kind: "",
      });
    } else {
      conditions.push({
        flow_id: row.element_id,
        ok: false,
        matched: false,
        error: row.message || `Condition on ${row.element_id} did not evaluate to a boolean`,
        error_kind:
          row.error_kind ||
          (row.status === "evaluated" ? "non-boolean-result" : row.status || "evaluation-error"),
      });
    }
  }
  return conditions;
}
