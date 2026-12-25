///|
fn library_return_ir() -> ProcessIr {
  {
    process_id: "library_return",
    name: "返却受付",
    is_executable: true,
    nodes: [
      {
        id: "start",
        kind: "StartEvent",
        name: "開始",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "confirmReturn",
        kind: "UserTask",
        name: "返却確認",
        candidate_role: "library.counter",
        form_ref: "library.return@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "end",
        kind: "EndEvent",
        name: "返却完了",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
    ],
    flows: [
      {
        id: "f_start_confirm",
        source: "start",
        target: "confirmReturn",
        condition_expr: "",
        is_default: false,
      },
      {
        id: "f_confirm_end",
        source: "confirmReturn",
        target: "end",
        condition_expr: "",
        is_default: false,
      },
    ],
  }
}

///|
fn library_batch_reservation_ir() -> ProcessIr {
  {
    process_id: "library_batch_reservation",
    name: "上下巻の一括予約",
    is_executable: true,
    nodes: [
      {
        id: "start",
        kind: "StartEvent",
        name: "開始",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "submitReservation",
        kind: "UserTask",
        name: "予約申込",
        candidate_role: "patron",
        form_ref: "library.request@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "reviewRequest",
        kind: "UserTask",
        name: "窓口確認",
        candidate_role: "library.counter",
        form_ref: "library.review@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "reviewDecision",
        kind: "ExclusiveGateway",
        name: "受付判定",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "forkVolumes",
        kind: "ParallelGateway",
        name: "上下巻並列確保",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "reserveUpperVolume",
        kind: "UserTask",
        name: "上巻の確保",
        candidate_role: "library.upper",
        form_ref: "library.upper@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "reserveLowerVolume",
        kind: "UserTask",
        name: "下巻の確保",
        candidate_role: "library.lower",
        form_ref: "library.lower@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "joinVolumes",
        kind: "ParallelGateway",
        name: "両巻揃い合流",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "notifyDelayTimer",
        kind: "IntermediateCatchEvent",
        name: "模擬通知待機(10秒)",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 10000.0,
      },
      {
        id: "notifyReady",
        kind: "UserTask",
        name: "用意完了案内",
        candidate_role: "library.counter",
        form_ref: "library.notify@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "checkoutBooks",
        kind: "UserTask",
        name: "窓口貸出",
        candidate_role: "library.counter",
        form_ref: "library.checkout@1",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
      {
        id: "end",
        kind: "EndEvent",
        name: "貸出完了",
        candidate_role: "",
        form_ref: "",
        default_flow: "",
        timer_duration_ms: 0.0,
      },
    ],
    flows: [
      { id: "f_start_submit", source: "start", target: "submitReservation", condition_expr: "", is_default: false },
      { id: "f_submit_review", source: "submitReservation", target: "reviewRequest", condition_expr: "", is_default: false },
      { id: "f_review_decision", source: "reviewRequest", target: "reviewDecision", condition_expr: "", is_default: false },
      { id: "f_revise", source: "reviewDecision", target: "submitReservation", condition_expr: "=reviewDecision = \"revise\"", is_default: false },
      { id: "f_accept", source: "reviewDecision", target: "forkVolumes", condition_expr: "=reviewDecision = \"accept\"", is_default: false },
      { id: "f_fork_upper", source: "forkVolumes", target: "reserveUpperVolume", condition_expr: "", is_default: false },
      { id: "f_fork_lower", source: "forkVolumes", target: "reserveLowerVolume", condition_expr: "", is_default: false },
      { id: "f_upper_join", source: "reserveUpperVolume", target: "joinVolumes", condition_expr: "", is_default: false },
      { id: "f_lower_join", source: "reserveLowerVolume", target: "joinVolumes", condition_expr: "", is_default: false },
      { id: "f_join_timer", source: "joinVolumes", target: "notifyDelayTimer", condition_expr: "", is_default: false },
      { id: "f_timer_notify", source: "notifyDelayTimer", target: "notifyReady", condition_expr: "", is_default: false },
      { id: "f_notify_checkout", source: "notifyReady", target: "checkoutBooks", condition_expr: "", is_default: false },
      { id: "f_checkout_end", source: "checkoutBooks", target: "end", condition_expr: "", is_default: false },
    ],
  }
}

///|
fn library_reservation_ir() -> ProcessIr {
  {
    process_id: "library_reservation",
    name: "通常予約",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "開始", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "acceptReservation", kind: "UserTask", name: "予約受付確認", candidate_role: "library.counter", form_ref: "library.standard_request@1", default_flow: "", timer_duration_ms: 0.0 },
      { id: "overdueGateway", kind: "ExclusiveGateway", name: "延滞確認", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "endRejected", kind: "EndEvent", name: "受付不可", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "stockGateway", kind: "ExclusiveGateway", name: "在庫区分", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "pickFromShelf", kind: "UserTask", name: "書架確保", candidate_role: "library.upper", form_ref: "library.fulfill@1", default_flow: "", timer_duration_ms: 0.0 },
      { id: "transferFromBranch", kind: "UserTask", name: "他館取寄せ", candidate_role: "library.lower", form_ref: "library.fulfill@1", default_flow: "", timer_duration_ms: 0.0 },
      { id: "waitForReturn", kind: "UserTask", name: "返却確認", candidate_role: "library.counter", form_ref: "library.fulfill@1", default_flow: "", timer_duration_ms: 0.0 },
      { id: "mergeFulfill", kind: "ExclusiveGateway", name: "確保合流", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "lendBook", kind: "UserTask", name: "窓口貸出", candidate_role: "library.counter", form_ref: "library.checkout@1", default_flow: "", timer_duration_ms: 0.0 },
      { id: "endCompleted", kind: "EndEvent", name: "貸出完了", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "f_start_accept", source: "start", target: "acceptReservation", condition_expr: "", is_default: false },
      { id: "f_accept_overdue", source: "acceptReservation", target: "overdueGateway", condition_expr: "", is_default: false },
      { id: "f_overdue_yes", source: "overdueGateway", target: "endRejected", condition_expr: "=hasOverdue = true", is_default: false },
      { id: "f_overdue_no", source: "overdueGateway", target: "stockGateway", condition_expr: "=hasOverdue = false", is_default: false },
      { id: "f_stock_local", source: "stockGateway", target: "pickFromShelf", condition_expr: "=stock = \"local\"", is_default: false },
      { id: "f_stock_remote", source: "stockGateway", target: "transferFromBranch", condition_expr: "=stock = \"remote\"", is_default: false },
      { id: "f_stock_onloan", source: "stockGateway", target: "waitForReturn", condition_expr: "=stock = \"onLoan\"", is_default: false },
      { id: "f_local_merge", source: "pickFromShelf", target: "mergeFulfill", condition_expr: "", is_default: false },
      { id: "f_remote_merge", source: "transferFromBranch", target: "mergeFulfill", condition_expr: "", is_default: false },
      { id: "f_onloan_merge", source: "waitForReturn", target: "mergeFulfill", condition_expr: "", is_default: false },
      { id: "f_merge_lend", source: "mergeFulfill", target: "lendBook", condition_expr: "", is_default: false },
      { id: "f_lend_end", source: "lendBook", target: "endCompleted", condition_expr: "", is_default: false },
    ],
  }
}

