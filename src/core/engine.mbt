///|
/// Deployment validation and deterministic BPMN marking advancement.
/// Implements the v0.1 browser-executable BPMN contract:
///   - Single executable process, 1 plain StartEvent, >= 1 plain EndEvent
///   - UserTask (fresh activationId per arrival; supports loop-back/rework)
///   - ExclusiveGateway (strict FEEL boolean policy: 1 true, or default; >=2 true or error halts)
///   - ParallelGateway (explicit split / join; rejects mixed split+join)
///   - IntermediateCatchEvent with single-shot positive integer timeDuration (PTnS/M/H)

///|
pub fn parse_iso_duration_ms(text : String) -> Double? {
  let chars = text.to_array()
  let len = chars.length()
  if len < 4 {
    return None
  }
  if chars[0] != 'P' || chars[1] != 'T' {
    return None
  }
  let unit = chars[len - 1]
  let multiplier : Double = if unit == 'S' {
    1000.0
  } else if unit == 'M' {
    60000.0
  } else if unit == 'H' {
    3600000.0
  } else {
    return None
  }
  let mut value : Double = 0.0
  let mut digits : Int32 = 0
  for i = 2; i < len - 1; i = i + 1 {
    let c = chars[i]
    if c >= '0' && c <= '9' {
      let d = (c.to_int() - '0'.to_int()).to_double()
      value = value * 10.0 + d
      digits += 1
    } else {
      return None
    }
  }
  if digits == 0 || value <= 0.0 {
    return None
  }
  Some(value * multiplier)
}

///|
fn is_supported_kind(kind : String) -> Bool {
  kind == "StartEvent" ||
  kind == "EndEvent" ||
  kind == "UserTask" ||
  kind == "ExclusiveGateway" ||
  kind == "ParallelGateway" ||
  kind == "IntermediateCatchEvent"
}

///|
fn find_node(ir : ProcessIr, node_id : String) -> ProcessNode? {
  for node in ir.nodes {
    if node.id == node_id {
      return Some(node)
    }
  }
  None
}

///|
fn outgoing_flows(ir : ProcessIr, node_id : String) -> Array[SequenceFlow] {
  let out : Array[SequenceFlow] = []
  for flow in ir.flows {
    if flow.source == node_id {
      out.push(flow)
    }
  }
  out
}

///|
fn incoming_flows(ir : ProcessIr, node_id : String) -> Array[SequenceFlow] {
  let inc : Array[SequenceFlow] = []
  for flow in ir.flows {
    if flow.target == node_id {
      inc.push(flow)
    }
  }
  inc
}

