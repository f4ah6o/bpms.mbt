import assert from "node:assert/strict";
import test from "node:test";
import {
  BpmsRuntime,
  MemoryBpmsStore,
  evaluateXorConditions,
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
  assert.equal(started.ok, false, "Starting instance on legacy non-FEEL definition must fail rather than mis-branching to t_yes");
});
