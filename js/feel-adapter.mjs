/**
 * Evaluates BPMN XOR condition expressions using @f12o/bpmn/expressions (FEEL).
 *   - Undefined variables are never coerced to false (returns ok: false).
 *   - Non-boolean results return ok: false.
 *   - Propagates structured `error_kind` diagnostics from @f12o/bpmn/expressions.
 *   - When canonical Process IR (`ir`) is provided, synthesizes a minimal single-process
 *     BPMN XML strictly from `ir.flows` (zero regex XML re-parsing) so non-selected
 *     processes can never leak errors or exhaust the document expression budget.
 *   - No eval, arbitrary script execution, or variable mutation.
 */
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

function buildScopedConditionXml(ir, flowSet) {
  const flows = (ir?.flows ?? []).filter((f) => {
    if (!f?.condition_expr) return false;
    if (flowSet && !flowSet.has(f.id)) return false;
    return true;
  });
  if (flows.length === 0) return null;

  const flowXml = flows
    .map((f) => {
      const langAttr = f.condition_language
        ? ` language="${escapeXmlAttr(f.condition_language)}"`
        : "";
      return `    <bpmn:sequenceFlow id="${escapeXmlAttr(f.id)}" sourceRef="${escapeXmlAttr(f.source || "s")}" targetRef="${escapeXmlAttr(f.target || "t")}"><bpmn:conditionExpression${langAttr}>${escapeXmlText(f.condition_expr)}</bpmn:conditionExpression></bpmn:sequenceFlow>`;
    })
    .join("\n");

  const procId = escapeXmlAttr(ir?.process_id || "selected_process");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" expressionLanguage="${DEFAULT_FEEL_LANGUAGE}" id="ScopedFeelDefs">\n  <bpmn:process id="${procId}" isExecutable="true">\n${flowXml}\n  </bpmn:process>\n</bpmn:definitions>`;
}

export function evaluateXorConditions(xml, variables = {}, allowedFlowIds = null, ir = null) {
  const flowSet =
    allowedFlowIds instanceof Set
      ? allowedFlowIds
      : Array.isArray(allowedFlowIds)
        ? new Set(allowedFlowIds)
        : null;

  let targetXml = xml;
  if (ir && Array.isArray(ir.flows)) {
    targetXml = buildScopedConditionXml(ir, flowSet);
    if (!targetXml) return [];
  }

  let results;
  try {
    results = evaluateExpressions({ xml: targetXml }, variables);
  } catch (err) {
    return [
      {
        flow_id: "*",
        ok: false,
        matched: false,
        error: err?.message ?? "Failed to evaluate BPMN expressions",
        error_kind: err?.diagnostic?.code ?? "parse-error",
      },
    ];
  }

  const conditions = [];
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