///|
pub fn validate_process_ir(ir : ProcessIr) -> Array[Diagnostic] {
  let diagnostics : Array[Diagnostic] = []
  if ir.process_id == "" {
    diagnostics.push({
      element_id: "",
      code: "missing-process-id",
      reason: "Process definition is missing an id attribute",
      fix: "Add a non-empty id attribute to <bpmn:process>",
    })
  }
  if !ir.is_executable {
    diagnostics.push({
      element_id: ir.process_id,
      code: "process-not-executable",
      reason: "Process isExecutable is false",
      fix: "Set isExecutable=\"true\" on <bpmn:process>",
    })
  }
  let seen_nodes : Map[String, Bool] = Map([])
  let starts : Array[String] = []
  let ends : Array[String] = []
  for node in ir.nodes {
    if node.id == "" {
      diagnostics.push({
        element_id: "",
        code: "missing-element-id",
        reason: "BPMN element of kind " + node.kind + " has no id",
        fix: "Assign a unique id attribute to every BPMN flow node",
      })
      continue
    }
    if seen_nodes.contains(node.id) {
      diagnostics.push({
        element_id: node.id,
        code: "duplicate-element-id",
        reason: "Duplicate flow node id: " + node.id,
        fix: "Ensure every element id is unique within the process",
      })
    } else {
      seen_nodes[node.id] = true
    }
    if !is_supported_kind(node.kind) {
      diagnostics.push({
        element_id: node.id,
        code: "unsupported-element",
        reason: "Unsupported BPMN element kind in v0.1 runtime: " + node.kind,
        fix: "Replace with UserTask, ExclusiveGateway, ParallelGateway, or timer IntermediateCatchEvent",
      })
      continue
    }
    if node.kind == "StartEvent" {
      starts.push(node.id)
    } else if node.kind == "EndEvent" {
      ends.push(node.id)
    } else if node.kind == "UserTask" {
      if node.candidate_role == "" {
        diagnostics.push({
          element_id: node.id,
          code: "missing-candidate-role",
          reason: "UserTask is missing bpms:work candidateRole",
          fix: "Add <bpms:work candidateRole=\"...\" formRef=\"...\"/> inside extensionElements",
        })
      }
      if node.form_ref == "" {
        diagnostics.push({
          element_id: node.id,
          code: "missing-form-ref",
          reason: "UserTask is missing bpms:work formRef",
          fix: "Specify a versioned formRef such as library.review@1 in <bpms:work>",
        })
      }
    } else if node.kind == "IntermediateCatchEvent" {
      if node.timer_duration_ms <= 0.0 {
        diagnostics.push({
          element_id: node.id,
          code: "invalid-timer-duration",
          reason: "Timer IntermediateCatchEvent requires a positive integer timeDuration (PTnS/PTnM/PTnH)",
          fix: "Set <bpmn:timeDuration>PT10S</bpmn:timeDuration> (positive integer seconds, minutes, or hours)",
        })
      }
    }
  }
  if starts.length() != 1 {
    diagnostics.push({
      element_id: ir.process_id,
      code: "invalid-start-count",
      reason: "Process must have exactly 1 plain StartEvent (found " +
        starts.length().to_string() + ")",
      fix: "Keep exactly one plain <bpmn:startEvent> in the executable process",
    })
  }
  if ends.length() == 0 {
    diagnostics.push({
      element_id: ir.process_id,
      code: "missing-end-event",
      reason: "Process must have at least 1 EndEvent",
      fix: "Add a <bpmn:endEvent> reachable from the StartEvent",
    })
  }
  let seen_flows : Map[String, Bool] = Map([])
  for flow in ir.flows {
    if flow.id == "" {
      diagnostics.push({
        element_id: "",
        code: "missing-flow-id",
        reason: "SequenceFlow is missing an id attribute",
        fix: "Assign a unique id to every <bpmn:sequenceFlow>",
      })
    } else if seen_flows.contains(flow.id) {
      diagnostics.push({
        element_id: flow.id,
        code: "duplicate-flow-id",
        reason: "Duplicate sequenceFlow id: " + flow.id,
        fix: "Ensure every sequenceFlow has a unique id",
      })
    } else {
      seen_flows[flow.id] = true
    }
    if !seen_nodes.contains(flow.source) {
      diagnostics.push({
        element_id: flow.id,
        code: "dangling-flow-source",
        reason: "SequenceFlow references unknown sourceRef: " + flow.source,
        fix: "Point sourceRef to an existing node id",
      })
    }
    if !seen_nodes.contains(flow.target) {
      diagnostics.push({
        element_id: flow.id,
        code: "dangling-flow-target",
        reason: "SequenceFlow references unknown targetRef: " + flow.target,
        fix: "Point targetRef to an existing node id",
      })
    }
  }
  let mut parallel_splits : Int32 = 0
  let mut parallel_joins : Int32 = 0
  for node in ir.nodes {
    if !is_supported_kind(node.kind) {
      continue
    }
    let inc = incoming_flows(ir, node.id)
    let out = outgoing_flows(ir, node.id)
    if node.kind == "ParallelGateway" {
      if inc.length() > 1 && out.length() > 1 {
        diagnostics.push({
          element_id: node.id,
          code: "mixed-parallel-gateway",
          reason: "ParallelGateway cannot act as both split and join simultaneously",
          fix: "Split into separate join and fork ParallelGateways",
        })
      }
      if out.length() > 1 {
        parallel_splits += 1
      }
      if inc.length() > 1 {
        parallel_joins += 1
      }
    }
    if node.kind == "ExclusiveGateway" {
      if out.length() == 0 {
        diagnostics.push({
          element_id: node.id,
          code: "dead-end-gateway",
          reason: "ExclusiveGateway has no outgoing sequence flows",
          fix: "Connect at least one outgoing sequenceFlow from this gateway",
        })
      }
      let mut explicit_defaults : Int32 = 0
      let mut found_default_flow = false
      for flow in out {
        if flow.is_default {
          explicit_defaults += 1
          if flow.condition_expr != "" {
            diagnostics.push({
              element_id: flow.id,
              code: "default-flow-with-condition",
              reason: "Default sequenceFlow must not have a conditionExpression",
              fix: "Remove conditionExpression from the default sequenceFlow",
            })
          }
        }
        if node.default_flow != "" && flow.id == node.default_flow {
          found_default_flow = true
          if flow.condition_expr != "" {
            diagnostics.push({
              element_id: flow.id,
              code: "default-flow-with-condition",
              reason: "Default sequenceFlow must not have a conditionExpression",
              fix: "Remove conditionExpression from the default sequenceFlow",
            })
          }
        }
      }
      if node.default_flow != "" && !found_default_flow {
        diagnostics.push({
          element_id: node.id,
          code: "invalid-default-flow",
          reason: "ExclusiveGateway default flow is not one of its outgoing sequenceFlows: " +
            node.default_flow,
          fix: "Set default attribute to an outgoing sequenceFlow id of this gateway",
        })
      }
      if explicit_defaults > 1 {
        diagnostics.push({
          element_id: node.id,
          code: "multiple-default-flows",
          reason: "ExclusiveGateway has multiple default outgoing sequenceFlows",
          fix: "Mark at most one outgoing sequenceFlow as default",
        })
      }
    }
    if node.kind == "IntermediateCatchEvent" && out.length() != 1 {
      diagnostics.push({
        element_id: node.id,
        code: "invalid-timer-outgoing",
        reason: "Timer IntermediateCatchEvent must have exactly 1 outgoing sequenceFlow",
        fix: "Connect exactly one outgoing sequenceFlow from the timer event",
      })
    }
  }
  if parallel_splits > 0 && parallel_joins == 0 {
    diagnostics.push({
      element_id: ir.process_id,
      code: "unpaired-parallel-split",
      reason: "Parallel split gateway has no matching parallel join gateway",
      fix: "Add a converging <bpmn:parallelGateway> to synchronize parallel branches",
    })
  }
  if parallel_joins > 0 && parallel_splits == 0 {
    diagnostics.push({
      element_id: ir.process_id,
      code: "unpaired-parallel-join",
      reason: "Parallel join gateway has no matching parallel split gateway",
      fix: "Add a diverging <bpmn:parallelGateway> upstream or replace the join with an ExclusiveGateway merge",
    })
  }
  // Reachability BFS from the StartEvent
  if starts.length() == 1 {
    let visited : Map[String, Bool] = Map([])
    let queue : Array[String] = [starts[0]]
    visited[starts[0]] = true
    let mut head : Int32 = 0
    while head < queue.length() {
      let cur = queue[head]
      head += 1
      for flow in outgoing_flows(ir, cur) {
        if !visited.contains(flow.target) && seen_nodes.contains(flow.target) {
          visited[flow.target] = true
          queue.push(flow.target)
        }
      }
    }
    for node in ir.nodes {
      if node.id != "" && !visited.contains(node.id) {
        diagnostics.push({
          element_id: node.id,
          code: "unreachable-node",
          reason: "Node is not reachable from StartEvent",
          fix: "Connect this node via sequence flows or remove it",
        })
      }
    }
  }
  diagnostics
}

