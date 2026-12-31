import assert from "node:assert/strict";
import test from "node:test";
import {
  createWorklistRefreshController,
  filterWorklistResult,
  matchesWorklistView,
  paginateWorklist,
  WORKLIST_PAGE_SIZE,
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

test("R13 pagination bounds DOM rows, preserves order and reaches every item", () => {
  const rows = Array.from({ length: 10003 }, (_, i) => ({ instance_id: String(i) }));
  let seen = [];
  for (let i = 0; i < Math.ceil(rows.length / WORKLIST_PAGE_SIZE); i++) {
    const result = paginateWorklist(rows, i);
    assert.equal(result.total, rows.length);
    assert.ok(result.rows.length <= WORKLIST_PAGE_SIZE);
    seen.push(...result.rows);
  }
  assert.deepEqual(seen, rows);
  assert.deepEqual(paginateWorklist([], 42), {
    page: 0, pageCount: 1, start: 0, end: 0, total: 0, rows: [],
  });
  assert.equal(paginateWorklist(rows.slice(0, 51), 100).page, 1);
  assert.equal(paginateWorklist(rows, -1).page, 0);
  assert.equal(paginateWorklist(rows, NaN).page, 0);
  assert.equal(paginateWorklist(rows, 0, { instanceId: "10002" }).page, 200);
  assert.equal(paginateWorklist(rows, 7, { instanceId: "missing" }).page, 7);
});


test("R13 actor focus matches exact node and activation in the same instance, not the first related row", () => {
  const rows = Array.from({ length: 101 }, (_, i) => ({ instance_id: "shared", node_id: i < 50 ? "a" : "b", activation_id: String(i) }));
  assert.equal(paginateWorklist(rows, 0, { instanceId: "shared", nodeId: "b" }).page, 1);
  assert.equal(paginateWorklist(rows, 0, { instanceId: "shared", nodeId: "b", activationId: "100" }).page, 2);
  assert.equal(paginateWorklist(rows, 1, { instanceId: "shared", nodeId: "a", activationId: "missing" }).page, 1);
  assert.equal(paginateWorklist([], 2, { instanceId: "shared", nodeId: "b", activationId: "100" }).page, 0);
});

test("R13 pagination boundary counts (0/1/49/50/51/101), shrink clamp, and stale-response preservation", async () => {
  const cases = [
    { n: 0, pageCount: 1, firstLen: 0, pagerHidden: true },
    { n: 1, pageCount: 1, firstLen: 1, pagerHidden: true },
    { n: 49, pageCount: 1, firstLen: 49, pagerHidden: true },
    { n: 50, pageCount: 1, firstLen: 50, pagerHidden: true },
    { n: 51, pageCount: 2, firstLen: 50, pagerHidden: false },
    { n: 101, pageCount: 3, firstLen: 50, pagerHidden: false },
  ];
  for (const c of cases) {
    const rows = Array.from({ length: c.n }, (_, i) => ({
      instance_id: `inst-${i}`,
      node_id: "submitReservation",
      activation_id: `act-${i}`,
    }));
    const p0 = paginateWorklist(rows, 0);
    assert.equal(p0.total, c.n);
    assert.equal(p0.pageCount, c.pageCount);
    assert.equal(p0.page, 0);
    assert.equal(p0.rows.length, c.firstLen);
    assert.equal(p0.pageCount <= 1, c.pagerHidden);
    // Clamp when shrinking from a higher page
    const clamped = paginateWorklist(rows, 99);
    assert.equal(clamped.page, c.pageCount - 1);
  }
  // 101 -> 50 shrink clamps page 2 -> page 0
  const rows101 = Array.from({ length: 101 }, (_, i) => ({ instance_id: `i-${i}`, activation_id: `a-${i}` }));
  assert.equal(paginateWorklist(rows101, 2).rows.length, 1);
  const shrunk = paginateWorklist(rows101.slice(0, 50), 2);
  assert.equal(shrunk.page, 0);
  assert.equal(shrunk.pageCount, 1);
  assert.equal(shrunk.rows.length, 50);

  // Stale response must not overwrite newer role's paginated view
  let currentRole = "patron";
  let committedPage = null;
  const pending = [];
  const ctrl = createWorklistRefreshController({
    getRole: () => currentRole,
    fetchSnapshot: async (q) => {
      const d = deferred();
      pending.push({ q, d });
      return d.promise;
    },
    onCommit: (snap) => {
      committedPage = paginateWorklist(snap.workItems, 0);
    },
  });
  const pOld = ctrl.refresh();
  currentRole = "library.counter";
  const pNew = ctrl.refresh();
  const counterRows = Array.from({ length: 55 }, (_, i) => ({
    key: `c-${i}`,
    instance_id: `c-${i}`,
    candidate_role: "library.counter",
    status: "open",
  }));
  pending[1].d.resolve({ workItems: counterRows });
  await pNew;
  assert.equal(committedPage.total, 55);
  assert.equal(committedPage.pageCount, 2);
  assert.equal(committedPage.rows.length, 50);

  const stalePatronRows = Array.from({ length: 120 }, (_, i) => ({
    key: `p-${i}`,
    instance_id: `p-${i}`,
    candidate_role: "patron",
    status: "open",
  }));
  pending[0].d.resolve({ workItems: stalePatronRows });
  const staleRes = await pOld;
  assert.equal(staleRes.stale, true);
  assert.equal(committedPage.total, 55);
  assert.equal(committedPage.rows[0].key, "c-0");
});
