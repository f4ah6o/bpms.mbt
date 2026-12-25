/**
 * Canonical public library ("みどり市立図書館") roles, forms, and BPMN 2.0 definitions.
 * XML strings match examples/*.bpmn byte-for-byte (verified by automated integrity tests).
 */

export const LIBRARY_NAME = "みどり市立図書館";

export const ROLE_CATALOG = [
  { id: "patron", label: "利用者 (patron)" },
  { id: "library.counter", label: "図書館窓口 (library.counter)" },
  { id: "library.upper", label: "上巻担当 (library.upper)" },
  { id: "library.lower", label: "下巻担当 (library.lower)" },
  { id: "admin", label: "管理者 (admin / 検証用・全ロール操作可)" },
];

export const PICKUP_BRANCHES = ["中央館", "みどり東分館", "みどり南分館"];

export const FORM_REGISTRY = {
  "library.request@1": {
    id: "library.request@1",
    title: "上下巻 一括予約申込フォーム",
    fields: [
      { name: "patronCardNo", label: "利用者番号", type: "text", required: true, defaultValue: "M-2026-0142" },
      { name: "bookTitle", label: "書名（上下巻セット）", type: "text", required: true, defaultValue: "森の図書館学入門（上・下）" },
      { name: "pickupBranch", label: "受取館", type: "select", required: true, options: PICKUP_BRANCHES, defaultValue: "中央館" },
      { name: "requestNote", label: "申込メモ", type: "text", required: false, defaultValue: "上下巻そろってから受取希望" },
    ],
  },
  "library.review@1": {
    id: "library.review@1",
    title: "窓口確認フォーム",
    fields: [
      { name: "reviewDecision", label: "受付判定", type: "select", required: true, options: ["accept", "revise"], defaultValue: "accept" },
      { name: "revisionReason", label: "訂正理由・確認メモ", type: "text", required: false, defaultValue: "利用者番号・書誌情報を確認済み" },
    ],
  },
  "library.upper@1": {
    id: "library.upper@1",
    title: "上巻 確保フォーム",
    fields: [
      { name: "upperVolumeReady", label: "上巻を確保済み", type: "boolean", required: true, defaultValue: true },
      { name: "upperShelfCode", label: "上巻 配架・請求記号", type: "text", required: true, defaultValue: "010-M-1" },
      { name: "upperNote", label: "上巻 確保メモ", type: "text", required: false, defaultValue: "中央館2階書架より確保" },
    ],
  },
  "library.lower@1": {
    id: "library.lower@1",
    title: "下巻 確保フォーム",
    fields: [
      { name: "lowerVolumeReady", label: "下巻を確保済み", type: "boolean", required: true, defaultValue: true },
      { name: "lowerShelfCode", label: "下巻 配架・請求記号", type: "text", required: true, defaultValue: "010-M-2" },
      { name: "lowerNote", label: "下巻 確保メモ", type: "text", required: false, defaultValue: "みどり東分館より連絡便で確保" },
    ],
  },
  "library.notify@1": {
    id: "library.notify@1",
    title: "用意完了案内フォーム",
    fields: [
      { name: "noticeChannel", label: "案内方法（模擬）", type: "select", required: true, options: ["窓口掲示", "電話連絡", "マイページ表示"], defaultValue: "マイページ表示" },
      { name: "holdShelfNo", label: "予約棚番号", type: "text", required: true, defaultValue: "R-12" },
    ],
  },
  "library.checkout@1": {
    id: "library.checkout@1",
    title: "窓口貸出フォーム",
    fields: [
      { name: "checkoutVerified", label: "利用者カード提示を確認", type: "boolean", required: true, defaultValue: true },
      { name: "loanDays", label: "貸出期間（日・整数）", type: "integer", required: true, defaultValue: 14 },
      { name: "checkoutNote", label: "貸出メモ", type: "text", required: false, defaultValue: "上下巻2冊を貸出処理済み" },
    ],
  },
  "library.standard_request@1": {
    id: "library.standard_request@1",
    title: "通常予約 受付確認フォーム",
    fields: [
      { name: "patronCardNo", label: "利用者番号", type: "text", required: true, defaultValue: "M-2026-0288" },
      { name: "bookTitle", label: "書名", type: "text", required: true, defaultValue: "星めぐりの植物図鑑" },
      { name: "pickupBranch", label: "受取館", type: "select", required: true, options: PICKUP_BRANCHES, defaultValue: "中央館" },
      { name: "hasOverdue", label: "延滞資料あり", type: "boolean", required: true, defaultValue: false },
      { name: "stock", label: "在庫区分", type: "select", required: true, options: ["local", "remote", "onLoan"], defaultValue: "local" },
    ],
  },
  "library.fulfill@1": {
    id: "library.fulfill@1",
    title: "資料確保フォーム",
    fields: [
      { name: "itemSecured", label: "資料を確保済み", type: "boolean", required: true, defaultValue: true },
      { name: "fulfillNote", label: "確保メモ", type: "text", required: false, defaultValue: "予約棚へ回送済み" },
    ],
  },
  "library.return@1": {
    id: "library.return@1",
    title: "返却確認フォーム",
    fields: [
      { name: "bookTitle", label: "返却書名", type: "text", required: true, defaultValue: "水辺の建築スケッチ" },
      { name: "conditionOk", label: "汚破損なしを確認", type: "boolean", required: true, defaultValue: true },
      { name: "returnNote", label: "返却メモ", type: "text", required: false, defaultValue: "通常返却完了" },
    ],
  },
};

