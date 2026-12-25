///|
/// Durable commit planner bridging bpms.mbt with f4ah6o/workflows.
/// Enforces optimistic concurrency (revision fencing), idempotency receipts,
/// stale activation rejection, role checks, and deadline preemption.

///|
pub fn check_receipt_status(
  existing_state : String,
  existing_hash : String,
  incoming_hash : String,
) -> String {
  let effective_existing = if existing_state == "" { "" } else { existing_hash }
  let decision = @wf.check_receipt(effective_existing, incoming_hash)
  if decision == "accept" {
    "new"
  } else if decision == "conflict" {
    "conflict"
  } else if @wf.should_replay_output(existing_state) {
    "replay"
  } else {
    "in-progress"
  }
}

///|
fn timer_decision(
  timer : TimerRecord,
  observed_time_ms : Double,
) -> String {
  let wf_status = if timer.status == "pending" { "waiting" } else { timer.status }
  @wf.decide_timer(observed_time_ms, timer.due_at_ms, wf_status)
}

///|
pub fn find_due_timers(
  snap : InstanceSnapshot,
  observed_time_ms : Double,
) -> Array[TimerRecord] {
  let due : Array[TimerRecord] = []
  for timer in snap.timers {
    if timer_decision(timer, observed_time_ms) == "fire" {
      due.push(timer)
    }
  }
  due
}

///|
pub fn decide_instance_recovery(
  snap : InstanceSnapshot,
  observed_time_ms : Double,
) -> String {
  let wf_status = if snap.status == "waiting" { "waiting" } else { snap.status }
  let has_due_timer = !find_due_timers(snap, observed_time_ms).is_empty()
  let has_open_work = has_any_open_work_item(snap.work_items)
  @wf.decide_recovery(wf_status, has_due_timer, has_open_work)
}

///|
fn reject_plan(
  snap : InstanceSnapshot,
  expected_revision : Int32,
  code : String,
  message : String,
) -> CommitPlan {
  {
    ok: false,
    error_code: code,
    error_message: message,
    replayed: false,
    expected_revision,
    next_revision: snap.revision,
    snapshot: snap,
    journal_entry: None,
    transitions: [],
  }
}

///|
pub fn plan_start_instance(
  ir : ProcessIr,
  instance_id : String,
  definition_version_id : String,
  command_id : String,
  actor : String,
  conditions : Array[ConditionResult],
  observed_time_ms : Double,
) -> CommitPlan {
  let issues = validate_process_ir(ir)
  let base = empty_snapshot(
    instance_id,
    definition_version_id,
    ir.process_id,
    observed_time_ms,
  )
  if !issues.is_empty() {
    return reject_plan(
      base,
      0,
      "invalid-definition",
      issues[0].reason,
    )
  }
  let mut start_id = ""
  for node in ir.nodes {
    if node.kind == "StartEvent" {
      start_id = node.id
      break
    }
  }
  let seeded : InstanceSnapshot = {
    ..base,
    status: "running",
    next_serial: 2,
    tokens: [
      { serial: 1, node_id: start_id, arrived_by: "", frame: 0, frame_stack: [] },
    ],
  }
  let start_transition : TransitionRecord = {
    token_serial: 1,
    from_node: "",
    to_node: start_id,
    via_flow: "",
    action: "start",
  }
  let (advanced, auto_transitions) = advance_marking(
    ir,
    seeded,
    conditions,
    observed_time_ms,
  )
  let all_transitions : Array[TransitionRecord] = [start_transition]
  for tr in auto_transitions {
    all_transitions.push(tr)
  }
  let final_snap : InstanceSnapshot = { ..advanced, revision: 1 }
  let entry : JournalEntry = {
    instance_id,
    revision: 1,
    command_id,
    command_kind: "start-instance",
    actor,
    observed_time_ms,
    transitions: all_transitions,
    summary: "Started instance " + instance_id + " (" + ir.process_id + ")",
  }
  {
    ok: true,
    error_code: "",
    error_message: "",
    replayed: false,
    expected_revision: 0,
    next_revision: 1,
    snapshot: final_snap,
    journal_entry: Some(entry),
    transitions: all_transitions,
  }
}

