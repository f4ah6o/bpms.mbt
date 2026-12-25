import{p as re,v as ht,l as wt,e as _t,r as vt,a as kt,d as St}from"./vendor-bpmn-BelqZIeE.js";import{_ as Bt}from"./bpms-core-HMGp07ru.js";(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const o of document.querySelectorAll('link[rel="modulepreload"]'))n(o);new MutationObserver(o=>{for(const s of o)if(s.type==="childList")for(const r of s.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&n(r)}).observe(document,{childList:!0,subtree:!0});function t(o){const s={};return o.integrity&&(s.integrity=o.integrity),o.referrerPolicy&&(s.referrerPolicy=o.referrerPolicy),o.crossOrigin==="use-credentials"?s.credentials="include":o.crossOrigin==="anonymous"?s.credentials="omit":s.credentials="same-origin",s}function n(o){if(o.ep)return;o.ep=!0;const s=t(o);fetch(o.href,s)}})();const ze={startEvent:"StartEvent",endEvent:"EndEvent",userTask:"UserTask",exclusiveGateway:"ExclusiveGateway",parallelGateway:"ParallelGateway",intermediateCatchEvent:"IntermediateCatchEvent",scriptTask:"ScriptTask",serviceTask:"ServiceTask",sendTask:"SendTask",receiveTask:"ReceiveTask",manualTask:"ManualTask",businessRuleTask:"BusinessRuleTask",task:"Task",inclusiveGateway:"InclusiveGateway",eventBasedGateway:"EventBasedGateway",complexGateway:"ComplexGateway",subProcess:"SubProcess",callActivity:"CallActivity",boundaryEvent:"BoundaryEvent",intermediateThrowEvent:"IntermediateThrowEvent"};function De(i){return String(i??"").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&")}function we(i){const e={},t=/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;let n;for(;(n=t.exec(i))!==null;)e[n[1]]=De(n[2]??n[3]??"");return e}function It(i){const e=String(i??"").trim(),t=/^PT([1-9]\d*)([SMH])$/.exec(e);if(!t)return 0;const n=Number(t[1]),o=t[2];return o==="S"?n*1e3:o==="M"?n*6e4:o==="H"?n*36e5:0}function Et(i){const t=/<(?:[\w-]+:)?process\b([^>]*)>/i.exec(i);if(!t)return null;const n=we(t[1]),o=t.index+t[0].length,s=/<\/(?:[\w-]+:)?process\s*>/i,r=i.slice(o),a=s.exec(r),c=a?r.slice(0,a.index):r;return{attrs:n,body:c}}function Ue(i){const e=Et(i);if(!e)return{process_id:"",name:"",is_executable:!1,nodes:[],flows:[]};const{attrs:t,body:n}=e,o=[],s=[],r=Object.keys(ze).join("|"),a=new RegExp(`<(?:[\\w-]+:)?(${r})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w-]+:)?\\1\\s*>)`,"g");let c;for(;(c=a.exec(n))!==null;){const m=c[1],p=we(c[2]??""),u=c[3]??"",_=ze[m]??m;let w="",x="";const h=/<(?:[\w-]+:)?work\b([^>]*?)\/?>/.exec(u);if(h){const k=we(h[1]);w=k.candidateRole??"",x=k.formRef??""}let v=0;if(_==="IntermediateCatchEvent"){const k=/<(?:[\w-]+:)?timeDuration\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?timeDuration\s*>/.exec(u);k&&(v=It(De(k[1])))}o.push({id:p.id??"",kind:_,name:p.name??p.id??"",candidate_role:w,form_ref:x,default_flow:p.default??"",timer_duration_ms:v})}const l=/<(?:[\w-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?sequenceFlow\s*>)/g,d=new Set(o.map(m=>m.default_flow).filter(Boolean));for(;(c=l.exec(n))!==null;){const m=we(c[1]??""),p=c[2]??"";let u="";const _=/<(?:[\w-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?conditionExpression\s*>/.exec(p);_&&(u=De(_[1]).trim());const w=m.id??"";s.push({id:w,source:m.sourceRef??"",target:m.targetRef??"",condition_expr:u,is_default:d.has(w)})}return{process_id:t.id??"",name:t.name??t.id??"",is_executable:String(t.isExecutable??"").toLowerCase()==="true",nodes:o,flows:s}}function xt(i){var a;let e;const t=[];try{e=re(i)}catch(c){return{ok:!1,doc:null,ir:Ue(i),bpmnDiagnostics:[{element_id:"",code:((a=c==null?void 0:c.diagnostic)==null?void 0:a.code)??"xml-parse-error",reason:(c==null?void 0:c.message)??"Failed to parse BPMN XML",fix:"Check BPMN 2.0 XML syntax and namespaces"}]}}const n=ht(e)??[];for(const c of n)c.severity==="error"&&t.push({element_id:c.element_id??c.id??"",code:c.code??"bpmn-semantics",reason:c.message??"BPMN semantic error",fix:"Fix the BPMN semantic violation reported by @f12o/bpmn"});const s=(wt(e)??[]).filter(c=>c.severity!=="error"),r=Ue(i);return{ok:t.length===0,doc:e,ir:r,bpmnDiagnostics:t,warnings:s}}function Re(i,e={}){let t;try{t=_t({xml:i},e)}catch(o){return[{flow_id:"*",ok:!1,matched:!1,error:(o==null?void 0:o.message)??"Failed to evaluate BPMN expressions"}]}const n=[];for(const o of t)o.role==="conditionExpression"&&(o.status==="evaluated"&&typeof o.value=="boolean"?n.push({flow_id:o.element_id,ok:!0,matched:o.value,error:""}):n.push({flow_id:o.element_id,ok:!1,matched:!1,error:o.message||`Condition on ${o.element_id} did not evaluate to a boolean`}));return n}const Ce=[{id:"patron",label:"利用者 (patron)"},{id:"library.counter",label:"図書館窓口 (library.counter)"},{id:"library.upper",label:"上巻担当 (library.upper)"},{id:"library.lower",label:"下巻担当 (library.lower)"},{id:"admin",label:"管理者 (admin / 検証用・全ロール操作可)"}],Ke=["中央館","みどり東分館","みどり南分館"],je={"library.request@1":{id:"library.request@1",title:"上下巻 一括予約申込フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0142"},{name:"bookTitle",label:"書名（上下巻セット）",type:"text",required:!0,defaultValue:"森の図書館学入門（上・下）"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Ke,defaultValue:"中央館"},{name:"requestNote",label:"申込メモ",type:"text",required:!1,defaultValue:"上下巻そろってから受取希望"}]},"library.review@1":{id:"library.review@1",title:"窓口確認フォーム",fields:[{name:"reviewDecision",label:"受付判定",type:"select",required:!0,options:["accept","revise"],defaultValue:"accept"},{name:"revisionReason",label:"訂正理由・確認メモ",type:"text",required:!1,defaultValue:"利用者番号・書誌情報を確認済み"}]},"library.upper@1":{id:"library.upper@1",title:"上巻 確保フォーム",fields:[{name:"upperVolumeReady",label:"上巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"upperShelfCode",label:"上巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-1"},{name:"upperNote",label:"上巻 確保メモ",type:"text",required:!1,defaultValue:"中央館2階書架より確保"}]},"library.lower@1":{id:"library.lower@1",title:"下巻 確保フォーム",fields:[{name:"lowerVolumeReady",label:"下巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"lowerShelfCode",label:"下巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-2"},{name:"lowerNote",label:"下巻 確保メモ",type:"text",required:!1,defaultValue:"みどり東分館より連絡便で確保"}]},"library.notify@1":{id:"library.notify@1",title:"用意完了案内フォーム",fields:[{name:"noticeChannel",label:"案内方法（模擬）",type:"select",required:!0,options:["窓口掲示","電話連絡","マイページ表示"],defaultValue:"マイページ表示"},{name:"holdShelfNo",label:"予約棚番号",type:"text",required:!0,defaultValue:"R-12"}]},"library.checkout@1":{id:"library.checkout@1",title:"窓口貸出フォーム",fields:[{name:"checkoutVerified",label:"利用者カード提示を確認",type:"boolean",required:!0,defaultValue:!0},{name:"loanDays",label:"貸出期間（日・整数）",type:"integer",required:!0,defaultValue:14},{name:"checkoutNote",label:"貸出メモ",type:"text",required:!1,defaultValue:"上下巻2冊を貸出処理済み"}]},"library.standard_request@1":{id:"library.standard_request@1",title:"通常予約 受付確認フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0288"},{name:"bookTitle",label:"書名",type:"text",required:!0,defaultValue:"星めぐりの植物図鑑"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Ke,defaultValue:"中央館"},{name:"hasOverdue",label:"延滞資料あり",type:"boolean",required:!0,defaultValue:!1},{name:"stock",label:"在庫区分",type:"select",required:!0,options:["local","remote","onLoan"],defaultValue:"local"}]},"library.fulfill@1":{id:"library.fulfill@1",title:"資料確保フォーム",fields:[{name:"itemSecured",label:"資料を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"fulfillNote",label:"確保メモ",type:"text",required:!1,defaultValue:"予約棚へ回送済み"}]},"library.return@1":{id:"library.return@1",title:"返却確認フォーム",fields:[{name:"bookTitle",label:"返却書名",type:"text",required:!0,defaultValue:"水辺の建築スケッチ"},{name:"conditionOk",label:"汚破損なしを確認",type:"boolean",required:!0,defaultValue:!0},{name:"returnNote",label:"返却メモ",type:"text",required:!1,defaultValue:"通常返却完了"}]}},Q=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,Mt=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,Rt=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,st=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,rt=[{key:"library-batch-reservation",file:"examples/library-batch-reservation.bpmn",processId:"library_batch_reservation",title:"上下巻の一括予約（要修正ループ・並列確保・PT10S模擬通知・貸出）",description:"予約申込 → 窓口確認 → XOR(要修正/受付) → 並列(上巻・下巻の確保) → 合流 → 模擬通知待機(PT10S) → 用意完了案内 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!0,xml:Q},{key:"library-reservation",file:"examples/library-reservation.bpmn",processId:"library_reservation",title:"通常予約（延滞判定・在庫区分分岐・窓口貸出）",description:"予約受付確認 → 延滞確認(延滞ありは受付不可) → 在庫区分(local/remote/onLoan) → 資料確保 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!1,xml:Mt},{key:"library-return",file:"examples/library-return.bpmn",processId:"library_return",title:"返却受付（最小例：開始 → 返却確認 → 完了）",description:"窓口職員が返却を確認して完了する最小ワークフロー",deployable:!0,defaultAutoDeploy:!1,xml:Rt},{key:"library-unsupported-script",file:"examples/library-unsupported-script.bpmn",processId:"library_unsupported_script",title:"【配備拒否例】未対応要素（ScriptTask含む）",description:"配備拒否の動作確認用サンプルです。未対応の ScriptTask に対して要素ID・理由・修正案を表示し、配備を拒否します（初期配備されません）。",deployable:!1,defaultAutoDeploy:!1,xml:st}],at="bpms_mbt_v1",_e=2,ct="bpms-mbt-sync",We="bpms_mbt_selftest_v2",Pt="bpms-selftest-v2",Se="bpms.mbt/backup@1",$t="bpms.mbt/legacy-archive@1",W="migration_v2",Ee="previous-sample-fingerprint-match",Nt="7d040ce51b47da6a70ce6be9ed89fe59d13ab53295ebc12293c14164d2747438",ie=Object.freeze(["definitions","instances","workItems","timers","receipts","journal"]),ue=Object.freeze([...ie,"meta","archivedLegacy"]),dt=Object.freeze({definitions:"definitionVersionId",instances:"instance_id",workItems:"key",timers:"key",receipts:"key",journal:"key",meta:"key",archivedLegacy:"key"});function O(){return{definitions:0,instances:0,workItems:0,timers:0,receipts:0,journal:0}}function ce(){return{definitions:[],instances:[],workItems:[],timers:[],receipts:[],journal:[]}}function H(i,e,t=void 0){const n=new Error(e);return n.code=i,t!==void 0&&(n.details=t),n}function de(i){return i!==null&&typeof i=="object"&&!Array.isArray(i)}function te(i){const e=ne(i??null);let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0).toString(16).padStart(8,"0")+":"+e.length}async function le(i){var o;if(typeof i!="string")throw new TypeError("Expected raw XML string for SHA-256 calculation");const e=(o=globalThis.crypto)==null?void 0:o.subtle;if(!e||typeof e.digest!="function")throw H("crypto-unavailable","Web Crypto subtle.digest is required for SHA-256 verification");const t=new TextEncoder().encode(i),n=await e.digest("SHA-256",t);return Array.from(new Uint8Array(n)).map(s=>s.toString(16).padStart(2,"0")).join("")}function Te(i){if(i===void 0)return new Set([Nt]);const e=new Set;for(const t of i)typeof t=="string"&&/^[0-9a-f]{64}$/i.test(t.trim())&&e.add(t.trim().toLowerCase());return e}function Z(i,e){if(!de(e))return;const t=dt[i];if(!t)return;const n=e[t];return typeof n=="string"&&n.length>0?n:void 0}function Dt(i,e){return`${i}::${e}`}function ne(i){if(i===null||typeof i!="object")return JSON.stringify(i);if(Array.isArray(i))return`[${i.map(ne).join(",")}]`;const e=Object.keys(i).sort(),t=[];for(const n of e)i[n]!==void 0&&t.push(`${JSON.stringify(n)}:${ne(i[n])}`);return`{${t.join(",")}}`}function fe(i){const e=(i.definitions??[]).map(a=>`${a.definitionVersionId}:${typeof a.xml=="string"?te(a.xml):"non-string"}`).sort(),t=(i.instances??[]).map(a=>`${a.instance_id}:${a.revision}:${a.definition_version_id}`).sort(),n=(i.workItems??[]).map(a=>`${a.key??`${a.instance_id}::${a.activation_id}`}:${a.status}:${a.assignee??""}`).sort(),o=(i.timers??[]).map(a=>`${a.key??`${a.instance_id}::${a.timer_id}`}:${a.status}:${a.due_at_ms}`).sort(),s=(i.receipts??[]).map(a=>a.key??`${a.instanceId}::${a.commandId}`).sort(),r=(i.journal??[]).map(a=>a.key??`${a.instance_id}::${String(a.revision).padStart(8,"0")}`).sort();return te({defIds:e,insts:t,workKeys:n,timerKeys:o,receiptKeys:s,journalKeys:r})}async function Ve(i){const e=new Map,t=new Set;for(const n of i??[]){const o=Z("definitions",n);if(!o)continue;if(typeof n.xml!="string"){t.add(o);continue}const s=await le(n.xml);e.set(o,s)}return{digestByDefId:e,unverifiableIds:t}}function Fe(i,e,t,n=new Set){const o=new Set,s=new Set,r=ce(),a=ce(),c=O(),l=[];for(const d of i.definitions??[]){const m=Z("definitions",d);if(!m){l.push("Skipping definition without valid definitionVersionId");continue}if(n.has(m)){l.push(`Definition ${m} has non-string xml; preserved in active store`),a.definitions.push(d);continue}const p=e.get(m);p&&t.has(p)?(o.add(m),r.definitions.push(d),c.definitions+=1):a.definitions.push(d)}for(const d of i.instances??[]){const m=Z("instances",d);if(!m){l.push("Instance record missing valid instance_id; preserved"),a.instances.push(d);continue}typeof d.definition_version_id=="string"&&o.has(d.definition_version_id)?(s.add(m),r.instances.push(d),c.instances+=1):a.instances.push(d)}for(const d of i.workItems??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.workItems.push(d),c.workItems+=1):a.workItems.push(d);for(const d of i.timers??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.timers.push(d),c.timers+=1):a.timers.push(d);for(const d of i.receipts??[])typeof d.instanceId=="string"&&s.has(d.instanceId)?(r.receipts.push(d),c.receipts+=1):a.receipts.push(d);for(const d of i.journal??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.journal.push(d),c.journal+=1):a.journal.push(d);return{quarantinedDefIds:o,quarantinedInstanceIds:s,archivedRecords:r,activeRecords:a,archivedCounts:c,warnings:l}}function Lt(i){const e=[],t=[],n=i==null?void 0:i.instance_id;if(typeof n!="string"||!n)return{workItems:e,timers:t};if(Array.isArray(i.work_items))for(const o of i.work_items){if(!de(o))continue;const s=o.activation_id??o.work_item_id??o.id??o.key;if(typeof s!="string"||!s)continue;const r=typeof o.key=="string"&&o.key.length>0?o.key:`${n}::${s}`;e.push({...structuredClone(o),key:r,instance_id:typeof o.instance_id=="string"?o.instance_id:n})}if(Array.isArray(i.timers))for(const o of i.timers){if(!de(o))continue;const s=o.timer_id??o.timerId??o.id??o.key;if(typeof s!="string"||!s)continue;const r=typeof o.key=="string"&&o.key.length>0?o.key:`${n}::${s}`;t.push({...structuredClone(o),key:r,instance_id:typeof o.instance_id=="string"?o.instance_id:n})}return{workItems:e,timers:t}}function lt({initialDef:i,initialDigest:e,existingDefinitions:t,existingDigestByDefId:n}){if(!i)return{action:"none",definition:null};const o=i.definitionVersionId;if(typeof o!="string"||!o)throw H("invalid-initial-definition","Initial definition is missing definitionVersionId");for(const m of t){const p=m.definitionVersionId;if(n.get(p)===e)return{action:"skip-existing-digest",definition:m}}const s=new Set(t.map(m=>m.definitionVersionId));if(!s.has(o))return{action:"deploy",definition:structuredClone(i)};const r=i.processId||"library_batch_reservation";let a=(typeof i.version=="number"?i.version:1)+1;const c=e.slice(0,8);let l=`${r}@v${a}-${c}`;for(;s.has(l);)a+=1,l=`${r}@v${a}-${c}`;return{action:"deploy-renamed",definition:{...structuredClone(i),definitionVersionId:l,version:a},collidedWithId:o}}function qe(i,e=Date.now(),t=Ee){const n=[];for(const o of ie)for(const s of i[o]??[]){const r=Z(o,s);r&&n.push({key:Dt(o,r),store:o,record:structuredClone(s),archivedAtMs:e,reason:t})}return n}function Oe(i){const e=O();let t=0;for(const n of i??[])n&&typeof n.store=="string"&&n.store in e&&(e[n.store]+=1,t+=1);return{total:t,counts:e}}function mt(i,e=Date.now()){const t=Oe(i),n={format:$t,exportedAtMs:e,total:t.total,counts:t.counts,...ce()};for(const o of i??[])o&&typeof o.store=="string"&&o.store in n&&n[o.store].push(structuredClone(o.record));return n}async function Le(i,e,{currentArchivedKeys:t=new Set,testLegacyDigests:n=void 0,conflictPolicy:o="keep-existing"}={}){const s=[],r=[],a=[],c=[],l=[];if(!de(i))return{ok:!1,format:null,errors:["Backup payload must be a JSON object"],warnings:r,counts:O(),legacyArchiveCounts:O(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};i.format!==Se&&s.push(`Invalid backup format (expected ${Se})`);for(const y of["definitions","instances","receipts","journal"])Array.isArray(i[y])||s.push(`Missing or invalid required array "${y}"`);for(const y of["workItems","timers"])i[y]!==void 0&&!Array.isArray(i[y])&&s.push(`Invalid optional array "${y}"`);if(s.length>0)return{ok:!1,format:i.format??null,errors:s,warnings:r,counts:O(),legacyArchiveCounts:O(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};const d=ce();for(const y of ie){const N=Array.isArray(i[y])?i[y]:[],M=new Map;for(let P=0;P<N.length;P+=1){const T=N[P];if(!de(T)){s.push(`${y}[${P}] must be a plain object`);continue}const S=structuredClone(T);y==="receipts"&&!S.key&&S.instanceId&&S.commandId&&(S.key=`${S.instanceId}::${S.commandId}`),y==="journal"&&!S.key&&S.instance_id&&typeof S.revision=="number"&&(S.key=`${S.instance_id}::${String(S.revision).padStart(8,"0")}`);const j=Z(y,S);if(!j){s.push(`${y}[${P}] is missing string primary key "${dt[y]}"`);continue}if(y==="definitions"&&typeof S.xml!="string"){s.push(`definitions[${P}] (${j}) is missing string "xml"`);continue}if(y==="instances"&&typeof S.definition_version_id!="string"){s.push(`instances[${P}] (${j}) is missing string "definition_version_id"`);continue}if(y==="receipts"&&(typeof S.instanceId!="string"||typeof S.commandId!="string")){s.push(`receipts[${P}] (${j}) must include string "instanceId" and "commandId"`);continue}if(y==="journal"&&typeof S.instance_id!="string"){s.push(`journal[${P}] (${j}) is missing string "instance_id"`);continue}if((y==="workItems"||y==="timers")&&typeof S.instance_id!="string"){s.push(`${y}[${P}] (${j}) is missing string "instance_id"`);continue}const z=ne(S);if(M.has(j)){M.get(j)===z?a.push({store:y,id:j,kind:"identical-in-bundle"}):s.push(`Conflicting duplicate records in bundle for ${y} key "${j}"`);continue}M.set(j,z),d[y].push(S)}}if(s.length>0)return{ok:!1,format:i.format,errors:s,warnings:r,counts:O(),legacyArchiveCounts:O(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};const m=new Set(d.workItems.map(y=>y.key)),p=new Set(d.timers.map(y=>y.key));for(const y of d.instances){const N=Lt(y);for(const M of N.workItems)m.has(M.key)||(m.add(M.key),d.workItems.push(M));for(const M of N.timers)p.has(M.key)||(p.add(M.key),d.timers.push(M))}const u=new Set([...d.definitions.map(y=>y.definitionVersionId),...((e==null?void 0:e.definitions)??[]).map(y=>y.definitionVersionId)]);for(const y of d.instances)u.has(y.definition_version_id)||(l.push({store:"instances",id:y.instance_id,missingDefinitionVersionId:y.definition_version_id}),r.push(`Instance "${y.instance_id}" references missing definition "${y.definition_version_id}"`));const _=Te(n),{digestByDefId:w,unverifiableIds:x}=await Ve(d.definitions),h=Fe(d,w,_,x);r.push(...h.warnings);const v=ce(),k=O();let $=0;for(const y of ie){const N=new Map;for(const M of(e==null?void 0:e[y])??[]){const P=Z(y,M);P&&N.set(P,M)}for(const M of h.activeRecords[y]){const P=Z(y,M);if(P)if(N.has(P)){const T=N.get(P);ne(T)===ne(M)?($+=1,a.push({store:y,id:P,kind:"already-present"})):(c.push({store:y,id:P}),o==="overwrite"&&(v[y].push(M),k[y]+=1))}else v[y].push(M),k[y]+=1}}const F=qe(h.archivedRecords,Date.now(),Ee),R=[],C=O();for(const y of F){if(t.has(y.key)){a.push({store:"archivedLegacy",id:y.key,kind:"already-archived"});continue}R.push(y),C[y.store]+=1}return{ok:!0,format:i.format,errors:s,warnings:r,counts:k,legacyArchiveCounts:C,unchangedCount:$,duplicates:a,conflicts:c,missingReferences:l,plan:{activeUpserts:v,archiveEntries:R,quarantinedDefIds:[...h.quarantinedDefIds],quarantinedInstanceIds:[...h.quarantinedInstanceIds]}}}class At{constructor(){this.definitions=new Map,this.instances=new Map,this.workItems=new Map,this.timers=new Map,this.receipts=new Map,this.journal=new Map,this.meta=new Map,this.archivedLegacy=new Map}async open(){return this}close(){}notify(){}onSync(){return()=>{}}async putDefinition(e){return this.definitions.set(e.definitionVersionId,structuredClone(e)),e}async getDefinition(e){const t=this.definitions.get(e);return t?structuredClone(t):null}async deleteDefinition(e){this.definitions.delete(e)}async listDefinitions(){return Array.from(this.definitions.values()).map(e=>structuredClone(e)).sort((e,t)=>(t.deployedAtMs??0)-(e.deployedAtMs??0))}async getInstance(e){const t=this.instances.get(e);return t?structuredClone(t):null}async listInstances(){return Array.from(this.instances.values()).map(e=>structuredClone(e)).sort((e,t)=>(t.updated_at_ms??0)-(e.updated_at_ms??0))}async listWorkItems({role:e=null,status:t=null}={}){return Array.from(this.workItems.values()).filter(n=>(!e||e==="admin"||n.candidate_role===e)&&(!t||n.status===t)).map(n=>structuredClone(n)).sort((n,o)=>(o.created_at_ms??0)-(n.created_at_ms??0))}async listPendingTimers(e=1/0){return Array.from(this.timers.values()).filter(t=>t.status==="pending"&&t.due_at_ms<=e).map(t=>structuredClone(t)).sort((t,n)=>t.due_at_ms-n.due_at_ms||t.timer_id.localeCompare(n.timer_id))}async getReceipt(e,t){const n=`${e}::${t}`,o=this.receipts.get(n);return o?structuredClone(o):null}async getJournal(e){return Array.from(this.journal.values()).filter(t=>t.instance_id===e).map(t=>structuredClone(t)).sort((t,n)=>t.revision-n.revision)}async getMeta(e){const t=this.meta.get(e);return t?structuredClone(t):null}async putMeta(e){return this.meta.set(e.key,structuredClone(e)),e}async _readActiveSnapshot(){return{definitions:Array.from(this.definitions.values()).map(e=>structuredClone(e)),instances:Array.from(this.instances.values()).map(e=>structuredClone(e)),workItems:Array.from(this.workItems.values()).map(e=>structuredClone(e)),timers:Array.from(this.timers.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e)),journal:Array.from(this.journal.values()).map(e=>structuredClone(e))}}async runMigration({initialDefinition:e=null,testLegacyDigests:t=void 0}={}){var u,_;const n=await this.getMeta(W);if((n==null?void 0:n.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:n.archivedCounts??O(),initialDeployAction:"already-completed"};const o=await this._readActiveSnapshot(),s=Te(t),{digestByDefId:r,unverifiableIds:a}=await Ve(o.definitions),c=Fe(o,r,s,a);let l={action:"none",definition:null};if(e&&!(n!=null&&n.initialDeployDone)){const w=await le(e.xml);l=lt({initialDef:e,initialDigest:w,existingDefinitions:c.activeRecords.definitions,existingDigestByDefId:r})}const d=Date.now(),m=qe(c.archivedRecords,d,Ee);for(const w of m)this.archivedLegacy.set(w.key,w);for(const w of c.archivedRecords.definitions)this.definitions.delete(w.definitionVersionId);for(const w of c.archivedRecords.instances)this.instances.delete(w.instance_id);for(const w of c.archivedRecords.workItems)this.workItems.delete(w.key);for(const w of c.archivedRecords.timers)this.timers.delete(w.key);for(const w of c.archivedRecords.receipts)this.receipts.delete(w.key??`${w.instanceId}::${w.commandId}`);for(const w of c.archivedRecords.journal)this.journal.delete(w.key??`${w.instance_id}::${String(w.revision).padStart(8,"0")}`);(l.action==="deploy"||l.action==="deploy-renamed")&&this.definitions.set(l.definition.definitionVersionId,structuredClone(l.definition));const p={key:W,status:"completed",schemaVersion:_e,initialDeployDone:!0,migratedAtMs:d,archivedCounts:c.archivedCounts,initialDefinitionVersionId:((u=l.definition)==null?void 0:u.definitionVersionId)??null};return this.meta.set(W,p),{migrated:!0,alreadyCompleted:!1,archivedCounts:c.archivedCounts,initialDeployAction:l.action,initialDefinitionVersionId:((_=l.definition)==null?void 0:_.definitionVersionId)??null}}async getArchivedSummary(){return Oe(Array.from(this.archivedLegacy.values()))}async exportArchivedLegacy(){return mt(Array.from(this.archivedLegacy.values()))}async purgeArchivedLegacy(){const e=this.archivedLegacy.size;return this.archivedLegacy.clear(),{purged:e}}async commitPlan({instanceId:e,commandId:t,payloadHash:n,expectedRevision:o,nextInstance:s,journalEntry:r,response:a}){const c=`${e}::${t}`,l=this.receipts.get(c);if(l)return l.payloadHash!==n?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${t} reused with different payload`}:{ok:!0,replayed:!0,response:structuredClone(l.response)};const d=this.instances.get(e),m=d?d.revision:0;if(m!==o)return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${o}, actual ${m}`};this.instances.set(e,structuredClone(s));for(const[p,u]of this.workItems.entries())u.instance_id===e&&this.workItems.delete(p);for(const p of s.work_items){const u=`${e}::${p.activation_id}`;this.workItems.set(u,{...structuredClone(p),key:u})}for(const[p,u]of this.timers.entries())u.instance_id===e&&this.timers.delete(p);for(const p of s.timers){const u=`${e}::${p.timer_id}`;this.timers.set(u,{...structuredClone(p),key:u})}if(r){const p=`${e}::${String(r.revision).padStart(8,"0")}`;this.journal.set(p,{...structuredClone(r),key:p})}return this.receipts.set(c,{key:c,instanceId:e,commandId:t,payloadHash:n,state:"completed",response:structuredClone(a)}),{ok:!0,replayed:!1,response:structuredClone(a)}}async exportBackup(){return{format:Se,exportedAtMs:Date.now(),definitions:await this.listDefinitions(),instances:await this.listInstances(),journal:Array.from(this.journal.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e))}}async inspectBackup(e,t={}){const n=await this._readActiveSnapshot(),o=new Set(this.archivedLegacy.keys());return Le(e,n,{currentArchivedKeys:o,testLegacyDigests:t.testLegacyDigests})}async importBackup(e,t={}){const n=await this.inspectBackup(e,t);if(!n.ok)throw H("invalid-backup",n.errors.join("; "),n);const{activeUpserts:o,archiveEntries:s}=n.plan;for(const r of o.definitions)this.definitions.set(r.definitionVersionId,structuredClone(r));for(const r of o.instances){this.instances.set(r.instance_id,structuredClone(r));for(const[a,c]of this.workItems.entries())c.instance_id===r.instance_id&&this.workItems.delete(a);for(const[a,c]of this.timers.entries())c.instance_id===r.instance_id&&this.timers.delete(a)}for(const r of o.workItems)this.workItems.set(r.key,structuredClone(r));for(const r of o.timers)this.timers.set(r.key,structuredClone(r));for(const r of o.receipts)this.receipts.set(r.key,structuredClone(r));for(const r of o.journal)this.journal.set(r.key,structuredClone(r));for(const r of s)this.archivedLegacy.set(r.key,structuredClone(r));return{definitions:n.counts.definitions,instances:n.counts.instances,journal:n.counts.journal,archivedDefinitions:n.legacyArchiveCounts.definitions,archivedInstances:n.legacyArchiveCounts.instances,unchangedCount:n.unchangedCount,conflicts:n.conflicts.length}}async clearAll(){this.definitions.clear(),this.instances.clear(),this.workItems.clear(),this.timers.clear(),this.receipts.clear(),this.journal.clear(),this.meta.clear(),this.archivedLegacy.clear()}}function U(i){return JSON.parse(Bt(JSON.stringify(i)))}function be(i,e){const t=[...new Set((i.tokens??[]).map(n=>n.node_id))];return{...i,active_nodes:t,variables:structuredClone(e??{})}}function ge(i){return typeof crypto<"u"&&crypto.randomUUID?`${i}-${crypto.randomUUID().slice(0,8)}`:`${i}-${Math.random().toString(36).slice(2,10)}`}const Ct=new Set(["svg","g","defs","marker","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","title","desc","clipPath","linearGradient","radialGradient","stop"]);function jt(i){const e=String(i??"").replace(/[\u0000-\u0020]+/g,"").toLowerCase();return e.startsWith("javascript:")||e.startsWith("vbscript:")||e.startsWith("data:")}function Xe(i){const e=String(i??"");if(typeof DOMParser<"u"&&typeof XMLSerializer<"u")try{const t=new DOMParser().parseFromString(e,"image/svg+xml"),n=t.documentElement;if(n&&n.nodeName.toLowerCase()==="svg"&&!t.querySelector("parsererror")){const o=s=>{for(const r of Array.from(s.children)){const a=r.localName||r.nodeName;if(!Ct.has(a)){r.remove();continue}for(const c of Array.from(r.attributes)){const l=c.name.toLowerCase();if(l.startsWith("on")){r.removeAttribute(c.name);continue}if(l==="style"&&/(?:url\s*\(|@import|expression\s*\()/i.test(c.value)){r.removeAttribute(c.name);continue}(l==="href"||l==="xlink:href"||l==="src")&&jt(c.value)&&r.removeAttribute(c.name)}o(r)}};for(const s of Array.from(n.attributes))s.name.toLowerCase().startsWith("on")&&n.removeAttribute(s.name);return o(n),new XMLSerializer().serializeToString(n)}}catch{}return e.replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*\/?>/gi,"").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*'|[^\s>]*(?:javascript|vbscript|data):[^\s>]*)/gi,"")}class pt{constructor({store:e=new At,clock:t=()=>Date.now(),forms:n=je}={}){this.store=e,this.clock=t,this.forms=n}validateDefinition(e){const t=xt(e),n=U({op:"validate_definition",ir:t.ir}),o=[...t.bpmnDiagnostics,...n.diagnostics??[]];for(const s of t.ir.nodes)s.kind==="UserTask"&&s.form_ref&&!this.forms[s.form_ref]&&o.push({element_id:s.id,code:"unknown-form-ref",reason:`Form reference '${s.form_ref}' is not registered`,fix:`Use a registered formRef (${Object.keys(this.forms).join(", ")})`});return{ok:o.length===0,ir:t.ir,diagnostics:o,warnings:t.warnings??[]}}async prepareDefinitionRecord({xml:e,label:t="",versionNumber:n=1}){const o=this.validateDefinition(e);if(!o.ok)return{ok:!1,diagnostics:o.diagnostics,warnings:o.warnings};const s=await le(e);return{ok:!0,definition:{definitionVersionId:`${o.ir.process_id}@v${n}-${s.slice(0,8)}`,processId:o.ir.process_id,name:t||o.ir.name||o.ir.process_id,version:n,digest:s,xml:e,ir:o.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()},warnings:o.warnings}}async deployDefinition({xml:e,label:t=""}){const n=this.validateDefinition(e);if(!n.ok)return{ok:!1,diagnostics:n.diagnostics,warnings:n.warnings};const o=await le(e),s=await this.store.listDefinitions();let a=s.filter(m=>m.processId===n.ir.process_id).length+1,c=`${n.ir.process_id}@v${a}-${o.slice(0,8)}`;const l=new Set(s.map(m=>m.definitionVersionId));for(;l.has(c);)a+=1,c=`${n.ir.process_id}@v${a}-${o.slice(0,8)}`;const d={definitionVersionId:c,processId:n.ir.process_id,name:t||n.ir.name||n.ir.process_id,version:a,digest:o,xml:e,ir:n.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()};return await this.store.putDefinition(d),{ok:!0,definition:d,warnings:n.warnings}}inspectInstanceCompatibility(e,t){const n=[];if(!t)return{compatible:!1,missingDefinition:!0,missingForms:n};for(const o of e.work_items??[])o.status==="open"&&o.form_ref&&!this.forms[o.form_ref]&&n.push(o.form_ref);return{compatible:n.length===0,missingDefinition:!1,missingForms:[...new Set(n)]}}async startInstance({definitionVersionId:e,instanceId:t=ge("case"),commandId:n=ge("cmd"),actor:o="local-user",variables:s={}}){var w;const r=await this.store.getDefinition(e);if(!r)return{ok:!1,error_code:"definition-not-found",error_message:`Definition not found: ${e}`};const a=this.clock(),c=te({op:"start",definitionVersionId:e,instanceId:t,actor:o,variables:s}),l=await this.store.getReceipt(t,n);if(l)return U({op:"check_receipt",existing_state:l.state,existing_hash:l.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...l.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${n} reused with different payload`};const d=Re(r.xml,s),m=U({op:"start_instance",ir:r.ir,instance_id:t,definition_version_id:e,command_id:n,actor:o,conditions:d,observed_time_ms:a});if(!m.ok)return{ok:!1,error_code:m.error_code,error_message:m.error_message,diagnostics:((w=m.snapshot)==null?void 0:w.diagnostics)??[]};const p=be(m.snapshot,s),u={instance:p,transitions:m.transitions},_=await this.store.commitPlan({instanceId:t,commandId:n,payloadHash:c,expectedRevision:0,nextInstance:p,journalEntry:m.journal_entry,response:u});return _.ok?{ok:!0,replayed:_.replayed,..._.response}:_}async claimWorkItem({instanceId:e,activationId:t,actor:n,actorRole:o,commandId:s=ge("cmd")}){const r=te({op:"claim",instanceId:e,activationId:t,actor:n,actorRole:o}),a=await this.store.getReceipt(e,s);if(a)return U({op:"check_receipt",existing_state:a.state,existing_hash:a.payloadHash,incoming_hash:r}).status==="replay"?{ok:!0,replayed:!0,...a.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${s} reused with different payload`};const c=await this.store.getInstance(e);if(!c)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const l=this.clock(),d=U({op:"claim_work_item",snapshot:c,expected_revision:c.revision,activation_id:t,command_id:s,actor:n,actor_role:o,observed_time_ms:l});if(!d.ok)return d;const m=be(d.snapshot,c.variables??{}),p={instance:m},u=await this.store.commitPlan({instanceId:e,commandId:s,payloadHash:r,expectedRevision:c.revision,nextInstance:m,journalEntry:d.journal_entry,response:p});return u.ok?{ok:!0,replayed:u.replayed,...u.response}:u}async completeWorkItem({instanceId:e,activationId:t,actor:n,actorRole:o,input:s={},commandId:r=ge("cmd"),expectedRevision:a=null}){var d;const c=te({op:"complete",instanceId:e,activationId:t,actor:n,actorRole:o,input:s}),l=await this.store.getReceipt(e,r);if(l)return U({op:"check_receipt",existing_state:l.state,existing_hash:l.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...l.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${r} reused with different payload`};for(let m=0;m<3;m++){const p=await this.store.getInstance(e);if(!p)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const u=await this.store.getDefinition(p.definition_version_id);if(!u)return{ok:!1,error_code:"definition-missing",error_message:`Pinned definition missing: ${p.definition_version_id}`};const _=a??p.revision,w=this.clock(),x=p.work_items.find(C=>C.activation_id===t),h={...p.variables??{},...s,...x?{[`branch_${x.node_id}`]:structuredClone(s)}:{}},v=Re(u.xml,h),k=U({op:"complete_work_item",ir:u.ir,snapshot:p,expected_revision:_,activation_id:t,command_id:r,actor:n,actor_role:o,conditions:v,observed_time_ms:w});if(!k.ok){if(k.error_code==="deadline-preempted"&&(await this.tickDueTimers(),a===null))continue;return{ok:!1,error_code:k.error_code,error_message:k.error_message,diagnostics:((d=k.snapshot)==null?void 0:d.diagnostics)??[]}}const $=be(k.snapshot,h),F={instance:$,transitions:k.transitions},R=await this.store.commitPlan({instanceId:e,commandId:r,payloadHash:c,expectedRevision:_,nextInstance:$,journalEntry:k.journal_entry,response:F});if(R.ok)return{ok:!0,replayed:R.replayed,...R.response};if(!(R.error_code==="revision-conflict"&&a===null))return R}return{ok:!1,error_code:"revision-conflict",error_message:"Concurrent update conflict after retries"}}async tickDueTimers(){const e=this.clock(),t=await this.store.listPendingTimers(e),n=[];for(const o of t){const s=await this.store.getInstance(o.instance_id);if(!s)continue;const r=await this.store.getDefinition(s.definition_version_id);if(!r)continue;const a=`timer:${o.step_key}`,c=te({op:"fire_timer",timerId:o.timer_id,stepKey:o.step_key}),l=Re(r.xml,s.variables??{}),d=U({op:"fire_timer",ir:r.ir,snapshot:s,expected_revision:s.revision,timer_id:o.timer_id,command_id:a,conditions:l,observed_time_ms:e});if(!d.ok)continue;const m=be(d.snapshot,s.variables??{}),p={instance:m,transitions:d.transitions},u=await this.store.commitPlan({instanceId:o.instance_id,commandId:a,payloadHash:c,expectedRevision:s.revision,nextInstance:m,journalEntry:d.journal_entry,response:p});u.ok&&!u.replayed&&n.push({instanceId:o.instance_id,timerId:o.timer_id,stepKey:o.step_key})}return{observedTimeMs:e,fired:n}}renderDiagramSvg(e){const t=re(e);return Xe(vt(t))}renderBusinessFlowView(e){const t=re(e);return Xe(kt(t))}diffDefinitions(e,t){const n=re(e),o=re(t);return St(n,o)}}function B(i){return new Promise((e,t)=>{i.onsuccess=()=>e(i.result),i.onerror=()=>t(i.error??new Error("IndexedDB request failed"))})}function q(i){return new Promise((e,t)=>{i.oncomplete=()=>e(),i.onabort=()=>t(i.error??H("tx-aborted","IndexedDB transaction aborted")),i.onerror=()=>t(i.error??new Error("IndexedDB transaction error"))})}class ut{constructor({dbName:e=at,channelName:t=ct,onBlocked:n=null,onVersionChange:o=null}={}){var s,r;this.dbName=e,this.channelName=t,this.onBlocked=n,this.onVersionChange=o,this.dbPromise=null,this.channel=typeof BroadcastChannel<"u"?new BroadcastChannel(t):null,(r=(s=this.channel)==null?void 0:s.unref)==null||r.call(s)}open(){return this.dbPromise?this.dbPromise:(this.dbPromise=new Promise((e,t)=>{let n=!1;const o=indexedDB.open(this.dbName,_e);o.onblocked=()=>{var r;const s=H("db-blocked","他のタブで旧バージョンの接続が開いているためデータベースを更新できません。他のタブを閉じて再試行してください。");try{(r=this.onBlocked)==null||r.call(this,s)}catch{}n||(n=!0,this.dbPromise=null,t(s))},o.onupgradeneeded=s=>{const r=o.result;if(r.objectStoreNames.contains("definitions")||r.createObjectStore("definitions",{keyPath:"definitionVersionId"}),r.objectStoreNames.contains("instances")||r.createObjectStore("instances",{keyPath:"instance_id"}),!r.objectStoreNames.contains("workItems")){const c=r.createObjectStore("workItems",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_role_status",["candidate_role","status"],{unique:!1})}if(!r.objectStoreNames.contains("timers")){const c=r.createObjectStore("timers",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_status_due",["status","due_at_ms"],{unique:!1})}r.objectStoreNames.contains("receipts")||r.createObjectStore("receipts",{keyPath:"key"}),r.objectStoreNames.contains("journal")||r.createObjectStore("journal",{keyPath:"key"}).createIndex("by_instance","instance_id",{unique:!1}),r.objectStoreNames.contains("meta")||r.createObjectStore("meta",{keyPath:"key"}),r.objectStoreNames.contains("archivedLegacy")||r.createObjectStore("archivedLegacy",{keyPath:"key"}).createIndex("by_store","store",{unique:!1});const a=o.transaction;if(a){const c=a.objectStore("meta"),l=c.get(W);l.onsuccess=()=>{l.result||c.put({key:W,status:"pending",schemaVersion:_e,fromVersion:s.oldVersion??0,initialDeployDone:!1,updatedAtMs:Date.now()})}}},o.onsuccess=()=>{const s=o.result;s.onversionchange=()=>{var r;s.close(),this.dbPromise=null;try{(r=this.onVersionChange)==null||r.call(this)}catch{}},n?s.close():(n=!0,e(s))},o.onerror=()=>{const s=o.error??new Error("Failed to open IndexedDB");let r=s;(s==null?void 0:s.name)==="VersionError"&&(r=H("db-version-too-new","このブラウザにはより新しいスキーマ版のデータベースが存在するため、保護のため初期化せずに停止しました。")),n||(n=!0,this.dbPromise=null,t(r))}}),this.dbPromise)}async close(){var e;if(this.dbPromise){try{(await this.dbPromise).close()}catch{}this.dbPromise=null}try{(e=this.channel)==null||e.close()}catch{}}notify(e,t={}){var n;try{(n=this.channel)==null||n.postMessage({kind:e,detail:t,ts:Date.now()})}catch{}}onSync(e){if(!this.channel)return()=>{};const t=n=>e(n.data);return this.channel.addEventListener("message",t),()=>this.channel.removeEventListener("message",t)}async _readActiveSnapshot(e){const t=e.transaction(ie,"readonly"),n=q(t),[o,s,r,a,c,l]=await Promise.all([B(t.objectStore("definitions").getAll()),B(t.objectStore("instances").getAll()),B(t.objectStore("workItems").getAll()),B(t.objectStore("timers").getAll()),B(t.objectStore("receipts").getAll()),B(t.objectStore("journal").getAll())]);return await n,{definitions:o,instances:s,workItems:r,timers:a,receipts:c,journal:l}}async getMeta(e){const n=(await this.open()).transaction(["meta"],"readonly"),o=q(n),s=await B(n.objectStore("meta").get(e));return await o,s??null}async runMigration({initialDefinition:e=null,testLegacyDigests:t=void 0,beforeCommitHook:n=null}={}){var r,a;const o=await this.open(),s=Te(t);for(let c=0;c<3;c+=1){const l=await this.getMeta(W);if((l==null?void 0:l.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:l.archivedCounts??O(),initialDeployAction:"already-completed",initialDefinitionVersionId:l.initialDefinitionVersionId??null};const d=await this._readActiveSnapshot(o),m=fe(d),{digestByDefId:p,unverifiableIds:u}=await Ve(d.definitions),_=Fe(d,p,s,u);let w={action:"none",definition:null};if(e&&!(l!=null&&l.initialDeployDone)){const I=await le(e.xml);w=lt({initialDef:e,initialDigest:I,existingDefinitions:_.activeRecords.definitions,existingDigestByDefId:p})}const x=Date.now(),h=qe(_.archivedRecords,x,Ee),v=o.transaction(ue,"readwrite"),k=q(v),$=v.objectStore("meta"),F=v.objectStore("definitions"),R=v.objectStore("instances"),C=v.objectStore("workItems"),y=v.objectStore("timers"),N=v.objectStore("receipts"),M=v.objectStore("journal"),P=v.objectStore("archivedLegacy"),T=await B($.get(W));if((T==null?void 0:T.status)==="completed")return await k,{migrated:!1,alreadyCompleted:!0,archivedCounts:T.archivedCounts??O(),initialDeployAction:"already-completed",initialDefinitionVersionId:T.initialDefinitionVersionId??null};const[S,j,z,ee,xe,pe]=await Promise.all([B(F.getAll()),B(R.getAll()),B(C.getAll()),B(y.getAll()),B(N.getAll()),B(M.getAll())]);if(fe({definitions:S,instances:j,workItems:z,timers:ee,receipts:xe,journal:pe})!==m){v.abort();try{await k}catch{}continue}for(const I of h)P.put(I);for(const I of _.archivedRecords.definitions)F.delete(I.definitionVersionId);for(const I of _.archivedRecords.instances)R.delete(I.instance_id);for(const I of _.archivedRecords.workItems)C.delete(I.key);for(const I of _.archivedRecords.timers)y.delete(I.key);for(const I of _.archivedRecords.receipts)N.delete(I.key??`${I.instanceId}::${I.commandId}`);for(const I of _.archivedRecords.journal)M.delete(I.key??`${I.instance_id}::${String(I.revision).padStart(8,"0")}`);return(w.action==="deploy"||w.action==="deploy-renamed")&&F.put(w.definition),$.put({key:W,status:"completed",schemaVersion:_e,initialDeployDone:!0,migratedAtMs:x,archivedCounts:_.archivedCounts,initialDefinitionVersionId:((r=w.definition)==null?void 0:r.definitionVersionId)??null}),typeof n=="function"&&n(v),await k,this.notify("migration-completed",{archivedDefinitions:_.archivedCounts.definitions,archivedInstances:_.archivedCounts.instances}),{migrated:!0,alreadyCompleted:!1,archivedCounts:_.archivedCounts,initialDeployAction:w.action,initialDefinitionVersionId:((a=w.definition)==null?void 0:a.definitionVersionId)??null}}throw H("migration-conflict","Concurrent storage updates prevented migration from completing after retries")}async getArchivedSummary(){const t=(await this.open()).transaction(["archivedLegacy"],"readonly"),n=q(t),o=await B(t.objectStore("archivedLegacy").getAll());return await n,Oe(o)}async exportArchivedLegacy(){const t=(await this.open()).transaction(["archivedLegacy"],"readonly"),n=q(t),o=await B(t.objectStore("archivedLegacy").getAll());return await n,mt(o)}async purgeArchivedLegacy(){const t=(await this.open()).transaction(["archivedLegacy"],"readwrite"),n=q(t),o=t.objectStore("archivedLegacy"),s=await B(o.getAllKeys());return o.clear(),await n,this.notify("archive-purged",{count:s.length}),{purged:s.length}}async putDefinition(e){const n=(await this.open()).transaction(["definitions"],"readwrite"),o=q(n);return n.objectStore("definitions").put(e),await o,this.notify("definition-deployed",{definitionVersionId:e.definitionVersionId}),e}async getDefinition(e){const n=(await this.open()).transaction(["definitions"],"readonly");return await B(n.objectStore("definitions").get(e))??null}async deleteDefinition(e){const n=(await this.open()).transaction(["definitions"],"readwrite"),o=q(n);n.objectStore("definitions").delete(e),await o,this.notify("definition-deleted",{definitionVersionId:e})}async listDefinitions(){const t=(await this.open()).transaction(["definitions"],"readonly");return(await B(t.objectStore("definitions").getAll())).sort((o,s)=>(s.deployedAtMs??0)-(o.deployedAtMs??0))}async getInstance(e){const n=(await this.open()).transaction(["instances"],"readonly");return await B(n.objectStore("instances").get(e))??null}async listInstances(){const t=(await this.open()).transaction(["instances"],"readonly");return(await B(t.objectStore("instances").getAll())).sort((o,s)=>(s.updated_at_ms??0)-(o.updated_at_ms??0))}async listWorkItems({role:e=null,status:t=null}={}){const o=(await this.open()).transaction(["workItems"],"readonly");return(await B(o.objectStore("workItems").getAll())).filter(r=>(!e||e==="admin"||r.candidate_role===e)&&(!t||r.status===t)).sort((r,a)=>(a.created_at_ms??0)-(r.created_at_ms??0))}async listPendingTimers(e=1/0){const n=(await this.open()).transaction(["timers"],"readonly");return(await B(n.objectStore("timers").getAll())).filter(s=>s.status==="pending"&&s.due_at_ms<=e).sort((s,r)=>s.due_at_ms-r.due_at_ms||s.timer_id.localeCompare(r.timer_id))}async getReceipt(e,t){const o=(await this.open()).transaction(["receipts"],"readonly");return await B(o.objectStore("receipts").get(`${e}::${t}`))??null}async getJournal(e){const o=(await this.open()).transaction(["journal"],"readonly").objectStore("journal").index("by_instance");return(await B(o.getAll(e))).sort((r,a)=>r.revision-a.revision)}async commitPlan({instanceId:e,commandId:t,payloadHash:n,expectedRevision:o,nextInstance:s,journalEntry:r,response:a}){const c=await this.open(),l=`${e}::${t}`,d=c.transaction(["instances","workItems","timers","receipts","journal"],"readwrite"),m=q(d),p=d.objectStore("instances"),u=d.objectStore("workItems"),_=d.objectStore("timers"),w=d.objectStore("receipts"),x=d.objectStore("journal"),h=await B(w.get(l));if(h)return await m,h.payloadHash!==n?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${t} reused with different payload`}:{ok:!0,replayed:!0,response:h.response};const v=await B(p.get(e)),k=v?v.revision:0;if(k!==o){d.abort();try{await m}catch{}return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${o}, actual ${k}`}}p.put(s);const $=await B(u.index("by_instance").getAllKeys(e));for(const R of $)u.delete(R);for(const R of s.work_items)u.put({...R,key:`${e}::${R.activation_id}`});const F=await B(_.index("by_instance").getAllKeys(e));for(const R of F)_.delete(R);for(const R of s.timers)_.put({...R,key:`${e}::${R.timer_id}`});return r&&x.put({...r,key:`${e}::${String(r.revision).padStart(8,"0")}`}),w.put({key:l,instanceId:e,commandId:t,payloadHash:n,state:"completed",response:a}),await m,this.notify("instance-updated",{instanceId:e,revision:s.revision}),{ok:!0,replayed:!1,response:a}}async exportBackup(){const t=(await this.open()).transaction(ie,"readonly"),n=q(t),[o,s,r,a]=await Promise.all([B(t.objectStore("definitions").getAll()),B(t.objectStore("instances").getAll()),B(t.objectStore("receipts").getAll()),B(t.objectStore("journal").getAll())]);return await n,{format:Se,exportedAtMs:Date.now(),definitions:o,instances:s,receipts:r,journal:a}}async inspectBackup(e,t={}){const n=await this.open(),o=await this._readActiveSnapshot(n),s=n.transaction(["archivedLegacy"],"readonly"),r=q(s),a=await B(s.objectStore("archivedLegacy").getAllKeys());return await r,Le(e,o,{currentArchivedKeys:new Set(a),testLegacyDigests:t.testLegacyDigests,conflictPolicy:t.conflictPolicy})}async importBackup(e,t={}){const n=await this.open();for(let o=0;o<3;o+=1){const s=await this._readActiveSnapshot(n),r=fe(s),a=n.transaction(["archivedLegacy"],"readonly"),c=q(a),l=await B(a.objectStore("archivedLegacy").getAllKeys());await c;const d=await Le(e,s,{currentArchivedKeys:new Set(l),testLegacyDigests:t.testLegacyDigests,conflictPolicy:t.conflictPolicy});if(!d.ok)throw H("invalid-backup",d.errors.join("; "),d);const{activeUpserts:m,archiveEntries:p}=d.plan,u=n.transaction(ue,"readwrite"),_=q(u),w=u.objectStore("definitions"),x=u.objectStore("instances"),h=u.objectStore("workItems"),v=u.objectStore("timers"),k=u.objectStore("receipts"),$=u.objectStore("journal"),F=u.objectStore("archivedLegacy"),[R,C,y,N,M,P]=await Promise.all([B(w.getAll()),B(x.getAll()),B(h.getAll()),B(v.getAll()),B(k.getAll()),B($.getAll())]);if(fe({definitions:R,instances:C,workItems:y,timers:N,receipts:M,journal:P})!==r){u.abort();try{await _}catch{}continue}for(const S of m.definitions)w.put(S);for(const S of m.instances){x.put(S);const j=await B(h.index("by_instance").getAllKeys(S.instance_id));for(const ee of j)h.delete(ee);const z=await B(v.index("by_instance").getAllKeys(S.instance_id));for(const ee of z)v.delete(ee)}for(const S of m.workItems)h.put(S);for(const S of m.timers)v.put(S);for(const S of m.receipts)k.put(S);for(const S of m.journal)$.put(S);for(const S of p)F.put(S);return await _,this.notify("backup-imported",{definitions:d.counts.definitions,instances:d.counts.instances,archivedDefinitions:d.legacyArchiveCounts.definitions}),{definitions:d.counts.definitions,instances:d.counts.instances,journal:d.counts.journal,archivedDefinitions:d.legacyArchiveCounts.definitions,archivedInstances:d.legacyArchiveCounts.instances,unchangedCount:d.unchangedCount,conflicts:d.conflicts.length}}throw H("backup-conflict","Concurrent storage updates prevented backup restore from completing after retries")}async clearAll(){const t=(await this.open()).transaction(ue,"readwrite"),n=q(t);for(const o of ue)t.objectStore(o).clear();await n,this.notify("cleared",{})}}const Pe=480,$e=300,K=Object.freeze({kiosk:{id:"kiosk",label:"予約端末",gx:1.5,gy:5.3,color:"#3b82f6",rugColor:"#dbeafe",role:"patron"},counter:{id:"counter",label:"窓口カウンター",gx:4.4,gy:5.2,color:"#1f6f54",rugColor:"#d1fae5",role:"library.counter"},upperShelf:{id:"upperShelf",label:"上巻・一般書架",gx:1.8,gy:1.9,color:"#0f766e",rugColor:"#ccfbf1",role:"library.upper"},lowerShelf:{id:"lowerShelf",label:"下巻書架",gx:5.2,gy:1.9,color:"#c2410c",rugColor:"#ffedd5",role:"library.lower"},holdShelf:{id:"holdShelf",label:"予約受取棚",gx:7.4,gy:3.1,color:"#d97706",rugColor:"#fef3c7",role:"library.counter"},transferDock:{id:"transferDock",label:"他館連絡口",gx:8.1,gy:1.6,color:"#7c3aed",rugColor:"#ede9fe",role:"library.counter"},returnDrop:{id:"returnDrop",label:"返却ポスト",gx:7.4,gy:5.5,color:"#0284c7",rugColor:"#e0f2fe",role:"library.counter"},readingLounge:{id:"readingLounge",label:"閲覧ラウンジ",gx:4.5,gy:7.2,color:"#15803d",rugColor:"#dcfce7",role:"patron"}}),Tt=Object.freeze({submitReservation:{zoneId:"kiosk",role:"patron",actionLabel:"予約申込",icon:"form",carryingBook:!1},registerReservation:{zoneId:"kiosk",role:"library.counter",actionLabel:"予約受付確認",icon:"form",carryingBook:!1},reviewRequest:{zoneId:"counter",role:"library.counter",actionLabel:"窓口確認",icon:"review",carryingBook:!1},verifyHoldStatus:{zoneId:"counter",role:"library.counter",actionLabel:"延滞確認",icon:"review",carryingBook:!1},reserveUpperVolume:{zoneId:"upperShelf",role:"library.upper",actionLabel:"上巻を確保",icon:"book",carryingBook:!0,bookColor:"#0f766e"},pickLocalShelf:{zoneId:"upperShelf",role:"library.upper",actionLabel:"書架確保",icon:"book",carryingBook:!0,bookColor:"#0f766e"},reserveLowerVolume:{zoneId:"lowerShelf",role:"library.lower",actionLabel:"下巻を確保",icon:"book",carryingBook:!0,bookColor:"#c2410c"},waitNotificationTimer:{zoneId:"holdShelf",role:"timer",actionLabel:"模擬通知待機",icon:"timer",carryingBook:!0,bookColor:"#d97706"},notifyReady:{zoneId:"holdShelf",role:"library.counter",actionLabel:"用意完了案内",icon:"bell",carryingBook:!0,bookColor:"#d97706"},checkoutBooks:{zoneId:"counter",role:"library.counter",actionLabel:"窓口貸出",icon:"checkout",carryingBook:!0,bookColor:"#1f6f54"},checkoutBook:{zoneId:"counter",role:"library.counter",actionLabel:"窓口貸出",icon:"checkout",carryingBook:!0,bookColor:"#1f6f54"},transferFromBranch:{zoneId:"transferDock",role:"library.counter",actionLabel:"他館取寄せ",icon:"transfer",carryingBook:!0,bookColor:"#7c3aed"},confirmReturn:{zoneId:"returnDrop",role:"library.counter",actionLabel:"返却確認",icon:"return",carryingBook:!0,bookColor:"#0284c7"},waitForReturn:{zoneId:"returnDrop",role:"library.counter",actionLabel:"返却待ち確認",icon:"return",carryingBook:!1}}),Je=Object.freeze({patron:{coat:"#3b82f6",coatDark:"#1d4ed8",hair:"#3f2d21",skin:"#f6cfa6",accent:"#fef08a"},"library.counter":{coat:"#1f6f54",coatDark:"#14533e",hair:"#24292f",skin:"#f4cca3",accent:"#ffffff"},"library.upper":{coat:"#0f766e",coatDark:"#115e59",hair:"#4a3328",skin:"#f5cea8",accent:"#99f6e4"},"library.lower":{coat:"#c2410c",coatDark:"#9a3412",hair:"#2c221e",skin:"#f2c69c",accent:"#fed7aa"},timer:{coat:"#d97706",coatDark:"#b45309",hair:"#31241c",skin:"#f6cfa6",accent:"#fef3c7"}});function Ye(i){let e=0;const t=String(i??"");for(let s=0;s<t.length;s+=1)e=e*31+t.charCodeAt(s)|0;const n=((e&7)-3.5)/10,o=((e>>3&7)-3.5)/10;return{dx:n,dy:o}}function Vt(i,e,t){const n=(i.timers??[]).find(a=>a.status==="pending"&&a.node_id===e);if(!n)return null;const o=Math.max(1e3,n.duration_ms||1e4),s=Math.max(0,n.due_at_ms-t),r=Math.max(0,Math.min(1,1-s/o));return{timerId:n.timer_id,dueAtMs:n.due_at_ms,remainSec:Math.ceil(s/1e3),progress:r}}function ft({instances:i=[],definitions:e=[],selectedInstanceId:t=null,nowMs:n=Date.now()}={}){var _,w,x;const o=new Map(e.map(h=>[h.definitionVersionId,h])),s=i.filter(h=>h.status!=="completed"),r=i.filter(h=>h.status==="completed"),a=[...s].sort((h,v)=>h.instance_id===t?-1:v.instance_id===t?1:(v.updated_at_ms??0)-(h.updated_at_ms??0)),c=[],l=new Set;let d=0,m=!1,p=!1;for(const h of a){const v=Array.isArray(h.active_nodes)?h.active_nodes:[];v.length>=2&&(m=!0);const k=v.includes("submitReservation")&&((h.revision??0)>1||((_=h.variables)==null?void 0:_.reviewDecision)==="revise");k&&(p=!0);const $=o.get(h.definition_version_id),F=((w=h.variables)==null?void 0:w.bookTitle)||($==null?void 0:$.name)||h.definition_version_id;for(let R=0;R<v.length;R+=1){const C=v[R],y=Tt[C]??{zoneId:"counter",role:"library.counter",actionLabel:C,icon:"review",carryingBook:!1},N=K[y.zoneId]??K.counter,M=(h.work_items??[]).find(j=>j.status==="open"&&j.node_id===C),P=Vt(h,C,n);P&&(d+=1),l.add(N.id);const T=Ye(`${h.instance_id}:${C}:${R}`),S=(M==null?void 0:M.candidate_role)||y.role;c.push({id:`${h.instance_id}::${C}`,instanceId:h.instance_id,nodeId:C,zoneId:N.id,role:S,actionLabel:k&&C==="submitReservation"?"差戻し再提出":y.actionLabel,title:F,icon:k&&C==="submitReservation"?"rework":y.icon,carryingBook:!!y.carryingBook,bookColor:y.bookColor||N.color,gx:N.gx+T.dx,gy:N.gy+T.dy,selected:h.instance_id===t,completed:!1,ambient:!1,timer:P})}}for(const h of r.slice(0,4)){const v=o.get(h.definition_version_id),k=K.readingLounge;l.add(k.id);const $=Ye(`done:${h.instance_id}`);c.push({id:`${h.instance_id}::completed`,instanceId:h.instance_id,nodeId:"completed",zoneId:k.id,role:"patron",actionLabel:"貸出完了・閲覧中",title:((x=h.variables)==null?void 0:x.bookTitle)||(v==null?void 0:v.name)||h.definition_version_id,icon:"done",carryingBook:!0,bookColor:"#15803d",gx:k.gx+$.dx*1.4,gy:k.gy+$.dy*.9,selected:h.instance_id===t,completed:!0,ambient:!1,timer:null})}c.length===0&&c.push({id:"ambient::counter",instanceId:null,nodeId:"idle-counter",zoneId:"counter",role:"library.counter",actionLabel:"開館待機中",title:"みどり市立図書館",icon:"idle",carryingBook:!1,bookColor:"#1f6f54",gx:K.counter.gx,gy:K.counter.gy-.15,selected:!1,completed:!1,ambient:!0,timer:null},{id:"ambient::lounge",instanceId:null,nodeId:"idle-lounge",zoneId:"readingLounge",role:"patron",actionLabel:"館内閲覧中",title:"みどり市立図書館",icon:"idle",carryingBook:!0,bookColor:"#3b82f6",gx:K.readingLounge.gx-.5,gy:K.readingLounge.gy+.1,selected:!1,completed:!1,ambient:!0,timer:null});let u="idle";return s.length>0?d>0?u="timer":m?u="parallel":p?u="rework":u="running":r.length>0&&(u="completed"),{actors:c.slice(0,14),activeZones:[...l],summary:{total:i.length,running:s.length,completed:r.length,activeTokens:s.reduce((h,v)=>{var k;return h+(((k=v.active_nodes)==null?void 0:k.length)??0)},0),pendingTimers:d,stage:u}}}const Ft=240,qt=70,Ot=48,Gt=24;function E(i,e,t=0){return{x:Math.round(Ft+(i-e)*(Ot/2)),y:Math.round(qt+(i+e)*(Gt/2)-t)}}function G(i,e,t){i.fillStyle=t,i.beginPath(),i.moveTo(e[0].x,e[0].y);for(let n=1;n<e.length;n+=1)i.lineTo(e[n].x,e[n].y);i.closePath(),i.fill()}function Be(i,e,t){i.strokeStyle=t,i.lineWidth=1,i.beginPath(),i.moveTo(e[0].x+.5,e[0].y+.5);for(let n=1;n<e.length;n+=1)i.lineTo(e[n].x+.5,e[n].y+.5);i.closePath(),i.stroke()}function J(i,e,t,n,o,s,r){const a=E(e+n,t,0),c=E(e+n,t+o,0),l=E(e,t+o,0),d=E(e,t,s),m=E(e+n,t,s),p=E(e+n,t+o,s),u=E(e,t+o,s);G(i,[l,c,p,u],r.left),G(i,[a,c,p,m],r.right),G(i,[d,m,p,u],r.top),r.outline&&Be(i,[d,m,p,u],r.outline)}function Ze(i,e,t,n){J(i,e,t,1.5,.55,44,{top:"#9c6b3f",left:"#6b4423",right:"#7f522b",outline:"#4c2e16"});for(let o=0;o<3;o+=1){const s=8+o*12,r=E(e+.14,t+.55,s);for(let a=0;a<6;a+=1){const c=r.x+a*5,l=r.y+Math.floor(a*2.5),d=n[(o*6+a)%n.length];i.fillStyle=d,i.fillRect(c,l-8,4,8),i.fillStyle="rgba(255,255,255,0.28)",i.fillRect(c,l-8,1,3)}}}function Qe(i,e,t){J(i,e,t,.55,.55,11,{top:"#b45309",left:"#92400e",right:"#78350f"});const n=E(e+.28,t+.28,13);i.fillStyle="#166534",i.fillRect(n.x-8,n.y-11,16,11),i.fillStyle="#15803d",i.fillRect(n.x-6,n.y-16,12,8),i.fillStyle="#4ade80",i.fillRect(n.x-3,n.y-14,5,3)}function Ht(i,e,t){J(i,e,t,2,.75,20,{top:"#d6b084",left:"#8c5c34",right:"#a67042",outline:"#5e3b1f"});const n=E(e+.75,t+.35,22);i.fillStyle="#1e293b",i.fillRect(n.x-7,n.y-11,14,10),i.fillStyle="#38bdf8",i.fillRect(n.x-5,n.y-9,10,6),i.fillStyle="#475569",i.fillRect(n.x-2,n.y-1,4,3)}function zt(i,e,t,n){J(i,e,t,.75,.75,28,{top:"#e2e8f0",left:"#64748b",right:"#94a3b8",outline:"#334155"});const o=E(e+.38,t+.38,28);i.fillStyle=n%40<20?"#38bdf8":"#60a5fa",i.fillRect(o.x-7,o.y-8,14,8),i.fillStyle="#f8fafc",i.fillRect(o.x-5,o.y-6,7,2)}function Ut(i,e,t){J(i,e,t,1.35,.65,34,{top:"#f59e0b",left:"#b45309",right:"#d97706",outline:"#78350f"});const n=E(e+.22,t+.65,18);i.fillStyle="#fef3c7",i.fillRect(n.x,n.y-6,16,4),i.fillStyle="#1f6f54",i.fillRect(n.x+3,n.y-17,8,6)}function Kt(i,e,t){J(i,e,t,.85,.75,22,{top:"#38bdf8",left:"#0369a1",right:"#0284c7",outline:"#0c4a6e"});const n=E(e+.42,t+.75,16);i.fillStyle="#082f49",i.fillRect(n.x-6,n.y-3,12,3)}function Wt(i,e,t){J(i,e,t,1,.65,16,{top:"#c4b5fd",left:"#6d28d9",right:"#7c3aed",outline:"#4c1d95"});const n=E(e+.5,t+.3,18);i.fillStyle="#fef08a",i.fillRect(n.x-6,n.y-6,12,5)}function Xt(i,e,t){J(i,e,t,1.8,1,14,{top:"#e7c9a0",left:"#9c6b3f",right:"#b5804f",outline:"#6b4423"});const n=E(e+.9,t+.5,16);i.fillStyle="#ffffff",i.fillRect(n.x-7,n.y-3,14,6),i.fillStyle="#94a3b8",i.fillRect(n.x,n.y-3,1,6)}function Jt(i,e,t,n,o,s){const r=Math.round(Math.sin(s*.14)*2),a=t-42+r;if(n==="timer"&&o){i.fillStyle="#1e293b",i.fillRect(e-19,a-9,38,10),i.fillStyle="#fef3c7",i.fillRect(e-18,a-8,36,8),i.fillStyle="#d97706",i.fillRect(e-18,a-8,Math.max(3,Math.round(36*o.progress)),8);return}n!=="idle"&&(i.fillStyle="#ffffff",i.fillRect(e-9,a-9,18,14),i.fillStyle="#1e293b",i.fillRect(e-9,a-10,18,1),i.fillRect(e-9,a+5,18,1),i.fillRect(e-10,a-9,1,14),i.fillRect(e+9,a-9,1,14),i.fillRect(e-2,a+6,4,3),n==="rework"?(i.fillStyle="#dc2626",i.fillRect(e-2,a-6,4,7),i.fillRect(e-2,a+2,4,2)):n==="done"?(i.fillStyle="#16a34a",i.fillRect(e-5,a-2,3,3),i.fillRect(e-2,a+1,3,3),i.fillRect(e+1,a-5,3,6)):n==="bell"?(i.fillStyle="#d97706",i.fillRect(e-3,a-6,6,7),i.fillRect(e-5,a,10,3),i.fillRect(e-2,a+3,4,2)):n==="book"||n==="checkout"||n==="transfer"?(i.fillStyle="#0f766e",i.fillRect(e-5,a-6,10,9),i.fillStyle="#fef08a",i.fillRect(e-2,a-4,5,5)):(i.fillStyle="#2563eb",i.fillRect(e-5,a-6,10,2),i.fillRect(e-5,a-3,10,2),i.fillRect(e-5,a,7,2)))}function Yt(i,e,t){const n=E(e.renderGx,e.renderGy,0),o=n.x,s=n.y,r=Je[e.role]??Je["library.counter"],a=e.moving,c=a?Math.floor(t/5)%2:0,l=a?c===0?-2:0:Math.floor(t/24)%2===0?0:-1;if(e.selected){const d=Math.floor(t/10)%2===0?"#f59e0b":"#fbbf24";Be(i,[{x:o,y:s-8},{x:o+16,y:s},{x:o,y:s+8},{x:o-16,y:s}],d)}return i.fillStyle="rgba(15, 23, 20, 0.24)",i.fillRect(o-8,s-2,16,4),i.fillStyle="#1e293b",a?(i.fillRect(o-5,s-8+(c===0?-2:0),3,8),i.fillRect(o+2,s-8+(c===1?-2:0),3,8)):(i.fillRect(o-5,s-8,3,8),i.fillRect(o+2,s-8,3,8)),i.fillStyle=r.coatDark,i.fillRect(o-8,s-20+l,16,12),i.fillStyle=r.coat,i.fillRect(o-6,s-20+l,12,10),i.fillStyle=r.accent,i.fillRect(o-3,s-18+l,6,3),i.fillStyle=r.skin,i.fillRect(o-6,s-31+l,12,11),i.fillStyle=r.hair,i.fillRect(o-6,s-33+l,12,5),i.fillRect(o-8,s-30+l,2,5),i.fillRect(o+6,s-30+l,2,5),i.fillStyle="#111827",i.fillRect(o-3,s-26+l,2,3),i.fillRect(o+2,s-26+l,2,3),e.carryingBook&&(i.fillStyle=e.bookColor||"#0f766e",i.fillRect(o+6,s-18+l,8,6),i.fillStyle="#f8fafc",i.fillRect(o+7,s-16+l,6,2)),Jt(i,o,s+l,e.icon,e.timer,t),{actor:e,hitBox:{x:o-16,y:s-44,w:32,h:48}}}class Zt{constructor(e,{onSelectActor:t=null}={}){this.canvas=e,this.ctx=e.getContext("2d"),this.onSelectActor=t,this.canvas.width=Pe,this.canvas.height=$e,this.scene=ft(),this.actorStates=new Map,this.hitBoxes=[],this.tick=0,this.playing=!0,this.rafId=null,this._boundClick=n=>this._handleClick(n),this.canvas.addEventListener("click",this._boundClick),this.setScene(this.scene),this.renderFrame(),this.start()}setScene(e){this.scene=e;const t=new Map;for(const o of this.actorStates.values())o.instanceId&&!t.has(o.instanceId)&&t.set(o.instanceId,{gx:o.renderGx,gy:o.renderGy});const n=new Set;for(const o of e.actors){n.add(o.id);const s=this.actorStates.get(o.id);if(s)Object.assign(s,o,{targetGx:o.gx,targetGy:o.gy});else{const r=o.instanceId?t.get(o.instanceId):null,a=r?r.gx:o.ambient?o.gx:.4,c=r?r.gy:o.ambient?o.gy:6.2;this.actorStates.set(o.id,{...o,renderGx:a,renderGy:c,targetGx:o.gx,targetGy:o.gy,moving:Math.hypot(o.gx-a,o.gy-c)>.04})}}for(const o of[...this.actorStates.keys()])n.has(o)||this.actorStates.delete(o);this.canvas.dataset.simStage=e.summary.stage,this.canvas.dataset.simActors=String(e.actors.length),this.renderFrame()}start(){if(this.playing=!0,this.rafId!==null)return;const e=()=>{if(!this.playing){this.rafId=null;return}this.tick+=1,this._stepActors(),this.renderFrame(),this.rafId=window.requestAnimationFrame(e)};this.rafId=window.requestAnimationFrame(e)}pause(){this.playing=!1,this.rafId!==null&&(window.cancelAnimationFrame(this.rafId),this.rafId=null),this.renderFrame()}togglePlay(){return this.playing?this.pause():this.start(),this.playing}isPlaying(){return this.playing}destroy(){this.pause(),this.canvas.removeEventListener("click",this._boundClick)}_stepActors(){for(const e of this.actorStates.values()){const t=e.targetGx-e.renderGx,n=e.targetGy-e.renderGy,o=Math.hypot(t,n);o>.04?(e.renderGx+=t/o*Math.min(.06,o),e.renderGy+=n/o*Math.min(.06,o),e.moving=!0):(e.renderGx=e.targetGx,e.renderGy=e.targetGy,e.moving=!1)}}_handleClick(e){if(!this.onSelectActor)return;const t=this.canvas.getBoundingClientRect();if(!t.width||!t.height)return;const n=(e.clientX-t.left)/t.width*Pe,o=(e.clientY-t.top)/t.height*$e;for(let s=this.hitBoxes.length-1;s>=0;s-=1){const{actor:r,hitBox:a}=this.hitBoxes[s];if(!r.ambient&&n>=a.x&&n<=a.x+a.w&&o>=a.y&&o<=a.y+a.h){this.onSelectActor(r);return}}}renderFrame(){const e=this.ctx;if(!e)return;e.imageSmoothingEnabled=!1,e.fillStyle="#e6efe9",e.fillRect(0,0,Pe,$e);const t=E(0,0,64),n=E(0,9,64),o=E(9,0,64),s=E(0,0,0),r=E(0,9,0),a=E(9,0,0);G(e,[t,n,r,s],"#d8e3db"),G(e,[t,o,a,s],"#e4ece6");const c=Math.floor(this.tick/14%24);for(const p of[1.8,5.2]){const u=E(p,0,52),_=E(p+1.8,0,52),w=E(p+1.8,0,18),x=E(p,0,18);G(e,[u,_,w,x],"#bae6fd"),Be(e,[u,_,w,x],"#7c5a3a"),e.fillStyle="#ffffff",e.fillRect(u.x+6+c%16,u.y+12,9,3)}for(let p=0;p<9;p+=1)for(let u=0;u<9;u+=1){const _=E(p,u,0),w=E(p+1,u,0),x=E(p+1,u+1,0),h=E(p,u+1,0),v=(p+u)%2===0;G(e,[_,w,x,h],v?"#efe4cf":"#e7d8be")}const l=E(9,9,0);G(e,[r,l,{x:l.x,y:l.y+8},{x:r.x,y:r.y+8}],"#8c6d4f"),G(e,[l,a,{x:a.x,y:a.y+8},{x:l.x,y:l.y+8}],"#73573d");const d=new Set(this.scene.activeZones??[]);for(const p of Object.values(K)){const u=E(p.gx-.85,p.gy-.65,0),_=E(p.gx+.85,p.gy-.65,0),w=E(p.gx+.85,p.gy+.65,0),x=E(p.gx-.85,p.gy+.65,0);if(G(e,[u,_,w,x],p.rugColor),d.has(p.id)){const h=Math.floor(this.tick/14)%2===0;Be(e,[u,_,w,x],h?p.color:"#f59e0b")}}const m=[{depth:1.8+1.1,draw:()=>Ze(e,1,.9,["#0f766e","#14b8a6","#1d4ed8","#0284c7","#38bdf8"])},{depth:5+1.1,draw:()=>Ze(e,4.4,.9,["#c2410c","#ea580c","#d97706","#b91c1c","#f59e0b"])},{depth:7.8+1.1,draw:()=>Wt(e,7.6,.9)},{depth:7.4+2.8,draw:()=>Ut(e,7.1,2.5)},{depth:1.2+5,draw:()=>zt(e,.8,4.7,this.tick)},{depth:4.5+4.8,draw:()=>Ht(e,3.6,4.4)},{depth:7.6+5.3,draw:()=>Kt(e,7.2,5.1)},{depth:4.6+7.1,draw:()=>Xt(e,3.7,6.7)},{depth:.6+7.8,draw:()=>Qe(e,.4,7.6)},{depth:8.1+7.7,draw:()=>Qe(e,7.9,7.5)}];for(const p of this.actorStates.values())m.push({depth:p.renderGx+p.renderGy+.15,actor:p,draw:()=>Yt(e,p,this.tick)});m.sort((p,u)=>p.depth-u.depth),this.hitBoxes=[];for(const p of m){const u=p.draw();u&&u.hitBox&&this.hitBoxes.push(u)}e.fillStyle="rgba(27, 36, 32, 0.78)",e.fillRect(8,8,134,20),e.fillStyle="#1f6f54",e.fillRect(8,8,4,20),e.fillStyle="#f8fafc",e.font="bold 10px monospace",e.fillText("MIDORI LIBRARY 2.5D",17,21)}}const g={activeTab:"definitions",currentRole:"patron",previewMode:"bpmn",instanceViewMode:"bpmn",simDiagramMode:"bpmn",selectedInstanceId:null,definitions:[],instances:[],workItems:[],archivedSummary:null,pendingRestoreBundle:null,initialized:!1};let A=null,D=null,ye=null,he=null,et=0,X=null,ae=0,Ge=!1,Ne=0;const tt=["森の図書館学入門（上・下）","銀河鉄道の蔵書目録（上・下）","四季の植物図鑑（上・下）"],f=i=>document.getElementById(i);function b(i){return String(i??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ve(i){return i?new Date(i).toLocaleString("ja-JP",{hour12:!1,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"-"}function nt(i,e){const t=new Blob([JSON.stringify(e,null,2)],{type:"application/json"}),n=URL.createObjectURL(t),o=document.createElement("a");o.href=n,o.download=i,document.body.appendChild(o),o.click(),o.remove(),setTimeout(()=>URL.revokeObjectURL(n),1e3)}function L(i,{isError:e=!1}={}){const t=f("statusBanner");t.textContent=i,t.classList.toggle("is-error",e),t.hidden=!1}function se(i,e,{allowRetry:t=!0}={}){f("dbErrorTitle").textContent=i,f("dbErrorMessage").textContent=e,f("btnRetryDb").hidden=!t,f("dbErrorBanner").hidden=!1}function bt(){f("dbErrorBanner").hidden=!0}function Qt(){const i=f("roleSelect");i.innerHTML=Ce.map(e=>`<option value="${b(e.id)}">${b(e.label)}</option>`).join(""),i.value=g.currentRole}function en(){const i=f("templateList");i.innerHTML=rt.map(e=>{const t=e.deployable?e.defaultAutoDeploy?'<span class="badge badge-running">初期配備</span>':'<span class="badge badge-completed">配備可</span>':'<span class="badge badge-reject">配備拒否例</span>';return`
      <button type="button" class="template-card ${e.deployable?"":"is-reject"}" data-template-key="${b(e.key)}">
        <div class="template-title">
          <span>${b(e.title)}</span>
          ${t}
        </div>
        <p class="template-desc">${b(e.description)}</p>
      </button>
    `}).join("")}function Y(){const i=f("xmlPreviewViewport"),e=f("xmlInput").value.trim();if(!e){i.innerHTML='<p class="empty-state">BPMN XML を入力すると図面をプレビュー表示します。</p>';return}try{const t=g.previewMode==="flow"?D.renderBusinessFlowView(e):D.renderDiagramSvg(e);i.innerHTML=t}catch(t){i.innerHTML=`<p class="empty-state">プレビューを描画できません: ${b(t.message)}</p>`}}function it(i){const e=f("validationOutput");if(e.hidden=!1,i.ok){e.className="validation-box ok",e.innerHTML=`<strong>検証OK:</strong> プロセス <code>${b(i.ir.process_id)}</code>（ノード ${i.ir.nodes.length}件）は配備可能です。`;return}e.className="validation-box err";const t=(i.diagnostics??[]).map(n=>`<li><code>${b(n.element_id||"-")}</code> [${b(n.code)}]: ${b(n.reason)}<br /><span class="muted">修正案: ${b(n.fix||"-")}</span></li>`).join("");e.innerHTML=`<strong>検証エラー（配備不可）:</strong><ul class="diag-list">${t}</ul>`}function tn(){const i=f("archiveBanner"),e=g.archivedSummary;if(!e||e.total===0){i.hidden=!0;return}const t=e.counts.definitions??0,n=e.counts.instances??0;f("archiveSummaryText").textContent=` — 定義 ${t}件 / 案件 ${n}件（計 ${e.total}レコード）が通常一覧から分離して退避されています。`,i.hidden=!1}function nn(){f("defCount").textContent=String(g.definitions.length);const i=f("deployedList");if(g.definitions.length===0){i.innerHTML='<p class="empty-state">配備済みの定義はまだありません。上のテンプレートまたは XML から配備してください。</p>';return}i.innerHTML=g.definitions.map(e=>`
      <div class="item-card" data-def-id="${b(e.definitionVersionId)}">
        <div class="item-top">
          <strong>${b(e.name)}</strong>
          <span class="badge badge-running">v${b(e.version)}</span>
        </div>
        <div class="item-meta">
          ID: <code>${b(e.definitionVersionId)}</code> / 配備: ${b(ve(e.deployedAtMs))}
        </div>
        <div class="button-row">
          <button type="button" class="btn btn-primary" data-action="start-instance" data-def-id="${b(e.definitionVersionId)}">案件を開始</button>
          <button type="button" class="btn btn-secondary" data-action="load-def-xml" data-def-id="${b(e.definitionVersionId)}">XML読込</button>
          <button type="button" class="btn btn-secondary" data-action="delete-def" data-def-id="${b(e.definitionVersionId)}">削除</button>
        </div>
      </div>
    `).join("")}function on(i,e,t){return i.fields.map(n=>{const o=`fld-${e.instance_id}-${e.activation_id}-${n.name}`,s=t==null?void 0:t[n.name],r=s!==void 0?s:n.defaultValue,a=n.required?"required":"";if(n.type==="boolean"){const c=r?"checked":"";return`
          <label class="checkbox-row" for="${b(o)}">
            <input id="${b(o)}" name="${b(n.name)}" type="checkbox" ${c} />
            <span>${b(n.label)}</span>
          </label>
        `}if(n.type==="select"){const c=(n.options??[]).map(l=>`<option value="${b(l)}" ${String(r)===String(l)?"selected":""}>${b(l)}</option>`).join("");return`
          <div class="field-row">
            <label for="${b(o)}">${b(n.label)}</label>
            <select id="${b(o)}" name="${b(n.name)}" ${a}>${c}</select>
          </div>
        `}return n.type==="integer"?`
          <div class="field-row">
            <label for="${b(o)}">${b(n.label)}</label>
            <input id="${b(o)}" name="${b(n.name)}" type="number" step="1" value="${b(r??"")}" ${a} />
          </div>
        `:`
        <div class="field-row">
          <label for="${b(o)}">${b(n.label)}</label>
          <input id="${b(o)}" name="${b(n.name)}" type="text" value="${b(r??"")}" ${a} />
        </div>
      `}).join("")}function sn(){const i=g.workItems.filter(s=>s.status==="open");f("inboxCount").textContent=String(i.length);const e=Ce.find(s=>s.id===g.currentRole);f("inboxRoleHint").textContent=`表示中ロール: ${e?e.label:g.currentRole}`;const t=f("workItemList");if(i.length===0){t.innerHTML=`<p class="empty-state">現在のロール（<code>${b(g.currentRole)}</code>）で対応可能な未完了作業はありません。ロールを切り替えるか、新しい案件を開始してください。</p>`;return}const n=new Map(g.instances.map(s=>[s.instance_id,s])),o=new Map(g.definitions.map(s=>[s.definitionVersionId,s]));t.innerHTML=i.map(s=>{const r=n.get(s.instance_id),a=r?o.get(r.definition_version_id):null,c=s.form_ref?je[s.form_ref]:null,l=s.assignee?`担当: ${b(s.assignee)}`:"未引受",d=c?`
          <form class="work-form" data-instance-id="${b(s.instance_id)}" data-activation-id="${b(s.activation_id)}" data-form-ref="${b(s.form_ref)}">
            ${on(c,s,(r==null?void 0:r.variables)??{})}
            <div class="button-row">
              ${s.assignee?"":`<button type="button" class="btn btn-secondary" data-action="claim-work" data-instance-id="${b(s.instance_id)}" data-activation-id="${b(s.activation_id)}">担当を引き受ける</button>`}
              <button type="submit" class="btn btn-primary">作業を完了する</button>
            </div>
          </form>
        `:`
          <div class="validation-box err">
            <strong>要確認:</strong> フォーム定義 <code>${b(s.form_ref||"(未指定)")}</code> が見つかりません。案件詳細から内容を確認・バックアップできます。
          </div>
        `;return`
        <div class="item-card" data-work-activation="${b(s.activation_id)}">
          <div class="item-top">
            <div>
              <strong>${b(s.node_name||s.node_id)}</strong>
              <span class="badge badge-running">${b(s.candidate_role)}</span>
            </div>
            ${c?`<span class="muted">${l}</span>`:'<span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">
            案件: <code>${b(s.instance_id)}</code> / 定義: ${b((a==null?void 0:a.name)??(r==null?void 0:r.definition_version_id)??"-")} / activation: <code>${b(s.activation_id)}</code>
          </div>
          ${d}
        </div>
      `}).join("")}function gt(i,e){if(!(!i||!Array.isArray(e)))for(const t of e){const n=typeof CSS<"u"&&CSS.escape?CSS.escape(t):t,o=i.querySelectorAll(`[data-element-id="${n}"], [data-node-id="${n}"], #${n}`);for(const s of o)s.classList.add("bpms-active-node")}}async function me(){const i=++et,e=f("instanceDetail"),t=g.instances.find(m=>m.instance_id===g.selectedInstanceId);if(!t){e.innerHTML='<p class="empty-state">左の一覧から案件を選択してください。</p>';return}const n=g.definitions.find(m=>m.definitionVersionId===t.definition_version_id),o=D.inspectInstanceCompatibility(t,n),s=await A.getJournal(t.instance_id);if(i!==et)return;const r=Date.now();let a=`<p class="empty-state">固定された定義（<code>${b(t.definition_version_id)}</code>）が見つかりません。</p>`;if(n!=null&&n.xml)try{a=g.instanceViewMode==="flow"?D.renderBusinessFlowView(n.xml):D.renderDiagramSvg(n.xml)}catch(m){a=`<p class="empty-state">図面の描画に失敗しました: ${b(m.message)}</p>`}const c=(t.timers??[]).length?`
      <table class="data-table">
        <thead>
          <tr><th>Timer ID</th><th>Node</th><th>状態</th><th>予定時刻 / 残り</th></tr>
        </thead>
        <tbody>
          ${t.timers.map(m=>{const p=Math.max(0,Math.ceil((m.due_at_ms-r)/1e3)),u=m.status==="pending"?`${ve(m.due_at_ms)}（残り約 ${p}秒）`:ve(m.due_at_ms);return`
                <tr>
                  <td><code>${b(m.timer_id)}</code></td>
                  <td><code>${b(m.node_id)}</code></td>
                  <td><span class="badge ${m.status==="fired"?"badge-completed":"badge-warn"}">${b(m.status)}</span></td>
                  <td>${b(u)}</td>
                </tr>
              `}).join("")}
        </tbody>
      </table>
    `:'<p class="empty-state">タイマーはありません。</p>',l=s.length?`
      <table class="data-table">
        <thead>
          <tr><th>Rev</th><th>操作</th><th>実行者</th><th>コマンドID</th><th>記録時刻</th></tr>
        </thead>
        <tbody>
          ${s.map(m=>`
              <tr>
                <td>${b(m.revision)}</td>
                <td><code>${b(m.command_kind||m.action||"-")}</code></td>
                <td>${b(m.actor)}</td>
                <td><code>${b(m.command_id)}</code></td>
                <td>${b(ve(m.observed_time_ms))}</td>
              </tr>
            `).join("")}
        </tbody>
      </table>
    `:'<p class="empty-state">監査ログはまだありません。</p>';e.innerHTML=`
    <div class="item-top">
      <div>
        <strong>案件 <code>${b(t.instance_id)}</code></strong>
        <span class="badge ${t.status==="completed"?"badge-completed":"badge-running"}">${b(t.status)}</span>
        ${o.compatible?"":'<span class="badge badge-warn">要確認</span>'}
      </div>
      <span class="muted">Revision: ${b(t.revision)} / 固定定義: <code>${b(t.definition_version_id)}</code></span>
    </div>
    ${o.compatible?"":`<div class="validation-box err" style="margin-top:0.6rem;"><strong>互換性注意:</strong> 未登録フォーム（${b(o.missingForms.join(", ")||"定義欠損")}）を参照しているため、閲覧とバックアップ出力のみ可能です。</div>`}

    <div class="detail-section">
      <h3>プロセス図面（現在トークン: ${b((t.active_nodes??[]).join(", ")||"なし")}）</h3>
      <div id="instanceSvgViewport" class="svg-viewport">${a}</div>
    </div>

    <div class="detail-section">
      <h3>タイマー（模擬待機・ブラウザ稼働中に自動評価）</h3>
      ${c}
    </div>

    <div class="detail-section">
      <h3>案件変数</h3>
      <pre class="json-pre">${b(JSON.stringify(t.variables??{},null,2))}</pre>
    </div>

    <div class="detail-section">
      <h3>ローカル監査ログ（ブラウザ内 IndexedDB 記録）</h3>
      ${l}
    </div>
  `;const d=e.querySelector("#instanceSvgViewport svg");gt(d,t.active_nodes)}function He(){f("instanceCount").textContent=String(g.instances.length);const i=f("instanceList");if(g.instances.length===0){i.innerHTML='<p class="empty-state">実行中または完了済みの案件はまだありません。</p>',me();return}(!g.selectedInstanceId||!g.instances.some(t=>t.instance_id===g.selectedInstanceId))&&(g.selectedInstanceId=g.instances[0].instance_id);const e=new Map(g.definitions.map(t=>[t.definitionVersionId,t]));i.innerHTML=g.instances.map(t=>{const n=e.get(t.definition_version_id),o=D.inspectInstanceCompatibility(t,n);return`
        <button type="button" class="item-card ${t.instance_id===g.selectedInstanceId?"selected":""}" style="text-align:left;cursor:pointer;" data-select-instance="${b(t.instance_id)}">
          <div class="item-top">
            <strong>${b((n==null?void 0:n.name)??t.definition_version_id)}</strong>
            <span class="badge ${t.status==="completed"?"badge-completed":"badge-running"}">${b(t.status)}</span>
          </div>
          <div class="item-meta">
            <code>${b(t.instance_id)}</code> / Rev ${b(t.revision)}
            ${o.compatible?"":' / <span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">現在: ${b((t.active_nodes??[]).join(", ")||"完了")}</div>
        </button>
      `}).join(""),me()}function Ae(){const i=f("simBpmnViewport"),e=f("simBpmnTitle");if(!i||!D)return;const t=g.instances.find(r=>r.instance_id===g.selectedInstanceId)??g.instances.find(r=>r.status!=="completed")??g.instances[0]??null,n=t?g.definitions.find(r=>r.definitionVersionId===t.definition_version_id):g.definitions[0]??null,o=(n==null?void 0:n.xml)||Q,s=(t==null?void 0:t.active_nodes)??[];if(e)if(t){const r=s.length?s.join(", "):t.status;e.textContent=`BPMN ライブフロー（${r}）`}else e.textContent="BPMN ライブフロー（待機中）";try{const r=g.simDiagramMode==="flow"?D.renderBusinessFlowView(o):D.renderDiagramSvg(o);i.innerHTML=r;const a=i.querySelector("svg");gt(a,s)}catch(r){i.innerHTML=`<p class="empty-state">図面を表示できません: ${b(r.message)}</p>`}}function oe(){const i=ft({instances:g.instances,definitions:g.definitions,selectedInstanceId:g.selectedInstanceId,nowMs:Date.now()});X&&X.setScene(i),Ae();const e=f("simStatusSummary");if(!e)return;const t=i.summary;if(t.total===0){e.textContent="待機中 — 案件を開始すると館内の司書と利用者が連動します";return}const n={idle:"待機中",running:"業務進行中",rework:"差戻し対応中",parallel:"上下巻 並列確保中",timer:"模擬通知待機（タイマー稼働中）",completed:"全案件完了（閲覧ラウンジ）"};e.textContent=`${n[t.stage]??"稼働中"} — 進行中 ${t.running}件 / 完了 ${t.completed}件 / 稼働トークン ${t.activeTokens}`}function rn(){const i=f("librarySimCanvas");i&&(X=new Zt(i,{onSelectActor:async e=>{if(e!=null&&e.instanceId){if(g.selectedInstanceId=e.instanceId,e.completed||e.role==="timer"){Ie("instances"),He(),oe(),L(`案件 ${e.instanceId}（${e.actionLabel}）を選択しました。`);return}Ce.some(t=>t.id===e.role)&&(g.currentRole=e.role,f("roleSelect").value=e.role),await V(),Ie("inbox"),L(`案件 ${e.instanceId} の「${e.actionLabel}」（${e.role}）を表示しました。`)}}}),oe())}function ke(i){Ge=i;const e=f("btnSimAutoDemo"),t=f("librarySimCanvas");e&&(e.textContent=i?"■ 自動デモ停止":"▶ 自動デモ",e.setAttribute("aria-pressed",i?"true":"false"),e.classList.toggle("btn-danger",i),e.classList.toggle("btn-accent",!i)),t&&(t.dataset.simAutoDemo=i?"true":"false")}function an({silent:i=!1}={}){ae+=1,Ge&&(ke(!1),i||L("自動デモを停止しました。"))}function cn(i,e){return new Promise(t=>{setTimeout(()=>t(e===ae),i)})}async function dn(){var n;if(!D||!A)return;const i=++ae;ke(!0);const e=f("librarySimBody"),t=f("btnSimCollapse");if(e!=null&&e.hidden&&(e.hidden=!1,t&&(t.textContent="折りたたむ",t.setAttribute("aria-expanded","true"))),X&&!X.isPlaying()){X.start();const o=f("btnSimTogglePlay");o&&(o.textContent="一時停止",o.setAttribute("aria-pressed","false"))}try{let o=g.definitions.find(d=>d.processId==="library_batch_reservation");if(!o){const d=await D.deployDefinition({xml:Q,label:"上下巻の一括予約"});if(!d.ok)throw new Error("自動デモ用の定義配備に失敗しました。");o=d.definition,await V()}const s=tt[Ne%tt.length];Ne+=1;const r=await D.startInstance({definitionVersionId:o.definitionVersionId,actor:"auto-demo-patron"});if(!r.ok)throw new Error(r.error_message||"案件の開始に失敗しました。");const a=r.instance.instance_id;g.selectedInstanceId=a,L(`自動デモ開始: 「${s}」（${a}）の予約申込から貸出完了まで自動進行します。`),await V();const c=async d=>await cn(d,i),l=async(d,m,p)=>{var x;const u=await A.getInstance(a),_=(x=u==null?void 0:u.work_items)==null?void 0:x.find(h=>h.status==="open"&&h.node_id===d);if(!_)return!1;const w=await D.completeWorkItem({instanceId:a,activationId:_.activation_id,actor:`auto-demo-${m}`,actorRole:m,input:p});if(!w.ok)throw new Error(w.error_message||`${d} の完了に失敗しました。`);return await V(),!0};if(!await c(1600)||(await l("submitReservation","patron",{patronCardNo:`M-2026-${String(100+Ne).padStart(4,"0")}`,bookTitle:s,pickupBranch:"中央館",requestNote:"自動デモ予約"}),!await c(1700))||(await l("reviewRequest","library.counter",{reviewDecision:"accept",revisionReason:"確認済み（自動デモ）"}),!await c(2e3))||(await l("reserveUpperVolume","library.upper",{upperVolumeReady:!0,upperShelfCode:"010-M-1",upperNote:"上巻確保（自動デモ）"}),!await c(1800)))return;await l("reserveLowerVolume","library.lower",{lowerVolumeReady:!0,lowerShelfCode:"010-M-2",lowerNote:"下巻確保（自動デモ）"});for(let d=0;d<30;d+=1){if(!await c(500))return;(await D.tickDueTimers()).fired.length>0?await V():oe();const p=await A.getInstance(a);if((n=p==null?void 0:p.work_items)!=null&&n.some(u=>u.status==="open"&&u.node_id==="notifyReady"))break}if(!await c(1500)||(await l("notifyReady","library.counter",{noticeChannel:"マイページ表示",holdShelfNo:"R-12"}),!await c(1700)))return;await l("checkoutBooks","library.counter",{checkoutVerified:!0,loanDays:14,checkoutNote:"貸出完了（自動デモ）"}),i===ae&&(ke(!1),L(`自動デモを完了しました（案件 ${a}）。もう一度押すと新しい案件で再生できます。`))}catch(o){i===ae&&(ke(!1),L(`自動デモでエラーが発生しました: ${o.message}`,{isError:!0}))}}async function V(){if(!A)return;const[i,e,t,n]=await Promise.all([A.listDefinitions(),A.listInstances(),A.listWorkItems({role:g.currentRole}),A.getArchivedSummary()]);g.definitions=i,g.instances=e,g.workItems=t,g.archivedSummary=n,tn(),nn(),sn(),He(),oe()}function Ie(i){g.activeTab=i;for(const e of document.querySelectorAll(".tab-btn")){const t=e.dataset.tab===i;e.classList.toggle("active",t),e.setAttribute("aria-selected",t?"true":"false")}for(const e of document.querySelectorAll(".tab-panel")){const t=e.id===`tab-${i}`;e.hidden=!t,e.classList.toggle("active",t)}}function ln(i,e){const t={};for(const n of e.fields){const o=i.elements.namedItem(n.name);if(o)if(n.type==="boolean")t[n.name]=!!o.checked;else if(n.type==="integer"){const s=Number.parseInt(o.value,10);if(Number.isNaN(s))throw new Error(`${n.label} は整数で入力してください。`);t[n.name]=s}else{const s=String(o.value??"").trim();if(n.required&&!s)throw new Error(`${n.label} を入力してください。`);t[n.name]=s}}return t}async function mn(){var r,a;const i=f("selfTestReport");i.hidden=!1,i.dataset.selftestStatus="running",i.innerHTML=`<h3>▶ 統合検証を実行中...（隔離DB: <code>${b(We)}</code>）</h3>`;const e=[],t=(c,l,d="")=>{if(e.push({label:c,ok:!!l,detail:d}),!l)throw new Error(`${c}${d?`: ${d}`:""}`)},n=new ut({dbName:We,channelName:Pt});let o=Date.now();const s=new pt({store:n,clock:()=>o});try{await n.clearAll();const c=await s.deployDefinition({xml:Q,label:"上下巻の一括予約 (v1)"});t("1. 上下巻の一括予約（v1 / PT10S）を配備",c.ok);const l=await s.startInstance({definitionVersionId:c.definition.definitionVersionId,actor:"patron-selftest"});t("2. 案件を開始（予約申込が発行される）",l.ok&&l.instance.active_nodes.includes("submitReservation"));const d=l.instance.instance_id,m=l.instance.work_items[0].activation_id,p=await s.completeWorkItem({instanceId:d,activationId:m,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"初回申込"}});t("3. 予約申込を完了し窓口確認へ遷移",p.ok&&p.instance.active_nodes.includes("reviewRequest"));const u=p.instance.work_items.find(I=>I.status==="open").activation_id,_=await s.completeWorkItem({instanceId:d,activationId:u,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"revise",revisionReason:"受取館の再確認"}});t("4. 窓口確認で要修正を選択し予約申込へ差戻し",_.ok&&_.instance.active_nodes.includes("submitReservation"));const w=await s.completeWorkItem({instanceId:d,activationId:m,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"stale",pickupBranch:"中央館"}});t("5. 旧 activationId の再完了を拒否",!w.ok);const x=_.instance.work_items.find(I=>I.status==="open").activation_id,v=(await s.completeWorkItem({instanceId:d,activationId:x,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"再提出"}})).instance.work_items.find(I=>I.status==="open").activation_id,k=await s.completeWorkItem({instanceId:d,activationId:v,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"accept",revisionReason:"確認済み"}}),$=k.instance.work_items.filter(I=>I.status==="open");t("6. 再提出→受付で上巻・下巻の並列確保へ分岐",k.ok&&$.length===2);const F=Q.replace("PT10S","PT30S"),R=await s.deployDefinition({xml:F,label:"上下巻の一括予約 (v2 / PT30S)"});t("7. 実行中案件がある状態で v2 (PT30S) を配備",R.ok);const C=$.find(I=>I.node_id==="reserveUpperVolume"),y=$.find(I=>I.node_id==="reserveLowerVolume"),N=await s.completeWorkItem({instanceId:d,activationId:C.activation_id,actor:"upper-selftest",actorRole:"library.upper",input:{upperVolumeReady:!0,upperShelfCode:"010-M-1",upperNote:"確保済み"}});t("8. 上巻確保のみ完了時点では合流せず待機",N.ok&&N.instance.timers.length===0);const M=await s.completeWorkItem({instanceId:d,activationId:y.activation_id,actor:"lower-selftest",actorRole:"library.lower",input:{lowerVolumeReady:!0,lowerShelfCode:"010-M-2",lowerNote:"確保済み"}}),P=M.instance.timers[0];t("9. 両巻完了で1回だけ合流し、旧版固定の PT10S タイマーが1件登録",M.ok&&M.instance.timers.length===1&&P.due_at_ms-o===1e4),o+=5e3;const T=await s.tickDueTimers();t("10. 10秒未満ではタイマー未発火",T.fired.length===0),o+=6e3;const S=await s.tickDueTimers();t("11. 10秒経過後に模擬通知待機タイマーが1回発火",S.fired.length===1);const z=(r=(await n.getInstance(d)).work_items.find(I=>I.status==="open"&&I.node_id==="notifyReady"))==null?void 0:r.activation_id,xe=(a=(await s.completeWorkItem({instanceId:d,activationId:z,actor:"counter-selftest",actorRole:"library.counter",input:{noticeChannel:"マイページ表示",holdShelfNo:"R-12"}})).instance.work_items.find(I=>I.status==="open"&&I.node_id==="checkoutBooks"))==null?void 0:a.activation_id,pe=await s.completeWorkItem({instanceId:d,activationId:xe,actor:"counter-selftest",actorRole:"library.counter",input:{checkoutVerified:!0,loanDays:14,checkoutNote:"貸出完了"}});t("12. 用意完了案内→窓口貸出で案件完了",pe.ok&&pe.instance.status==="completed");const Me=await s.deployDefinition({xml:st});t("13. 未対応 ScriptTask 定義を要素ID付きで配備拒否",!Me.ok&&Me.diagnostics.some(I=>I.element_id==="autoCatalogScript")),i.dataset.selftestStatus="passed",i.innerHTML=`
      <h3>✅ 統合検証 完了（全 ${e.length}項目 合格 / 本番DB未変更）</h3>
      <ol class="selftest-steps">
        ${e.map(I=>`<li class="pass">${b(I.label)}</li>`).join("")}
      </ol>
    `}catch(c){i.dataset.selftestStatus="failed",i.innerHTML=`
      <h3>❌ 統合検証 失敗: ${b(c.message)}</h3>
      <ol class="selftest-steps">
        ${e.map(l=>`<li class="${l.ok?"pass":"fail"}">${b(l.label)}</li>`).join("")}
      </ol>
    `}finally{await n.close()}}async function pn(i){const e=await A.inspectBackup(i),t=f("restorePreviewBody"),n=f("btnConfirmRestore");if(!e.ok)g.pendingRestoreBundle=null,n.disabled=!0,t.innerHTML=`
      <strong style="color:#991b1b;">バックアップファイルに問題があるため復元できません:</strong>
      <ul class="diag-list">${e.errors.map(o=>`<li>${b(o)}</li>`).join("")}</ul>
    `;else{g.pendingRestoreBundle=i,n.disabled=!1;const o=e.legacyArchiveCounts.definitions>0||e.legacyArchiveCounts.instances>0?`<li>以前のサンプルの退避対象: 定義 ${e.legacyArchiveCounts.definitions}件 / 案件 ${e.legacyArchiveCounts.instances}件（通常一覧には混入せず退避ストアへ分離）</li>`:"",s=e.conflicts.length>0?`<li>既存レコードとのID重複（安全のため既存データを保持・スキップ）: ${e.conflicts.length}件</li>`:"",r=e.warnings.length>0?`<li>注意事項: ${b(e.warnings.join(" / "))}</li>`:"";t.innerHTML=`
      <ul>
        <li>取り込み対象の定義: ${e.counts.definitions}件</li>
        <li>取り込み対象の案件: ${e.counts.instances}件</li>
        <li>取り込み対象のローカル監査ログ: ${e.counts.journal}件</li>
        <li>既に同一内容のため変更なし: ${e.unchangedCount}件</li>
        ${o}
        ${s}
        ${r}
      </ul>
    `}f("restoreModal").hidden=!1}function ot(){g.pendingRestoreBundle=null,f("restoreModal").hidden=!0}function un(){var i,e,t,n,o;f("roleSelect").addEventListener("change",async s=>{g.currentRole=s.target.value,await V()});for(const s of document.querySelectorAll(".tab-btn"))s.addEventListener("click",()=>Ie(s.dataset.tab));f("templateList").addEventListener("click",s=>{const r=s.target.closest("[data-template-key]");if(!r)return;const a=rt.find(c=>c.key===r.dataset.templateKey);a&&(f("xmlInput").value=a.xml,f("defLabelInput").value="",f("validationOutput").hidden=!0,Y())}),f("xmlInput").addEventListener("input",()=>Y()),f("bpmnFileInput").addEventListener("change",async s=>{var a;const r=(a=s.target.files)==null?void 0:a[0];r&&(f("xmlInput").value=await r.text(),Y(),s.target.value="")}),f("btnPreviewBpmn").addEventListener("click",()=>{g.previewMode="bpmn",f("btnPreviewBpmn").classList.add("active"),f("btnPreviewFlow").classList.remove("active"),Y()}),f("btnPreviewFlow").addEventListener("click",()=>{g.previewMode="flow",f("btnPreviewFlow").classList.add("active"),f("btnPreviewBpmn").classList.remove("active"),Y()}),f("btnInstBpmn").addEventListener("click",()=>{g.instanceViewMode="bpmn",f("btnInstBpmn").classList.add("active"),f("btnInstFlow").classList.remove("active"),me()}),f("btnInstFlow").addEventListener("click",()=>{g.instanceViewMode="flow",f("btnInstFlow").classList.add("active"),f("btnInstBpmn").classList.remove("active"),me()}),f("btnValidate").addEventListener("click",()=>{const s=D.validateDefinition(f("xmlInput").value);it(s)}),f("btnDeploy").addEventListener("click",async()=>{const s=await D.deployDefinition({xml:f("xmlInput").value,label:f("defLabelInput").value.trim()});it(s.ok?{ok:!0,ir:s.definition.ir}:s),s.ok?(L(`定義「${s.definition.name}」(${s.definition.definitionVersionId}) を配備しました。`),await V()):L("定義の検証に失敗したため配備を中止しました。",{isError:!0})}),f("deployedList").addEventListener("click",async s=>{const r=s.target.closest("[data-action]");if(!r)return;const a=r.dataset.defId,c=r.dataset.action;if(c==="start-instance"){const l=await D.startInstance({definitionVersionId:a,actor:`local-${g.currentRole}`});if(!l.ok){L(`案件開始に失敗しました: ${l.error_message}`,{isError:!0});return}g.selectedInstanceId=l.instance.instance_id,L(`案件 ${l.instance.instance_id} を開始しました。`),await V(),Ie("inbox");return}if(c==="load-def-xml"){const l=g.definitions.find(d=>d.definitionVersionId===a);l&&(f("xmlInput").value=l.xml,f("defLabelInput").value=l.name,Y());return}if(c==="delete-def"){if(!window.confirm(`定義 ${a} を一覧から削除しますか？`))return;await A.deleteDefinition(a),L(`定義 ${a} を削除しました。`),await V()}}),f("workItemList").addEventListener("click",async s=>{const r=s.target.closest('[data-action="claim-work"]');if(!r)return;const a=await D.claimWorkItem({instanceId:r.dataset.instanceId,activationId:r.dataset.activationId,actor:`local-${g.currentRole}`,actorRole:g.currentRole});if(!a.ok){L(`担当引受に失敗しました: ${a.error_message}`,{isError:!0});return}L("作業の担当を引き受けました。"),await V()}),f("workItemList").addEventListener("submit",async s=>{const r=s.target.closest(".work-form");if(!r)return;s.preventDefault();const a=je[r.dataset.formRef];if(!a)return;let c;try{c=ln(r,a)}catch(d){L(d.message,{isError:!0});return}const l=await D.completeWorkItem({instanceId:r.dataset.instanceId,activationId:r.dataset.activationId,actor:`local-${g.currentRole}`,actorRole:g.currentRole,input:c});if(!l.ok){L(`作業完了に失敗しました: ${l.error_message}`,{isError:!0});return}g.selectedInstanceId=l.instance.instance_id,L(`案件 ${l.instance.instance_id} の作業を完了しました（状態: ${l.instance.status}）。`),await V()}),f("instanceList").addEventListener("click",s=>{const r=s.target.closest("[data-select-instance]");r&&(g.selectedInstanceId=r.dataset.selectInstance,He(),oe())}),(i=f("btnSimAutoDemo"))==null||i.addEventListener("click",()=>{Ge?an():dn()}),(e=f("btnSimTogglePlay"))==null||e.addEventListener("click",()=>{if(!X)return;const s=X.togglePlay(),r=f("btnSimTogglePlay");r.textContent=s?"一時停止":"再生",r.setAttribute("aria-pressed",s?"false":"true")}),(t=f("btnSimDiagramBpmn"))==null||t.addEventListener("click",()=>{var s;g.simDiagramMode="bpmn",f("btnSimDiagramBpmn").classList.add("active"),(s=f("btnSimDiagramFlow"))==null||s.classList.remove("active"),Ae()}),(n=f("btnSimDiagramFlow"))==null||n.addEventListener("click",()=>{var s;g.simDiagramMode="flow",f("btnSimDiagramFlow").classList.add("active"),(s=f("btnSimDiagramBpmn"))==null||s.classList.remove("active"),Ae()}),(o=f("btnSimCollapse"))==null||o.addEventListener("click",()=>{const s=f("librarySimBody"),r=f("btnSimCollapse");if(!s||!r)return;const a=!s.hidden;s.hidden=a,r.textContent=a?"展開する":"折りたたむ",r.setAttribute("aria-expanded",a?"false":"true")}),f("btnSelfTest").addEventListener("click",()=>mn()),f("btnExport").addEventListener("click",async()=>{const s=await A.exportBackup(),r=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);nt(`bpms-backup-${r}.json`,s),L(`バックアップを出力しました（定義 ${s.definitions.length}件 / 案件 ${s.instances.length}件）。`)}),f("btnImport").addEventListener("click",()=>f("importFile").click()),f("importFile").addEventListener("change",async s=>{var a;const r=(a=s.target.files)==null?void 0:a[0];if(r){s.target.value="";try{const c=JSON.parse(await r.text());await pn(c)}catch(c){L(`バックアップ JSON の読込に失敗しました: ${c.message}`,{isError:!0})}}}),f("btnCancelRestore").addEventListener("click",()=>ot()),f("btnConfirmRestore").addEventListener("click",async()=>{if(g.pendingRestoreBundle)try{const s=await A.importBackup(g.pendingRestoreBundle);ot(),L(`バックアップを復元しました（定義 ${s.definitions}件 / 案件 ${s.instances}件 / 退避分離 ${s.archivedDefinitions}件）。`),await V()}catch(s){L(`復元に失敗しました: ${s.message}`,{isError:!0})}}),f("btnExportArchive").addEventListener("click",async()=>{const s=await A.exportArchivedLegacy(),r=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);nt(`bpms-legacy-archive-${r}.json`,s),L(`退避データ（${s.total}レコード）を JSON 出力しました。`)}),f("btnPurgeArchive").addEventListener("click",async()=>{if(!window.confirm("以前のサンプルの退避データを完全に削除しますか？この操作は取り消せません。"))return;const s=await A.purgeArchivedLegacy();L(`退避データ（${s.purged}レコード）を削除しました。`),await V()}),f("btnRetryDb").addEventListener("click",()=>{bt(),yt()})}async function yt(){ye&&(clearInterval(ye),ye=null),he&&(he(),he=null),A&&await A.close(),A=new ut({dbName:at,channelName:ct,onBlocked:e=>{se("他のタブでデータベースが開かれています",e.message,{allowRetry:!0})},onVersionChange:()=>{se("別タブでデータベースが更新されました","最新バージョンへ切り替えるため接続を閉じました。ページを再読み込みまたは再試行してください。",{allowRetry:!0})}}),D=new pt({store:A});try{await A.open(),bt()}catch(e){const t=(e==null?void 0:e.code)!=="db-version-too-new";se("データベースを開けませんでした",e.message,{allowRetry:t});return}const i=await D.prepareDefinitionRecord({xml:Q,label:"上下巻の一括予約",versionNumber:1});if(!i.ok){se("初期定義の準備に失敗しました",JSON.stringify(i.diagnostics),{allowRetry:!0});return}try{await A.runMigration({initialDefinition:i.definition})}catch(e){se("データベース移行に失敗しました",e.message,{allowRetry:!0});return}f("xmlInput").value=Q,Y(),await D.tickDueTimers(),await V(),he=A.onSync(async()=>{await V()}),ye=setInterval(async()=>{var e;try{if((await D.tickDueTimers()).fired.length>0)await V();else if(g.instances.some(o=>{var s;return(s=o.timers)==null?void 0:s.some(r=>r.status==="pending")})&&oe(),g.activeTab==="instances"&&g.selectedInstanceId){const o=g.instances.find(s=>s.instance_id===g.selectedInstanceId);(e=o==null?void 0:o.timers)!=null&&e.some(s=>s.status==="pending")&&await me()}}catch{}},1e3),g.initialized=!0}Qt();en();rn();un();yt();