///|
test "parse_iso_duration_ms accepts positive integer seconds, minutes, hours" {
  inspect(parse_iso_duration_ms("PT10S"), content="Some(10000)")
  inspect(parse_iso_duration_ms("PT5M"), content="Some(300000)")
  inspect(parse_iso_duration_ms("PT2H"), content="Some(7200000)")
  inspect(parse_iso_duration_ms("PT0S"), content="None")
  inspect(parse_iso_duration_ms("P1D"), content="None")
}

///|
test "library return flow starts, rejects wrong role, and completes" {
  let ir = library_return_ir()
  inspect(validate_process_ir(ir).length(), content="0")
  let p1 = plan_start_instance(ir, "ret-1", "def-v1", "cmd-1", "counter-01", [], 1000.0)
  inspect(p1.ok, content="true")
  inspect(p1.snapshot.status, content="waiting")
  inspect(p1.snapshot.work_items.length(), content="1")
  let act_id = p1.snapshot.work_items[0].activation_id
  let bad_role = plan_complete_work_item(
    ir, p1.snapshot, 1, act_id, "cmd-2", "patron-01", "patron", [], 2000.0,
  )
  inspect(bad_role.ok, content="false")
  inspect(bad_role.error_code, content="role-mismatch")
  let p2 = plan_complete_work_item(
    ir, p1.snapshot, 1, act_id, "cmd-3", "counter-01", "library.counter", [], 2000.0,
  )
  inspect(p2.ok, content="true")
  inspect(p2.snapshot.status, content="completed")
  inspect(p2.snapshot.tokens.length(), content="0")
}

