/**
 * Pure worklist view predicate and sequenced refresh controller for the BPMS UI.
 *
 * Why a separate DOM-free module:
 * - Allows deterministic deferred-promise unit testing in Node for out-of-order
 *   role switches (`A -> B`, `A -> admin`, `admin -> A`, `A -> B -> A`),
 *   interleaved BroadcastChannel/timer refreshes, faulty custom stores, and fetch errors.
 * - Defensive filtering operates strictly on already-fetched rows (zero extra store scans).
 */

export function matchesWorklistView(item, { role = null, status = null } = {}) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const hasRole = Boolean(role) && role !== "admin";
  const hasStatus = Boolean(status);
  if (hasRole && item.candidate_role !== role) return false;
  if (hasStatus && item.status !== status) return false;
  return true;
}

export function filterWorklistResult(raw, query = {}) {
  if (!Array.isArray(raw)) {
    throw new TypeError("listWorkItems must return an array");
  }
  return raw.filter((item) => matchesWorklistView(item, query));
}

export function createWorklistRefreshController({
  getRole,
  fetchSnapshot,
  onCommit,
  onClearWorkItems = null,
  onError = null,
  status = "open",
}) {
  let latestRequestId = 0;

  return {
    async refresh() {
      const requestId = ++latestRequestId;
      const roleSnapshot = getRole();
      const query = { role: roleSnapshot, status };

      let snapshot;
      try {
        snapshot = await fetchSnapshot(query);
      } catch (err) {
        if (requestId !== latestRequestId || getRole() !== roleSnapshot) {
          return { committed: false, stale: true };
        }
        onClearWorkItems?.({ role: roleSnapshot, status, requestId, error: err });
        onError?.(err, { role: roleSnapshot, status, requestId });
        return { committed: false, stale: false, error: err };
      }

      if (requestId !== latestRequestId || getRole() !== roleSnapshot) {
        return { committed: false, stale: true };
      }

      let filteredWorkItems;
      try {
        filteredWorkItems = filterWorklistResult(snapshot?.workItems, query);
      } catch (err) {
        onClearWorkItems?.({ role: roleSnapshot, status, requestId, error: err });
        onError?.(err, { role: roleSnapshot, status, requestId });
        return { committed: false, stale: false, error: err };
      }

      const committedSnapshot = { ...snapshot, workItems: filteredWorkItems };
      onCommit(committedSnapshot, { role: roleSnapshot, status, requestId });
      return { committed: true, stale: false, workItems: filteredWorkItems };
    },

    getLatestRequestId() {
      return latestRequestId;
    },
  };
}

// Bound DOM work without changing the store query, sort, or durable schema.
export const WORKLIST_PAGE_SIZE = 50;

export function paginateWorklist(rows, page = 0, focus = null) {
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / WORKLIST_PAGE_SIZE));
  let safePage = Math.min(pageCount - 1, Math.max(0, Number.isSafeInteger(page) ? page : 0));
  if (focus !== null) {
    const index = rows.findIndex((item) =>
      item.instance_id === focus.instanceId &&
      (focus.nodeId == null || item.node_id === focus.nodeId) &&
      (focus.activationId == null || item.activation_id === focus.activationId),
    );
    if (index >= 0) safePage = Math.floor(index / WORKLIST_PAGE_SIZE);
  }
  const start = safePage * WORKLIST_PAGE_SIZE;
  const end = Math.min(total, start + WORKLIST_PAGE_SIZE);
  return { page: safePage, pageCount, start, end, total, rows: rows.slice(start, end) };
}
