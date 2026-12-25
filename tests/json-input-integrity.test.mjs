import assert from "node:assert/strict";
import test from "node:test";
import { BpmsRuntime, LIBRARY_RETURN_XML, MemoryBpmsStore } from "../js/index.mjs";

test("startInstance must never silently drop own __proto__ property from JSON.parse input", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
  assert.equal(dep.ok, true);

  const parsed = JSON.parse('{"__proto__":{"a":1},"valid":2}');
  assert.equal(Object.hasOwn(parsed, "__proto__"), true);

  const res = await runtime.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "case-proto-top",
    commandId: "cmd-proto-top",
    variables: parsed,
  });

  // Either preserve __proto__ as an own data property identically or explicitly reject with invalid-input;
  // NEVER return ok:true while silently dropping __proto__.
  assert.equal(res.ok, true);
  assert.equal(Object.hasOwn(res.instance.variables, "__proto__"), true, "__proto__ own property was silently dropped");
  assert.deepEqual(res.instance.variables["__proto__"], { a: 1 });
  assert.equal(res.instance.variables.valid, 2);
  assert.equal(Object.getPrototypeOf(res.instance.variables), Object.prototype);
  assert.equal(JSON.stringify(res.instance.variables), '{"__proto__":{"a":1},"valid":2}');
});

test("completeWorkItem must never silently drop nested or array-nested __proto__ own property", async () => {
  const store = new MemoryBpmsStore();
  const runtime = new BpmsRuntime({ store, clock: () => 1_750_000_000_000 });
  const dep = await runtime.deployDefinition({ xml: LIBRARY_RETURN_XML });
  assert.equal(dep.ok, true);

  const start = await runtime.startInstance({
    definitionVersionId: dep.definition.definitionVersionId,
    instanceId: "case-proto-nested",
    commandId: "cmd-proto-start",
    variables: {},
  });
  assert.equal(start.ok, true);
  const actId = start.instance.work_items[0].activation_id;

  const nestedInput = JSON.parse('{"bookTitle":"Proto Book","conditionOk":true,"meta":{"__proto__":{"x":1},"ok":true},"items":[{"__proto__":{"y":2},"z":3}]}');
  const comp = await runtime.completeWorkItem({
    instanceId: "case-proto-nested",
    activationId: actId,
    actor: "counter-1",
    actorRole: "library.counter",
    commandId: "cmd-proto-complete",
    input: nestedInput,
  });

  assert.equal(comp.ok, true);
  assert.equal(Object.hasOwn(comp.instance.variables.meta, "__proto__"), true);
  assert.deepEqual(comp.instance.variables.meta["__proto__"], { x: 1 });
  assert.equal(Object.hasOwn(comp.instance.variables.items[0], "__proto__"), true);
  assert.deepEqual(comp.instance.variables.items[0]["__proto__"], { y: 2 });
});
