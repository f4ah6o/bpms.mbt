import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import * as bpmnJs from "@f12o/bpmn";
import { loadBpmn } from "@f12o/bpmn/wasm";
import {
  BpmsRuntime,
  MemoryBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  evaluateXorConditions,
  inspectBpmnXml,
} from "../js/index.mjs";

const CROSS_REPO_FIXTURE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
             expressionLanguage="https://www.omg.org/spec/DMN/20191111/FEEL/"
             id="Defs_CrossRuntime">
  <!-- <userTask id="ShadowTask" name="Commented Out"/> -->
  <process id="cross_runtime_approval" name="Cross-Runtime Approval > 100" isExecutable="true">
    <startEvent id="start" name="Start"/>
    <userTask id="submit" name="Submit Request">
      <extensionElements>
        <bpms:work candidateRole="patron" formRef="library.return@1"/>
      </extensionElements>
    </userTask>
    <exclusiveGateway id="route" name="Route" default="f_fast"/>
    <parallelGateway id="split" name="Parallel Split"/>
    <userTask id="check_a" name="Check A">
      <extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </extensionElements>
    </userTask>
    <userTask id="check_b" name="Check B">
      <extensionElements>
        <bpms:work candidateRole="library.shelf" formRef="library.return@1"/>
      </extensionElements>
    </userTask>
    <parallelGateway id="join" name="Parallel Join"/>
    <intermediateCatchEvent id="hold" name="Hold 10s">
      <timerEventDefinition>
        <timeDuration>PT10S</timeDuration>
      </timerEventDefinition>
    </intermediateCatchEvent>
    <endEvent id="done" name="Done"/>
    <sequenceFlow id="f0" sourceRef="start" targetRef="submit"/>
    <sequenceFlow id="f1" sourceRef="submit" targetRef="route"/>
    <sequenceFlow id="f_review" sourceRef="route" targetRef="split">
      <conditionExpression><![CDATA[amount > 100]]></conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="f_fast" sourceRef="route" targetRef="done"/>
    <sequenceFlow id="f_sa" sourceRef="split" targetRef="check_a"/>
    <sequenceFlow id="f_sb" sourceRef="split" targetRef="check_b"/>
    <sequenceFlow id="f_ja" sourceRef="check_a" targetRef="join"/>
    <sequenceFlow id="f_jb" sourceRef="check_b" targetRef="join"/>
    <sequenceFlow id="f_hold" sourceRef="join" targetRef="hold"/>
    <sequenceFlow id="f_end" sourceRef="hold" targetRef="done"/>
  </process>
