import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BACKUP_FORMAT,
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
  SUPPORTED_IR_VERSION,
} from "../js/index.mjs";

const MULTI_PROCESS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpms="https://f4ah6o.github.io/bpms.mbt/ns/1"
  id="Defs_MultiProc_R5">
  <bpmn:process id="proc_alpha" name="Alpha Process" isExecutable="true">
    <bpmn:startEvent id="a_start"><bpmn:outgoing>a_f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="a_task" name="Alpha Review">
      <bpmn:extensionElements><bpms:work candidateRole="library.counter" formRef="library.return@1" /></bpmn:extensionElements>
      <bpmn:incoming>a_f1</bpmn:incoming>
      <bpmn:outgoing>a_f2</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:endEvent id="a_end"><bpmn:incoming>a_f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="a_f1" sourceRef="a_start" targetRef="a_task" />
    <bpmn:sequenceFlow id="a_f2" sourceRef="a_task" targetRef="a_end" />
  </bpmn:process>
  <bpmn:process id="proc_beta" name="Beta Process" isExecutable="true">
    <bpmn:startEvent id="b_start"><bpmn:outgoing>b_f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="b_task" name="Beta Review">
      <bpmn:extensionElements><bpms:work candidateRole="patron" formRef="library.return@1" /></bpmn:extensionElements>
      <bpmn:incoming>b_f1</bpmn:incoming>
      <bpmn:outgoing>b_f2</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:endEvent id="b_end"><bpmn:incoming>b_f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="b_f1" sourceRef="b_start" targetRef="b_task" />
    <bpmn:sequenceFlow id="b_f2" sourceRef="b_task" targetRef="b_end" />
  </bpmn:process>
</bpmn:definitions>`;

async function createStore(kind) {
  if (kind === "memory") return new MemoryBpmsStore();
  const dbName = `bpms_r5_ir_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
}

for (const [srcKind, dstKind] of [
  ["memory", "memory"],
  ["memory", "indexeddb"],
  ["indexeddb", "memory"],
  ["indexeddb", "indexeddb"],
]) {
  test(`${srcKind} -> ${dstKind}: rejects backup whose definitions[0].ir.process_id disagrees with XML/processId`, async () => {
    const srcStore = await createStore(srcKind);
    const dstStore = await createStore(dstKind);
    try {
      const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
      const dep = await srcRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "Valid Batch" });
      assert.equal(dep.ok, true);

      const backup = await srcStore.exportBackup();
      const tampered = structuredClone(backup);
      // Keep xml, digest, xmlDigest, and processId untouched; tamper ONLY ir.process_id
      tampered.definitions[0].ir.process_id = "tampered_other_process";

      const inspection = await dstStore.inspectBackup(tampered);
      assert.equal(
        inspection.ok,
        false,
        `Expected inspectBackup (${srcKind}->${dstKind}) to reject tampered ir.process_id`,
      );
      assert.ok(
        Array.isArray(inspection.definitionDiagnostics) &&
          inspection.definitionDiagnostics.some(
            (d) =>
              d.definitionVersionId === dep.definition.definitionVersionId &&
              d.code === "ir-process-id-mismatch",
          ),
        `Expected structured diagnostic with definitionVersionId and ir-process-id-mismatch, got ${JSON.stringify(inspection.definitionDiagnostics)}`,
      );

      await assert.rejects(
        () => dstStore.importBackup(tampered),
        (err) => err?.code === "invalid-backup",
      );
      assert.equal((await dstStore.listDefinitions()).length, 0);
    } finally {
      await srcStore.close();
      await dstStore.close();
    }
  });
}

