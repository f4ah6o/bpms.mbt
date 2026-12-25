/**
 * Evaluates BPMN XOR condition expressions using @f12o/bpmn/expressions (FEEL).
 *   - Undefined variables are never coerced to false (returns ok: false).
 *   - Non-boolean results return ok: false.
 *   - Propagates structured `error_kind` diagnostics from @f12o/bpmn/expressions.
 *   - No eval, arbitrary script execution, or variable mutation.
 */
import { evaluateExpressions } from "@f12o/bpmn/expressions";

export function evaluateXorConditions(xml, variables = {}) {
  let results;
  try {
    results = evaluateExpressions({ xml }, variables);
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
        error_kind: row.error_kind || (row.status === "evaluated" ? "non-boolean-result" : row.status || "evaluation-error"),
      });
    }
  }
  return conditions;
}
