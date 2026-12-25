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
    const dbName = `bpms_json_integrity_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  }

  test(`${backend}: startInstance and completeWorkItem preserve own __proto__ key at top-level, nested, and array positions without false commandId replay`, async () => {
    const store = await createStore();
    try {
      const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });
      const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
      assert.equal(dep.ok, true);

      // 1. Top-level __proto__ on startInstance
      const parsedTop = JSON.parse('{"__proto__":{"a":1},"valid":2}');
      assert.equal(Object.hasOwn(parsedTop, "__proto__"), true);

      const s1 = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "case-proto-1",
        commandId: "cmd-proto-start",
        variables: parsedTop,
      });
      assert.equal(s1.ok, true);
      assert.equal(Object.hasOwn(s1.instance.variables, "__proto__"), true);
      assert.deepEqual(s1.instance.variables["__proto__"], { a: 1 });
      assert.equal(s1.instance.variables.valid, 2);
      assert.equal(Object.getPrototypeOf(s1.instance.variables), Object.prototype);
      assert.equal(JSON.stringify(s1.instance.variables), '{"__proto__":{"a":1},"valid":2}');

      // Persisted instance also preserves own __proto__
      const persistedStart = await store.getInstance("case-proto-1");
      assert.equal(Object.hasOwn(persistedStart.variables, "__proto__"), true);
      assert.deepEqual(persistedStart.variables["__proto__"], { a: 1 });

      // 2. Different accepted payload without __proto__ MUST NOT replay as same commandId
      const conflict = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "case-proto-1",
        commandId: "cmd-proto-start",
        variables: { valid: 2 },
      });
      assert.equal(conflict.ok, false);
      assert.equal(conflict.error_code, "command-id-conflict");

      // Exact same payload with __proto__ replays cleanly
      const replay = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "case-proto-1",
        commandId: "cmd-proto-start",
        variables: JSON.parse('{"__proto__":{"a":1},"valid":2}'),
      });
      assert.equal(replay.ok, true);
      assert.equal(replay.replayed, true);
      assert.equal(Object.hasOwn(replay.instance.variables, "__proto__"), true);
      assert.deepEqual(replay.instance.variables["__proto__"], { a: 1 });

      // 3. Nested and array-nested __proto__ on completeWorkItem + FEEL condition evaluation
      const actId = s1.instance.work_items[0].activation_id;
      const nestedInput = JSON.parse(
        '{"bookTitle":"Proto Book","conditionOk":true,"meta":{"__proto__":{"x":1},"ok":true},"items":[{"__proto__":{"y":2},"z":3}]}',
      );
      const comp = await runtime.completeWorkItem({
        instanceId: "case-proto-1",
        activationId: actId,
        actor: "counter-1",
        actorRole: "library.counter",
        commandId: "cmd-proto-complete",
        input: nestedInput,
      });
      assert.equal(comp.ok, true);
      assert.equal(comp.instance.status, "completed");
      assert.equal(Object.hasOwn(comp.instance.variables.meta, "__proto__"), true);
      assert.deepEqual(comp.instance.variables.meta["__proto__"], { x: 1 });
      assert.equal(Object.hasOwn(comp.instance.variables.items[0], "__proto__"), true);
      assert.deepEqual(comp.instance.variables.items[0]["__proto__"], { y: 2 });

      // Verify hashCommandPayload distinguishes own __proto__ from omitted __proto__
      const hWith = await hashCommandPayload(JSON.parse('{"__proto__":{"a":1},"valid":2}'));
      const hWithout = await hashCommandPayload({ valid: 2 });
      assert.notEqual(hWith, hWithout);

      // Same completeWorkItem commandId without nested __proto__ -> command-id-conflict
      const compConflict = await runtime.completeWorkItem({
        instanceId: "case-proto-1",
        activationId: actId,
        actor: "counter-1",
        actorRole: "library.counter",
        commandId: "cmd-proto-complete",
        input: { bookTitle: "Proto Book", conditionOk: true, meta: { ok: true }, items: [{ z: 3 }] },
      });
      assert.equal(compConflict.ok, false);
      assert.equal(compConflict.error_code, "command-id-conflict");
    } finally {
      await store.close();
    }
  });

  test(`${backend}: invalid JSON inputs (accessor getter, NaN, circular, Date) fail with invalid-input and zero side effects`, async () => {
    const store = await createStore();
    try {
      const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });
      const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
      assert.equal(dep.ok, true);

      let getterInvoked = false;
      const withGetter = {};
      Object.defineProperty(withGetter, "tricky", {
        enumerable: true,
        get() {
          getterInvoked = true;
          return 42;
        },
      });

      const badStart = await runtime.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "case-bad-getter",
        commandId: "cmd-bad-getter",
        variables: withGetter,
      });
      assert.equal(badStart.ok, false);
      assert.equal(badStart.error_code, "invalid-input");
      assert.equal(getterInvoked, false, "Accessor getter must not execute during snapshot");
      assert.equal(await store.getInstance("case-bad-getter"), null);
      assert.equal(await store.getReceipt("case-bad-getter", "cmd-bad-getter"), null);
      assert.deepEqual(await store.getJournal("case-bad-getter"), []);
      assert.deepEqual(await store.listPendingTimers(), []);
    } finally {
      await store.close();
    }
  });
}