///|
test "library batch reservation supports rework, stale activation rejection, parallel join, PT10S timer, notify, and checkout" {
  let ir = library_batch_reservation_ir()
  inspect(validate_process_ir(ir).length(), content="0")
  let s0 = plan_start_instance(ir, "lib-case-1", "def-v1", "c0", "patron-01", [], 1000.0)
  inspect(s0.ok, content="true")
  let submit1 = s0.snapshot.work_items[0].activation_id
  let s1 = plan_complete_work_item(
    ir, s0.snapshot, 1, submit1, "c1", "patron-01", "patron", [], 2000.0,
  )
  inspect(s1.ok, content="true")
  let review1 = s1.snapshot.work_items[1].activation_id
  let revise_conds : Array[ConditionResult] = [
    { flow_id: "f_revise", ok: true, matched: true, error: "" },
    { flow_id: "f_accept", ok: true, matched: false, error: "" },
  ]
  let s2 = plan_complete_work_item(
    ir, s1.snapshot, 2, review1, "c2", "counter-01", "library.counter", revise_conds, 3000.0,
  )
  inspect(s2.ok, content="true")
  let stale = plan_complete_work_item(
    ir, s2.snapshot, 3, submit1, "c-stale", "patron-01", "patron", [], 3500.0,
  )
  inspect(stale.ok, content="false")
  inspect(stale.error_code, content="stale-activation")
  let submit2 = s2.snapshot.work_items[2].activation_id
  let s3 = plan_complete_work_item(
    ir, s2.snapshot, 3, submit2, "c3", "patron-01", "patron", [], 4000.0,
  )
  inspect(s3.ok, content="true")
  let review2 = s3.snapshot.work_items[3].activation_id
  let accept_conds : Array[ConditionResult] = [
    { flow_id: "f_revise", ok: true, matched: false, error: "" },
    { flow_id: "f_accept", ok: true, matched: true, error: "" },
  ]
  let s4 = plan_complete_work_item(
    ir, s3.snapshot, 4, review2, "c4", "counter-01", "library.counter", accept_conds, 5000.0,
  )
  inspect(s4.ok, content="true")
  inspect(s4.snapshot.tokens.length(), content="2")
  let item_upper = s4.snapshot.work_items[4].activation_id
  let item_lower = s4.snapshot.work_items[5].activation_id
  let s5 = plan_complete_work_item(
    ir, s4.snapshot, 5, item_upper, "c5", "upper-01", "library.upper", [], 6000.0,
  )
  inspect(s5.ok, content="true")
  inspect(s5.snapshot.timers.length(), content="0")
  let s6 = plan_complete_work_item(
    ir, s5.snapshot, 6, item_lower, "c6", "lower-01", "library.lower", [], 7000.0,
  )
  inspect(s6.ok, content="true")
  inspect(s6.snapshot.timers.length(), content="1")
  let tmr = s6.snapshot.timers[0]
  inspect(tmr.due_at_ms, content="17000")
  let early = plan_fire_timer(ir, s6.snapshot, 7, tmr.timer_id, "c7-early", [], 16999.0)
  inspect(early.ok, content="false")
  inspect(early.error_code, content="timer-not-due")
  let s7 = plan_fire_timer(ir, s6.snapshot, 7, tmr.timer_id, "c7", [], 17000.0)
  inspect(s7.ok, content="true")
  inspect(s7.snapshot.status, content="waiting")
  let notify_act = s7.snapshot.work_items[6].activation_id
  inspect(s7.snapshot.work_items[6].node_id, content="notifyReady")
  let s8 = plan_complete_work_item(
    ir, s7.snapshot, 8, notify_act, "c8", "counter-01", "library.counter", [], 18000.0,
  )
  inspect(s8.ok, content="true")
  let checkout_act = s8.snapshot.work_items[7].activation_id
  inspect(s8.snapshot.work_items[7].node_id, content="checkoutBooks")
  let done = plan_complete_work_item(
    ir, s8.snapshot, 9, checkout_act, "c9", "counter-01", "library.counter", [], 19000.0,
  )
  inspect(done.ok, content="true")
  inspect(done.snapshot.status, content="completed")
}