///|
fn find_condition(
  conditions : Array[ConditionResult],
  flow_id : String,
) -> ConditionResult? {
  for cond in conditions {
    if cond.flow_id == flow_id {
      return Some(cond)
    }
  }
  None
}

///|
fn has_open_work_item(
  items : Array[WorkItem],
  activation_id : String,
) -> Bool {
  for item in items {
    if item.activation_id == activation_id && item.status == "open" {
      return true
    }
  }
  false
}

///|
fn has_pending_timer(
  timers : Array[TimerRecord],
  activation_id : String,
) -> Bool {
  for timer in timers {
    if timer.activation_id == activation_id && timer.status == "pending" {
      return true
    }
  }
  false
}

///|
fn remove_tokens_by_serial(
  tokens : Array[Token],
  serials : Array[Int32],
) -> Array[Token] {
  let kept : Array[Token] = []
  for tok in tokens {
    if !serials.contains(tok.serial) {
      kept.push(tok)
    }
  }
  kept
}

///|
fn has_any_pending_timer(timers : Array[TimerRecord]) -> Bool {
  for timer in timers {
    if timer.status == "pending" {
      return true
    }
  }
  false
}

///|
fn has_any_open_work_item(items : Array[WorkItem]) -> Bool {
  for item in items {
    if item.status == "open" {
      return true
    }
  }
  false
}

