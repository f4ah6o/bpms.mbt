///|
/// JSON-RPC bridge exporting the MoonBit BPMS engine to JavaScript / Web Worker.

///|
fn json_str(obj : Map[String, Json], key : String) -> String {
  match obj.get(key) {
    Some(String(s)) => s
    _ => ""
  }
}

///|
fn json_bool(obj : Map[String, Json], key : String) -> Bool {
  match obj.get(key) {
    Some(True) => true
    _ => false
  }
}

///|
fn json_num(obj : Map[String, Json], key : String) -> Double {
  match obj.get(key) {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
}

///|
fn json_i32(obj : Map[String, Json], key : String) -> Int32 {
  json_num(obj, key).to_int()
}

///|
fn json_obj(j : Json) -> Map[String, Json] {
  match j {
    Object(m) => m
    _ => {}
  }
}

///|
fn json_arr(obj : Map[String, Json], key : String) -> Array[Json] {
  match obj.get(key) {
    Some(Array(a)) => a
    _ => []
  }
}

///|
fn decode_ir(j : Json) -> @bpms.ProcessIr {
  let o = json_obj(j)
  let nodes : Array[@bpms.ProcessNode] = []
  for item in json_arr(o, "nodes") {
    let n = json_obj(item)
    nodes.push({
      id: json_str(n, "id"),
      kind: json_str(n, "kind"),
      name: json_str(n, "name"),
      candidate_role: json_str(n, "candidate_role"),
      form_ref: json_str(n, "form_ref"),
      default_flow: json_str(n, "default_flow"),
      timer_duration_ms: json_num(n, "timer_duration_ms"),
    })
  }
  let flows : Array[@bpms.SequenceFlow] = []
  for item in json_arr(o, "flows") {
    let f = json_obj(item)
    flows.push({
      id: json_str(f, "id"),
      source: json_str(f, "source"),
      target: json_str(f, "target"),
      condition_expr: json_str(f, "condition_expr"),
      is_default: json_bool(f, "is_default"),
    })
  }
  {
    process_id: json_str(o, "process_id"),
    name: json_str(o, "name"),
    is_executable: json_bool(o, "is_executable"),
    nodes,
    flows,
  }
}

///|
fn decode_conditions(arr : Array[Json]) -> Array[@bpms.ConditionResult] {
  let out : Array[@bpms.ConditionResult] = []
  for item in arr {
    let c = json_obj(item)
    out.push({
      flow_id: json_str(c, "flow_id"),
      ok: json_bool(c, "ok"),
      matched: json_bool(c, "matched"),
      error: json_str(c, "error"),
    })
  }
  out
}

///|
fn decode_snapshot(j : Json) -> @bpms.InstanceSnapshot {
  let o = json_obj(j)
  let tokens : Array[@bpms.Token] = []
  for item in json_arr(o, "tokens") {
    let t = json_obj(item)
    let frame = json_i32(t, "frame")
    let raw_stack = json_arr(t, "frame_stack")
    let frame_stack : Array[Int32] = []
    for f in raw_stack {
      match f {
        Number(n, ..) => frame_stack.push(n.to_int())
        _ => ()
      }
    }
    tokens.push({
      serial: json_i32(t, "serial"),
      node_id: json_str(t, "node_id"),
      arrived_by: json_str(t, "arrived_by"),
      frame,
      frame_stack,
    })
  }
  let work_items : Array[@bpms.WorkItem] = []
  for item in json_arr(o, "work_items") {
    let w = json_obj(item)
    work_items.push({
      activation_id: json_str(w, "activation_id"),
      instance_id: json_str(w, "instance_id"),
      node_id: json_str(w, "node_id"),
      node_name: json_str(w, "node_name"),
      candidate_role: json_str(w, "candidate_role"),
      form_ref: json_str(w, "form_ref"),
      status: json_str(w, "status"),
      assignee: json_str(w, "assignee"),
      generation: json_i32(w, "generation"),
      created_at_ms: json_num(w, "created_at_ms"),
      completed_at_ms: json_num(w, "completed_at_ms"),
    })
  }
  let timers : Array[@bpms.TimerRecord] = []
  for item in json_arr(o, "timers") {
    let tm = json_obj(item)
    timers.push({
      timer_id: json_str(tm, "timer_id"),
      step_key: json_str(tm, "step_key"),
      instance_id: json_str(tm, "instance_id"),
      activation_id: json_str(tm, "activation_id"),
      node_id: json_str(tm, "node_id"),
      generation: json_i32(tm, "generation"),
      due_at_ms: json_num(tm, "due_at_ms"),
      status: json_str(tm, "status"),
    })
  }
  let diagnostics : Array[@bpms.Diagnostic] = []
  for item in json_arr(o, "diagnostics") {
    let d = json_obj(item)
    diagnostics.push({
      element_id: json_str(d, "element_id"),
      code: json_str(d, "code"),
      reason: json_str(d, "reason"),
      fix: json_str(d, "fix"),
    })
  }
  {
    instance_id: json_str(o, "instance_id"),
    definition_version_id: json_str(o, "definition_version_id"),
    process_id: json_str(o, "process_id"),
    revision: json_i32(o, "revision"),
    status: json_str(o, "status"),
    next_serial: json_i32(o, "next_serial"),
    tokens,
    work_items,
    timers,
    diagnostics,
    created_at_ms: json_num(o, "created_at_ms"),
    updated_at_ms: json_num(o, "updated_at_ms"),
  }
}

///|
#export_name("bpms_invoke")
pub fn bpms_invoke(request_json : String) -> String {
  let parsed = try {
    @json.parse(request_json)
  } catch {
    _ => return "{\"ok\":false,\"error_code\":\"invalid-json\",\"error_message\":\"Failed to parse request JSON\"}"
  }
  let req = json_obj(parsed)
  let op = json_str(req, "op")
  if op == "validate_definition" {
    let ir = decode_ir(req.get("ir").unwrap_or(Json::null()))
    let diags = @bpms.validate_process_ir(ir)
    let out : Map[String, Json] = Map([])
    out["ok"] = Json::boolean(diags.is_empty())
    out["diagnostics"] = ToJson::to_json(diags)
    return Json::object(out).stringify()
  }
  if op == "parse_duration" {
    let text = json_str(req, "text")
    let out : Map[String, Json] = Map([])
    match @bpms.parse_iso_duration_ms(text) {
      Some(ms) => {
        out["ok"] = Json::boolean(true)
        out["ms"] = Json::number(ms)
      }
      None => {
        out["ok"] = Json::boolean(false)
        out["ms"] = Json::number(0.0)
      }
    }
    return Json::object(out).stringify()
  }
  if op == "check_receipt" {
    let status = @bpms.check_receipt_status(
      json_str(req, "existing_state"),
      json_str(req, "existing_hash"),
      json_str(req, "incoming_hash"),
    )
    let out : Map[String, Json] = Map([])
    out["ok"] = Json::boolean(true)
    out["status"] = Json::string(status)
    return Json::object(out).stringify()
  }
  if op == "find_due_timers" {
    let snap = decode_snapshot(req.get("snapshot").unwrap_or(Json::null()))
    let due = @bpms.find_due_timers(snap, json_num(req, "observed_time_ms"))
    let out : Map[String, Json] = Map([])
    out["ok"] = Json::boolean(true)
    out["timers"] = ToJson::to_json(due)
    return Json::object(out).stringify()
  }
  if op == "start_instance" {
    let ir = decode_ir(req.get("ir").unwrap_or(Json::null()))
    let conds = decode_conditions(json_arr(req, "conditions"))
    let plan = @bpms.plan_start_instance(
      ir,
      json_str(req, "instance_id"),
      json_str(req, "definition_version_id"),
      json_str(req, "command_id"),
      json_str(req, "actor"),
      conds,
      json_num(req, "observed_time_ms"),
    )
    return ToJson::to_json(plan).stringify()
  }
  if op == "claim_work_item" {
    let snap = decode_snapshot(req.get("snapshot").unwrap_or(Json::null()))
    let plan = @bpms.plan_claim_work_item(
      snap,
      json_i32(req, "expected_revision"),
      json_str(req, "activation_id"),
      json_str(req, "command_id"),
      json_str(req, "actor"),
      json_str(req, "actor_role"),
      json_num(req, "observed_time_ms"),
    )
    return ToJson::to_json(plan).stringify()
  }
  if op == "complete_work_item" {
    let ir = decode_ir(req.get("ir").unwrap_or(Json::null()))
    let snap = decode_snapshot(req.get("snapshot").unwrap_or(Json::null()))
    let conds = decode_conditions(json_arr(req, "conditions"))
    let plan = @bpms.plan_complete_work_item(
      ir,
      snap,
      json_i32(req, "expected_revision"),
      json_str(req, "activation_id"),
      json_str(req, "command_id"),
      json_str(req, "actor"),
      json_str(req, "actor_role"),
      conds,
      json_num(req, "observed_time_ms"),
    )
    return ToJson::to_json(plan).stringify()
  }
  if op == "fire_timer" {
    let ir = decode_ir(req.get("ir").unwrap_or(Json::null()))
    let snap = decode_snapshot(req.get("snapshot").unwrap_or(Json::null()))
    let conds = decode_conditions(json_arr(req, "conditions"))
    let plan = @bpms.plan_fire_timer(
      ir,
      snap,
      json_i32(req, "expected_revision"),
      json_str(req, "timer_id"),
      json_str(req, "command_id"),
      conds,
      json_num(req, "observed_time_ms"),
    )
    return ToJson::to_json(plan).stringify()
  }
  let err_out : Map[String, Json] = Map([])
  err_out["ok"] = Json::boolean(false)
  err_out["error_code"] = Json::string("unknown-op")
  err_out["error_message"] = Json::string("Unknown operation: " + op)
  Json::object(err_out).stringify()
}
