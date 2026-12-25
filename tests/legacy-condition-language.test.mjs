import assert from "node:assert/strict";
import test from "node:test";
import {
  BpmsRuntime,
  MemoryBpmsStore,
  evaluateXorConditions,
  parseProcessIr,
} from "../js/index.mjs";

const LEGACY_NON_FEEL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  id="Defs_LegacyNonFeel">
  <bpmn:process id="proc_legacy_lang" isExecutable="true">
    <bpmn:startEvent id="s1"/>
    <bpmn:exclusiveGateway id="gw1" default="f_default"/>
    <bpmn:userTask id="t_yes" name="Yes Task">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="e_default"/>
    <bpmn:endEvent id="e_yes"/>
    <bpmn:sequenceFlow id="f0" sourceRef="s1" targetRef="gw1"/>
    <bpmn:sequenceFlow id="f_js" sourceRef="gw1" targetRef="t_yes">
      <bpmn:conditionExpression language="javascript">approved = true</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_default" sourceRef="gw1" targetRef="e_default"/>
    <bpmn:sequenceFlow id="f_done" sourceRef="t_yes" targetRef="e_yes"/>
  </bpmn:process>
</bpmn:definitions>`;

const DOC_LEVEL_NON_FEEL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  expressionLanguage="javascript"
                  id="Defs_DocLevelNonFeel">
  <bpmn:process id="proc_doc_lang" isExecutable="true">
    <bpmn:startEvent id="s1"/>
    <bpmn:exclusiveGateway id="gw1" default="f_default"/>
    <bpmn:userTask id="t_yes" name="Yes Task">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="e_default"/>
    <bpmn:endEvent id="e_yes"/>
    <bpmn:sequenceFlow id="f0" sourceRef="s1" targetRef="gw1"/>
    <bpmn:sequenceFlow id="f_inherited" sourceRef="gw1" targetRef="t_yes">
      <bpmn:conditionExpression>approved = true</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_default" sourceRef="gw1" targetRef="e_default"/>
    <bpmn:sequenceFlow id="f_done" sourceRef="t_yes" targetRef="e_yes"/>
  </bpmn:process>
</bpmn:definitions>`;

test("legacy persisted definition missing condition_language in IR does not mis-evaluate non-FEEL condition as FEEL", async () => {
  // Simulate a definition persisted before Round 3 (IR flow lacks `condition_language` property)
  const legacyIrWithoutConditionLanguage = {
    ir_version: "bpmn.mbt/process-ir@1",
    process_id: "proc_legacy_lang",
    name: "proc_legacy_lang",
    is_executable: true,
    nodes: [
      { id: "s1", kind: "StartEvent", name: "s1", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0 },
      { id: "gw1", kind: "ExclusiveGateway", name: "gw1", candidate_role: "", form_ref: "", default_flow: "f_default", timer_duration_ms: 0 },
      { id: "t_yes", kind: "UserTask", name: "Yes Task", candidate_role: "library.counter", form_ref: "library.return@1", default_flow: "", timer_duration_ms: 0 },
      { id: "e_default", kind: "EndEvent", name: "e_default", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0 },
      { id: "e_yes", kind: "EndEvent", name: "e_yes", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0 },
    ],
    flows: [
      { id: "f0", source: "s1", target: "gw1", condition_expr: "", is_default: false },
      { id: "f_js", source: "gw1", target: "t_yes", condition_expr: "approved = true", is_default: false },
      { id: "f_default", source: "gw1", target: "e_default", condition_expr: "", is_default: true },
      { id: "f_done", source: "t_yes", target: "e_yes", condition_expr: "", is_default: false },
    ],
  };

  const conditions = evaluateXorConditions(
    LEGACY_NON_FEEL_XML,
    { approved: true },
    ["f0", "f_js", "f_default", "f_done"],
    legacyIrWithoutConditionLanguage,
  );
  const jsCond = conditions.find((c) => c.flow_id === "f_js");
  assert.ok(jsCond, "Condition result for f_js must be present");
  assert.equal(
    jsCond.ok,
    false,
    `Legacy definition with language="javascript" in XML must NOT evaluate as ok:true FEEL when IR lacks condition_language (got ${JSON.stringify(jsCond)})`,
  );

  const store = new MemoryBpmsStore();
  await store.putDefinition({
    definitionVersionId: "proc_legacy_lang@v1-legacy00",
    processId: "proc_legacy_lang",
    name: "Legacy Non-FEEL",
    version: 1,
    xml: LEGACY_NON_FEEL_XML,
    ir: legacyIrWithoutConditionLanguage,
    deployedAtMs: 1_760_000_000_000,
  });
  const runtime = new BpmsRuntime({ store, clock: () => 1_760_000_000_000 });
  const started = await runtime.startInstance({
    definitionVersionId: "proc_legacy_lang@v1-legacy00",
    instanceId: "inst-legacy-lang-1",
    variables: { approved: true },
  });
  assert.equal(started.ok, true);
  assert.equal(
    started.instance.status,
    "halted",
    "Starting instance on legacy non-FEEL definition must halt with xor-expression-error rather than mis-branching to t_yes",
  );
  assert.equal(started.instance.work_items.length, 0);
  assert.ok(
    started.instance.diagnostics.some((d) => d.code === "xor-expression-error" && d.element_id === "f_js"),
    `Expected xor-expression-error diagnostic for f_js, got ${JSON.stringify(started.instance.diagnostics)}`,
  );
});