test("rejects single-field semantic tampering in stored IR while keeping process_id unchanged", async () => {
  const srcStore = new MemoryBpmsStore();
  const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
  const dep = await srcRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "Batch" });
  assert.equal(dep.ok, true);
  const validBackup = await srcStore.exportBackup();

  const tamperCases = [
    {
      label: "flow.target",
      mutate: (ir) => {
        const flow = ir.flows.find((f) => f.target === "reviewRequest") ?? ir.flows[0];
        flow.target = "checkoutBooks";
      },
    },
    {
      label: "flow.condition_expr",
      mutate: (ir) => {
        const condFlow = ir.flows.find((f) => f.condition_expr);
        assert.ok(condFlow, "fixture must have a conditional flow");
        condFlow.condition_expr = "=true";
      },
    },
    {
      label: "flow.condition_language",
      mutate: (ir) => {
        const condFlow = ir.flows.find((f) => f.condition_expr);
        assert.ok(condFlow, "fixture must have a conditional flow");
        condFlow.condition_language = "javascript";
      },
    },
    {
      label: "node.default_flow",
      mutate: (ir) => {
        const gw = ir.nodes.find((n) => n.kind === "ExclusiveGateway");
        assert.ok(gw, "fixture must have an ExclusiveGateway");
        gw.default_flow = gw.default_flow ? "" : ir.flows[0].id;
      },
    },
    {
      label: "node.timer_duration_ms",
      mutate: (ir) => {
        const timerNode = ir.nodes.find((n) => n.timer_duration_ms > 0);
        assert.ok(timerNode, "fixture must have a timer node");
        timerNode.timer_duration_ms = 999_000;
      },
    },
    {
      label: "node.candidate_role",
      mutate: (ir) => {
        const task = ir.nodes.find((n) => n.candidate_role);
        assert.ok(task, "fixture must have a UserTask with candidate_role");
        task.candidate_role = "admin";
      },
    },
    {
      label: "node.form_ref",
      mutate: (ir) => {
        const task = ir.nodes.find((n) => n.form_ref);
        assert.ok(task, "fixture must have a UserTask with form_ref");
        task.form_ref = "library.return@1";
      },
    },
  ];

  for (const tc of tamperCases) {
    const dstStore = new MemoryBpmsStore();
    const tampered = structuredClone(validBackup);
    tc.mutate(tampered.definitions[0].ir);

    const inspection = await dstStore.inspectBackup(tampered);
    assert.equal(inspection.ok, false, `Expected inspectBackup to reject tampered ${tc.label}`);
    assert.ok(
      inspection.definitionDiagnostics?.some((d) => d.definitionVersionId === dep.definition.definitionVersionId),
      `Expected structured diagnostic for ${tc.label}`,
    );
    await assert.rejects(
      () => dstStore.importBackup(tampered),
      (err) => err?.code === "invalid-backup",
      `Expected importBackup to reject tampered ${tc.label}`,
    );
    assert.equal((await dstStore.listDefinitions()).length, 0);
  }
});

test("validates multi-process selection, unknown ir_version, malformed XML, and XML/digest mismatch", async () => {
  const srcStore = new MemoryBpmsStore();
  const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
  const depBeta = await srcRt.deployDefinition({
    xml: MULTI_PROCESS_XML,
    processId: "proc_beta",
    label: "Beta",
  });
  assert.equal(depBeta.ok, true);
  const baseBackup = await srcStore.exportBackup();

  // 1. Valid multi-process backup with explicit processId imports cleanly and runs
  const goodDst = new MemoryBpmsStore();
  const goodInsp = await goodDst.inspectBackup(baseBackup);
  assert.equal(goodInsp.ok, true, `Valid multi-process backup should pass: ${JSON.stringify(goodInsp.errors)}`);
  await goodDst.importBackup(baseBackup);
  const goodRt = new BpmsRuntime({ store: goodDst });
  const started = await goodRt.startInstance({ definitionVersionId: depBeta.definition.definitionVersionId });
  assert.equal(started.ok, true);
  assert.deepEqual(started.instance.active_nodes, ["b_task"]);

  // 2. Ambiguous multi-process backup (missing processId on definition & unresolvable ID)
  const ambig = structuredClone(baseBackup);
  ambig.definitions[0].definitionVersionId = "custom_ambig_def";
  delete ambig.definitions[0].processId;
  const ambigInsp = await new MemoryBpmsStore().inspectBackup(ambig);
  assert.equal(ambigInsp.ok, false, "Multi-process backup without explicit processId must be rejected");

  // 3. Unknown IR schema version
  const unknownSchema = structuredClone(baseBackup);
  unknownSchema.definitions[0].ir.ir_version = "bpmn.mbt/process-ir@99";
  const schemaInsp = await new MemoryBpmsStore().inspectBackup(unknownSchema);
  assert.equal(schemaInsp.ok, false, "Unknown ir_version must be rejected");

  // 4. Malformed XML
  const badXml = structuredClone(baseBackup);
  badXml.definitions[0].xml = "<bpmn:definitions><broken";
  delete badXml.definitions[0].digest;
  delete badXml.definitions[0].xmlDigest;
  const badXmlInsp = await new MemoryBpmsStore().inspectBackup(badXml);
  assert.equal(badXmlInsp.ok, false, "Malformed XML must be rejected");

  // 5. XML vs stored digest mismatch
  const badDigest = structuredClone(baseBackup);
  badDigest.definitions[0].digest = "0".repeat(64);
  const badDigestInsp = await new MemoryBpmsStore().inspectBackup(badDigest);
  assert.equal(badDigestInsp.ok, false, "XML/digest mismatch must be rejected");
  assert.ok(
    badDigestInsp.definitionDiagnostics?.some((d) => d.code === "xml-digest-mismatch"),
    `Expected xml-digest-mismatch diagnostic, got ${JSON.stringify(badDigestInsp.definitionDiagnostics)}`,
  );
});