///|
test "library reservation does not require unreachable downstream XOR inputs when overdue is true" {
  let ir = library_reservation_ir()
  inspect(validate_process_ir(ir).length(), content="0")
  let s0 = plan_start_instance(ir, "res-overdue", "def-v1", "c0", "counter-01", [], 1000.0)
  inspect(s0.ok, content="true")
  let act1 = s0.snapshot.work_items[0].activation_id
  // Downstream stock conditions report undefined/error, but overdueGateway routes to endRejected
  let conds : Array[ConditionResult] = [
    { flow_id: "f_overdue_yes", ok: true, matched: true, error: "" },
    { flow_id: "f_overdue_no", ok: true, matched: false, error: "" },
    { flow_id: "f_stock_local", ok: false, matched: false, error: "Undefined variable stock" },
    { flow_id: "f_stock_remote", ok: false, matched: false, error: "Undefined variable stock" },
    { flow_id: "f_stock_onloan", ok: false, matched: false, error: "Undefined variable stock" },
  ]
  let s1 = plan_complete_work_item(
    ir, s0.snapshot, 1, act1, "c1", "counter-01", "library.counter", conds, 2000.0,
  )
  inspect(s1.ok, content="true")
  inspect(s1.snapshot.status, content="completed")
}

///|
test "xor ambiguity halts atomically without completing the work item" {
  let ir = library_batch_reservation_ir()
  let s0 = plan_start_instance(ir, "case-xor", "def-v1", "c0", "patron-01", [], 1000.0)
  let s1 = plan_complete_work_item(
    ir, s0.snapshot, 1, s0.snapshot.work_items[0].activation_id, "c1", "patron-01", "patron", [], 2000.0,
  )
  let both_true : Array[ConditionResult] = [
    { flow_id: "f_revise", ok: true, matched: true, error: "" },
    { flow_id: "f_accept", ok: true, matched: true, error: "" },
  ]
  let bad = plan_complete_work_item(
    ir, s1.snapshot, 2, s1.snapshot.work_items[1].activation_id, "c2", "counter-01", "library.counter", both_true, 3000.0,
  )
  inspect(bad.ok, content="false")
  inspect(bad.error_code, content="xor-ambiguous-branch")
  inspect(bad.snapshot.work_items[1].status, content="open")
}

///|
test "unsupported element is rejected with element_id, reason, and fix" {
  let ir : ProcessIr = {
    process_id: "library_unsupported_script",
    name: "未対応要素の例（ScriptTask拒否）",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "開始", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "autoCatalogScript", kind: "ScriptTask", name: "蔵書スクリプト自動実行", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "end", kind: "EndEvent", name: "終了", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "f1", source: "start", target: "autoCatalogScript", condition_expr: "", is_default: false },
      { id: "f2", source: "autoCatalogScript", target: "end", condition_expr: "", is_default: false },
    ],
  }
  let diags = validate_process_ir(ir)
  inspect(diags.length() > 0, content="true")
  inspect(diags[0].element_id, content="autoCatalogScript")
  inspect(diags[0].code, content="unsupported-element")
}

///|
test "receipt idempotency check delegates replay semantics to workflows.mbt" {
  inspect(check_receipt_status("", "", "h1"), content="new")
  inspect(check_receipt_status("completed", "h1", "h1"), content="replay")
  inspect(check_receipt_status("completed", "h1", "h2"), content="conflict")
}

