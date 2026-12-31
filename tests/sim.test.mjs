import test from "node:test";
import assert from "node:assert/strict";
import { NODE_ZONE_MAP, SIM_ZONES, buildLibrarySimScene } from "../site/src/library-sim.mjs";

test("buildLibrarySimScene returns ambient idle actors when there are no instances", () => {
  const scene = buildLibrarySimScene({ instances: [], definitions: [], nowMs: 1_000_000 });
  assert.equal(scene.summary.stage, "idle");
  assert.equal(scene.summary.total, 0);
  assert.equal(scene.actors.length, 2);
  assert.ok(scene.actors.every((a) => a.ambient === true));
});

test("buildLibrarySimScene maps parallel upper/lower shelf reservations simultaneously", () => {
  const scene = buildLibrarySimScene({
    instances: [
      {
        instance_id: "inst-1",
        definition_version_id: "def-v1",
        status: "running",
        revision: 4,
        active_nodes: ["reserveUpperVolume", "reserveLowerVolume"],
        work_items: [
          { node_id: "reserveUpperVolume", activation_id: "act-upper", candidate_role: "library.upper", status: "open" },
          { node_id: "reserveLowerVolume", activation_id: "act-lower", candidate_role: "library.lower", status: "open" },
        ],
        timers: [],
        variables: { bookTitle: "森の図書館学入門（上・下）" },
      },
    ],
    selectedInstanceId: "inst-1",
    nowMs: 1_000_000,
  });

  assert.equal(scene.summary.stage, "parallel");
  assert.equal(scene.summary.activeTokens, 2);
  assert.equal(scene.actors.length, 2);
  const zones = new Set(scene.actors.map((a) => a.zoneId));
  assert.ok(zones.has("upperShelf"));
  assert.ok(zones.has("lowerShelf"));
  assert.equal(scene.actors.find((a) => a.nodeId === "reserveUpperVolume").activationId, "act-upper");
  assert.equal(scene.actors.find((a) => a.nodeId === "reserveLowerVolume").activationId, "act-lower");
  assert.ok(scene.actors.every((a) => a.selected === true && a.carryingBook === true));
});

test("buildLibrarySimScene tracks PT10S timer progress at holdShelf and rework at kiosk", () => {
  const timerScene = buildLibrarySimScene({
    instances: [
      {
        instance_id: "inst-timer",
        definition_version_id: "def-v1",
        status: "running",
        revision: 6,
        active_nodes: ["waitNotificationTimer"],
        work_items: [],
        timers: [
          {
            timer_id: "tm-1",
            node_id: "waitNotificationTimer",
            status: "pending",
            duration_ms: 10_000,
            due_at_ms: 1_004_000,
          },
        ],
        variables: {},
      },
    ],
    nowMs: 1_000_000,
  });

  assert.equal(timerScene.summary.stage, "timer");
  assert.equal(timerScene.summary.pendingTimers, 1);
  assert.equal(timerScene.actors[0].zoneId, "holdShelf");
  assert.equal(timerScene.actors[0].timer.remainSec, 4);
  assert.ok(Math.abs(timerScene.actors[0].timer.progress - 0.6) < 1e-6);

  const reworkScene = buildLibrarySimScene({
    instances: [
      {
        instance_id: "inst-rework",
        definition_version_id: "def-v1",
        status: "running",
        revision: 3,
        active_nodes: ["submitReservation"],
        work_items: [{ node_id: "submitReservation", candidate_role: "patron", status: "open" }],
        timers: [],
        variables: { reviewDecision: "revise" },
      },
    ],
    nowMs: 1_000_000,
  });

  assert.equal(reworkScene.summary.stage, "rework");
  assert.equal(reworkScene.actors[0].zoneId, "kiosk");
  assert.equal(reworkScene.actors[0].icon, "rework");
});

test("buildLibrarySimScene places completed instances in readingLounge and maps all library workflow nodes", () => {
  const doneScene = buildLibrarySimScene({
    instances: [
      {
        instance_id: "inst-done",
        definition_version_id: "def-v1",
        status: "completed",
        revision: 9,
        active_nodes: [],
        work_items: [],
        timers: [],
        variables: { bookTitle: "銀河図書館" },
      },
    ],
    nowMs: 1_000_000,
  });

  assert.equal(doneScene.summary.stage, "completed");
  assert.equal(doneScene.actors[0].zoneId, "readingLounge");
  assert.equal(doneScene.actors[0].completed, true);

  for (const [nodeId, spec] of Object.entries(NODE_ZONE_MAP)) {
    assert.ok(SIM_ZONES[spec.zoneId], `Node ${nodeId} must reference a valid SIM_ZONES key`);
  }
});
