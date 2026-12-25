import assert from "node:assert/strict";
import test from "node:test";
import {
  BpmsRuntime,
  MemoryBpmsStore,
  LIBRARY_RETURN_XML,
  parseProcessIr,
  inspectBpmnXml,
  adaptCanonicalProcessIr,
  listBpmnProcesses,
  evaluateXorConditions,
} from "../js/index.mjs";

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

  assert.throws(
    () => parseProcessIr(xml, { processId: "Proc_A" }),
    (err) => err?.code === "non-executable-process",
  );
  const selectedA = parseProcessIr(xml, { processId: "Proc_A", allowNonExecutable: true });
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

const MULTI_EXEC_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  expressionLanguage="https://www.omg.org/spec/DMN/20191111/FEEL/"
                  id="Defs_MultiExec">
  <bpmn:process id="proc_alpha" name="Alpha Process" isExecutable="true">
    <bpmn:startEvent id="a_start"/>
    <bpmn:exclusiveGateway id="a_xor" default="a_f_no"/>
    <bpmn:userTask id="a_task" name="Alpha Task">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="a_end_ok"/>
    <bpmn:endEvent id="a_end_no"/>
    <bpmn:sequenceFlow id="a_f0" sourceRef="a_start" targetRef="a_xor"/>
    <bpmn:sequenceFlow id="a_f_yes" sourceRef="a_xor" targetRef="a_task">
      <bpmn:conditionExpression>alphaFlag = true</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="a_f_no" sourceRef="a_xor" targetRef="a_end_no"/>
    <bpmn:sequenceFlow id="a_f_done" sourceRef="a_task" targetRef="a_end_ok"/>
  </bpmn:process>
  <bpmn:process id="proc_beta" name="Beta Process" isExecutable="true">
    <bpmn:startEvent id="b_start"/>
    <bpmn:exclusiveGateway id="b_xor" default="b_f_no"/>
    <bpmn:userTask id="b_task" name="Beta Task">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.upper" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="b_end_ok"/>
    <bpmn:endEvent id="b_end_no"/>
    <bpmn:sequenceFlow id="b_f0" sourceRef="b_start" targetRef="b_xor"/>
    <bpmn:sequenceFlow id="b_f_yes" sourceRef="b_xor" targetRef="b_task">
      <bpmn:conditionExpression>betaOnlyVar &gt; 10</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="b_f_no" sourceRef="b_xor" targetRef="b_end_no"/>
    <bpmn:sequenceFlow id="b_f_done" sourceRef="b_task" targetRef="b_end_ok"/>
  </bpmn:process>
  <bpmn:process id="proc_doc_only" name="Documentation Only" isExecutable="false">
    <bpmn:startEvent id="d_start"/>
    <bpmn:endEvent id="d_end"/>
    <bpmn:sequenceFlow id="d_f0" sourceRef="d_start" targetRef="d_end"/>
  </bpmn:process>
</bpmn:definitions>`;

const MULTI_EXEC_REVERSED_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  expressionLanguage="https://www.omg.org/spec/DMN/20191111/FEEL/"
                  id="Defs_MultiExecRev">
  <bpmn:process id="proc_beta" name="Beta Process" isExecutable="true">
    <bpmn:startEvent id="b_start"/>
    <bpmn:endEvent id="b_end"/>
    <bpmn:sequenceFlow id="b_f0" sourceRef="b_start" targetRef="b_end"/>
  </bpmn:process>
  <bpmn:process id="proc_alpha" name="Alpha Process" isExecutable="true">
    <bpmn:startEvent id="a_start"/>
    <bpmn:userTask id="a_task" name="Alpha Task">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="a_end"/>
    <bpmn:sequenceFlow id="a_f0" sourceRef="a_start" targetRef="a_task"/>
    <bpmn:sequenceFlow id="a_f1" sourceRef="a_task" targetRef="a_end"/>
  </bpmn:process>
</bpmn:definitions>`;

const DUPLICATE_PROCESS_ID_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Defs_Dup">
  <bpmn:process id="dup_proc" isExecutable="true">
    <bpmn:startEvent id="s1"/><bpmn:endEvent id="e1"/>
    <bpmn:sequenceFlow id="f1" sourceRef="s1" targetRef="e1"/>
  </bpmn:process>
  <bpmn:process id="dup_proc" isExecutable="true">
    <bpmn:startEvent id="s2"/><bpmn:endEvent id="e2"/>
    <bpmn:sequenceFlow id="f2" sourceRef="s2" targetRef="e2"/>
  </bpmn:process>