///|
pub fn plan_claim_work_item(
  snap : InstanceSnapshot,
  expected_revision : Int32,
  activation_id : String,
  command_id : String,
  actor : String,
  actor_role : String,
  observed_time_ms : Double,
) -> CommitPlan {
  if !@wf.can_execute_instance(snap.status) {
    return reject_plan(
      snap,
      expected_revision,
      "instance-not-active",
      "Instance status '" + snap.status + "' cannot be mutated",
    )
  }
  if expected_revision < 0 || !@wf.check_revision(expected_revision, snap.revision) {
    return reject_plan(
      snap,
      expected_revision,
      "revision-conflict",
      "Expected revision " +
        expected_revision.to_string() +
        ", actual " +
        snap.revision.to_string(),
    )
  }
  let next_items : Array[WorkItem] = []
  let mut found = false
  let mut forbidden = false
  for item in snap.work_items {
    if item.activation_id == activation_id {
      if item.status != "open" {
        return reject_plan(
          snap,
          expected_revision,
          "stale-activation",
          "Work item " + activation_id + " is already " + item.status,
        )
      }
      if actor_role != item.candidate_role && actor_role != "admin" {
        forbidden = true
        next_items.push(item)
      } else {
        found = true
        next_items.push({ ..item, assignee: actor })
      }
    } else {
      next_items.push(item)
    }
  }
  if forbidden {
    return reject_plan(
      snap,
      expected_revision,
      "role-mismatch",
      "Active role '" + actor_role + "' cannot claim this work item",
    )
  }
  if !found {
    return reject_plan(
      snap,
      expected_revision,
      "unknown-activation",
      "Work item not found: " + activation_id,
    )
  }
  let next_rev = snap.revision + 1
  let next_snap : InstanceSnapshot = {
    ..snap,
    revision: next_rev,
    work_items: next_items,
    updated_at_ms: observed_time_ms,
  }
  let entry : JournalEntry = {
    instance_id: snap.instance_id,
    revision: next_rev,
    command_id,
    command_kind: "claim-work-item",
    actor,
    observed_time_ms,
    transitions: [],
    summary: "Claimed " + activation_id + " by " + actor,
  }
  {
    ok: true,
    error_code: "",
    error_message: "",
    replayed: false,
    expected_revision,
    next_revision: next_rev,
    snapshot: next_snap,
    journal_entry: Some(entry),
    transitions: [],
  }
}

