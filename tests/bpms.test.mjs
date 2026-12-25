import test from "node:test";
import assert from "node:assert/strict";
import {
  BpmsRuntime,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  LIBRARY_UNSUPPORTED_SCRIPT_XML,
  MemoryBpmsStore,
  sanitizeSvgMarkup,
} from "../js/index.mjs";

test("library-batch-reservation: rework, stale activation, version pinning, parallel join, PT10S timer, and completion", async () => {
  let now = 1_700_000_000_000;
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => now });

  const dep1 = await runtime.deployDefinition({
    xml: LIBRARY_BATCH_RESERVATION_XML,
    label: "上下巻の一括予約 v1",
  });
  assert.equal(dep1.ok, true);

  const started = await runtime.startInstance({
    definitionVersionId: dep1.definition.definitionVersionId,
    actor: "patron-1",
    commandId: "cmd-start-1",
  });
  assert.equal(started.ok, true);
  const instanceId = started.instance.instance_id;
  assert.deepEqual(started.instance.active_nodes, ["submitReservation"]);

  // Duplicate start commandId with same payload replays cleanly
  const replayedStart = await runtime.startInstance({
    definitionVersionId: dep1.definition.definitionVersionId,
    instanceId,
    actor: "patron-1",
    commandId: "cmd-start-1",
  });
  assert.equal(replayedStart.ok, true);
  assert.equal(replayedStart.replayed, true);

  // Duplicate commandId with different payload is rejected
  const conflictStart = await runtime.startInstance({
    definitionVersionId: dep1.definition.definitionVersionId,
    instanceId,
    actor: "patron-2",
    commandId: "cmd-start-1",
  });
  assert.equal(conflictStart.ok, false);
  assert.equal(conflictStart.error_code, "command-id-conflict");

  // Role mismatch rejected
  const firstSubmitAct = started.instance.work_items[0].activation_id;
  const wrongRole = await runtime.completeWorkItem({
    instanceId,
    activationId: firstSubmitAct,
    actor: "staff-1",
    actorRole: "library.upper",
    input: { patronCardNo: "M-2026-0142", bookTitle: "森の図書館学入門（上・下）", pickupBranch: "中央館" },
  });
  assert.equal(wrongRole.ok, false);

  // Submit -> Review (revise) -> loops back to submitReservation
  const sub1 = await runtime.completeWorkItem({
    instanceId,
    activationId: firstSubmitAct,
    actor: "patron-1",
    actorRole: "patron",
    input: { patronCardNo: "M-2026-0142", bookTitle: "森の図書館学入門（上・下）", pickupBranch: "中央館" },
  });
  assert.equal(sub1.ok, true);
  assert.deepEqual(sub1.instance.active_nodes, ["reviewRequest"]);

  const rev1Act = sub1.instance.work_items.find((w) => w.status === "open").activation_id;
  const rev1 = await runtime.completeWorkItem({
    instanceId,
    activationId: rev1Act,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { reviewDecision: "revise", revisionReason: "受取館の再確認" },
  });
  assert.equal(rev1.ok, true);
  assert.deepEqual(rev1.instance.active_nodes, ["submitReservation"]);

  // Stale activationId from first pass must be rejected
  const staleRes = await runtime.completeWorkItem({
    instanceId,
    activationId: firstSubmitAct,
    actor: "patron-1",
    actorRole: "patron",
    input: { patronCardNo: "M-2026-0142", bookTitle: "stale", pickupBranch: "中央館" },
  });
  assert.equal(staleRes.ok, false);

  // Resubmit -> Accept -> Parallel fork (upper & lower)
  const secondSubmitAct = rev1.instance.work_items.find((w) => w.status === "open").activation_id;
  assert.notEqual(secondSubmitAct, firstSubmitAct);
  const sub2 = await runtime.completeWorkItem({
    instanceId,
    activationId: secondSubmitAct,
    actor: "patron-1",
    actorRole: "patron",
    input: { patronCardNo: "M-2026-0142", bookTitle: "森の図書館学入門（上・下）", pickupBranch: "中央館" },
  });
  const rev2Act = sub2.instance.work_items.find((w) => w.status === "open").activation_id;
  const rev2 = await runtime.completeWorkItem({
    instanceId,
    activationId: rev2Act,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { reviewDecision: "accept", revisionReason: "確認済み" },
  });
  assert.equal(rev2.ok, true);
  const openParallel = rev2.instance.work_items.filter((w) => w.status === "open");
  assert.equal(openParallel.length, 2);

  // Deploy v2 with PT30S while v1 instance is still running
  const dep2 = await runtime.deployDefinition({
    xml: LIBRARY_BATCH_RESERVATION_XML.replace("PT10S", "PT30S"),
    label: "上下巻の一括予約 v2",
  });
  assert.equal(dep2.ok, true);

  // Complete lower first, then upper (tests reverse join order too)
  const upperItem = openParallel.find((w) => w.node_id === "reserveUpperVolume");
  const lowerItem = openParallel.find((w) => w.node_id === "reserveLowerVolume");

  const lowerDone = await runtime.completeWorkItem({
    instanceId,
    activationId: lowerItem.activation_id,
    actor: "lower-1",
    actorRole: "library.lower",
    input: { lowerVolumeReady: true, lowerShelfCode: "010-M-2", lowerNote: "東分館より確保" },
  });
  assert.equal(lowerDone.ok, true);
  assert.equal(lowerDone.instance.timers.length, 0);

  const upperDone = await runtime.completeWorkItem({
    instanceId,
    activationId: upperItem.activation_id,
    actor: "upper-1",
    actorRole: "library.upper",
    input: { upperVolumeReady: true, upperShelfCode: "010-M-1", upperNote: "中央館書架より確保" },
  });
  assert.equal(upperDone.ok, true);
  assert.equal(upperDone.instance.timers.length, 1);
  // Version pinning: v1 instance must use PT10S (10_000ms), not v2 PT30S
  assert.equal(upperDone.instance.timers[0].due_at_ms - now, 10_000);

  // Before 10s: timer does not fire
  now += 9_000;
  const earlyTick = await runtime.tickDueTimers();
  assert.equal(earlyTick.fired.length, 0);

  // At/after 10s: timer fires once
  now += 2_000;
  const dueTick = await runtime.tickDueTimers();
  assert.equal(dueTick.fired.length, 1);
  const secondTick = await runtime.tickDueTimers();
  assert.equal(secondTick.fired.length, 0);

  // Notify ready -> Checkout -> Completed
  const afterTimer = await store.getInstance(instanceId);
  const notifyAct = afterTimer.work_items.find((w) => w.status === "open" && w.node_id === "notifyReady").activation_id;
  const notified = await runtime.completeWorkItem({
    instanceId,
    activationId: notifyAct,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { noticeChannel: "マイページ表示", holdShelfNo: "R-12" },
  });
  assert.equal(notified.ok, true);

  const checkoutAct = notified.instance.work_items.find((w) => w.status === "open" && w.node_id === "checkoutBooks").activation_id;
  const checkedOut = await runtime.completeWorkItem({
    instanceId,
    activationId: checkoutAct,
    actor: "admin-1",
    actorRole: "admin",
    input: { checkoutVerified: true, loanDays: 14, checkoutNote: "貸出完了" },
  });
  assert.equal(checkedOut.ok, true);
  assert.equal(checkedOut.instance.status, "completed");

  const journal = await store.getJournal(instanceId);
  assert.equal(journal.length, checkedOut.instance.revision);
  for (let i = 0; i < journal.length; i += 1) {
    assert.equal(journal[i].revision, i + 1);
  }
});