export const LIBRARY_BATCH_RESERVATION_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bpms="urn:f4ah6o:bpms:1"
  id="Definitions_library_batch_reservation"
  targetNamespace="urn:f4ah6o:bpms:library">

  <bpmn:process id="library_batch_reservation" name="上下巻の一括予約" isExecutable="true">
    <bpmn:startEvent id="start" name="開始">
      <bpmn:outgoing>f_start_submit</bpmn:outgoing>
    </bpmn:startEvent>

    <bpmn:userTask id="submitReservation" name="予約申込">
      <bpmn:extensionElements>
        <bpms:work candidateRole="patron" formRef="library.request@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_start_submit</bpmn:incoming>
      <bpmn:incoming>f_revise</bpmn:incoming>
      <bpmn:outgoing>f_submit_review</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:userTask id="reviewRequest" name="窓口確認">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.review@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_submit_review</bpmn:incoming>
      <bpmn:outgoing>f_review_decision</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:exclusiveGateway id="reviewDecision" name="受付判定">
      <bpmn:incoming>f_review_decision</bpmn:incoming>
      <bpmn:outgoing>f_revise</bpmn:outgoing>
      <bpmn:outgoing>f_accept</bpmn:outgoing>
    </bpmn:exclusiveGateway>

    <bpmn:parallelGateway id="forkVolumes" name="上下巻並列確保">
      <bpmn:incoming>f_accept</bpmn:incoming>
      <bpmn:outgoing>f_fork_upper</bpmn:outgoing>
      <bpmn:outgoing>f_fork_lower</bpmn:outgoing>
    </bpmn:parallelGateway>

    <bpmn:userTask id="reserveUpperVolume" name="上巻の確保">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.upper" formRef="library.upper@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_fork_upper</bpmn:incoming>
      <bpmn:outgoing>f_upper_join</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:userTask id="reserveLowerVolume" name="下巻の確保">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.lower" formRef="library.lower@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_fork_lower</bpmn:incoming>
      <bpmn:outgoing>f_lower_join</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:parallelGateway id="joinVolumes" name="両巻揃い合流">
      <bpmn:incoming>f_upper_join</bpmn:incoming>
      <bpmn:incoming>f_lower_join</bpmn:incoming>
      <bpmn:outgoing>f_join_timer</bpmn:outgoing>
    </bpmn:parallelGateway>

    <bpmn:intermediateCatchEvent id="notifyDelayTimer" name="模擬通知待機(10秒)">
      <bpmn:incoming>f_join_timer</bpmn:incoming>
      <bpmn:outgoing>f_timer_notify</bpmn:outgoing>
      <bpmn:timerEventDefinition id="timerDef_notifyDelay">
        <bpmn:timeDuration xsi:type="bpmn:tFormalExpression">PT10S</bpmn:timeDuration>
      </bpmn:timerEventDefinition>
    </bpmn:intermediateCatchEvent>

    <bpmn:userTask id="notifyReady" name="用意完了案内">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.notify@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_timer_notify</bpmn:incoming>
      <bpmn:outgoing>f_notify_checkout</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:userTask id="checkoutBooks" name="窓口貸出">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.checkout@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_notify_checkout</bpmn:incoming>
      <bpmn:outgoing>f_checkout_end</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:endEvent id="end" name="貸出完了">
      <bpmn:incoming>f_checkout_end</bpmn:incoming>
    </bpmn:endEvent>

    <bpmn:sequenceFlow id="f_start_submit" sourceRef="start" targetRef="submitReservation" />
    <bpmn:sequenceFlow id="f_submit_review" sourceRef="submitReservation" targetRef="reviewRequest" />
    <bpmn:sequenceFlow id="f_review_decision" sourceRef="reviewRequest" targetRef="reviewDecision" />
    <bpmn:sequenceFlow id="f_revise" name="要修正" sourceRef="reviewDecision" targetRef="submitReservation">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=reviewDecision = "revise"</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_accept" name="受付" sourceRef="reviewDecision" targetRef="forkVolumes">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=reviewDecision = "accept"</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_fork_upper" sourceRef="forkVolumes" targetRef="reserveUpperVolume" />
    <bpmn:sequenceFlow id="f_fork_lower" sourceRef="forkVolumes" targetRef="reserveLowerVolume" />
    <bpmn:sequenceFlow id="f_upper_join" sourceRef="reserveUpperVolume" targetRef="joinVolumes" />
    <bpmn:sequenceFlow id="f_lower_join" sourceRef="reserveLowerVolume" targetRef="joinVolumes" />
    <bpmn:sequenceFlow id="f_join_timer" sourceRef="joinVolumes" targetRef="notifyDelayTimer" />
    <bpmn:sequenceFlow id="f_timer_notify" sourceRef="notifyDelayTimer" targetRef="notifyReady" />
    <bpmn:sequenceFlow id="f_notify_checkout" sourceRef="notifyReady" targetRef="checkoutBooks" />
    <bpmn:sequenceFlow id="f_checkout_end" sourceRef="checkoutBooks" targetRef="end" />
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_library_batch_reservation">
    <bpmndi:BPMNPlane id="BPMNPlane_library_batch_reservation" bpmnElement="library_batch_reservation">
      <bpmndi:BPMNShape id="Shape_start" bpmnElement="start">
        <dc:Bounds x="80" y="242" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="83" y="286" width="30" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_submitReservation" bpmnElement="submitReservation">
        <dc:Bounds x="180" y="220" width="130" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_reviewRequest" bpmnElement="reviewRequest">
        <dc:Bounds x="380" y="220" width="130" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_reviewDecision" bpmnElement="reviewDecision" isMarkerVisible="true">
        <dc:Bounds x="580" y="235" width="50" height="50" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="575" y="294" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_forkVolumes" bpmnElement="forkVolumes">
        <dc:Bounds x="710" y="235" width="50" height="50" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="685" y="294" width="100" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_reserveUpperVolume" bpmnElement="reserveUpperVolume">
        <dc:Bounds x="830" y="120" width="140" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_reserveLowerVolume" bpmnElement="reserveLowerVolume">
        <dc:Bounds x="830" y="320" width="140" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_joinVolumes" bpmnElement="joinVolumes">
        <dc:Bounds x="1040" y="235" width="50" height="50" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="1020" y="294" width="90" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_notifyDelayTimer" bpmnElement="notifyDelayTimer">
        <dc:Bounds x="1160" y="242" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="1118" y="286" width="120" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_notifyReady" bpmnElement="notifyReady">
        <dc:Bounds x="1270" y="220" width="130" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_checkoutBooks" bpmnElement="checkoutBooks">
        <dc:Bounds x="1470" y="220" width="130" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_end" bpmnElement="end">
        <dc:Bounds x="1670" y="242" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="1658" y="286" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>

      <bpmndi:BPMNEdge id="Edge_f_start_submit" bpmnElement="f_start_submit">
        <di:waypoint x="116" y="260" />
        <di:waypoint x="180" y="260" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_submit_review" bpmnElement="f_submit_review">
        <di:waypoint x="310" y="260" />
        <di:waypoint x="380" y="260" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_review_decision" bpmnElement="f_review_decision">
        <di:waypoint x="510" y="260" />
        <di:waypoint x="580" y="260" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_revise" bpmnElement="f_revise">
        <di:waypoint x="605" y="235" />
        <di:waypoint x="605" y="130" />
        <di:waypoint x="245" y="130" />
        <di:waypoint x="245" y="220" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="400" y="106" width="50" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_accept" bpmnElement="f_accept">
        <di:waypoint x="630" y="260" />
        <di:waypoint x="710" y="260" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="652" y="238" width="36" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_fork_upper" bpmnElement="f_fork_upper">
        <di:waypoint x="735" y="235" />
        <di:waypoint x="735" y="160" />
        <di:waypoint x="830" y="160" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_fork_lower" bpmnElement="f_fork_lower">
        <di:waypoint x="735" y="285" />
        <di:waypoint x="735" y="360" />
        <di:waypoint x="830" y="360" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_upper_join" bpmnElement="f_upper_join">
        <di:waypoint x="970" y="160" />
        <di:waypoint x="1065" y="160" />
        <di:waypoint x="1065" y="235" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_lower_join" bpmnElement="f_lower_join">
        <di:waypoint x="970" y="360" />
        <di:waypoint x="1065" y="360" />
        <di:waypoint x="1065" y="285" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_join_timer" bpmnElement="f_join_timer">
        <di:waypoint x="1090" y="260" />
        <di:waypoint x="1160" y="260" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_timer_notify" bpmnElement="f_timer_notify">
        <di:waypoint x="1196" y="260" />
        <di:waypoint x="1270" y="260" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_notify_checkout" bpmnElement="f_notify_checkout">
        <di:waypoint x="1400" y="260" />
        <di:waypoint x="1470" y="260" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_checkout_end" bpmnElement="f_checkout_end">
        <di:waypoint x="1600" y="260" />
        <di:waypoint x="1670" y="260" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