///|
test "parallel gateway split isolates activation frames so concurrent tokens never cross-join" {
  let ir : ProcessIr = {
    process_id: "parallel_frame_isolation",
    name: "Parallel Frame Isolation",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "Start", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "split", kind: "ParallelGateway", name: "Split", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "task_a", kind: "UserTask", name: "A", candidate_role: "staff", form_ref: "form_a", default_flow: "", timer_duration_ms: 0.0 },
      { id: "task_b", kind: "UserTask", name: "B", candidate_role: "staff", form_ref: "form_b", default_flow: "", timer_duration_ms: 0.0 },
      { id: "join", kind: "ParallelGateway", name: "Join", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "end", kind: "EndEvent", name: "End", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "f0", source: "start", target: "split", condition_expr: "", is_default: false },
      { id: "f_a", source: "split", target: "task_a", condition_expr: "", is_default: false },
      { id: "f_b", source: "split", target: "task_b", condition_expr: "", is_default: false },
      { id: "f_ja", source: "task_a", target: "join", condition_expr: "", is_default: false },
      { id: "f_jb", source: "task_b", target: "join", condition_expr: "", is_default: false },
      { id: "f_end", source: "join", target: "end", condition_expr: "", is_default: false },
    ],
  }
  let s0 = plan_start_instance(ir, "case-frame", "def-v1", "c0", "staff", [], 1000.0)
  inspect(s0.ok, content="true")
  inspect(s0.snapshot.tokens.length(), content="2")
  let frame1 = s0.snapshot.tokens[0].frame
  let frame2 = s0.snapshot.tokens[1].frame
  inspect(frame1 == frame2, content="true")
  inspect(frame1 > 0, content="true")

  let cross_snap : InstanceSnapshot = {
    ..s0.snapshot,
    work_items: [],
    tokens: [
      { serial: 10, node_id: "join", arrived_by: "f_ja", frame: 101 },
      { serial: 11, node_id: "join", arrived_by: "f_jb", frame: 202 },
    ],
    next_serial: 12,
  }
  let (after_cross, cross_trs) = advance_marking(ir, cross_snap, [], 2000.0)
  inspect(cross_trs.length(), content="0")
  inspect(after_cross.tokens.length(), content="2")

  let matched_snap : InstanceSnapshot = {
    ..after_cross,
    tokens: [
      { serial: 10, node_id: "join", arrived_by: "f_ja", frame: 101 },
      { serial: 11, node_id: "join", arrived_by: "f_jb", frame: 202 },
      { serial: 12, node_id: "join", arrived_by: "f_jb", frame: 101 },
    ],
    next_serial: 13,
  }
  let (after_match, match_trs) = advance_marking(ir, matched_snap, [], 3000.0)
  inspect(match_trs.length() > 0, content="true")
  inspect(after_match.tokens.length(), content="1")
  inspect(after_match.tokens[0].frame, content="202")
}

///|
test "durable planner delegates receipt, revision, timer, and recovery decisions to workflows.mbt" {
  inspect(check_receipt_status("", "", "hash-1"), content="new")
  inspect(check_receipt_status("completed", "hash-1", "hash-1"), content="replay")
  inspect(check_receipt_status("in-progress", "hash-1", "hash-1"), content="in-progress")
  inspect(check_receipt_status("completed", "hash-1", "hash-2"), content="conflict")

  let ir = library_return_ir()
  let s0 = plan_start_instance(ir, "rev-case", "def-v1", "c0", "counter-01", [], 1000.0)
  let act = s0.snapshot.work_items[0].activation_id
  let bad_neg = plan_claim_work_item(s0.snapshot, -1, act, "c-neg", "counter-01", "library.counter", 1100.0)
  inspect(bad_neg.ok, content="false")
  inspect(bad_neg.error_code, content="revision-conflict")
  let bad_stale = plan_claim_work_item(s0.snapshot, 99, act, "c-stale", "counter-01", "library.counter", 1100.0)
  inspect(bad_stale.ok, content="false")
  inspect(bad_stale.error_code, content="revision-conflict")

  inspect(decide_instance_recovery(s0.snapshot, 1000.0), content="resume")
  let completed_snap : InstanceSnapshot = { ..s0.snapshot, status: "completed", work_items: [], timers: [] }
  inspect(decide_instance_recovery(completed_snap, 1000.0), content="skip")
  let waiting_timer_snap : InstanceSnapshot = {
    ..s0.snapshot,
    status: "waiting",
    work_items: [],
    timers: [{ timer_id: "t1", instance_id: "rev-case", activation_id: "act-t1", node_id: "holdShelf", step_key: "timer:holdShelf:1", generation: 1, due_at_ms: 5000.0, status: "pending" }],
  }
  inspect(decide_instance_recovery(waiting_timer_snap, 4999.0), content="wait")
  inspect(decide_instance_recovery(waiting_timer_snap, 5000.0), content="resume")
}