test("library-reservation: overdue rejection does not require unreachable stock input; local/remote/onLoan all complete", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_RESERVATION_XML });
  assert.equal(dep.ok, true);

  // Overdue branch: intentionally omit `stock` to confirm unreachable XOR inputs are not required early
  const overdueStart = await runtime.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
  });
  const overdueAct = overdueStart.instance.work_items[0].activation_id;
  const overdueDone = await runtime.completeWorkItem({
    instanceId: overdueStart.instance.instance_id,
    activationId: overdueAct,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { patronCardNo: "M-2026-0288", bookTitle: "星めぐりの植物図鑑", pickupBranch: "中央館", hasOverdue: true },
  });
  assert.equal(overdueDone.ok, true);
  assert.equal(overdueDone.instance.status, "completed");

  // All three stock branches: local, remote, onLoan
  const cases = [
    { stock: "local", expectedNode: "pickFromShelf", role: "library.upper" },
    { stock: "remote", expectedNode: "transferFromBranch", role: "library.lower" },
    { stock: "onLoan", expectedNode: "waitForReturn", role: "library.counter" },
  ];
  for (const c of cases) {
    const s = await runtime.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
    const a1 = s.instance.work_items[0].activation_id;
    const r1 = await runtime.completeWorkItem({
      instanceId: s.instance.instance_id,
      activationId: a1,
      actor: "counter-1",
      actorRole: "library.counter",
      input: {
        patronCardNo: "M-2026-0288",
        bookTitle: "星めぐりの植物図鑑",
        pickupBranch: "中央館",
        hasOverdue: false,
        stock: c.stock,
      },
    });
    assert.equal(r1.ok, true);
    assert.deepEqual(r1.instance.active_nodes, [c.expectedNode]);

    const a2 = r1.instance.work_items.find((w) => w.status === "open").activation_id;
    const r2 = await runtime.completeWorkItem({
      instanceId: s.instance.instance_id,
      activationId: a2,
      actor: "staff-1",
      actorRole: c.role,
      input: { itemSecured: true, fulfillNote: "確保済み" },
    });
    assert.equal(r2.ok, true);
    assert.deepEqual(r2.instance.active_nodes, ["lendBook"]);

    const a3 = r2.instance.work_items.find((w) => w.status === "open").activation_id;
    const r3 = await runtime.completeWorkItem({
      instanceId: s.instance.instance_id,
      activationId: a3,
      actor: "counter-1",
      actorRole: "library.counter",
      input: { checkoutVerified: true, loanDays: 14 },
    });
    assert.equal(r3.ok, true);
    assert.equal(r3.instance.status, "completed");
  }
});