test("allows display-only / normalizable differences and uniquely recovers omitted legacy IR fields without mutating valid IR semantics", async () => {
  const srcStore = new MemoryBpmsStore();
  const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
  const dep = await srcRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "DisplayTest" });
  assert.equal(dep.ok, true);
  const backup = await srcStore.exportBackup();

  // Display-only changes (names, array order, whitespace around condition_expr) + omitted legacy condition_language & ir_version
  const legacyLike = structuredClone(backup);
  const ir = legacyLike.definitions[0].ir;
  ir.name = "Renamed Display Name Only";
  delete ir.ir_version;
  ir.nodes = [...ir.nodes].reverse().map((n) => ({ ...n, name: `Label: ${n.name}` }));
  ir.flows = [...ir.flows].reverse().map((f) => {
    const copy = { ...f };
    if (copy.condition_expr) {
      copy.condition_expr = `  ${copy.condition_expr}  `;
    }
    delete copy.condition_language;
    return copy;
  });

  const dstStore = await createStore("indexeddb");
  try {
    const insp = await dstStore.inspectBackup(legacyLike);
    assert.equal(insp.ok, true, `Expected display-only/legacy backup to pass, got: ${JSON.stringify(insp.errors)}`);
    await dstStore.importBackup(legacyLike);

    const stored = await dstStore.getDefinition(dep.definition.definitionVersionId);
    assert.ok(stored, "Definition should be imported");
    // Display name preserved (not silently overwritten)
    assert.equal(stored.ir.name, "Renamed Display Name Only");
    // Omitted legacy fields uniquely recovered
    assert.equal(stored.ir.ir_version, SUPPORTED_IR_VERSION);
    for (const f of stored.ir.flows) {
      assert.equal(typeof f.condition_language, "string", `condition_language should be recovered for flow ${f.id}`);
    }

    // Restored definition executes end-to-end
    const dstRt = new BpmsRuntime({ store: dstStore, clock: () => 1_760_000_001_000 });
    const started = await dstRt.startInstance({ definitionVersionId: dep.definition.definitionVersionId });
    assert.equal(started.ok, true);
  } finally {
    await dstStore.close();
  }
});

test("snapshot isolation and failure atomicity: caller mutating bundle mid-import cannot bypass validation and failed import leaves all stores unchanged", async () => {
  for (const kind of ["memory", "indexeddb"]) {
    const store = await createStore(kind);
    try {
      const rt = new BpmsRuntime({ store, clock: () => 1_760_000_000_000 });
      const d1 = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Existing v1" });
      const started = await rt.startInstance({
        definitionVersionId: d1.definition.definitionVersionId,
        instanceId: "inst-atomic-1",
        commandId: "cmd-atomic-1",
      });
      assert.equal(started.ok, true);

      const beforeExport = await store.exportBackup();

      // Prepare a valid second definition in a separate store
      const otherStore = new MemoryBpmsStore();
      const otherRt = new BpmsRuntime({ store: otherStore, clock: () => 1_760_000_001_000 });
      const d2 = await otherRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "Incoming" });
      const incoming = await otherStore.exportBackup();
      // Make incoming invalid (tampered IR) + include extra instance/receipt/seq that must NOT be written
      const badBundle = structuredClone(incoming);
      badBundle.definitions[0].ir.process_id = "evil_proc";
      badBundle.definitionVersionSeq = [{ processId: d1.definition.processId, lastVersion: 99 }];

      await assert.rejects(() => store.importBackup(badBundle), (err) => err?.code === "invalid-backup");

      const afterFailedExport = await store.exportBackup();
      assert.deepEqual(afterFailedExport.definitions, beforeExport.definitions);
      assert.deepEqual(afterFailedExport.instances, beforeExport.instances);
      assert.deepEqual(afterFailedExport.journal, beforeExport.journal);
      assert.deepEqual(afterFailedExport.receipts, beforeExport.receipts);
      assert.deepEqual(afterFailedExport.definitionVersionSeq, beforeExport.definitionVersionSeq);

      // Caller mutating a valid bundle synchronously right after invoking importBackup() must NOT corrupt stored IR
      const mutableValid = structuredClone(incoming);
      const importPromise = store.importBackup(mutableValid);
      // Mutate caller's object immediately before async SHA-256 / IDB tx finishes
      mutableValid.definitions[0].ir.process_id = "mutated_after_call";
      mutableValid.definitions[0].name = "Mutated After Call";
      await importPromise;

      const importedDef = await store.getDefinition(d2.definition.definitionVersionId);
      assert.equal(importedDef.ir.process_id, d2.definition.processId);
      assert.equal(importedDef.name, "Incoming");
    } finally {
      await store.close();
    }
  }
});