export const LIBRARY_RESERVATION_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bpms="urn:f4ah6o:bpms:1"
  id="Definitions_library_reservation"
  targetNamespace="urn:f4ah6o:bpms:library">

  <bpmn:process id="library_reservation" name="通常予約" isExecutable="true">
    <bpmn:startEvent id="start" name="開始">
      <bpmn:outgoing>f_start_accept</bpmn:outgoing>
    </bpmn:startEvent>

    <bpmn:userTask id="acceptReservation" name="予約受付確認">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.standard_request@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_start_accept</bpmn:incoming>
      <bpmn:outgoing>f_accept_overdue</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:exclusiveGateway id="overdueGateway" name="延滞確認">
      <bpmn:incoming>f_accept_overdue</bpmn:incoming>
      <bpmn:outgoing>f_overdue_yes</bpmn:outgoing>
      <bpmn:outgoing>f_overdue_no</bpmn:outgoing>
    </bpmn:exclusiveGateway>

    <bpmn:endEvent id="endRejected" name="受付不可">
      <bpmn:incoming>f_overdue_yes</bpmn:incoming>
    </bpmn:endEvent>

    <bpmn:exclusiveGateway id="stockGateway" name="在庫区分">
      <bpmn:incoming>f_overdue_no</bpmn:incoming>
      <bpmn:outgoing>f_stock_local</bpmn:outgoing>
      <bpmn:outgoing>f_stock_remote</bpmn:outgoing>
      <bpmn:outgoing>f_stock_onloan</bpmn:outgoing>
    </bpmn:exclusiveGateway>

    <bpmn:userTask id="pickFromShelf" name="書架確保">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.upper" formRef="library.fulfill@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_stock_local</bpmn:incoming>
      <bpmn:outgoing>f_local_merge</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:userTask id="transferFromBranch" name="他館取寄せ">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.lower" formRef="library.fulfill@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_stock_remote</bpmn:incoming>
      <bpmn:outgoing>f_remote_merge</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:userTask id="waitForReturn" name="返却確認">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.fulfill@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_stock_onloan</bpmn:incoming>
      <bpmn:outgoing>f_onloan_merge</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:exclusiveGateway id="mergeFulfill" name="確保合流">
      <bpmn:incoming>f_local_merge</bpmn:incoming>
      <bpmn:incoming>f_remote_merge</bpmn:incoming>
      <bpmn:incoming>f_onloan_merge</bpmn:incoming>
      <bpmn:outgoing>f_merge_lend</bpmn:outgoing>
    </bpmn:exclusiveGateway>

    <bpmn:userTask id="lendBook" name="窓口貸出">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.checkout@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_merge_lend</bpmn:incoming>
      <bpmn:outgoing>f_lend_end</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:endEvent id="endCompleted" name="貸出完了">
      <bpmn:incoming>f_lend_end</bpmn:incoming>
    </bpmn:endEvent>

    <bpmn:sequenceFlow id="f_start_accept" sourceRef="start" targetRef="acceptReservation" />
    <bpmn:sequenceFlow id="f_accept_overdue" sourceRef="acceptReservation" targetRef="overdueGateway" />
    <bpmn:sequenceFlow id="f_overdue_yes" name="延滞あり" sourceRef="overdueGateway" targetRef="endRejected">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=hasOverdue = true</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_overdue_no" name="延滞なし" sourceRef="overdueGateway" targetRef="stockGateway">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=hasOverdue = false</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_stock_local" name="自館書架" sourceRef="stockGateway" targetRef="pickFromShelf">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=stock = "local"</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_stock_remote" name="他館取寄せ" sourceRef="stockGateway" targetRef="transferFromBranch">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=stock = "remote"</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_stock_onloan" name="貸出中・返却待ち" sourceRef="stockGateway" targetRef="waitForReturn">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="https://www.omg.org/spec/FEEL/20140401">=stock = "onLoan"</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f_local_merge" sourceRef="pickFromShelf" targetRef="mergeFulfill" />
    <bpmn:sequenceFlow id="f_remote_merge" sourceRef="transferFromBranch" targetRef="mergeFulfill" />
    <bpmn:sequenceFlow id="f_onloan_merge" sourceRef="waitForReturn" targetRef="mergeFulfill" />
    <bpmn:sequenceFlow id="f_merge_lend" sourceRef="mergeFulfill" targetRef="lendBook" />
    <bpmn:sequenceFlow id="f_lend_end" sourceRef="lendBook" targetRef="endCompleted" />
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_library_reservation">
    <bpmndi:BPMNPlane id="BPMNPlane_library_reservation" bpmnElement="library_reservation">
      <bpmndi:BPMNShape id="Shape_std_start" bpmnElement="start">
        <dc:Bounds x="80" y="262" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="83" y="306" width="30" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_acceptReservation" bpmnElement="acceptReservation">
        <dc:Bounds x="180" y="240" width="140" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_overdueGateway" bpmnElement="overdueGateway" isMarkerVisible="true">
        <dc:Bounds x="390" y="255" width="50" height="50" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="385" y="314" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_endRejected" bpmnElement="endRejected">
        <dc:Bounds x="397" y="100" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="385" y="76" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_stockGateway" bpmnElement="stockGateway" isMarkerVisible="true">
        <dc:Bounds x="530" y="255" width="50" height="50" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="525" y="314" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_pickFromShelf" bpmnElement="pickFromShelf">
        <dc:Bounds x="700" y="120" width="140" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_transferFromBranch" bpmnElement="transferFromBranch">
        <dc:Bounds x="700" y="240" width="140" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_waitForReturn" bpmnElement="waitForReturn">
        <dc:Bounds x="700" y="360" width="140" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_mergeFulfill" bpmnElement="mergeFulfill" isMarkerVisible="true">
        <dc:Bounds x="940" y="255" width="50" height="50" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="935" y="314" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_lendBook" bpmnElement="lendBook">
        <dc:Bounds x="1060" y="240" width="130" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_endCompleted" bpmnElement="endCompleted">
        <dc:Bounds x="1260" y="262" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="1248" y="306" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>

      <bpmndi:BPMNEdge id="Edge_f_start_accept" bpmnElement="f_start_accept">
        <di:waypoint x="116" y="280" />
        <di:waypoint x="180" y="280" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_accept_overdue" bpmnElement="f_accept_overdue">
        <di:waypoint x="320" y="280" />
        <di:waypoint x="390" y="280" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_overdue_yes" bpmnElement="f_overdue_yes">
        <di:waypoint x="415" y="255" />
        <di:waypoint x="415" y="136" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="425" y="186" width="60" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_overdue_no" bpmnElement="f_overdue_no">
        <di:waypoint x="440" y="280" />
        <di:waypoint x="530" y="280" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="455" y="256" width="60" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_stock_local" bpmnElement="f_stock_local">
        <di:waypoint x="555" y="255" />
        <di:waypoint x="555" y="160" />
        <di:waypoint x="700" y="160" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="595" y="136" width="60" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_stock_remote" bpmnElement="f_stock_remote">
        <di:waypoint x="580" y="280" />
        <di:waypoint x="700" y="280" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="602" y="256" width="76" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_stock_onloan" bpmnElement="f_stock_onloan">
        <di:waypoint x="555" y="305" />
        <di:waypoint x="555" y="400" />
        <di:waypoint x="700" y="400" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="575" y="408" width="110" height="18" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_local_merge" bpmnElement="f_local_merge">
        <di:waypoint x="840" y="160" />
        <di:waypoint x="965" y="160" />
        <di:waypoint x="965" y="255" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_remote_merge" bpmnElement="f_remote_merge">
        <di:waypoint x="840" y="280" />
        <di:waypoint x="940" y="280" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_onloan_merge" bpmnElement="f_onloan_merge">
        <di:waypoint x="840" y="400" />
        <di:waypoint x="965" y="400" />
        <di:waypoint x="965" y="305" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_merge_lend" bpmnElement="f_merge_lend">
        <di:waypoint x="990" y="280" />
        <di:waypoint x="1060" y="280" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_lend_end" bpmnElement="f_lend_end">
        <di:waypoint x="1190" y="280" />
        <di:waypoint x="1260" y="280" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

