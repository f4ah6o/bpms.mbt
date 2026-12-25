import assert from "node:assert/strict";
import test from "node:test";
import { parseProcessIr, inspectBpmnXml, evaluateXorConditions } from "../js/index.mjs";

test("canonical Process IR ignores XML comments, decodes CDATA, and handles '>' inside attributes", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
             id="Defs_Tricky">
  <!-- <process id="FakeProcess" isExecutable="true"><userTask id="FakeTask" name="Fake"/></process> -->
  <process id="RealProcess" name="Amount > 100 Review" isExecutable="true">
    <!--
      <userTask id="CommentedTask" name="Must Not Appear"/>
      <sequenceFlow id="CommentedFlow" sourceRef="Start_1" targetRef="End_1"/>
    -->
    <startEvent id="Start_1" name="Start"/>
    <exclusiveGateway id="Gw_1" name="Check > 100" default="Flow_Default"/>
    <userTask id="Task_High" name="Approve > 100">
      <extensionElements>
        <bpms:work candidateRole="library.director" formRef="approval"/>
      </extensionElements>
    </userTask>
    <intermediateCatchEvent id="Timer_1" name="Wait">
      <timerEventDefinition>
        <timeDuration>PT5M</timeDuration>
      </timerEventDefinition>
    </intermediateCatchEvent>
    <endEvent id="End_1" name="Done"/>
    <sequenceFlow id="Flow_Start" sourceRef="Start_1" targetRef="Gw_1"/>
    <sequenceFlow id="Flow_High" sourceRef="Gw_1" targetRef="Task_High">
      <conditionExpression><![CDATA[amount > 100 and priority >= 2]]></conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="Flow_Default" sourceRef="Gw_1" targetRef="Timer_1"/>
    <sequenceFlow id="Flow_TaskEnd" sourceRef="Task_High" targetRef="End_1"/>
    <sequenceFlow id="Flow_TimerEnd" sourceRef="Timer_1" targetRef="End_1"/>
  </process>
</definitions>`;

  const ir = parseProcessIr(xml);
  assert.equal(ir.ir_version, "bpmn.mbt/process-ir@1");
  assert.equal(ir.process_id, "RealProcess");
  assert.equal(ir.name, "Amount > 100 Review");
  assert.equal(ir.is_executable, true);

  const nodeIds = ir.nodes.map((n) => n.id);
  assert.ok(!nodeIds.includes("FakeTask"));
  assert.ok(!nodeIds.includes("CommentedTask"));
  assert.deepEqual(nodeIds, ["Start_1", "Gw_1", "Task_High", "Timer_1", "End_1"]);

  const taskHigh = ir.nodes.find((n) => n.id === "Task_High");
  assert.equal(taskHigh.name, "Approve > 100");
  assert.equal(taskHigh.candidate_role, "library.director");
  assert.equal(taskHigh.form_ref, "approval");

  const timerNode = ir.nodes.find((n) => n.id === "Timer_1");
  assert.equal(timerNode.timer_duration_ms, 300000);

  const flowIds = ir.flows.map((f) => f.id);
  assert.ok(!flowIds.includes("CommentedFlow"));
  const highFlow = ir.flows.find((f) => f.id === "Flow_High");
  assert.equal(highFlow.condition_expr, "amount > 100 and priority >= 2");
  assert.equal(highFlow.is_default, false);

  const defaultFlow = ir.flows.find((f) => f.id === "Flow_Default");
  assert.equal(defaultFlow.is_default, true);
});

test("canonical Process IR supports custom namespace prefixes and multi-process selection", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<b2:definitions xmlns:b2="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Defs_Multi">
  <b2:process id="Proc_A" name="Process A" isExecutable="false">
    <b2:startEvent id="A_Start"/>
    <b2:endEvent id="A_End"/>
    <b2:sequenceFlow id="A_Flow" sourceRef="A_Start" targetRef="A_End"/>
  </b2:process>
  <b2:process id="Proc_B" name="Process B" isExecutable="true">
    <b2:startEvent id="B_Start"/>
    <b2:endEvent id="B_End"/>
    <b2:sequenceFlow id="B_Flow" sourceRef="B_Start" targetRef="B_End"/>
  </b2:process>
</b2:definitions>`;

  const defaultExecutable = parseProcessIr(xml);
  assert.equal(defaultExecutable.process_id, "Proc_B");

  const selectedA = parseProcessIr(xml, { processId: "Proc_A" });
  assert.equal(selectedA.process_id, "Proc_A");
  assert.deepEqual(
    selectedA.nodes.map((n) => n.id),
    ["A_Start", "A_End"],
  );

  const missing = inspectBpmnXml(xml, { processId: "Proc_DoesNotExist" });
  assert.equal(missing.ok, false);
  assert.ok(missing.bpmnDiagnostics.some((d) => d.code === "unknown-process"));
});

test("FEEL adapter propagates structured error_kind for undefined variables and non-boolean results", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" expressionLanguage="https://www.omg.org/spec/DMN/20191111/FEEL/" id="Defs_Feel">
  <process id="Proc_Feel" isExecutable="true">
    <startEvent id="S"/>
    <exclusiveGateway id="G" default="F_Def"/>
    <endEvent id="E1"/>
    <endEvent id="E2"/>
    <sequenceFlow id="F0" sourceRef="S" targetRef="G"/>
    <sequenceFlow id="F_Cond" sourceRef="G" targetRef="E1">
      <conditionExpression>score >= 10</conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="F_NonBool" sourceRef="G" targetRef="E2">
      <conditionExpression>score + 1</conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="F_Def" sourceRef="G" targetRef="E2"/>
  </process>
</definitions>`;

  const missingVar = evaluateXorConditions(xml, {});
  const condMissing = missingVar.find((c) => c.flow_id === "F_Cond");
  assert.equal(condMissing.ok, false);
  assert.equal(condMissing.error_kind, "missing_variable");

  const withVar = evaluateXorConditions(xml, { score: 12 });
  const condOk = withVar.find((c) => c.flow_id === "F_Cond");
  assert.equal(condOk.ok, true);
  assert.equal(condOk.matched, true);
  assert.equal(condOk.error_kind, "");

  const nonBool = withVar.find((c) => c.flow_id === "F_NonBool");
  assert.equal(nonBool.ok, false);
  assert.equal(nonBool.error_kind, "non_boolean_condition");
});