</definitions>`;

test("cross-runtime conformance: canonical Process IR -> FEEL -> parallel split/join -> durable timer -> crash recovery", async () => {
  let now = 10_000;
  const clock = () => now;
  const store = new MemoryBpmsStore();
  const rt1 = new BpmsRuntime({ store, clock });

  const dep = await rt1.deployDefinition({ xml: CROSS_REPO_FIXTURE_XML });
  assert.equal(dep.ok, true);
  assert.equal(dep.definition.ir.ir_version, "bpmn.mbt/process-ir@1");

  // Start with explicit commandId and verify idempotent replay
  const started = await rt1.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-cross-1",
    commandId: "cmd-start-1",
    actor: "patron-01",
  });
  assert.equal(started.ok, true);
  const instanceId = started.instance.instance_id;

  const replayedStart = await rt1.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-cross-1",
    commandId: "cmd-start-1",
    actor: "patron-01",
  });
  assert.equal(replayedStart.ok, true);
  assert.equal(replayedStart.replayed, true);
  assert.equal(replayedStart.instance.instance_id, instanceId);

  // Reusing same commandId with different payload triggers idempotency conflict
  const conflictStart = await rt1.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "inst-cross-1",
    commandId: "cmd-start-1",
    actor: "different-actor",
  });
  assert.equal(conflictStart.ok, false);
  assert.equal(conflictStart.error_code, "command-id-conflict");

  // Complete submit with amount=250 -> triggers FEEL CDATA branch -> parallel split
  now = 11_000;
  const afterSubmit = await rt1.completeWorkItem({
    instanceId,
    activationId: started.instance.work_items[0].activation_id,
    commandId: "cmd-submit-1",
    actor: "patron-01",
    actorRole: "patron",
    input: { bookTitle: "Cross Runtime Test", conditionOk: true, amount: 250 },
  });
  assert.equal(afterSubmit.ok, true);
  const openItems = afterSubmit.instance.work_items.filter((w) => w.status === "open");
  assert.equal(openItems.length, 2);
  // Parallel split must isolate activation frame (non-zero, identical across split branches)
  assert.equal(afterSubmit.instance.tokens.length, 2);
  assert.equal(afterSubmit.instance.tokens[0].frame, afterSubmit.instance.tokens[1].frame);
  assert.ok(afterSubmit.instance.tokens[0].frame > 0);

  // Simulate process crash & restart with a brand-new BpmsRuntime on the same durable store
  const rt2 = new BpmsRuntime({ store, clock });
  const itemA = openItems.find((w) => w.node_id === "check_a");
  const itemB = openItems.find((w) => w.node_id === "check_b");

  now = 12_000;
  const afterA = await rt2.completeWorkItem({
    instanceId,
    activationId: itemA.activation_id,
    commandId: "cmd-a",
    actor: "counter-01",
    actorRole: "library.counter",
    input: { bookTitle: "Cross Runtime Test", conditionOk: true },
  });
  assert.equal(afterA.ok, true);
  assert.equal(afterA.instance.status, "waiting");

  now = 13_000;
  const afterB = await rt2.completeWorkItem({
    instanceId,
    activationId: itemB.activation_id,
    commandId: "cmd-b",
    actor: "shelf-01",
    actorRole: "library.shelf",
    input: { bookTitle: "Cross Runtime Test", conditionOk: true },
  });
  assert.equal(afterB.ok, true);
  assert.equal(afterB.instance.timers.length, 1);
  assert.equal(afterB.instance.timers[0].due_at_ms, 23_000);

  // Crash & restart again before timer deadline
  const rt3 = new BpmsRuntime({ store, clock });
  now = 22_999;
  const earlyTick = await rt3.tickDueTimers();
  assert.equal(earlyTick.fired.length, 0);

  now = 23_000;
  const dueTick = await rt3.tickDueTimers();
  assert.equal(dueTick.fired.length, 1);
  const finalState = await store.getInstance(instanceId);
  assert.equal(finalState.status, "completed");
});

test("negative conformance: malformed XML, missing FEEL variables, and unauthorized roles fail cleanly", async () => {
  const badXml = inspectBpmnXml("<definitions><process id='broken'");
  assert.equal(badXml.ok, false);
  assert.ok(badXml.bpmnDiagnostics.length > 0);

  const feelMissing = evaluateXorConditions(CROSS_REPO_FIXTURE_XML, {});
  const reviewCond = feelMissing.find((c) => c.flow_id === "f_review");
  assert.equal(reviewCond.ok, false);
  assert.equal(reviewCond.error_kind, "missing_variable");

  const store = new MemoryBpmsStore();
  const rt = new BpmsRuntime({ store, clock: () => 50_000 });
  const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML });
  assert.equal(dep.ok, true);
  const s = await rt.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
  assert.equal(s.ok, true);
  const badRole = await rt.completeWorkItem({
    instanceId: s.instance.instance_id,
    activationId: s.instance.work_items[0].activation_id,
    actor: "patron-01",
    actorRole: "patron",
    input: { bookTitle: "Unauthorized", conditionOk: true },
  });
  assert.equal(badRole.ok, false);
  assert.equal(badRole.error_code, "role-mismatch");
});

test("performance benchmark: 50 full end-to-end library return cycles complete well under budget", async () => {
  let now = 100_000;
  const store = new MemoryBpmsStore();
  const rt = new BpmsRuntime({ store, clock: () => now++ });
  const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML });
  assert.equal(dep.ok, true);

  const t0 = performance.now();
  for (let i = 0; i < 50; i += 1) {
    const s = await rt.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      commandId: `bench-start-${i}`,
      actor: "counter-01",
    });
    assert.equal(s.ok, true);
    const c = await rt.completeWorkItem({
      instanceId: s.instance.instance_id,
      activationId: s.instance.work_items[0].activation_id,
      commandId: `bench-complete-${i}`,
      actor: "counter-01",
      actorRole: "library.counter",
      input: { bookTitle: `Book ${i}`, conditionOk: true },
    });
    assert.equal(c.ok, true);
    assert.equal(c.instance.status, "completed");
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 5000, `Expected 50 cycles < 5000ms, got ${elapsedMs.toFixed(1)}ms`);

  // Also verify LIBRARY_BATCH_RESERVATION_XML parses cleanly via canonical IR
  const batchInspected = inspectBpmnXml(LIBRARY_BATCH_RESERVATION_XML);
  assert.equal(batchInspected.ok, true);
  assert.equal(batchInspected.ir.ir_version, "bpmn.mbt/process-ir@1");
});

const MULTI_PROCESS_DIFF_XML = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
             id="Defs_DiffMulti">
  <process id="proc_alpha" name="Alpha Process" isExecutable="true">
    <startEvent id="s1"/>
    <userTask id="t1" name="Task Alpha">
      <extensionElements><bpms:work candidateRole="staff" formRef="library.return@1"/></extensionElements>
    </userTask>
    <endEvent id="e1"/>
    <sequenceFlow id="f1" sourceRef="s1" targetRef="t1"/>
    <sequenceFlow id="f2" sourceRef="t1" targetRef="e1"/>
  </process>
  <process id="proc_beta" name="Beta Process" isExecutable="true">
    <startEvent id="s2"/>
    <userTask id="t2" name="Task Beta">
      <extensionElements><bpms:work candidateRole="patron" formRef="library.return@1"/></extensionElements>
    </userTask>
    <endEvent id="e2"/>
    <sequenceFlow id="f3" sourceRef="s2" targetRef="t2"/>
    <sequenceFlow id="f4" sourceRef="t2" targetRef="e2"/>
  </process>
</definitions>`;