export const LIBRARY_RETURN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:bpms="urn:f4ah6o:bpms:1"
  id="Definitions_library_return"
  targetNamespace="urn:f4ah6o:bpms:library">

  <bpmn:process id="library_return" name="返却受付" isExecutable="true">
    <bpmn:startEvent id="start" name="開始">
      <bpmn:outgoing>f_start_confirm</bpmn:outgoing>
    </bpmn:startEvent>

    <bpmn:userTask id="confirmReturn" name="返却確認">
      <bpmn:extensionElements>
        <bpms:work candidateRole="library.counter" formRef="library.return@1" />
      </bpmn:extensionElements>
      <bpmn:incoming>f_start_confirm</bpmn:incoming>
      <bpmn:outgoing>f_confirm_end</bpmn:outgoing>
    </bpmn:userTask>

    <bpmn:endEvent id="end" name="返却完了">
      <bpmn:incoming>f_confirm_end</bpmn:incoming>
    </bpmn:endEvent>

    <bpmn:sequenceFlow id="f_start_confirm" sourceRef="start" targetRef="confirmReturn" />
    <bpmn:sequenceFlow id="f_confirm_end" sourceRef="confirmReturn" targetRef="end" />
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_library_return">
    <bpmndi:BPMNPlane id="BPMNPlane_library_return" bpmnElement="library_return">
      <bpmndi:BPMNShape id="Shape_ret_start" bpmnElement="start">
        <dc:Bounds x="100" y="122" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="103" y="166" width="30" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_confirmReturn" bpmnElement="confirmReturn">
        <dc:Bounds x="200" y="100" width="130" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_ret_end" bpmnElement="end">
        <dc:Bounds x="400" y="122" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="388" y="166" width="60" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>

      <bpmndi:BPMNEdge id="Edge_f_start_confirm" bpmnElement="f_start_confirm">
        <di:waypoint x="136" y="140" />
        <di:waypoint x="200" y="140" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_confirm_end" bpmnElement="f_confirm_end">
        <di:waypoint x="330" y="140" />
        <di:waypoint x="400" y="140" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