</bpmn:definitions>`;

test("explicit multi-process selection, diagnostics, FEEL isolation, distinct versioning, reversed order, and backup restore", async () => {
  const listed = listBpmnProcesses(MULTI_EXEC_XML);
  assert.deepEqual(
    listed.map((p) => [p.id, p.is_executable]),
    [
      ["proc_alpha", true],
      ["proc_beta", true],
      ["proc_doc_only", false],
    ],
  );

  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => 1_700_000_000_000 });

  // 1. Multi-executable without processId -> clear ambiguous-process-selection diagnostic
  const ambiguous = await runtime.deployDefinition({ xml: MULTI_EXEC_XML });
  assert.equal(ambiguous.ok, false);
  assert.ok(ambiguous.diagnostics.some((d) => d.code === "ambiguous-process-selection"));

  // 2. Unknown processId -> unknown-process
  const unknown = await runtime.deployDefinition({ xml: MULTI_EXEC_XML, processId: "proc_missing" });
  assert.equal(unknown.ok, false);
  assert.ok(unknown.diagnostics.some((d) => d.code === "unknown-process"));

  // 3. Non-executable processId -> non-executable-process
  const nonExec = await runtime.deployDefinition({ xml: MULTI_EXEC_XML, processId: "proc_doc_only" });
  assert.equal(nonExec.ok, false);
  assert.ok(nonExec.diagnostics.some((d) => d.code === "non-executable-process"));

  // 4. Duplicate process ID -> duplicate-process-id
  const dup = await runtime.deployDefinition({ xml: DUPLICATE_PROCESS_ID_XML, processId: "dup_proc" });
  assert.equal(dup.ok, false);
  assert.ok(dup.diagnostics.some((d) => d.code === "duplicate-process-id"));

  // 5. Unsupported IR version rejected cleanly
  assert.throws(
    () => adaptCanonicalProcessIr({ ir_version: "bpmn.mbt/process-ir@99", processes: [] }),
    (err) => err.code === "unsupported-ir-version",
  );

  // 6. Deploying BOTH executable processes from same XML yields distinct definitionVersionIds and never overwrites
  const depAlpha = await runtime.deployDefinition({ xml: MULTI_EXEC_XML, processId: "proc_alpha" });
  const depBeta = await runtime.deployDefinition({ xml: MULTI_EXEC_XML, processId: "proc_beta" });
  assert.equal(depAlpha.ok, true);
  assert.equal(depBeta.ok, true);
  assert.notEqual(depAlpha.definition.definitionVersionId, depBeta.definition.definitionVersionId);
  assert.equal(depAlpha.definition.xmlDigest, depBeta.definition.xmlDigest);
  assert.equal(depAlpha.definition.processId, "proc_alpha");
  assert.equal(depBeta.definition.processId, "proc_beta");
  assert.equal((await store.listDefinitions()).length, 2);

  // 7. Executing proc_alpha does NOT fail even though proc_beta references undefined `betaOnlyVar`
  const startAlpha = await runtime.startInstance({
    definitionVersionId: depAlpha.definition.definitionVersionId,
    instanceId: "inst-alpha-1",
    variables: { alphaFlag: true },
  });
  assert.equal(startAlpha.ok, true);
  assert.equal(startAlpha.instance.work_items.length, 1);
  assert.equal(startAlpha.instance.work_items[0].node_id, "a_task");

  // 8. Reversed XML process order still selects requested process deterministically
  const depRevAlpha = await runtime.prepareDefinitionRecord({
    xml: MULTI_EXEC_REVERSED_XML,
    processId: "proc_alpha",
  });
  assert.equal(depRevAlpha.ok, true);
  assert.equal(depRevAlpha.definition.processId, "proc_alpha");
  assert.ok(depRevAlpha.definition.ir.nodes.some((n) => n.id === "a_task"));

  // 9. Legacy single-process XML without processId continues working
  const singleDep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
  assert.equal(singleDep.ok, true);
  assert.equal(singleDep.definition.processId, "library_return");

  // 10. Backup export & restore preserves both multi-process definitions from same XML
  const backup = await store.exportBackup();
  const restoredStore = new MemoryBpmsStore();
  const restored = await restoredStore.importBackup(backup);
  assert.equal(restored.definitions, 3);
  assert.equal(restored.instances, 1);
  assert.ok(await restoredStore.getDefinition(depAlpha.definition.definitionVersionId));
  assert.ok(await restoredStore.getDefinition(depBeta.definition.definitionVersionId));
});

test("parseProcessIr and adaptCanonicalProcessIr enforce explicit multi-process selection consistently with inspectBpmnXml", () => {
  assert.throws(
    () => parseProcessIr(MULTI_EXEC_XML),
    (err) => err?.code === "ambiguous-process-selection",
    "parseProcessIr must reject ambiguous multi-executable XML instead of silently picking first process",
  );

  const fullCanonicalIr = {
    ir_version: "bpmn.mbt/process-ir@1",
    processes: [
      { id: "proc_alpha", name: "Alpha", is_executable: true, nodes: [], flows: [] },
      { id: "proc_beta", name: "Beta", is_executable: true, nodes: [], flows: [] },
    ],
  };
  assert.throws(
    () => adaptCanonicalProcessIr(fullCanonicalIr),
    (err) => err?.code === "ambiguous-process-selection",
    "adaptCanonicalProcessIr must reject ambiguous multi-executable canonical IR when processId is omitted",
  );

  assert.throws(
    () => parseProcessIr(MULTI_EXEC_XML, { processId: "proc_doc_only" }),
    (err) => err?.code === "non-executable-process",
  );
  assert.throws(
    () => parseProcessIr(MULTI_EXEC_XML, { processId: "proc_missing" }),
    (err) => err?.code === "unknown-process",
  );
});

test("FEEL evaluation is scoped to selected process only and unaffected by non-selected process expression budget exhaustion", async () => {
  // Build a non-selected process with 270 conditionExpressions (> 256 document budget in @f12o/bpmn/expressions)
  const noisyFlows = Array.from({ length: 270 }, (_, i) => `
    <bpmn:sequenceFlow id="noise_f_${i}" sourceRef="n_gw" targetRef="n_end">
      <bpmn:conditionExpression>missingVar_${i} = true</bpmn:conditionExpression>
    </bpmn:sequenceFlow>`).join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  expressionLanguage="https://www.omg.org/spec/DMN/20191111/FEEL/"
                  id="Defs_FeelBudget">
  <bpmn:process id="proc_noisy" isExecutable="true">
    <bpmn:startEvent id="n_start"/>
    <bpmn:exclusiveGateway id="n_gw"/>
    <bpmn:endEvent id="n_end"/>
    <bpmn:sequenceFlow id="n_f0" sourceRef="n_start" targetRef="n_gw"/>
    ${noisyFlows}
  </bpmn:process>
  <bpmn:process id="proc_target" isExecutable="true">
    <bpmn:startEvent id="t_start"/>
    <bpmn:exclusiveGateway id="t_xor" default="t_f_no"/>
    <bpmn:userTask id="t_task" name="Target Task">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="t_end_ok"/>
    <bpmn:endEvent id="t_end_no"/>
    <bpmn:sequenceFlow id="t_f0" sourceRef="t_start" targetRef="t_xor"/>
    <bpmn:sequenceFlow id="t_f_yes" sourceRef="t_xor" targetRef="t_task">
      <bpmn:conditionExpression>approved = true</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="t_f_no" sourceRef="t_xor" targetRef="t_end_no"/>
    <bpmn:sequenceFlow id="t_f_done" sourceRef="t_task" targetRef="t_end_ok"/>
  </bpmn:process>
</bpmn:definitions>`;

  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });
  const dep = await runtime.deployDefinition({ xml, processId: "proc_target" });
  assert.equal(dep.ok, true);

  const started = await runtime.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-feel-budget-1",
    variables: { approved: true },
  });
  assert.equal(started.ok, true, `Expected proc_target to start cleanly despite 270 expressions in proc_noisy, got: ${started.error_code} ${started.error_message}`);
  assert.equal(started.instance.work_items.length, 1);
  assert.equal(started.instance.work_items[0].node_id, "t_task");
});
