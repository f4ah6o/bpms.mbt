/**
 * Extracts executable Process IR from BPMN 2.0 XML without relying on DOMParser,
 * so it runs identically in Node.js, browser main thread, and Dedicated Web Workers.
 * Uses @f12o/bpmn for full XML parsing, semantics validation, and linting.
 */
import * as bpmn from "@f12o/bpmn";

const TAG_KIND_MAP = {
  startEvent: "StartEvent",
  endEvent: "EndEvent",
  userTask: "UserTask",
  exclusiveGateway: "ExclusiveGateway",
  parallelGateway: "ParallelGateway",
  intermediateCatchEvent: "IntermediateCatchEvent",
  scriptTask: "ScriptTask",
  serviceTask: "ServiceTask",
  sendTask: "SendTask",
  receiveTask: "ReceiveTask",
  manualTask: "ManualTask",
  businessRuleTask: "BusinessRuleTask",
  task: "Task",
  inclusiveGateway: "InclusiveGateway",
  eventBasedGateway: "EventBasedGateway",
  complexGateway: "ComplexGateway",
  subProcess: "SubProcess",
  callActivity: "CallActivity",
  boundaryEvent: "BoundaryEvent",
  intermediateThrowEvent: "IntermediateThrowEvent",
};

function decodeXmlEntities(text) {
  return String(text ?? "")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttrs(attrText) {
  const attrs = {};
  const re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrText)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2] ?? m[3] ?? "");
  }
  return attrs;
}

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

function extractProcessBlock(xml) {
  const openRe = /<(?:[\w-]+:)?process\b([^>]*)>/i;
  const openMatch = openRe.exec(xml);
  if (!openMatch) return null;
  const attrs = parseAttrs(openMatch[1]);
  const startIdx = openMatch.index + openMatch[0].length;
  const closeRe = /<\/(?:[\w-]+:)?process\s*>/i;
  const rest = xml.slice(startIdx);
  const closeMatch = closeRe.exec(rest);
  const body = closeMatch ? rest.slice(0, closeMatch.index) : rest;
  return { attrs, body };
}

export function parseProcessIr(xml) {
  const block = extractProcessBlock(xml);
  if (!block) {
    return {
      process_id: "",
      name: "",
      is_executable: false,
      nodes: [],
      flows: [],
    };
  }
  const { attrs, body } = block;
  const nodes = [];
  const flows = [];

  const tagNames = Object.keys(TAG_KIND_MAP).join("|");
  const nodeRe = new RegExp(
    `<(?:[\\w-]+:)?(${tagNames})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w-]+:)?\\1\\s*>)`,
    "g",
  );
  let m;
  while ((m = nodeRe.exec(body)) !== null) {
    const localTag = m[1];
    const nodeAttrs = parseAttrs(m[2] ?? "");
    const inner = m[3] ?? "";
    const kind = TAG_KIND_MAP[localTag] ?? localTag;

    let candidate_role = "";
    let form_ref = "";
    const workMatch = /<(?:[\w-]+:)?work\b([^>]*?)\/?>/.exec(inner);
    if (workMatch) {
      const workAttrs = parseAttrs(workMatch[1]);
      candidate_role = workAttrs.candidateRole ?? "";
      form_ref = workAttrs.formRef ?? "";
    }

    let timer_duration_ms = 0;
    if (kind === "IntermediateCatchEvent") {
      const durMatch = /<(?:[\w-]+:)?timeDuration\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?timeDuration\s*>/.exec(inner);
      if (durMatch) {
        timer_duration_ms = parseIsoDurationMs(decodeXmlEntities(durMatch[1]));
      }
    }

    nodes.push({
      id: nodeAttrs.id ?? "",
      kind,
      name: nodeAttrs.name ?? nodeAttrs.id ?? "",
      candidate_role,
      form_ref,
      default_flow: nodeAttrs.default ?? "",
      timer_duration_ms,
    });
  }

  const flowRe = /<(?:[\w-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?sequenceFlow\s*>)/g;
  const defaultFlowIds = new Set(nodes.map((n) => n.default_flow).filter(Boolean));
  while ((m = flowRe.exec(body)) !== null) {
    const fAttrs = parseAttrs(m[1] ?? "");
    const inner = m[2] ?? "";
    let condition_expr = "";
    const condMatch = /<(?:[\w-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?conditionExpression\s*>/.exec(inner);
    if (condMatch) {
      condition_expr = decodeXmlEntities(condMatch[1]).trim();
    }
    const id = fAttrs.id ?? "";
    flows.push({
      id,
      source: fAttrs.sourceRef ?? "",
      target: fAttrs.targetRef ?? "",
      condition_expr,
      is_default: defaultFlowIds.has(id),
    });
  }

  return {
    process_id: attrs.id ?? "",
    name: attrs.name ?? attrs.id ?? "",
    is_executable: String(attrs.isExecutable ?? "").toLowerCase() === "true",
    nodes,
    flows,
  };
}

/**
 * Validates BPMN XML with @f12o/bpmn (parse + validateSemantics + lint)
 * and extracts the Process IR for the MoonBit BPMS engine.
 */
export function inspectBpmnXml(xml) {
  let doc;
  const bpmnDiagnostics = [];
  try {
    doc = bpmn.parse(xml);
  } catch (err) {
    return {
      ok: false,
      doc: null,
      ir: parseProcessIr(xml),
      bpmnDiagnostics: [
        {
          element_id: "",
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
  const ir = parseProcessIr(xml);
  return {
    ok: bpmnDiagnostics.length === 0,
    doc,
    ir,
    bpmnDiagnostics,
    warnings,
  };
}
