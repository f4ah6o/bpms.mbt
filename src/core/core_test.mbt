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
      { serial: 10, node_id: "join", arrived_by: "f_ja", frame: 101, frame_stack: [101] },
      { serial: 11, node_id: "join", arrived_by: "f_jb", frame: 202, frame_stack: [202] },
    ],
    next_serial: 12,
  }
  let (after_cross, cross_trs) = advance_marking(ir, cross_snap, [], 2000.0)
  inspect(cross_trs.length(), content="0")
  inspect(after_cross.tokens.length(), content="2")

  let matched_snap : InstanceSnapshot = {
    ..after_cross,
    tokens: [
      { serial: 10, node_id: "join", arrived_by: "f_ja", frame: 101, frame_stack: [101] },
      { serial: 11, node_id: "join", arrived_by: "f_jb", frame: 202, frame_stack: [202] },
      { serial: 12, node_id: "join", arrived_by: "f_jb", frame: 101, frame_stack: [101] },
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
    let mut inner_join_fires : Int32 = 0
    let mut outer_join_fires : Int32 = 0
    let mut end_fires : Int32 = 0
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
      for tr in p.transitions {
        if tr.action == "parallel-join" && tr.from_node == "inner_join" {
          inner_join_fires += 1
        }
        if tr.action == "parallel-join" && tr.from_node == "outer_join" {
          outer_join_fires += 1
        }
        if tr.action == "end" {
          end_fires += 1
        }
      }
      // Double completion of same activation must be rejected
      let dup = plan_complete_work_item(
        ir,
        p.snapshot,
        p.next_revision,
        act,
        "c-dup-" + step.to_string(),
        "staff",
        "staff",
        [],
        2050.0 + step.to_double() * 100.0,
      )
      inspect(dup.ok, content="false")
      if step < order.length() - 1 {
        inspect(dup.error_code, content="stale-activation")
      } else {
        inspect(dup.error_code, content="instance-not-active")
      }
      cur = p.snapshot
      rev = p.next_revision
    }
    inspect(inner_join_fires, content="1")
    inspect(outer_join_fires, content="1")
    inspect(end_fires, content="1")
    inspect(cur.status, content="completed")
    inspect(cur.tokens.length(), content="0")
  }
}