test("Role R hardening: rejects tampered canonical_ir, strict-checks boolean/string IR fields, and safely handles uncloneable inputs and mutated options across both stores", async () => {
  const srcStore = new MemoryBpmsStore();
  const srcRt = new BpmsRuntime({ store: srcStore, clock: () => 1_760_000_000_000 });
  const dep = await srcRt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML, label: "CanonicalCheck" });
  assert.equal(dep.ok, true);
  const validBackup = await srcStore.exportBackup();

  // 1. Tampered ir.canonical_ir while top-level ir matches XML
  const tamperedCanonical = structuredClone(validBackup);
  assert.ok(tamperedCanonical.definitions[0].ir.canonical_ir?.processes?.[0]?.flows?.length > 0);
  tamperedCanonical.definitions[0].ir.canonical_ir.processes[0].flows[0].target = "checkoutBooks";
  const canInsp = await new MemoryBpmsStore().inspectBackup(tamperedCanonical);
  assert.equal(canInsp.ok, false, "Tampered ir.canonical_ir flow.target must be rejected");

  // 2. Non-boolean is_default (0 / "false"), non-boolean is_executable ("false"), non-string expression_language (123)
  const badDefault = structuredClone(validBackup);
  badDefault.definitions[0].ir.flows[0].is_default = 0;
  assert.equal((await new MemoryBpmsStore().inspectBackup(badDefault)).ok, false);

  const badDefaultStr = structuredClone(validBackup);
  badDefaultStr.definitions[0].ir.flows[0].is_default = "false";
  assert.equal((await new MemoryBpmsStore().inspectBackup(badDefaultStr)).ok, false);

  const badExec = structuredClone(validBackup);
  badExec.definitions[0].ir.is_executable = "false";
  assert.equal((await new MemoryBpmsStore().inspectBackup(badExec)).ok, false);

  const badLang = structuredClone(validBackup);
  badLang.definitions[0].ir.expression_language = 123;
  assert.equal((await new MemoryBpmsStore().inspectBackup(badLang)).ok, false);

  // 3. Uncloneable bundle (function / throwing getter) returns { ok: false } in inspectBackup on BOTH stores
  const uncloneable = { format: BACKUP_FORMAT, definitions: [{ fn: () => {} }], instances: [], receipts: [], journal: [] };
  const throwingGetter = {};
  Object.defineProperty(throwingGetter, "format", {
    enumerable: true,
    get() {
      throw new Error("getter boom");
    },
  });

  for (const kind of ["memory", "indexeddb"]) {
    const store = await createStore(kind);
    try {
      const r1 = await store.inspectBackup(uncloneable);
      assert.equal(r1.ok, false, `${kind}: inspectBackup must resolve to ok:false on uncloneable input`);
      const r2 = await store.inspectBackup(throwingGetter);
      assert.equal(r2.ok, false, `${kind}: inspectBackup must resolve to ok:false on throwing getter`);
      await assert.rejects(() => store.importBackup(uncloneable), (err) => err?.code === "invalid-backup");
    } finally {
      await store.close();
    }
  }
});