///|
fn nested_parallel_ir() -> ProcessIr {
  {
    process_id: "nested_parallel",
    name: "Nested Parallel",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "Start", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "outer_fork", kind: "ParallelGateway", name: "Outer Fork", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "task_a", kind: "UserTask", name: "A", candidate_role: "staff", form_ref: "form_a", default_flow: "", timer_duration_ms: 0.0 },
      { id: "inner_fork", kind: "ParallelGateway", name: "Inner Fork", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "task_b", kind: "UserTask", name: "B", candidate_role: "staff", form_ref: "form_b", default_flow: "", timer_duration_ms: 0.0 },
      { id: "task_c", kind: "UserTask", name: "C", candidate_role: "staff", form_ref: "form_c", default_flow: "", timer_duration_ms: 0.0 },
      { id: "inner_join", kind: "ParallelGateway", name: "Inner Join", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "outer_join", kind: "ParallelGateway", name: "Outer Join", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "end", kind: "EndEvent", name: "End", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "f0", source: "start", target: "outer_fork", condition_expr: "", is_default: false },
      { id: "f_oa", source: "outer_fork", target: "task_a", condition_expr: "", is_default: false },
      { id: "f_oi", source: "outer_fork", target: "inner_fork", condition_expr: "", is_default: false },
      { id: "f_ib", source: "inner_fork", target: "task_b", condition_expr: "", is_default: false },
      { id: "f_ic", source: "inner_fork", target: "task_c", condition_expr: "", is_default: false },
      { id: "f_bi", source: "task_b", target: "inner_join", condition_expr: "", is_default: false },
      { id: "f_ci", source: "task_c", target: "inner_join", condition_expr: "", is_default: false },
      { id: "f_ao", source: "task_a", target: "outer_join", condition_expr: "", is_default: false },
      { id: "f_io", source: "inner_join", target: "outer_join", condition_expr: "", is_default: false },
      { id: "f_end", source: "outer_join", target: "end", condition_expr: "", is_default: false },
    ],
  }
}

///|
fn find_open_activation(snap : InstanceSnapshot, node_id : String) -> String {
  for w in snap.work_items {
    if w.node_id == node_id && w.status == "open" {
      return w.activation_id
    }
  }
  ""
}

///|
test "nested parallel AND-join completes across all 6 completion orders of (A, B, C)" {
  let ir = nested_parallel_ir()
  inspect(validate_process_ir(ir).length(), content="0")
  let orders : Array[Array[String]] = [
    ["task_a", "task_b", "task_c"],
    ["task_a", "task_c", "task_b"],
    ["task_b", "task_a", "task_c"],
    ["task_b", "task_c", "task_a"],
    ["task_c", "task_a", "task_b"],
    ["task_c", "task_b", "task_a"],
  ]
  for i = 0; i < orders.length(); i = i + 1 {
    let order = orders[i]
    let inst_id = "nested-order-" + i.to_string()
    let s0 = plan_start_instance(ir, inst_id, "def-v1", "c0", "staff", [], 1000.0)
    inspect(s0.ok, content="true")
    let mut cur = s0.snapshot
    let mut rev : Int32 = 1
    for step = 0; step < order.length(); step = step + 1 {
      let node_id = order[step]
      let act = find_open_activation(cur, node_id)
      inspect(act != "", content="true")
      let p = plan_complete_work_item(
        ir,
        cur,
        rev,
        act,
        "c-" + step.to_string(),
        "staff",
        "staff",
        [],
        2000.0 + step.to_double() * 100.0,
      )
      inspect(p.ok, content="true")
      cur = p.snapshot
      rev = p.next_revision
    }
    inspect(cur.status, content="completed")
    inspect(cur.tokens.length(), content="0")
  }
}
