///|
/// Core domain types for bpms.mbt.
/// Pure data structures shared between the deterministic execution engine,
/// the workflows.mbt commit planner, and the JS/browser bindings.

///|
#derive(Eq, ToJson)
pub(all) struct Diagnostic {
  element_id : String
  code : String
  reason : String
  fix : String
}

///|
#derive(Eq, ToJson)
pub(all) struct ProcessNode {
  id : String
  kind : String
  name : String
  candidate_role : String
  form_ref : String
  default_flow : String
  timer_duration_ms : Double
}

///|
#derive(Eq, ToJson)
pub(all) struct SequenceFlow {
  id : String
  source : String
  target : String
  condition_expr : String
  is_default : Bool
}

///|
#derive(Eq, ToJson)
pub(all) struct ProcessIr {
  process_id : String
  name : String
  is_executable : Bool
  nodes : Array[ProcessNode]
  flows : Array[SequenceFlow]
}

///|
#derive(Eq, ToJson)
pub(all) struct Token {
  serial : Int32
  node_id : String
  arrived_by : String
  frame : Int32
  frame_stack : Array[Int32]
}

///|
#derive(Eq, ToJson)
pub(all) struct WorkItem {
  activation_id : String
  instance_id : String
  node_id : String
  node_name : String
  candidate_role : String
  form_ref : String
  status : String
  assignee : String
  generation : Int32
  created_at_ms : Double
  completed_at_ms : Double
}

///|
#derive(Eq, ToJson)
pub(all) struct TimerRecord {
  timer_id : String
  step_key : String
  instance_id : String
  activation_id : String
  node_id : String
  generation : Int32
  due_at_ms : Double
  status : String
}

///|
#derive(Eq, ToJson)
pub(all) struct TransitionRecord {
  token_serial : Int32
  from_node : String
  to_node : String
  via_flow : String
  action : String
}

///|
#derive(Eq, ToJson)
pub(all) struct ConditionResult {
  flow_id : String
  ok : Bool
  matched : Bool
  error : String
}

///|
#derive(Eq, ToJson)
pub(all) struct InstanceSnapshot {
  instance_id : String
  definition_version_id : String
  process_id : String
  revision : Int32
  status : String
  next_serial : Int32
  tokens : Array[Token]
  work_items : Array[WorkItem]
  timers : Array[TimerRecord]
  diagnostics : Array[Diagnostic]
  created_at_ms : Double
  updated_at_ms : Double
}

///|
#derive(Eq, ToJson)
pub(all) struct JournalEntry {
  instance_id : String
  revision : Int32
  command_id : String
  command_kind : String
  actor : String
  observed_time_ms : Double
  transitions : Array[TransitionRecord]
  summary : String
}

///|
#derive(Eq, ToJson)
pub(all) struct CommitPlan {
  ok : Bool
  error_code : String
  error_message : String
  replayed : Bool
  expected_revision : Int32
  next_revision : Int32
  snapshot : InstanceSnapshot
  journal_entry : JournalEntry?
  transitions : Array[TransitionRecord]
}

///|
pub fn empty_snapshot(
  instance_id : String,
  definition_version_id : String,
  process_id : String,
  now_ms : Double,
) -> InstanceSnapshot {
  {
    instance_id,
    definition_version_id,
    process_id,
    revision: 0,
    status: "queued",
    next_serial: 1,
    tokens: [],
    work_items: [],
    timers: [],
    diagnostics: [],
    created_at_ms: now_ms,
    updated_at_ms: now_ms,
  }
}