export const LIBRARY_UNSUPPORTED_SCRIPT_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  id="Definitions_library_unsupported_script"
  targetNamespace="urn:f4ah6o:bpms:library">

  <bpmn:process id="library_unsupported_script" name="未対応要素の例（ScriptTask拒否）" isExecutable="true">
    <bpmn:startEvent id="start" name="開始">
      <bpmn:outgoing>f_start_script</bpmn:outgoing>
    </bpmn:startEvent>

    <bpmn:scriptTask id="autoCatalogScript" name="蔵書スクリプト自動実行">
      <bpmn:incoming>f_start_script</bpmn:incoming>
      <bpmn:outgoing>f_script_end</bpmn:outgoing>
    </bpmn:scriptTask>

    <bpmn:endEvent id="end" name="終了">
      <bpmn:incoming>f_script_end</bpmn:incoming>
    </bpmn:endEvent>

    <bpmn:sequenceFlow id="f_start_script" sourceRef="start" targetRef="autoCatalogScript" />
    <bpmn:sequenceFlow id="f_script_end" sourceRef="autoCatalogScript" targetRef="end" />
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_library_unsupported_script">
    <bpmndi:BPMNPlane id="BPMNPlane_library_unsupported_script" bpmnElement="library_unsupported_script">
      <bpmndi:BPMNShape id="Shape_unsup_start" bpmnElement="start">
        <dc:Bounds x="100" y="122" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="103" y="166" width="30" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_autoCatalogScript" bpmnElement="autoCatalogScript">
        <dc:Bounds x="200" y="100" width="160" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Shape_unsup_end" bpmnElement="end">
        <dc:Bounds x="430" y="122" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="433" y="166" width="30" height="16" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>

      <bpmndi:BPMNEdge id="Edge_f_start_script" bpmnElement="f_start_script">
        <di:waypoint x="136" y="140" />
        <di:waypoint x="200" y="140" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Edge_f_script_end" bpmnElement="f_script_end">
        <di:waypoint x="360" y="140" />
        <di:waypoint x="430" y="140" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