test("library-return: minimal workflow completes in one task", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
  assert.equal(dep.ok, true);

  const started = await runtime.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
  const act = started.instance.work_items[0].activation_id;
  const done = await runtime.completeWorkItem({
    instanceId: started.instance.instance_id,
    activationId: act,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { bookTitle: "水辺の建築スケッチ", conditionOk: true },
  });
  assert.equal(done.ok, true);
  assert.equal(done.instance.status, "completed");
});

test("library-unsupported-script: ScriptTask rejected with structured diagnostics", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store });
  const res = await runtime.deployDefinition({ xml: LIBRARY_UNSUPPORTED_SCRIPT_XML });
  assert.equal(res.ok, false);
  const diag = res.diagnostics.find((d) => d.element_id === "autoCatalogScript");
  assert.ok(diag, "Expected diagnostic referencing autoCatalogScript");
  assert.ok(diag.reason.length > 0);
  assert.ok(diag.fix.length > 0);
});

test("XOR condition diagnostics: no-match returns structured error", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
  const started = await runtime.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
  const sub = await runtime.completeWorkItem({
    instanceId: started.instance.instance_id,
    activationId: started.instance.work_items[0].activation_id,
    actor: "patron-1",
    actorRole: "patron",
    input: { patronCardNo: "M-2026-0142", bookTitle: "森の図書館学入門（上・下）", pickupBranch: "中央館" },
  });
  const bad = await runtime.completeWorkItem({
    instanceId: started.instance.instance_id,
    activationId: sub.instance.work_items.find((w) => w.status === "open").activation_id,
    actor: "counter-1",
    actorRole: "library.counter",
    input: { reviewDecision: "unknown-value" },
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.error_code);
});