///|
/// Normalizes a token's parallel fork lineage stack.
/// Preserves legacy snapshots where `frame_stack` is absent:
///   - non-empty `frame_stack` -> used as-is
///   - empty `frame_stack` with `frame > 0` -> `[frame]` (single-level legacy parallel)
///   - empty `frame_stack` with `frame <= 0` -> `[]` (root / legacy frame=0)
/// Never fabricates missing ancestor frames.
pub fn token_lineage(tok : Token) -> Array[Int32] {
  if !tok.frame_stack.is_empty() {
    tok.frame_stack.copy()
  } else if tok.frame > 0 {
    [tok.frame]
  } else {
    []
  }
}

///|
fn lineage_top(stack : Array[Int32]) -> Int32 {
  if stack.is_empty() {
    0
  } else {
    stack[stack.length() - 1]
  }
}

///|
fn lineages_equal(a : Array[Int32], b : Array[Int32]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i = 0; i < a.length(); i = i + 1 {
    if a[i] != b[i] {
      return false
    }
  }
  true
}

///|
fn pop_lineage(stack : Array[Int32]) -> Array[Int32] {
  let parent : Array[Int32] = []
  if stack.length() > 1 {
    for i = 0; i < stack.length() - 1; i = i + 1 {
      parent.push(stack[i])
    }
  }
  parent
}