export const BUILTIN_DEFINITIONS = [
  {
    key: "library-batch-reservation",
    file: "examples/library-batch-reservation.bpmn",
    processId: "library_batch_reservation",
    title: "上下巻の一括予約（要修正ループ・並列確保・PT10S模擬通知・貸出）",
    description:
      "予約申込 → 窓口確認 → XOR(要修正/受付) → 並列(上巻・下巻の確保) → 合流 → 模擬通知待機(PT10S) → 用意完了案内 → 窓口貸出 → 完了",
    deployable: true,
    defaultAutoDeploy: true,
    xml: LIBRARY_BATCH_RESERVATION_XML,
  },
  {
    key: "library-reservation",
    file: "examples/library-reservation.bpmn",
    processId: "library_reservation",
    title: "通常予約（延滞判定・在庫区分分岐・窓口貸出）",
    description:
      "予約受付確認 → 延滞確認(延滞ありは受付不可) → 在庫区分(local/remote/onLoan) → 資料確保 → 窓口貸出 → 完了",
    deployable: true,
    defaultAutoDeploy: false,
    xml: LIBRARY_RESERVATION_XML,
  },
  {
    key: "library-return",
    file: "examples/library-return.bpmn",
    processId: "library_return",
    title: "返却受付（最小例：開始 → 返却確認 → 完了）",
    description: "窓口職員が返却を確認して完了する最小ワークフロー",
    deployable: true,
    defaultAutoDeploy: false,
    xml: LIBRARY_RETURN_XML,
  },
  {
    key: "library-unsupported-script",
    file: "examples/library-unsupported-script.bpmn",
    processId: "library_unsupported_script",
    title: "【配備拒否例】未対応要素（ScriptTask含む）",
    description:
      "配備拒否の動作確認用サンプルです。未対応の ScriptTask に対して要素ID・理由・修正案を表示し、配備を拒否します（初期配備されません）。",
    deployable: false,
    defaultAutoDeploy: false,
    xml: LIBRARY_UNSUPPORTED_SCRIPT_XML,
  },
];