test("SVG rendering, Business Flow rendering, and SVG sanitization", () => {
  const runtime = new BpmsRuntime();
  const svg = runtime.renderDiagramSvg(LIBRARY_BATCH_RESERVATION_XML);
  assert.ok(svg.includes("<svg"));
  const flow = runtime.renderBusinessFlowView(LIBRARY_BATCH_RESERVATION_XML);
  assert.ok(flow.includes("<svg"));

  const dirty = `<svg onload="alert(1)"><script>evil()</script><foreignObject><div>x</div></foreignObject><a href="javascript:alert(2)">x</a></svg>`;
  const clean = sanitizeSvgMarkup(dirty);
  assert.equal(clean.includes("<script"), false);
  assert.equal(clean.includes("foreignObject"), false);
  assert.equal(clean.includes("onload"), false);
  assert.equal(clean.includes("javascript:"), false);
});

const NESTED_PARALLEL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  id="Defs_NestedParallel">
  <bpmn:process id="nested_parallel_e2e" name="Nested Parallel E2E" isExecutable="true">
    <bpmn:startEvent id="start" name="Start"/>
    <bpmn:parallelGateway id="outer_fork" name="Outer Fork"/>
    <bpmn:userTask id="task_a" name="Task A">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:parallelGateway id="inner_fork" name="Inner Fork"/>
    <bpmn:userTask id="task_b" name="Task B">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.upper" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:userTask id="task_c" name="Task C">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.lower" formRef="library.return@1"/>
      </bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:parallelGateway id="inner_join" name="Inner Join"/>
    <bpmn:parallelGateway id="outer_join" name="Outer Join"/>
    <bpmn:endEvent id="end" name="End"/>
    <bpmn:sequenceFlow id="f0" sourceRef="start" targetRef="outer_fork"/>
    <bpmn:sequenceFlow id="f_oa" sourceRef="outer_fork" targetRef="task_a"/>
    <bpmn:sequenceFlow id="f_oi" sourceRef="outer_fork" targetRef="inner_fork"/>
    <bpmn:sequenceFlow id="f_ib" sourceRef="inner_fork" targetRef="task_b"/>
    <bpmn:sequenceFlow id="f_ic" sourceRef="inner_fork" targetRef="task_c"/>
    <bpmn:sequenceFlow id="f_bi" sourceRef="task_b" targetRef="inner_join"/>
    <bpmn:sequenceFlow id="f_ci" sourceRef="task_c" targetRef="inner_join"/>
    <bpmn:sequenceFlow id="f_ao" sourceRef="task_a" targetRef="outer_join"/>
    <bpmn:sequenceFlow id="f_io" sourceRef="inner_join" targetRef="outer_join"/>
    <bpmn:sequenceFlow id="f_end" sourceRef="outer_join" targetRef="end"/>
  </bpmn:process>