///|
/// Deterministically advances automatic BPMN nodes (StartEvent, ExclusiveGateway,
/// ParallelGateway, EndEvent) and materializes waiting states (UserTask work items,
/// IntermediateCatchEvent durable timers).
pub fn advance_marking(
  ir : ProcessIr,
  snap : InstanceSnapshot,
  conditions : Array[ConditionResult],
  observed_time_ms : Double,
  budget~ : Int32 = 64,
) -> (InstanceSnapshot, Array[TransitionRecord]) {
  let mut tokens = snap.tokens.copy()
  let work_items = snap.work_items.copy()
  let timers = snap.timers.copy()
  let diagnostics : Array[Diagnostic] = []
  let transitions : Array[TransitionRecord] = []
  let mut next_serial = snap.next_serial
  let mut steps : Int32 = 0
  let mut halted = false

  while !halted {
    let mut progressed = false
    let mut idx : Int32 = 0
    while idx < tokens.length() && !progressed && !halted {
      let tok = tokens[idx]
      guard find_node(ir, tok.node_id) is Some(node) else {
        diagnostics.push({
          element_id: tok.node_id,
          code: "unknown-node",
          reason: "Token references missing node: " + tok.node_id,
          fix: "Ensure the pinned process definition matches the instance",
        })
        halted = true
        break
      }
      if node.kind == "StartEvent" {
        let out = outgoing_flows(ir, node.id)
        let lin = token_lineage(tok)
        tokens = remove_tokens_by_serial(tokens, [tok.serial])
        for flow in out {
          let new_tok : Token = {
            serial: next_serial,
            node_id: flow.target,
            arrived_by: flow.id,
            frame: lineage_top(lin),
            frame_stack: lin.copy(),
          }
          next_serial += 1
          tokens.push(new_tok)
          transitions.push({
            token_serial: new_tok.serial,
            from_node: node.id,
            to_node: flow.target,
            via_flow: flow.id,
            action: "flow",
          })
        }
        progressed = true
      } else if node.kind == "EndEvent" {
        tokens = remove_tokens_by_serial(tokens, [tok.serial])
        transitions.push({
          token_serial: tok.serial,
          from_node: node.id,
          to_node: "",
          via_flow: "",
          action: "end",
        })
        progressed = true
      } else if node.kind == "UserTask" {
        let activation_id = "act-" + tok.serial.to_string()
        if !has_open_work_item(work_items, activation_id) {
          work_items.push({
            activation_id,
            instance_id: snap.instance_id,
            node_id: node.id,
            node_name: node.name,
            candidate_role: node.candidate_role,
            form_ref: node.form_ref,
            status: "open",
            assignee: "",
            generation: tok.serial,
            created_at_ms: observed_time_ms,
            completed_at_ms: 0.0,
          })
          transitions.push({
            token_serial: tok.serial,
            from_node: node.id,
            to_node: node.id,
            via_flow: "",
            action: "open-work-item",
          })
        }
        idx += 1
      } else if node.kind == "IntermediateCatchEvent" {
        let activation_id = "act-" + tok.serial.to_string()
        if !has_pending_timer(timers, activation_id) {
          let step_key = @wf.step_key(
            snap.instance_id,
            "timer",
            node.id,
            tok.serial,
          )
          let timer_id = "tmr-" + tok.serial.to_string()
          timers.push({
            timer_id,
            step_key,
            instance_id: snap.instance_id,
            activation_id,
            node_id: node.id,
            generation: tok.serial,
            due_at_ms: observed_time_ms + node.timer_duration_ms,
            status: "pending",
          })
          transitions.push({
            token_serial: tok.serial,
            from_node: node.id,
            to_node: node.id,
            via_flow: "",
            action: "arm-timer",
          })
        }
        idx += 1
      } else if node.kind == "ExclusiveGateway" {
        let out = outgoing_flows(ir, node.id)
        if out.length() == 1 && out[0].condition_expr == "" {
          let flow = out[0]
          let lin = token_lineage(tok)
          tokens = remove_tokens_by_serial(tokens, [tok.serial])
          let new_tok : Token = {
            serial: next_serial,
            node_id: flow.target,
            arrived_by: flow.id,
            frame: lineage_top(lin),
            frame_stack: lin,
          }
          next_serial += 1
          tokens.push(new_tok)
          transitions.push({
            token_serial: new_tok.serial,
            from_node: node.id,
            to_node: flow.target,
            via_flow: flow.id,
            action: "xor-merge",
          })
          progressed = true
        } else {
          let matched_flows : Array[SequenceFlow] = []
          let mut default_candidate : SequenceFlow? = None
          let mut eval_error : Diagnostic? = None
          for flow in out {
            let is_def = flow.is_default ||
              (node.default_flow != "" && node.default_flow == flow.id)
            if is_def && flow.condition_expr == "" {
              default_candidate = Some(flow)
              continue
            }
            if flow.condition_expr == "" {
              matched_flows.push(flow)
              continue
            }
            match find_condition(conditions, flow.id) {
              None =>
                if eval_error is None {
                  eval_error = Some({
                    element_id: flow.id,
                    code: "xor-missing-evaluation",
                    reason: "Missing FEEL condition evaluation for flow " + flow.id,
                    fix: "Provide FEEL evaluation results for all conditional outgoing flows",
                  })
                }
              Some(res) =>
                if !res.ok {
                  if eval_error is None {
                    eval_error = Some({
                      element_id: flow.id,
                      code: "xor-expression-error",
                      reason: "FEEL condition error on " + flow.id + ": " + res.error,
                      fix: "Fix the condition expression or supply the required input variable",
                    })
                  }
                } else if res.matched {
                  matched_flows.push(flow)
                }
            }
          }
          if eval_error is Some(err) {
            diagnostics.push(err)
            halted = true
            break
          }
          let chosen : SequenceFlow? = if matched_flows.length() == 1 {
            Some(matched_flows[0])
          } else if matched_flows.length() > 1 {
            diagnostics.push({
              element_id: node.id,
              code: "xor-ambiguous-branch",
              reason: "ExclusiveGateway matched " +
                matched_flows.length().to_string() +
                " outgoing flows simultaneously",
              fix: "Make outgoing FEEL conditions mutually exclusive",
            })
            halted = true
            None
          } else if default_candidate is Some(def_flow) {
            Some(def_flow)
          } else {
            diagnostics.push({
              element_id: node.id,
              code: "xor-no-matching-flow",
              reason: "ExclusiveGateway had no true condition and no default flow",
              fix: "Add a default sequenceFlow or ensure one condition evaluates to true",
            })
            halted = true
            None
          }
          if chosen is Some(flow) {
            let lin = token_lineage(tok)
            tokens = remove_tokens_by_serial(tokens, [tok.serial])
            let new_tok : Token = {
              serial: next_serial,
              node_id: flow.target,
              arrived_by: flow.id,
              frame: lineage_top(lin),
              frame_stack: lin,
            }
            next_serial += 1
            tokens.push(new_tok)
            transitions.push({
              token_serial: new_tok.serial,
              from_node: node.id,
              to_node: flow.target,
              via_flow: flow.id,
              action: "xor-branch",
            })
            progressed = true
          }
        }
      } else if node.kind == "ParallelGateway" {
        let inc = incoming_flows(ir, node.id)
        let out = outgoing_flows(ir, node.id)
        if inc.length() > 1 {
          let target_lineage = token_lineage(tok)
          let consumed : Array[Int32] = []
          let mut all_present = true
          for flow in inc {
            let mut found : Int32? = None
            for cand in tokens {
              if cand.node_id == node.id &&
                cand.arrived_by == flow.id &&
                lineages_equal(token_lineage(cand), target_lineage) &&
                !consumed.contains(cand.serial) {
                found = Some(cand.serial)
                break
              }
            }
            match found {
              Some(s) => consumed.push(s)
              None => {
                all_present = false
                break
              }
            }
          }
          if all_present {
            tokens = remove_tokens_by_serial(tokens, consumed)
            let parent_lineage = pop_lineage(target_lineage)
            let parent_frame = lineage_top(parent_lineage)
            for flow in out {
              let new_tok : Token = {
                serial: next_serial,
                node_id: flow.target,
                arrived_by: flow.id,
                frame: parent_frame,
                frame_stack: parent_lineage.copy(),
              }
              next_serial += 1
              tokens.push(new_tok)
              transitions.push({
                token_serial: new_tok.serial,
                from_node: node.id,
                to_node: flow.target,
                via_flow: flow.id,
                action: "parallel-join",
              })
            }
            progressed = true
          } else {
            idx += 1
          }
        } else {
          let next_lineage = token_lineage(tok)
          if out.length() > 1 {
            next_lineage.push(tok.serial)
          }
          let next_frame = lineage_top(next_lineage)
          tokens = remove_tokens_by_serial(tokens, [tok.serial])
          for flow in out {
            let new_tok : Token = {
              serial: next_serial,
              node_id: flow.target,
              arrived_by: flow.id,
              frame: next_frame,
              frame_stack: next_lineage.copy(),
            }
            next_serial += 1
            tokens.push(new_tok)
            transitions.push({
              token_serial: new_tok.serial,
              from_node: node.id,
              to_node: flow.target,
              via_flow: flow.id,
              action: "parallel-split",
            })
          }
          progressed = true
        }
      } else {
        diagnostics.push({
          element_id: node.id,
          code: "unsupported-element",
          reason: "Unsupported node kind at runtime: " + node.kind,
          fix: "Redeploy with supported v0.1 BPMN elements",
        })
        halted = true
      }
    }
    if progressed {
      steps += 1
      if steps >= budget {
        diagnostics.push({
          element_id: ir.process_id,
          code: "step-budget-exceeded",
          reason: "Automatic transition budget (" +
            budget.to_string() +
            ") exceeded",
          fix: "Check for an unbounded automatic loop in the BPMN process",
        })
        halted = true
      }
    } else {
      break
    }
  }

  if !halted &&
    !tokens.is_empty() &&
    !has_any_open_work_item(work_items) &&
    !has_any_pending_timer(timers) {
    let stuck = tokens[0]
    diagnostics.push({
      element_id: stuck.node_id,
      code: "parallel-join-deadlock",
      reason: "Parallel join at " +
        stuck.node_id +
        " cannot synchronize: remaining tokens have mismatched fork lineage or missing incoming branches",
      fix: "Ensure parallel split and join gateways are properly nested and every branch reaches its matching join",
    })
    halted = true
  }

  let next_status = if halted {
    "halted"
  } else if tokens.is_empty() && !has_any_pending_timer(timers) {
    "completed"
  } else if has_any_open_work_item(work_items) || has_any_pending_timer(timers) {
    "waiting"
  } else {
    "running"
  }

  let next_snap : InstanceSnapshot = {
    instance_id: snap.instance_id,
    definition_version_id: snap.definition_version_id,
    process_id: snap.process_id,
    revision: snap.revision,
    status: next_status,
    next_serial,
    tokens,
    work_items,
    timers,
    diagnostics,
    created_at_ms: snap.created_at_ms,
    updated_at_ms: observed_time_ms,
  }
  (next_snap, transitions)
}