///|
test "3-level nested parallel, sibling nests, loop re-entry, and timer-in-branch preserve frame_stack lineage" {
  // 1. 3-level nesting: outer -> (A, mid -> (B, deep -> (C, D) -> j_deep) -> j_mid) -> j_outer -> End
  let ir3 : ProcessIr = {
    process_id: "nested_3level",
    name: "3-Level Nested Parallel",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "S", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "f1", kind: "ParallelGateway", name: "F1", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "tA", kind: "UserTask", name: "A", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "f2", kind: "ParallelGateway", name: "F2", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "tB", kind: "UserTask", name: "B", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "f3", kind: "ParallelGateway", name: "F3", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "tC", kind: "UserTask", name: "C", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "tD", kind: "UserTask", name: "D", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "j3", kind: "ParallelGateway", name: "J3", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "j2", kind: "ParallelGateway", name: "J2", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "j1", kind: "ParallelGateway", name: "J1", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "end", kind: "EndEvent", name: "E", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "e0", source: "start", target: "f1", condition_expr: "", is_default: false },
      { id: "e1a", source: "f1", target: "tA", condition_expr: "", is_default: false },
      { id: "e1f2", source: "f1", target: "f2", condition_expr: "", is_default: false },
      { id: "e2b", source: "f2", target: "tB", condition_expr: "", is_default: false },
      { id: "e2f3", source: "f2", target: "f3", condition_expr: "", is_default: false },
      { id: "e3c", source: "f3", target: "tC", condition_expr: "", is_default: false },
      { id: "e3d", source: "f3", target: "tD", condition_expr: "", is_default: false },
      { id: "ecj3", source: "tC", target: "j3", condition_expr: "", is_default: false },
      { id: "edj3", source: "tD", target: "j3", condition_expr: "", is_default: false },
      { id: "ebj2", source: "tB", target: "j2", condition_expr: "", is_default: false },
      { id: "ej3j2", source: "j3", target: "j2", condition_expr: "", is_default: false },
      { id: "eaj1", source: "tA", target: "j1", condition_expr: "", is_default: false },
      { id: "ej2j1", source: "j2", target: "j1", condition_expr: "", is_default: false },
      { id: "ej1e", source: "j1", target: "end", condition_expr: "", is_default: false },
    ],
  }
  inspect(validate_process_ir(ir3).length(), content="0")
  let p0 = plan_start_instance(ir3, "nest3", "def-v1", "c0", "staff", [], 1000.0)
  inspect(p0.ok, content="true")
  let mut s = p0.snapshot
  for node_id in ["tD", "tA", "tC", "tB"] {
    let act = find_open_activation(s, node_id)
    let p = plan_complete_work_item(ir3, s, s.revision, act, "c-" + node_id, "staff", "staff", [], 2000.0)
    inspect(p.ok, content="true")
    s = p.snapshot
  }
  inspect(s.status, content="completed")
  inspect(s.tokens.length(), content="0")

  // 2. Sibling nests with timer in branch + loop re-entry via XOR
  let ir_sib : ProcessIr = {
    process_id: "sibling_nest_loop",
    name: "Sibling Nests + Timer + Loop",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "S", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "merge_loop", kind: "ExclusiveGateway", name: "LoopMerge", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "f_out", kind: "ParallelGateway", name: "FOut", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "f_in1", kind: "ParallelGateway", name: "FIn1", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "f_in2", kind: "ParallelGateway", name: "FIn2", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "t1a", kind: "UserTask", name: "1A", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "tm1b", kind: "IntermediateCatchEvent", name: "1B_Timer", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 5000.0 },
      { id: "t2a", kind: "UserTask", name: "2A", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "t2b", kind: "UserTask", name: "2B", candidate_role: "staff", form_ref: "f", default_flow: "", timer_duration_ms: 0.0 },
      { id: "j_in1", kind: "ParallelGateway", name: "JIn1", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "j_in2", kind: "ParallelGateway", name: "JIn2", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "j_out", kind: "ParallelGateway", name: "JOut", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "xor_done", kind: "ExclusiveGateway", name: "Retry?", candidate_role: "", form_ref: "", default_flow: "f_finish", timer_duration_ms: 0.0 },
      { id: "end", kind: "EndEvent", name: "E", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "fs", source: "start", target: "merge_loop", condition_expr: "", is_default: false },
      { id: "fm", source: "merge_loop", target: "f_out", condition_expr: "", is_default: false },
      { id: "fo1", source: "f_out", target: "f_in1", condition_expr: "", is_default: false },
      { id: "fo2", source: "f_out", target: "f_in2", condition_expr: "", is_default: false },
      { id: "fi1a", source: "f_in1", target: "t1a", condition_expr: "", is_default: false },
      { id: "fi1b", source: "f_in1", target: "tm1b", condition_expr: "", is_default: false },
      { id: "fi2a", source: "f_in2", target: "t2a", condition_expr: "", is_default: false },
      { id: "fi2b", source: "f_in2", target: "t2b", condition_expr: "", is_default: false },
      { id: "fj1a", source: "t1a", target: "j_in1", condition_expr: "", is_default: false },
      { id: "fj1b", source: "tm1b", target: "j_in1", condition_expr: "", is_default: false },
      { id: "fj2a", source: "t2a", target: "j_in2", condition_expr: "", is_default: false },
      { id: "fj2b", source: "t2b", target: "j_in2", condition_expr: "", is_default: false },
      { id: "fjo1", source: "j_in1", target: "j_out", condition_expr: "", is_default: false },
      { id: "fjo2", source: "j_in2", target: "j_out", condition_expr: "", is_default: false },
      { id: "fjx", source: "j_out", target: "xor_done", condition_expr: "", is_default: false },
      { id: "f_retry", source: "xor_done", target: "merge_loop", condition_expr: "=retry = true", is_default: false },
      { id: "f_finish", source: "xor_done", target: "end", condition_expr: "", is_default: true },
    ],
  }
  inspect(validate_process_ir(ir_sib).length(), content="0")
  let ps0 = plan_start_instance(ir_sib, "sib-1", "def-v1", "c0", "staff", [], 1000.0)
  inspect(ps0.ok, content="true")
  let mut cur = ps0.snapshot
  // Pass 1: retry = true -> loops back into f_out with fresh fork generation IDs
  let retry_conds : Array[ConditionResult] = [{ flow_id: "f_retry", ok: true, matched: true, error: "" }]
  let p1 = plan_complete_work_item(ir_sib, cur, cur.revision, find_open_activation(cur, "t2b"), "c1", "staff", "staff", retry_conds, 2000.0)
  inspect(p1.ok, content="true")
  cur = p1.snapshot
  let p2 = plan_complete_work_item(ir_sib, cur, cur.revision, find_open_activation(cur, "t1a"), "c2", "staff", "staff", retry_conds, 3000.0)
  inspect(p2.ok, content="true")
  cur = p2.snapshot
  let p3 = plan_complete_work_item(ir_sib, cur, cur.revision, find_open_activation(cur, "t2a"), "c3", "staff", "staff", retry_conds, 4000.0)
  inspect(p3.ok, content="true")
  cur = p3.snapshot
  let tmr1 = cur.timers[0].timer_id
  let p4 = plan_fire_timer(ir_sib, cur, cur.revision, tmr1, "c4", retry_conds, 6000.0)
  inspect(p4.ok, content="true")
  cur = p4.snapshot
  inspect(cur.status, content="waiting")
  // Pass 2: retry = false -> finishes cleanly with 0 orphan tokens
  let done_conds : Array[ConditionResult] = [{ flow_id: "f_retry", ok: true, matched: false, error: "" }]
  let tmr2 = cur.timers[1].timer_id
  let q1 = plan_fire_timer(ir_sib, cur, cur.revision, tmr2, "c5", done_conds, 11000.0)
  inspect(q1.ok, content="true")
  cur = q1.snapshot
  for nid in ["t1a", "t2a", "t2b"] {
    let q = plan_complete_work_item(ir_sib, cur, cur.revision, find_open_activation(cur, nid), "c2-" + nid, "staff", "staff", done_conds, 12000.0)
    inspect(q.ok, content="true")
    cur = q.snapshot
  }
  inspect(cur.status, content="completed")
  inspect(cur.tokens.length(), content="0")
}