test("document-level definitions@expressionLanguage is preserved (not overwritten by FEEL) for both current and legacy IR", () => {
  // 1. Freshly parsed canonical IR with document-level expressionLanguage="javascript"
  const currentIr = parseProcessIr(DOC_LEVEL_NON_FEEL_XML);
  const currentRes = evaluateXorConditions(
    DOC_LEVEL_NON_FEEL_XML,
    { approved: true },
    ["f_inherited"],
    currentIr,
  );
  const curCond = currentRes.find((c) => c.flow_id === "f_inherited");
  assert.ok(curCond);
  assert.equal(curCond.ok, false, "Document-level expressionLanguage=javascript must not be overwritten with FEEL");

  // 2. Legacy IR omitting both canonical_ir and flow.condition_language
  const legacyIr = {
    ir_version: "bpmn.mbt/process-ir@1",
    process_id: "proc_doc_lang",
    name: "proc_doc_lang",
    is_executable: true,
    nodes: currentIr.nodes,
    flows: currentIr.flows.map(({ condition_language, ...rest }) => rest),
  };
  const legacyRes = evaluateXorConditions(
    DOC_LEVEL_NON_FEEL_XML,
    { approved: true },
    ["f_inherited"],
    legacyIr,
  );
  const legCond = legacyRes.find((c) => c.flow_id === "f_inherited");
  assert.ok(legCond);
  assert.equal(legCond.ok, false, "Legacy IR inheriting document-level expressionLanguage=javascript must not evaluate as FEEL");

  // 3. IR with condition_language: "" (inherits doc language) and no canonical_ir, when XML is unparseable -> must fail closed (not default to FEEL)
  const emptyLangNoDocMetaIr = {
    ir_version: "bpmn.mbt/process-ir@1",
    process_id: "proc_doc_lang",
    name: "proc_doc_lang",
    is_executable: true,
    nodes: currentIr.nodes,
    flows: currentIr.flows.map((f) => ({ ...f, condition_language: "" })),
  };
  const unverifiedDocRes = evaluateXorConditions(
    "<broken-xml",
    { approved: true },
    ["f_inherited"],
    emptyLangNoDocMetaIr,
  );
  assert.equal(unverifiedDocRes.length, 1);
  assert.equal(unverifiedDocRes[0].flow_id, "f_inherited");
  assert.equal(unverifiedDocRes[0].ok, false);
  assert.equal(unverifiedDocRes[0].error_kind, "missing-condition-language");
});

test("partial, mismatched-process, or unrecoverable legacy IR fails closed with missing-condition-language without falling back to FEEL or raw XML", () => {
  // 1. Mixed partial recovery: f_js exists in XML (javascript -> unsupported), f_orphan does not exist in XML -> missing-condition-language
  const mixedLegacyIr = {
    ir_version: "bpmn.mbt/process-ir@1",
    process_id: "proc_legacy_lang",
    name: "proc_legacy_lang",
    is_executable: true,
    nodes: [],
    flows: [
      { id: "f_js", source: "gw1", target: "t_yes", condition_expr: "approved = true", is_default: false },
      { id: "f_orphan", source: "gw1", target: "t_yes", condition_expr: "approved = true", is_default: false },
    ],
  };

  const mixedRes = evaluateXorConditions(
    LEGACY_NON_FEEL_XML,
    { approved: true },
    ["f_js", "f_orphan"],
    mixedLegacyIr,
  );
  const orphanRow = mixedRes.find((c) => c.flow_id === "f_orphan");
  const jsRow = mixedRes.find((c) => c.flow_id === "f_js");
  assert.ok(orphanRow && jsRow);
  assert.equal(orphanRow.ok, false);
  assert.equal(orphanRow.error_kind, "missing-condition-language");
  assert.equal(jsRow.ok, false);

  // 2. Mismatched process_id must NOT fall back to processes[0] in XML
  const mismatchedProcIr = {
    ir_version: "bpmn.mbt/process-ir@1",
    process_id: "nonexistent_proc",
    name: "nonexistent_proc",
    is_executable: true,
    nodes: [],
    flows: [
      { id: "f_js", source: "gw1", target: "t_yes", condition_expr: "approved = true", is_default: false },
    ],
  };
  const mismatchRes = evaluateXorConditions(
    LEGACY_NON_FEEL_XML,
    { approved: true },
    ["f_js"],
    mismatchedProcIr,
  );
  assert.equal(mismatchRes.length, 1);
  assert.equal(mismatchRes[0].flow_id, "f_js");
  assert.equal(mismatchRes[0].ok, false);
  assert.equal(mismatchRes[0].error_kind, "missing-condition-language");

  // 3. Unparseable XML with legacy IR must also fail closed per-flow (no raw XML fallback)
  const unparseableRes = evaluateXorConditions(
    "<not-valid-xml",
    { approved: true },
    ["f_orphan"],
    mixedLegacyIr,
  );
  assert.equal(unparseableRes.length, 1);
  assert.equal(unparseableRes[0].flow_id, "f_orphan");
  assert.equal(unparseableRes[0].ok, false);
  assert.equal(unparseableRes[0].error_kind, "missing-condition-language");
});