///|
pub fn plan_complete_work_item(
  ir : ProcessIr,
  snap : InstanceSnapshot,
  expected_revision : Int32,
  activation_id : String,
  command_id : String,
  actor : String,
  actor_role : String,
  conditions : Array[ConditionResult],
  observed_time_ms : Double,
) -> CommitPlan {
  if !@wf.can_execute_instance(snap.status) {
    return reject_plan(
      snap,
      expected_revision,
      "instance-not-active",
      "Instance status '" + snap.status + "' cannot accept task completion",
    )
  }
  if expected_revision < 0 || !@wf.check_revision(expected_revision, snap.revision) {
    return reject_plan(
      snap,
      expected_revision,
      "revision-conflict",
      "Expected revision " +
        expected_revision.to_string() +
        ", actual " +
        snap.revision.to_string(),
    )
  }
  let due = find_due_timers(snap, observed_time_ms)
  if !due.is_empty() {
    return reject_plan(
      snap,
      expected_revision,
      "deadline-preempted",
      "Timer " + due[0].timer_id + " is due and must be processed before task completion",
    )
  }
  let mut target_item : WorkItem? = None
  for item in snap.work_items {
    if item.activation_id == activation_id {
      target_item = Some(item)
      break
    }
  }
  guard target_item is Some(item) else {
    return reject_plan(
      snap,
      expected_revision,
      "unknown-activation",
      "Work item not found: " + activation_id,
    )
  }
  if item.status != "open" {
    return reject_plan(
      snap,
      expected_revision,
      "stale-activation",
      "Work item " + activation_id + " is no longer open (status=" + item.status + ")",
    )
  }
  if actor_role != item.candidate_role && actor_role != "admin" {
    return reject_plan(
      snap,
      expected_revision,
      "role-mismatch",
      "Role '" + actor_role + "' is not authorized for candidateRole '" + item.candidate_role + "'",
    )
  }
  let mut target_token : Token? = None
  for tok in snap.tokens {
    if tok.serial == item.generation && tok.node_id == item.node_id {
      target_token = Some(tok)
      break
    }
  }
  guard target_token is Some(tok) else {
    return reject_plan(
      snap,
      expected_revision,
      "stale-activation",
      "Token for " + activation_id + " is no longer active at " + item.node_id,
    )
  }
  let next_items : Array[WorkItem] = []
  for w in snap.work_items {
    if w.activation_id == activation_id {
      next_items.push({
        ..w,
        status: "completed",
        assignee: if w.assignee == "" { actor } else { w.assignee },
        completed_at_ms: observed_time_ms,
      })
    } else {
      next_items.push(w)
    }
  }
  let remaining_tokens = remove_tokens_by_serial(snap.tokens, [tok.serial])
  let out = outgoing_flows(ir, tok.node_id)
  let mut next_serial = snap.next_serial
  let initial_transitions : Array[TransitionRecord] = [
    {
      token_serial: tok.serial,
      from_node: tok.node_id,
      to_node: tok.node_id,
      via_flow: "",
      action: "complete-work-item",
    },
  ]
  let tok_lin = token_lineage(tok)
  let tok_frame = if tok_lin.is_empty() { 0 } else { tok_lin[tok_lin.length() - 1] }
  for flow in out {
    let new_tok : Token = {
      serial: next_serial,
      node_id: flow.target,
      arrived_by: flow.id,
      frame: tok_frame,
      frame_stack: tok_lin.copy(),
    }
    next_serial += 1
    remaining_tokens.push(new_tok)
    initial_transitions.push({
      token_serial: new_tok.serial,
      from_node: tok.node_id,
      to_node: flow.target,
      via_flow: flow.id,
      action: "flow",
    })
  }
  let pre_advance : InstanceSnapshot = {
    ..snap,
    status: "running",
    next_serial,
    tokens: remaining_tokens,
    work_items: next_items,
    updated_at_ms: observed_time_ms,
  }
  let (advanced, auto_transitions) = advance_marking(
    ir,
    pre_advance,
    conditions,
    observed_time_ms,
  )
  if advanced.status == "halted" {
    let msg = if advanced.diagnostics.is_empty() {
      "Automatic transition halted"
    } else {
      advanced.diagnostics[0].reason
    }
    let code = if advanced.diagnostics.is_empty() {
      "execution-halted"
    } else {
      advanced.diagnostics[0].code
    }
    return reject_plan(
      { ..snap, diagnostics: advanced.diagnostics },
      expected_revision,
      code,
      msg,
    )
  }
  for tr in auto_transitions {
    initial_transitions.push(tr)
  }
  let next_rev = snap.revision + 1
  let final_snap : InstanceSnapshot = { ..advanced, revision: next_rev }
  let entry : JournalEntry = {
    instance_id: snap.instance_id,
    revision: next_rev,
    command_id,
    command_kind: "complete-work-item",
    actor,
    observed_time_ms,
    transitions: initial_transitions,
    summary: "Completed " + item.node_name + " (" + activation_id + ")",
  }
  {
    ok: true,
    error_code: "",
    error_message: "",
    replayed: false,
    expected_revision,
    next_revision: next_rev,
    snapshot: final_snap,
    journal_entry: Some(entry),
    transitions: initial_transitions,
  }
}