///|
test "legacy snapshots (frame=0, single-level frame without frame_stack) continue cleanly without fabricating missing parent" {
  let ir = library_batch_reservation_ir()
  // Legacy single-level parallel snapshot: frame=5, frame_stack=[]
  let legacy_single : InstanceSnapshot = {
    instance_id: "legacy-1",
    definition_version_id: "def-v1",
    process_id: "library_batch_reservation",
    revision: 5,
    status: "waiting",
    next_serial: 10,
    tokens: [
      { serial: 6, node_id: "joinVolumes", arrived_by: "f_upper_join", frame: 5, frame_stack: [] },
      { serial: 7, node_id: "joinVolumes", arrived_by: "f_lower_join", frame: 5, frame_stack: [] },
    ],
    work_items: [],
    timers: [],
    diagnostics: [],
    created_at_ms: 1000.0,
    updated_at_ms: 2000.0,
  }
  let (after_single, trs_single) = advance_marking(ir, legacy_single, [], 3000.0)
  inspect(trs_single.length() > 0, content="true")
  inspect(after_single.timers.length(), content="1")
  inspect(after_single.tokens.length(), content="1")
  inspect(after_single.tokens[0].frame, content="0")
  inspect(after_single.tokens[0].frame_stack.length(), content="0")

  // Legacy frame=0 snapshot (pre-frame era)
  let legacy_zero : InstanceSnapshot = {
    ..legacy_single,
    tokens: [
      { serial: 6, node_id: "joinVolumes", arrived_by: "f_upper_join", frame: 0, frame_stack: [] },
      { serial: 7, node_id: "joinVolumes", arrived_by: "f_lower_join", frame: 0, frame_stack: [] },
    ],
  }
  let (after_zero, _) = advance_marking(ir, legacy_zero, [], 3000.0)
  inspect(after_zero.timers.length(), content="1")

  // Unrecoverable legacy nested snapshot (parent lost before P1-A fix): must NOT fabricate parent frame
  let ir_nested = nested_parallel_ir()
  let unrecoverable : InstanceSnapshot = {
    instance_id: "legacy-lost-parent",
    definition_version_id: "def-v1",
    process_id: "nested_parallel",
    revision: 4,
    status: "running",
    next_serial: 10,
    tokens: [
      { serial: 6, node_id: "outer_join", arrived_by: "f_ao", frame: 2, frame_stack: [] },
      { serial: 9, node_id: "outer_join", arrived_by: "f_io", frame: 4, frame_stack: [] },
    ],
    work_items: [],
    timers: [],
    diagnostics: [],
    created_at_ms: 1000.0,
    updated_at_ms: 2000.0,
  }
  let (after_unrec, trs_unrec) = advance_marking(ir_nested, unrecoverable, [], 3000.0)
  inspect(trs_unrec.length(), content="0")
  inspect(after_unrec.status, content="halted")
  inspect(after_unrec.diagnostics[0].code, content="parallel-join-deadlock")
}