</bpmn:definitions>`;

test("nested parallel AND-join via JS/MoonBit bridge: all 6 orders, restart at every wait point, and backup restore", async () => {
  const orders = [
    ["task_a", "task_b", "task_c"],
    ["task_a", "task_c", "task_b"],
    ["task_b", "task_a", "task_c"],
    ["task_b", "task_c", "task_a"],
    ["task_c", "task_a", "task_b"],
    ["task_c", "task_b", "task_a"],
  ];
  const roleMap = {
    task_a: "library.counter",
    task_b: "library.upper",
    task_c: "library.lower",
  };
  for (let idx = 0; idx < orders.length; idx += 1) {
    let store = new MemoryBpmsStore();
    let runtime = new BpmsRuntime({ store, clock: () => 1_700_000_000_000 + idx * 1000 });
    const dep = await runtime.deployDefinition({ xml: NESTED_PARALLEL_XML });
    assert.equal(dep.ok, true);
    const started = await runtime.startInstance({
      definitionVersionId: dep.definition.definitionVersionId,
      instanceId: `nested-js-${idx}`,
      commandId: `cmd-start-${idx}`,
    });
    assert.equal(started.ok, true);
    assert.equal(started.instance.tokens.length, 3);

    for (let step = 0; step < orders[idx].length; step += 1) {
      // Simulate full restart + backup export/restore at every wait point
      const backup = await store.exportBackup();
      store = new MemoryBpmsStore();
      await store.importBackup(backup);
      runtime = new BpmsRuntime({ store, clock: () => 1_700_000_000_000 + idx * 1000 + step * 100 });

      const cur = await store.getInstance(`nested-js-${idx}`);
      const nodeId = orders[idx][step];
      const item = cur.work_items.find((w) => w.node_id === nodeId && w.status === "open");
      assert.ok(item, `Expected open work item for ${nodeId} in order ${idx}`);
      const res = await runtime.completeWorkItem({
        instanceId: `nested-js-${idx}`,
        activationId: item.activation_id,
        actor: "staff-1",
        actorRole: roleMap[nodeId],
        input: { bookTitle: `Order ${idx} Step ${step}`, conditionOk: true },
        commandId: `cmd-${idx}-${step}`,
      });
      assert.equal(res.ok, true);
    }

    const finalInst = await store.getInstance(`nested-js-${idx}`);
    assert.equal(finalInst.status, "completed");
    assert.equal(finalInst.tokens.length, 0);
  }
});

test("legacy snapshot without frame_stack restores and completes single-level parallel join cleanly", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => 1_700_000_000_000 });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
  assert.equal(dep.ok, true);

  // Import a backup containing a legacy snapshot whose tokens lack `frame_stack`
  const legacyBackup = {
    format: "bpms.mbt/backup@1",
    exportedAtMs: 1_700_000_000_000,
    definitions: [dep.definition],
    instances: [
      {
        instance_id: "legacy-no-stack",
        definition_version_id: dep.definition.definitionVersionId,
        process_id: dep.definition.processId,
        revision: 4,
        status: "waiting",
        next_serial: 10,
        tokens: [
          { serial: 6, node_id: "reserveUpperVolume", arrived_by: "f_fork_upper", frame: 5 },
          { serial: 7, node_id: "reserveLowerVolume", arrived_by: "f_fork_lower", frame: 5 },
        ],
        work_items: [
          {
            activation_id: "act-6",
            instance_id: "legacy-no-stack",
            node_id: "reserveUpperVolume",
            node_name: "上巻の確保",
            candidate_role: "library.upper",
            form_ref: "library.upper@1",
            status: "open",
            assignee: "",
            generation: 6,
            created_at_ms: 1_700_000_000_000,
            completed_at_ms: 0,
          },
          {
            activation_id: "act-7",
            instance_id: "legacy-no-stack",
            node_id: "reserveLowerVolume",
            node_name: "下巻の確保",
            candidate_role: "library.lower",
            form_ref: "library.lower@1",
            status: "open",
            assignee: "",
            generation: 7,
            created_at_ms: 1_700_000_000_000,
            completed_at_ms: 0,
          },
        ],
        timers: [],
        diagnostics: [],
        variables: {},
        created_at_ms: 1_700_000_000_000,
        updated_at_ms: 1_700_000_000_000,
      },
    ],
    receipts: [],
    journal: [],
  };
  const restored = await store.importBackup(legacyBackup);
  assert.equal(restored.instances, 1);

  const r1 = await runtime.completeWorkItem({
    instanceId: "legacy-no-stack",
    activationId: "act-6",
    actor: "upper-1",
    actorRole: "library.upper",
    input: { upperVolumeReady: true },
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.instance.timers.length, 0);

  const r2 = await runtime.completeWorkItem({
    instanceId: "legacy-no-stack",
    activationId: "act-7",
    actor: "lower-1",
    actorRole: "library.lower",
    input: { lowerVolumeReady: true },
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.instance.timers.length, 1);
  assert.equal(r2.instance.tokens[0].frame, 0);
  assert.deepEqual(r2.instance.tokens[0].frame_stack, []);
});
