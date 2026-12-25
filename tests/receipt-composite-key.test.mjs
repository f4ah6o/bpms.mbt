import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  BpmsRuntime,
  IndexedDbBpmsStore,
  LIBRARY_RETURN_XML,
  MemoryBpmsStore,
  hashCommandPayload,
} from "../js/index.mjs";

for (const backend of ["memory", "indexeddb"]) {
  async function createStore() {
    if (backend === "memory") return new MemoryBpmsStore();
    const dbName = `bpms_r4_receipt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  }

  test(`${backend}: store commitPlan and getReceipt isolate colliding composite pairs ("a::b","c") vs ("a","b::c")`, async () => {
    const store = await createStore();
    try {
      const pairs = [
        ["a::b", "c"],
        ["a", "b::c"],
      ];
      for (const [instanceId, commandId] of pairs) {
        const res = await store.commitPlan({
          instanceId,
          commandId,
          expectedRevision: 0,
          payloadHash: await hashCommandPayload({ instanceId, commandId }),
          nextInstance: { instance_id: instanceId, revision: 1, work_items: [], timers: [] },
          response: { instanceId, commandId },
        });
        assert.equal(res.ok, true, `Expected independent commit success for (${instanceId}, ${commandId}), got ${res.error_code}`);
        assert.equal(res.replayed, false);
      }

      const r1 = await store.getReceipt("a::b", "c");
      const r2 = await store.getReceipt("a", "b::c");
      assert.ok(r1, "Receipt for (a::b, c) must exist");
      assert.ok(r2, "Receipt for (a, b::c) must exist");
      assert.equal(r1.instanceId, "a::b");
      assert.equal(r1.commandId, "c");
      assert.equal(r1.response.instanceId, "a::b");
      assert.equal(r2.instanceId, "a");
      assert.equal(r2.commandId, "b::c");
      assert.equal(r2.response.instanceId, "a");
    } finally {
      await store.close();
    }
  });

  test(`${backend}: public BpmsRuntime.startInstance isolates ("a::b","c") vs ("a","b::c") on real BPMN`, async () => {
    const store = await createStore();
    try {
      const runtime = new BpmsRuntime({ store, clock: () => 1_760_000_000_000 });
      const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML, label: "Receipt Collision Repro" });
      assert.equal(dep.ok, true);

      const s1 = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "a::b",
        commandId: "c",
        variables: { tag: "first" },
      });
      assert.equal(s1.ok, true);
      assert.equal(s1.replayed, false);
      assert.equal(s1.instance.instance_id, "a::b");

      const s2 = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "a",
        commandId: "b::c",
        variables: { tag: "second" },
      });
      assert.equal(s2.ok, true, `Expected independent startInstance for ("a","b::c"), got ${s2.error_code}: ${s2.error_message}`);
      assert.equal(s2.replayed, false);
      assert.equal(s2.instance.instance_id, "a");
    } finally {
      await store.close();
    }
  });
}