test("cross-backend differential: @f12o/bpmn JS vs Wasm-GC exportProcessIR produces identical canonical IR", async () => {
  const wasmPath = fileURLToPath(import.meta.resolve("@f12o/bpmn/core.wasm"));
  const wasmBytes = readFileSync(wasmPath);
  const bpmnWasm = await loadBpmn(wasmBytes);

  const cases = [
    { name: "library_batch_reservation", xml: LIBRARY_BATCH_RESERVATION_XML, opts: undefined },
    { name: "library_return", xml: LIBRARY_RETURN_XML, opts: undefined },
    { name: "cross_runtime_approval", xml: CROSS_REPO_FIXTURE_XML, opts: undefined },
    { name: "multi_process_all", xml: MULTI_PROCESS_DIFF_XML, opts: undefined },
    { name: "multi_process_alpha", xml: MULTI_PROCESS_DIFF_XML, opts: { processId: "proc_alpha" } },
    { name: "multi_process_beta", xml: MULTI_PROCESS_DIFF_XML, opts: { processId: "proc_beta" } },
  ];

  for (const tc of cases) {
    const jsIr = bpmnJs.exportProcessIR(bpmnJs.parse(tc.xml), tc.opts);
    const wasmIr = bpmnWasm.exportProcessIR(bpmnWasm.parse(tc.xml), tc.opts);
    assert.deepEqual(wasmIr, jsIr, `JS vs Wasm-GC Process IR diverged for case '${tc.name}'`);
  }
});