///|
pub fn plan_fire_timer(
  ir : ProcessIr,
  snap : InstanceSnapshot,
  expected_revision : Int32,
  timer_id : String,
  command_id : String,
  conditions : Array[ConditionResult],
  observed_time_ms : Double,
) -> CommitPlan {
  if !@wf.can_execute_instance(snap.status) {
    return reject_plan(
      snap,
      expected_revision,
      "instance-not-active",
      "Instance status '" + snap.status + "' cannot fire timer",
    )
  }
  if expected_revision < 0 || !@wf.check_revision(expected_revision, snap.revision) {
    return reject_plan(
      snap,
      expected_revision,
      "revision-conflict",
      "Expected revision " +
        expected_revision.to_string() +
        ", actual " +
        snap.revision.to_string(),
    )
  }
  let mut target_timer : TimerRecord? = None
  for timer in snap.timers {
    if timer.timer_id == timer_id {
      target_timer = Some(timer)
      break
    }
  }
  guard target_timer is Some(timer) else {
    return reject_plan(
      snap,
      expected_revision,
      "unknown-timer",
      "Timer not found: " + timer_id,
    )
  }
  let decision = timer_decision(timer, observed_time_ms)
  if decision == "ignore" {
    return reject_plan(
      snap,
      expected_revision,
      "timer-already-fired",
      "Timer " + timer_id + " is already " + timer.status,
    )
  }
  if decision == "wait" {
    return reject_plan(
      snap,
      expected_revision,
      "timer-not-due",
      "Timer " + timer_id + " is not due yet",
    )
  }
  let mut target_token : Token? = None
  for tok in snap.tokens {
    if tok.serial == timer.generation && tok.node_id == timer.node_id {
      target_token = Some(tok)
      break
    }
  }
  guard target_token is Some(tok) else {
    return reject_plan(
      snap,
      expected_revision,
      "stale-timer",
      "Token for timer " + timer_id + " is no longer active",
    )
  }
  let next_timers : Array[TimerRecord] = []
  for t in snap.timers {
    if t.timer_id == timer_id {
      next_timers.push({ ..t, status: "fired" })
    } else {
      next_timers.push(t)
    }
  }
  let remaining_tokens = remove_tokens_by_serial(snap.tokens, [tok.serial])
  let out = outgoing_flows(ir, tok.node_id)
  let mut next_serial = snap.next_serial
  let initial_transitions : Array[TransitionRecord] = [
    {
      token_serial: tok.serial,
      from_node: tok.node_id,
      to_node: tok.node_id,
      via_flow: "",
      action: "fire-timer",
    },
  ]
  let tok_lin = token_lineage(tok)
  let tok_frame = if tok_lin.is_empty() { 0 } else { tok_lin[tok_lin.length() - 1] }
  for flow in out {
    let new_tok : Token = {
      serial: next_serial,
      node_id: flow.target,
      arrived_by: flow.id,
      frame: tok_frame,
      frame_stack: tok_lin.copy(),
    }
    next_serial += 1
    remaining_tokens.push(new_tok)
    initial_transitions.push({
      token_serial: new_tok.serial,
      from_node: tok.node_id,
      to_node: flow.target,
      via_flow: flow.id,
      action: "flow",
    })
  }
  let pre_advance : InstanceSnapshot = {
    ..snap,
    status: "running",
    next_serial,
    tokens: remaining_tokens,
    timers: next_timers,
    updated_at_ms: observed_time_ms,
  }
  let (advanced, auto_transitions) = advance_marking(
    ir,
    pre_advance,
    conditions,
    observed_time_ms,
  )
  if advanced.status == "halted" {
    let msg = if advanced.diagnostics.is_empty() {
      "Automatic transition halted after timer"
    } else {
      advanced.diagnostics[0].reason
    }
    return reject_plan(
      { ..snap, diagnostics: advanced.diagnostics },
      expected_revision,
      "execution-halted",
      msg,
    )
  }
  for tr in auto_transitions {
    initial_transitions.push(tr)
  }
  let next_rev = snap.revision + 1
  let final_snap : InstanceSnapshot = { ..advanced, revision: next_rev }
  let entry : JournalEntry = {
    instance_id: snap.instance_id,
    revision: next_rev,
    command_id,
    command_kind: "fire-timer",
    actor: "system:timer",
    observed_time_ms,
    transitions: initial_transitions,
    summary: "Fired timer " + timer_id + " (" + timer.step_key + ")",
  }
  {
    ok: true,
    error_code: "",
    error_message: "",
    replayed: false,
    expected_revision,
    next_revision: next_rev,
    snapshot: final_snap,
    journal_entry: Some(entry),
    transitions: initial_transitions,
  }
}