///|
test "unpaired parallel join reports clear validation diagnostic" {
  let bad_ir : ProcessIr = {
    process_id: "unpaired_join",
    name: "Unpaired Join",
    is_executable: true,
    nodes: [
      { id: "start", kind: "StartEvent", name: "S", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "join", kind: "ParallelGateway", name: "J", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
      { id: "end", kind: "EndEvent", name: "E", candidate_role: "", form_ref: "", default_flow: "", timer_duration_ms: 0.0 },
    ],
    flows: [
      { id: "f1", source: "start", target: "join", condition_expr: "", is_default: false },
      { id: "f2", source: "start", target: "join", condition_expr: "", is_default: false },
      { id: "f3", source: "join", target: "end", condition_expr: "", is_default: false },
    ],
  }
  let diags = validate_process_ir(bad_ir)
  inspect(diags.length() > 0, content="true")
  inspect(diags[0].code, content="unpaired-parallel-join")
}

///|
test "cross-backend deterministic trace produces identical snapshots across native, js, and wasm-gc" {
  // Deterministic execution trace verified identically on native, js, and wasm-gc targets
  let ir = nested_parallel_ir()
  let s0 = plan_start_instance(ir, "diff-nested-1", "def-v1", "c0", "staff", [], 1000.0)
  inspect(s0.ok, content="true")
  inspect(s0.snapshot.revision, content="1")
  inspect(s0.snapshot.tokens.length(), content="3")
  let mut cur = s0.snapshot
  let trace : Array[String] = []
  for node_id in ["task_c", "task_a", "task_b"] {
    let act = find_open_activation(cur, node_id)
    let p = plan_complete_work_item(
      ir,
      cur,
      cur.revision,
      act,
      "c-" + node_id,
      "staff",
      "staff",
      [],
      2000.0,
    )
    inspect(p.ok, content="true")
    let mut actions = ""
    for tr in p.transitions {
      actions = actions + tr.action + ":" + tr.from_node + "->" + tr.to_node + ";"
    }
    trace.push(node_id + "@r" + p.next_revision.to_string() + "=" + actions + "status:" + p.snapshot.status)
    cur = p.snapshot
  }
  inspect(cur.status, content="completed")
  inspect(cur.revision, content="4")
  inspect(cur.tokens.length(), content="0")
  inspect(
    trace.join("|"),
    content="task_c@r2=complete-work-item:task_c->task_c;flow:task_c->inner_join;status:waiting|task_a@r3=complete-work-item:task_a->task_a;flow:task_a->outer_join;status:waiting|task_b@r4=complete-work-item:task_b->task_b;flow:task_b->inner_join;parallel-join:inner_join->outer_join;parallel-join:outer_join->end;end:end->;status:completed",
  )
}
