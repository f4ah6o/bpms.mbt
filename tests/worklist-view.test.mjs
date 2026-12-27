import assert from "node:assert/strict";
import test from "node:test";
import {
  createWorklistRefreshController,
  filterWorklistResult,
  matchesWorklistView,
} from "../site/src/worklist-view.mjs";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("R12 UI defensive filter: matchesWorklistView and filterWorklistResult enforce role/status without extra scans", () => {
  const rows = [
    { key: "1", candidate_role: "patron", status: "open" },
    { key: "2", candidate_role: "library.counter", status: "open" },
    { key: "3", candidate_role: "patron", status: "completed" },
    { key: "4", candidate_role: null, status: "open" },
    null,
    "invalid-row",
    [],
  ];

  assert.deepEqual(
    filterWorklistResult(rows, { role: "patron", status: "open" }).map((r) => r.key),
    ["1"],
  );
  assert.deepEqual(
    filterWorklistResult(rows, { role: "admin", status: "open" }).map((r) => r.key),
    ["1", "2", "4"],
  );
  assert.deepEqual(
    filterWorklistResult(rows, { role: "admin", status: null }).map((r) => r.key),
    ["1", "2", "3", "4"],
  );
  assert.equal(matchesWorklistView(null, { role: "admin", status: null }), false);
  assert.throws(() => filterWorklistResult(null, { role: "patron", status: "open" }), TypeError);
  assert.throws(() => filterWorklistResult({ items: [] }, { role: "patron", status: "open" }), TypeError);
});

test("R12 UI async race safety: A -> B, A -> admin, admin -> A, and A -> B -> A discard stale responses", async () => {
  let currentRole = "patron";
  let committed = [];
  let fetchCount = 0;
  const pending = [];

  const controller = createWorklistRefreshController({
    getRole: () => currentRole,
    fetchSnapshot: async (query) => {
      fetchCount += 1;
      const d = deferred();
      pending.push({ query, d });
      return d.promise;
    },
    onCommit: (snap) => {
      committed = snap.workItems;
    },
  });

  // 1. A -> B: delayed A resolves AFTER B
  const pA = controller.refresh();
  currentRole = "library.counter";
  const pB = controller.refresh();

  pending[1].d.resolve({
    workItems: [{ key: "b1", candidate_role: "library.counter", status: "open" }],
  });
  const resB = await pB;
  assert.equal(resB.committed, true);
  assert.deepEqual(committed.map((w) => w.key), ["b1"]);

  pending[0].d.resolve({
    workItems: [{ key: "a1", candidate_role: "patron", status: "open" }],
  });
  const resA = await pA;
  assert.equal(resA.committed, false);
  assert.equal(resA.stale, true);
  assert.deepEqual(committed.map((w) => w.key), ["b1"], "Delayed A must not overwrite B");

  // 2. B -> admin -> patron (A -> B -> A): earlier patron response resolves AFTER newer patron response
  currentRole = "patron";
  const pA1 = controller.refresh();
  currentRole = "admin";
  const pAdmin = controller.refresh();
  currentRole = "patron";
  const pA2 = controller.refresh();

  pending[4].d.resolve({
    workItems: [{ key: "a-fresh", candidate_role: "patron", status: "open" }],
  });
  const resA2 = await pA2;
  assert.equal(resA2.committed, true);
  assert.deepEqual(committed.map((w) => w.key), ["a-fresh"]);

  // Stale admin and stale first patron resolve later — both must be discarded even though pA1 has same role!
  pending[3].d.resolve({
    workItems: [
      { key: "admin-stale-1", candidate_role: "patron", status: "open" },
      { key: "admin-stale-2", candidate_role: "library.counter", status: "open" },
    ],
  });
  pending[2].d.resolve({
    workItems: [{ key: "a-stale-old", candidate_role: "patron", status: "open" }],
  });
  const [resAdmin, resA1] = await Promise.all([pAdmin, pA1]);
  assert.equal(resAdmin.stale, true);
  assert.equal(resA1.stale, true);
  assert.deepEqual(committed.map((w) => w.key), ["a-fresh"]);
  assert.equal(fetchCount, 5, "No extra defensive store scans should be issued");
});

test("R12 UI faulty custom store & fetch errors: clear stale items on latest failure, ignore stale failure", async () => {
  let currentRole = "patron";
  let committed = [{ key: "initial-patron", candidate_role: "patron", status: "open" }];
  const errors = [];
  const pending = [];

  const controller = createWorklistRefreshController({
    getRole: () => currentRole,
    fetchSnapshot: async (query) => {
      const d = deferred();
      pending.push({ query, d });
      return d.promise;
    },
    onCommit: (snap) => {
      committed = snap.workItems;
    },
    onClearWorkItems: () => {
      committed = [];
    },
    onError: (err) => {
      errors.push(err.message);
    },
  });

  // Switch to library.counter, latest request rejects -> must clear previous patron items
  const pStale = controller.refresh();
  currentRole = "library.counter";
  const pFail = controller.refresh();
  pending[1].d.reject(new Error("IDB read failed"));
  const failRes = await pFail;
  assert.equal(failRes.committed, false);
  assert.equal(failRes.stale, false);
  assert.deepEqual(committed, [], "Latest fetch error must clear previous-role items");
  assert.deepEqual(errors, ["IDB read failed"]);

  // Now recover on library.counter, while earlier stale patron request rejects later
  const pOk = controller.refresh();
  pending[2].d.resolve({
    workItems: [
      { key: "counter-valid", candidate_role: "library.counter", status: "open" },
      { key: "patron-leak", candidate_role: "patron", status: "open" },
      { key: "counter-closed", candidate_role: "library.counter", status: "completed" },
    ],
  });
  await pOk;
  assert.deepEqual(committed.map((w) => w.key), ["counter-valid"], "Faulty store out-of-role/closed rows filtered defensively");

  pending[0].d.reject(new Error("Stale patron error"));
  const staleErrRes = await pStale;
  assert.equal(staleErrRes.stale, true);
  assert.deepEqual(committed.map((w) => w.key), ["counter-valid"], "Stale error must not clear newer committed worklist");
  assert.equal(errors.length, 1);

  // Faulty store returning non-array clears displayed list and reports error
  const pNonArr = controller.refresh();
  pending[3].d.resolve({ workItems: "not-an-array" });
  const nonArrRes = await pNonArr;
  assert.equal(nonArrRes.committed, false);
  assert.deepEqual(committed, [], "Non-array workItems result must clear stale items");
  assert.equal(errors.length, 2);
});
