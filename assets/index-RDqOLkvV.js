import{p as ie,v as pt,l as mt,e as ut,r as ft,a as bt,d as gt}from"./vendor-bpmn-BelqZIeE.js";import{_ as yt}from"./bpms-core-HMGp07ru.js";(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))n(i);new MutationObserver(i=>{for(const s of i)if(s.type==="childList")for(const r of s.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&n(r)}).observe(document,{childList:!0,subtree:!0});function t(i){const s={};return i.integrity&&(s.integrity=i.integrity),i.referrerPolicy&&(s.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?s.credentials="include":i.crossOrigin==="anonymous"?s.credentials="omit":s.credentials="same-origin",s}function n(i){if(i.ep)return;i.ep=!0;const s=t(i);fetch(i.href,s)}})();const Fe={startEvent:"StartEvent",endEvent:"EndEvent",userTask:"UserTask",exclusiveGateway:"ExclusiveGateway",parallelGateway:"ParallelGateway",intermediateCatchEvent:"IntermediateCatchEvent",scriptTask:"ScriptTask",serviceTask:"ServiceTask",sendTask:"SendTask",receiveTask:"ReceiveTask",manualTask:"ManualTask",businessRuleTask:"BusinessRuleTask",task:"Task",inclusiveGateway:"InclusiveGateway",eventBasedGateway:"EventBasedGateway",complexGateway:"ComplexGateway",subProcess:"SubProcess",callActivity:"CallActivity",boundaryEvent:"BoundaryEvent",intermediateThrowEvent:"IntermediateThrowEvent"};function Pe(o){return String(o??"").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&")}function he(o){const e={},t=/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;let n;for(;(n=t.exec(o))!==null;)e[n[1]]=Pe(n[2]??n[3]??"");return e}function ht(o){const e=String(o??"").trim(),t=/^PT([1-9]\d*)([SMH])$/.exec(e);if(!t)return 0;const n=Number(t[1]),i=t[2];return i==="S"?n*1e3:i==="M"?n*6e4:i==="H"?n*36e5:0}function wt(o){const t=/<(?:[\w-]+:)?process\b([^>]*)>/i.exec(o);if(!t)return null;const n=he(t[1]),i=t.index+t[0].length,s=/<\/(?:[\w-]+:)?process\s*>/i,r=o.slice(i),a=s.exec(r),c=a?r.slice(0,a.index):r;return{attrs:n,body:c}}function qe(o){const e=wt(o);if(!e)return{process_id:"",name:"",is_executable:!1,nodes:[],flows:[]};const{attrs:t,body:n}=e,i=[],s=[],r=Object.keys(Fe).join("|"),a=new RegExp(`<(?:[\\w-]+:)?(${r})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w-]+:)?\\1\\s*>)`,"g");let c;for(;(c=a.exec(n))!==null;){const p=c[1],m=he(c[2]??""),u=c[3]??"",_=Fe[p]??p;let w="",R="";const h=/<(?:[\w-]+:)?work\b([^>]*?)\/?>/.exec(u);if(h){const k=he(h[1]);w=k.candidateRole??"",R=k.formRef??""}let v=0;if(_==="IntermediateCatchEvent"){const k=/<(?:[\w-]+:)?timeDuration\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?timeDuration\s*>/.exec(u);k&&(v=ht(Pe(k[1])))}i.push({id:m.id??"",kind:_,name:m.name??m.id??"",candidate_role:w,form_ref:R,default_flow:m.default??"",timer_duration_ms:v})}const l=/<(?:[\w-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?sequenceFlow\s*>)/g,d=new Set(i.map(p=>p.default_flow).filter(Boolean));for(;(c=l.exec(n))!==null;){const p=he(c[1]??""),m=c[2]??"";let u="";const _=/<(?:[\w-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?conditionExpression\s*>/.exec(m);_&&(u=Pe(_[1]).trim());const w=p.id??"";s.push({id:w,source:p.sourceRef??"",target:p.targetRef??"",condition_expr:u,is_default:d.has(w)})}return{process_id:t.id??"",name:t.name??t.id??"",is_executable:String(t.isExecutable??"").toLowerCase()==="true",nodes:i,flows:s}}function _t(o){var a;let e;const t=[];try{e=ie(o)}catch(c){return{ok:!1,doc:null,ir:qe(o),bpmnDiagnostics:[{element_id:"",code:((a=c==null?void 0:c.diagnostic)==null?void 0:a.code)??"xml-parse-error",reason:(c==null?void 0:c.message)??"Failed to parse BPMN XML",fix:"Check BPMN 2.0 XML syntax and namespaces"}]}}const n=pt(e)??[];for(const c of n)c.severity==="error"&&t.push({element_id:c.element_id??c.id??"",code:c.code??"bpmn-semantics",reason:c.message??"BPMN semantic error",fix:"Fix the BPMN semantic violation reported by @f12o/bpmn"});const s=(mt(e)??[]).filter(c=>c.severity!=="error"),r=qe(o);return{ok:t.length===0,doc:e,ir:r,bpmnDiagnostics:t,warnings:s}}function xe(o,e={}){let t;try{t=ut({xml:o},e)}catch(i){return[{flow_id:"*",ok:!1,matched:!1,error:(i==null?void 0:i.message)??"Failed to evaluate BPMN expressions"}]}const n=[];for(const i of t)i.role==="conditionExpression"&&(i.status==="evaluated"&&typeof i.value=="boolean"?n.push({flow_id:i.element_id,ok:!0,matched:i.value,error:""}):n.push({flow_id:i.element_id,ok:!1,matched:!1,error:i.message||`Condition on ${i.element_id} did not evaluate to a boolean`}));return n}const Ne=[{id:"patron",label:"利用者 (patron)"},{id:"library.counter",label:"図書館窓口 (library.counter)"},{id:"library.upper",label:"上巻担当 (library.upper)"},{id:"library.lower",label:"下巻担当 (library.lower)"},{id:"admin",label:"管理者 (admin / 検証用・全ロール操作可)"}],Oe=["中央館","みどり東分館","みどり南分館"],Le={"library.request@1":{id:"library.request@1",title:"上下巻 一括予約申込フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0142"},{name:"bookTitle",label:"書名（上下巻セット）",type:"text",required:!0,defaultValue:"森の図書館学入門（上・下）"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Oe,defaultValue:"中央館"},{name:"requestNote",label:"申込メモ",type:"text",required:!1,defaultValue:"上下巻そろってから受取希望"}]},"library.review@1":{id:"library.review@1",title:"窓口確認フォーム",fields:[{name:"reviewDecision",label:"受付判定",type:"select",required:!0,options:["accept","revise"],defaultValue:"accept"},{name:"revisionReason",label:"訂正理由・確認メモ",type:"text",required:!1,defaultValue:"利用者番号・書誌情報を確認済み"}]},"library.upper@1":{id:"library.upper@1",title:"上巻 確保フォーム",fields:[{name:"upperVolumeReady",label:"上巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"upperShelfCode",label:"上巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-1"},{name:"upperNote",label:"上巻 確保メモ",type:"text",required:!1,defaultValue:"中央館2階書架より確保"}]},"library.lower@1":{id:"library.lower@1",title:"下巻 確保フォーム",fields:[{name:"lowerVolumeReady",label:"下巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"lowerShelfCode",label:"下巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-2"},{name:"lowerNote",label:"下巻 確保メモ",type:"text",required:!1,defaultValue:"みどり東分館より連絡便で確保"}]},"library.notify@1":{id:"library.notify@1",title:"用意完了案内フォーム",fields:[{name:"noticeChannel",label:"案内方法（模擬）",type:"select",required:!0,options:["窓口掲示","電話連絡","マイページ表示"],defaultValue:"マイページ表示"},{name:"holdShelfNo",label:"予約棚番号",type:"text",required:!0,defaultValue:"R-12"}]},"library.checkout@1":{id:"library.checkout@1",title:"窓口貸出フォーム",fields:[{name:"checkoutVerified",label:"利用者カード提示を確認",type:"boolean",required:!0,defaultValue:!0},{name:"loanDays",label:"貸出期間（日・整数）",type:"integer",required:!0,defaultValue:14},{name:"checkoutNote",label:"貸出メモ",type:"text",required:!1,defaultValue:"上下巻2冊を貸出処理済み"}]},"library.standard_request@1":{id:"library.standard_request@1",title:"通常予約 受付確認フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0288"},{name:"bookTitle",label:"書名",type:"text",required:!0,defaultValue:"星めぐりの植物図鑑"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Oe,defaultValue:"中央館"},{name:"hasOverdue",label:"延滞資料あり",type:"boolean",required:!0,defaultValue:!1},{name:"stock",label:"在庫区分",type:"select",required:!0,options:["local","remote","onLoan"],defaultValue:"local"}]},"library.fulfill@1":{id:"library.fulfill@1",title:"資料確保フォーム",fields:[{name:"itemSecured",label:"資料を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"fulfillNote",label:"確保メモ",type:"text",required:!1,defaultValue:"予約棚へ回送済み"}]},"library.return@1":{id:"library.return@1",title:"返却確認フォーム",fields:[{name:"bookTitle",label:"返却書名",type:"text",required:!0,defaultValue:"水辺の建築スケッチ"},{name:"conditionOk",label:"汚破損なしを確認",type:"boolean",required:!0,defaultValue:!0},{name:"returnNote",label:"返却メモ",type:"text",required:!1,defaultValue:"通常返却完了"}]}},oe=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,vt=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,kt=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,Qe=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,et=[{key:"library-batch-reservation",file:"examples/library-batch-reservation.bpmn",processId:"library_batch_reservation",title:"上下巻の一括予約（要修正ループ・並列確保・PT10S模擬通知・貸出）",description:"予約申込 → 窓口確認 → XOR(要修正/受付) → 並列(上巻・下巻の確保) → 合流 → 模擬通知待機(PT10S) → 用意完了案内 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!0,xml:oe},{key:"library-reservation",file:"examples/library-reservation.bpmn",processId:"library_reservation",title:"通常予約（延滞判定・在庫区分分岐・窓口貸出）",description:"予約受付確認 → 延滞確認(延滞ありは受付不可) → 在庫区分(local/remote/onLoan) → 資料確保 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!1,xml:vt},{key:"library-return",file:"examples/library-return.bpmn",processId:"library_return",title:"返却受付（最小例：開始 → 返却確認 → 完了）",description:"窓口職員が返却を確認して完了する最小ワークフロー",deployable:!0,defaultAutoDeploy:!1,xml:kt},{key:"library-unsupported-script",file:"examples/library-unsupported-script.bpmn",processId:"library_unsupported_script",title:"【配備拒否例】未対応要素（ScriptTask含む）",description:"配備拒否の動作確認用サンプルです。未対応の ScriptTask に対して要素ID・理由・修正案を表示し、配備を拒否します（初期配備されません）。",deployable:!1,defaultAutoDeploy:!1,xml:Qe}],tt="bpms_mbt_v1",we=2,nt="bpms-mbt-sync",Ge="bpms_mbt_selftest_v2",St="bpms-selftest-v2",ve="bpms.mbt/backup@1",Bt="bpms.mbt/legacy-archive@1",W="migration_v2",Be="previous-sample-fingerprint-match",Et="7d040ce51b47da6a70ce6be9ed89fe59d13ab53295ebc12293c14164d2747438",te=Object.freeze(["definitions","instances","workItems","timers","receipts","journal"]),me=Object.freeze([...te,"meta","archivedLegacy"]),it=Object.freeze({definitions:"definitionVersionId",instances:"instance_id",workItems:"key",timers:"key",receipts:"key",journal:"key",meta:"key",archivedLegacy:"key"});function q(){return{definitions:0,instances:0,workItems:0,timers:0,receipts:0,journal:0}}function se(){return{definitions:[],instances:[],workItems:[],timers:[],receipts:[],journal:[]}}function H(o,e,t=void 0){const n=new Error(e);return n.code=o,t!==void 0&&(n.details=t),n}function re(o){return o!==null&&typeof o=="object"&&!Array.isArray(o)}function Q(o){const e=ee(o??null);let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0).toString(16).padStart(8,"0")+":"+e.length}async function ae(o){var i;if(typeof o!="string")throw new TypeError("Expected raw XML string for SHA-256 calculation");const e=(i=globalThis.crypto)==null?void 0:i.subtle;if(!e||typeof e.digest!="function")throw H("crypto-unavailable","Web Crypto subtle.digest is required for SHA-256 verification");const t=new TextEncoder().encode(o),n=await e.digest("SHA-256",t);return Array.from(new Uint8Array(n)).map(s=>s.toString(16).padStart(2,"0")).join("")}function De(o){if(o===void 0)return new Set([Et]);const e=new Set;for(const t of o)typeof t=="string"&&/^[0-9a-f]{64}$/i.test(t.trim())&&e.add(t.trim().toLowerCase());return e}function Y(o,e){if(!re(e))return;const t=it[o];if(!t)return;const n=e[t];return typeof n=="string"&&n.length>0?n:void 0}function It(o,e){return`${o}::${e}`}function ee(o){if(o===null||typeof o!="object")return JSON.stringify(o);if(Array.isArray(o))return`[${o.map(ee).join(",")}]`;const e=Object.keys(o).sort(),t=[];for(const n of e)o[n]!==void 0&&t.push(`${JSON.stringify(n)}:${ee(o[n])}`);return`{${t.join(",")}}`}function ue(o){const e=(o.definitions??[]).map(a=>`${a.definitionVersionId}:${typeof a.xml=="string"?Q(a.xml):"non-string"}`).sort(),t=(o.instances??[]).map(a=>`${a.instance_id}:${a.revision}:${a.definition_version_id}`).sort(),n=(o.workItems??[]).map(a=>`${a.key??`${a.instance_id}::${a.activation_id}`}:${a.status}:${a.assignee??""}`).sort(),i=(o.timers??[]).map(a=>`${a.key??`${a.instance_id}::${a.timer_id}`}:${a.status}:${a.due_at_ms}`).sort(),s=(o.receipts??[]).map(a=>a.key??`${a.instanceId}::${a.commandId}`).sort(),r=(o.journal??[]).map(a=>a.key??`${a.instance_id}::${String(a.revision).padStart(8,"0")}`).sort();return Q({defIds:e,insts:t,workKeys:n,timerKeys:i,receiptKeys:s,journalKeys:r})}async function Ae(o){const e=new Map,t=new Set;for(const n of o??[]){const i=Y("definitions",n);if(!i)continue;if(typeof n.xml!="string"){t.add(i);continue}const s=await ae(n.xml);e.set(i,s)}return{digestByDefId:e,unverifiableIds:t}}function Ce(o,e,t,n=new Set){const i=new Set,s=new Set,r=se(),a=se(),c=q(),l=[];for(const d of o.definitions??[]){const p=Y("definitions",d);if(!p){l.push("Skipping definition without valid definitionVersionId");continue}if(n.has(p)){l.push(`Definition ${p} has non-string xml; preserved in active store`),a.definitions.push(d);continue}const m=e.get(p);m&&t.has(m)?(i.add(p),r.definitions.push(d),c.definitions+=1):a.definitions.push(d)}for(const d of o.instances??[]){const p=Y("instances",d);if(!p){l.push("Instance record missing valid instance_id; preserved"),a.instances.push(d);continue}typeof d.definition_version_id=="string"&&i.has(d.definition_version_id)?(s.add(p),r.instances.push(d),c.instances+=1):a.instances.push(d)}for(const d of o.workItems??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.workItems.push(d),c.workItems+=1):a.workItems.push(d);for(const d of o.timers??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.timers.push(d),c.timers+=1):a.timers.push(d);for(const d of o.receipts??[])typeof d.instanceId=="string"&&s.has(d.instanceId)?(r.receipts.push(d),c.receipts+=1):a.receipts.push(d);for(const d of o.journal??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.journal.push(d),c.journal+=1):a.journal.push(d);return{quarantinedDefIds:i,quarantinedInstanceIds:s,archivedRecords:r,activeRecords:a,archivedCounts:c,warnings:l}}function xt(o){const e=[],t=[],n=o==null?void 0:o.instance_id;if(typeof n!="string"||!n)return{workItems:e,timers:t};if(Array.isArray(o.work_items))for(const i of o.work_items){if(!re(i))continue;const s=i.activation_id??i.work_item_id??i.id??i.key;if(typeof s!="string"||!s)continue;const r=typeof i.key=="string"&&i.key.length>0?i.key:`${n}::${s}`;e.push({...structuredClone(i),key:r,instance_id:typeof i.instance_id=="string"?i.instance_id:n})}if(Array.isArray(o.timers))for(const i of o.timers){if(!re(i))continue;const s=i.timer_id??i.timerId??i.id??i.key;if(typeof s!="string"||!s)continue;const r=typeof i.key=="string"&&i.key.length>0?i.key:`${n}::${s}`;t.push({...structuredClone(i),key:r,instance_id:typeof i.instance_id=="string"?i.instance_id:n})}return{workItems:e,timers:t}}function ot({initialDef:o,initialDigest:e,existingDefinitions:t,existingDigestByDefId:n}){if(!o)return{action:"none",definition:null};const i=o.definitionVersionId;if(typeof i!="string"||!i)throw H("invalid-initial-definition","Initial definition is missing definitionVersionId");for(const p of t){const m=p.definitionVersionId;if(n.get(m)===e)return{action:"skip-existing-digest",definition:p}}const s=new Set(t.map(p=>p.definitionVersionId));if(!s.has(i))return{action:"deploy",definition:structuredClone(o)};const r=o.processId||"library_batch_reservation";let a=(typeof o.version=="number"?o.version:1)+1;const c=e.slice(0,8);let l=`${r}@v${a}-${c}`;for(;s.has(l);)a+=1,l=`${r}@v${a}-${c}`;return{action:"deploy-renamed",definition:{...structuredClone(o),definitionVersionId:l,version:a},collidedWithId:i}}function je(o,e=Date.now(),t=Be){const n=[];for(const i of te)for(const s of o[i]??[]){const r=Y(i,s);r&&n.push({key:It(i,r),store:i,record:structuredClone(s),archivedAtMs:e,reason:t})}return n}function Te(o){const e=q();let t=0;for(const n of o??[])n&&typeof n.store=="string"&&n.store in e&&(e[n.store]+=1,t+=1);return{total:t,counts:e}}function st(o,e=Date.now()){const t=Te(o),n={format:Bt,exportedAtMs:e,total:t.total,counts:t.counts,...se()};for(const i of o??[])i&&typeof i.store=="string"&&i.store in n&&n[i.store].push(structuredClone(i.record));return n}async function $e(o,e,{currentArchivedKeys:t=new Set,testLegacyDigests:n=void 0,conflictPolicy:i="keep-existing"}={}){const s=[],r=[],a=[],c=[],l=[];if(!re(o))return{ok:!1,format:null,errors:["Backup payload must be a JSON object"],warnings:r,counts:q(),legacyArchiveCounts:q(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};o.format!==ve&&s.push(`Invalid backup format (expected ${ve})`);for(const g of["definitions","instances","receipts","journal"])Array.isArray(o[g])||s.push(`Missing or invalid required array "${g}"`);for(const g of["workItems","timers"])o[g]!==void 0&&!Array.isArray(o[g])&&s.push(`Invalid optional array "${g}"`);if(s.length>0)return{ok:!1,format:o.format??null,errors:s,warnings:r,counts:q(),legacyArchiveCounts:q(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};const d=se();for(const g of te){const N=Array.isArray(o[g])?o[g]:[],x=new Map;for(let P=0;P<N.length;P+=1){const j=N[P];if(!re(j)){s.push(`${g}[${P}] must be a plain object`);continue}const S=structuredClone(j);g==="receipts"&&!S.key&&S.instanceId&&S.commandId&&(S.key=`${S.instanceId}::${S.commandId}`),g==="journal"&&!S.key&&S.instance_id&&typeof S.revision=="number"&&(S.key=`${S.instance_id}::${String(S.revision).padStart(8,"0")}`);const D=Y(g,S);if(!D){s.push(`${g}[${P}] is missing string primary key "${it[g]}"`);continue}if(g==="definitions"&&typeof S.xml!="string"){s.push(`definitions[${P}] (${D}) is missing string "xml"`);continue}if(g==="instances"&&typeof S.definition_version_id!="string"){s.push(`instances[${P}] (${D}) is missing string "definition_version_id"`);continue}if(g==="receipts"&&(typeof S.instanceId!="string"||typeof S.commandId!="string")){s.push(`receipts[${P}] (${D}) must include string "instanceId" and "commandId"`);continue}if(g==="journal"&&typeof S.instance_id!="string"){s.push(`journal[${P}] (${D}) is missing string "instance_id"`);continue}if((g==="workItems"||g==="timers")&&typeof S.instance_id!="string"){s.push(`${g}[${P}] (${D}) is missing string "instance_id"`);continue}const z=ee(S);if(x.has(D)){x.get(D)===z?a.push({store:g,id:D,kind:"identical-in-bundle"}):s.push(`Conflicting duplicate records in bundle for ${g} key "${D}"`);continue}x.set(D,z),d[g].push(S)}}if(s.length>0)return{ok:!1,format:o.format,errors:s,warnings:r,counts:q(),legacyArchiveCounts:q(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};const p=new Set(d.workItems.map(g=>g.key)),m=new Set(d.timers.map(g=>g.key));for(const g of d.instances){const N=xt(g);for(const x of N.workItems)p.has(x.key)||(p.add(x.key),d.workItems.push(x));for(const x of N.timers)m.has(x.key)||(m.add(x.key),d.timers.push(x))}const u=new Set([...d.definitions.map(g=>g.definitionVersionId),...((e==null?void 0:e.definitions)??[]).map(g=>g.definitionVersionId)]);for(const g of d.instances)u.has(g.definition_version_id)||(l.push({store:"instances",id:g.instance_id,missingDefinitionVersionId:g.definition_version_id}),r.push(`Instance "${g.instance_id}" references missing definition "${g.definition_version_id}"`));const _=De(n),{digestByDefId:w,unverifiableIds:R}=await Ae(d.definitions),h=Ce(d,w,_,R);r.push(...h.warnings);const v=se(),k=q();let $=0;for(const g of te){const N=new Map;for(const x of(e==null?void 0:e[g])??[]){const P=Y(g,x);P&&N.set(P,x)}for(const x of h.activeRecords[g]){const P=Y(g,x);if(P)if(N.has(P)){const j=N.get(P);ee(j)===ee(x)?($+=1,a.push({store:g,id:P,kind:"already-present"})):(c.push({store:g,id:P}),i==="overwrite"&&(v[g].push(x),k[g]+=1))}else v[g].push(x),k[g]+=1}}const T=je(h.archivedRecords,Date.now(),Be),M=[],L=q();for(const g of T){if(t.has(g.key)){a.push({store:"archivedLegacy",id:g.key,kind:"already-archived"});continue}M.push(g),L[g.store]+=1}return{ok:!0,format:o.format,errors:s,warnings:r,counts:k,legacyArchiveCounts:L,unchangedCount:$,duplicates:a,conflicts:c,missingReferences:l,plan:{activeUpserts:v,archiveEntries:M,quarantinedDefIds:[...h.quarantinedDefIds],quarantinedInstanceIds:[...h.quarantinedInstanceIds]}}}class Mt{constructor(){this.definitions=new Map,this.instances=new Map,this.workItems=new Map,this.timers=new Map,this.receipts=new Map,this.journal=new Map,this.meta=new Map,this.archivedLegacy=new Map}async open(){return this}close(){}notify(){}onSync(){return()=>{}}async putDefinition(e){return this.definitions.set(e.definitionVersionId,structuredClone(e)),e}async getDefinition(e){const t=this.definitions.get(e);return t?structuredClone(t):null}async deleteDefinition(e){this.definitions.delete(e)}async listDefinitions(){return Array.from(this.definitions.values()).map(e=>structuredClone(e)).sort((e,t)=>(t.deployedAtMs??0)-(e.deployedAtMs??0))}async getInstance(e){const t=this.instances.get(e);return t?structuredClone(t):null}async listInstances(){return Array.from(this.instances.values()).map(e=>structuredClone(e)).sort((e,t)=>(t.updated_at_ms??0)-(e.updated_at_ms??0))}async listWorkItems({role:e=null,status:t=null}={}){return Array.from(this.workItems.values()).filter(n=>(!e||e==="admin"||n.candidate_role===e)&&(!t||n.status===t)).map(n=>structuredClone(n)).sort((n,i)=>(i.created_at_ms??0)-(n.created_at_ms??0))}async listPendingTimers(e=1/0){return Array.from(this.timers.values()).filter(t=>t.status==="pending"&&t.due_at_ms<=e).map(t=>structuredClone(t)).sort((t,n)=>t.due_at_ms-n.due_at_ms||t.timer_id.localeCompare(n.timer_id))}async getReceipt(e,t){const n=`${e}::${t}`,i=this.receipts.get(n);return i?structuredClone(i):null}async getJournal(e){return Array.from(this.journal.values()).filter(t=>t.instance_id===e).map(t=>structuredClone(t)).sort((t,n)=>t.revision-n.revision)}async getMeta(e){const t=this.meta.get(e);return t?structuredClone(t):null}async putMeta(e){return this.meta.set(e.key,structuredClone(e)),e}async _readActiveSnapshot(){return{definitions:Array.from(this.definitions.values()).map(e=>structuredClone(e)),instances:Array.from(this.instances.values()).map(e=>structuredClone(e)),workItems:Array.from(this.workItems.values()).map(e=>structuredClone(e)),timers:Array.from(this.timers.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e)),journal:Array.from(this.journal.values()).map(e=>structuredClone(e))}}async runMigration({initialDefinition:e=null,testLegacyDigests:t=void 0}={}){var u,_;const n=await this.getMeta(W);if((n==null?void 0:n.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:n.archivedCounts??q(),initialDeployAction:"already-completed"};const i=await this._readActiveSnapshot(),s=De(t),{digestByDefId:r,unverifiableIds:a}=await Ae(i.definitions),c=Ce(i,r,s,a);let l={action:"none",definition:null};if(e&&!(n!=null&&n.initialDeployDone)){const w=await ae(e.xml);l=ot({initialDef:e,initialDigest:w,existingDefinitions:c.activeRecords.definitions,existingDigestByDefId:r})}const d=Date.now(),p=je(c.archivedRecords,d,Be);for(const w of p)this.archivedLegacy.set(w.key,w);for(const w of c.archivedRecords.definitions)this.definitions.delete(w.definitionVersionId);for(const w of c.archivedRecords.instances)this.instances.delete(w.instance_id);for(const w of c.archivedRecords.workItems)this.workItems.delete(w.key);for(const w of c.archivedRecords.timers)this.timers.delete(w.key);for(const w of c.archivedRecords.receipts)this.receipts.delete(w.key??`${w.instanceId}::${w.commandId}`);for(const w of c.archivedRecords.journal)this.journal.delete(w.key??`${w.instance_id}::${String(w.revision).padStart(8,"0")}`);(l.action==="deploy"||l.action==="deploy-renamed")&&this.definitions.set(l.definition.definitionVersionId,structuredClone(l.definition));const m={key:W,status:"completed",schemaVersion:we,initialDeployDone:!0,migratedAtMs:d,archivedCounts:c.archivedCounts,initialDefinitionVersionId:((u=l.definition)==null?void 0:u.definitionVersionId)??null};return this.meta.set(W,m),{migrated:!0,alreadyCompleted:!1,archivedCounts:c.archivedCounts,initialDeployAction:l.action,initialDefinitionVersionId:((_=l.definition)==null?void 0:_.definitionVersionId)??null}}async getArchivedSummary(){return Te(Array.from(this.archivedLegacy.values()))}async exportArchivedLegacy(){return st(Array.from(this.archivedLegacy.values()))}async purgeArchivedLegacy(){const e=this.archivedLegacy.size;return this.archivedLegacy.clear(),{purged:e}}async commitPlan({instanceId:e,commandId:t,payloadHash:n,expectedRevision:i,nextInstance:s,journalEntry:r,response:a}){const c=`${e}::${t}`,l=this.receipts.get(c);if(l)return l.payloadHash!==n?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${t} reused with different payload`}:{ok:!0,replayed:!0,response:structuredClone(l.response)};const d=this.instances.get(e),p=d?d.revision:0;if(p!==i)return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${i}, actual ${p}`};this.instances.set(e,structuredClone(s));for(const[m,u]of this.workItems.entries())u.instance_id===e&&this.workItems.delete(m);for(const m of s.work_items){const u=`${e}::${m.activation_id}`;this.workItems.set(u,{...structuredClone(m),key:u})}for(const[m,u]of this.timers.entries())u.instance_id===e&&this.timers.delete(m);for(const m of s.timers){const u=`${e}::${m.timer_id}`;this.timers.set(u,{...structuredClone(m),key:u})}if(r){const m=`${e}::${String(r.revision).padStart(8,"0")}`;this.journal.set(m,{...structuredClone(r),key:m})}return this.receipts.set(c,{key:c,instanceId:e,commandId:t,payloadHash:n,state:"completed",response:structuredClone(a)}),{ok:!0,replayed:!1,response:structuredClone(a)}}async exportBackup(){return{format:ve,exportedAtMs:Date.now(),definitions:await this.listDefinitions(),instances:await this.listInstances(),journal:Array.from(this.journal.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e))}}async inspectBackup(e,t={}){const n=await this._readActiveSnapshot(),i=new Set(this.archivedLegacy.keys());return $e(e,n,{currentArchivedKeys:i,testLegacyDigests:t.testLegacyDigests})}async importBackup(e,t={}){const n=await this.inspectBackup(e,t);if(!n.ok)throw H("invalid-backup",n.errors.join("; "),n);const{activeUpserts:i,archiveEntries:s}=n.plan;for(const r of i.definitions)this.definitions.set(r.definitionVersionId,structuredClone(r));for(const r of i.instances){this.instances.set(r.instance_id,structuredClone(r));for(const[a,c]of this.workItems.entries())c.instance_id===r.instance_id&&this.workItems.delete(a);for(const[a,c]of this.timers.entries())c.instance_id===r.instance_id&&this.timers.delete(a)}for(const r of i.workItems)this.workItems.set(r.key,structuredClone(r));for(const r of i.timers)this.timers.set(r.key,structuredClone(r));for(const r of i.receipts)this.receipts.set(r.key,structuredClone(r));for(const r of i.journal)this.journal.set(r.key,structuredClone(r));for(const r of s)this.archivedLegacy.set(r.key,structuredClone(r));return{definitions:n.counts.definitions,instances:n.counts.instances,journal:n.counts.journal,archivedDefinitions:n.legacyArchiveCounts.definitions,archivedInstances:n.legacyArchiveCounts.instances,unchangedCount:n.unchangedCount,conflicts:n.conflicts.length}}async clearAll(){this.definitions.clear(),this.instances.clear(),this.workItems.clear(),this.timers.clear(),this.receipts.clear(),this.journal.clear(),this.meta.clear(),this.archivedLegacy.clear()}}function K(o){return JSON.parse(yt(JSON.stringify(o)))}function fe(o,e){const t=[...new Set((o.tokens??[]).map(n=>n.node_id))];return{...o,active_nodes:t,variables:structuredClone(e??{})}}function be(o){return typeof crypto<"u"&&crypto.randomUUID?`${o}-${crypto.randomUUID().slice(0,8)}`:`${o}-${Math.random().toString(36).slice(2,10)}`}const Rt=new Set(["svg","g","defs","marker","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","title","desc","clipPath","linearGradient","radialGradient","stop"]);function Pt(o){const e=String(o??"").replace(/[\u0000-\u0020]+/g,"").toLowerCase();return e.startsWith("javascript:")||e.startsWith("vbscript:")||e.startsWith("data:")}function He(o){const e=String(o??"");if(typeof DOMParser<"u"&&typeof XMLSerializer<"u")try{const t=new DOMParser().parseFromString(e,"image/svg+xml"),n=t.documentElement;if(n&&n.nodeName.toLowerCase()==="svg"&&!t.querySelector("parsererror")){const i=s=>{for(const r of Array.from(s.children)){const a=r.localName||r.nodeName;if(!Rt.has(a)){r.remove();continue}for(const c of Array.from(r.attributes)){const l=c.name.toLowerCase();if(l.startsWith("on")){r.removeAttribute(c.name);continue}if(l==="style"&&/(?:url\s*\(|@import|expression\s*\()/i.test(c.value)){r.removeAttribute(c.name);continue}(l==="href"||l==="xlink:href"||l==="src")&&Pt(c.value)&&r.removeAttribute(c.name)}i(r)}};for(const s of Array.from(n.attributes))s.name.toLowerCase().startsWith("on")&&n.removeAttribute(s.name);return i(n),new XMLSerializer().serializeToString(n)}}catch{}return e.replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*\/?>/gi,"").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*'|[^\s>]*(?:javascript|vbscript|data):[^\s>]*)/gi,"")}class rt{constructor({store:e=new Mt,clock:t=()=>Date.now(),forms:n=Le}={}){this.store=e,this.clock=t,this.forms=n}validateDefinition(e){const t=_t(e),n=K({op:"validate_definition",ir:t.ir}),i=[...t.bpmnDiagnostics,...n.diagnostics??[]];for(const s of t.ir.nodes)s.kind==="UserTask"&&s.form_ref&&!this.forms[s.form_ref]&&i.push({element_id:s.id,code:"unknown-form-ref",reason:`Form reference '${s.form_ref}' is not registered`,fix:`Use a registered formRef (${Object.keys(this.forms).join(", ")})`});return{ok:i.length===0,ir:t.ir,diagnostics:i,warnings:t.warnings??[]}}async prepareDefinitionRecord({xml:e,label:t="",versionNumber:n=1}){const i=this.validateDefinition(e);if(!i.ok)return{ok:!1,diagnostics:i.diagnostics,warnings:i.warnings};const s=await ae(e);return{ok:!0,definition:{definitionVersionId:`${i.ir.process_id}@v${n}-${s.slice(0,8)}`,processId:i.ir.process_id,name:t||i.ir.name||i.ir.process_id,version:n,digest:s,xml:e,ir:i.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()},warnings:i.warnings}}async deployDefinition({xml:e,label:t=""}){const n=this.validateDefinition(e);if(!n.ok)return{ok:!1,diagnostics:n.diagnostics,warnings:n.warnings};const i=await ae(e),s=await this.store.listDefinitions();let a=s.filter(p=>p.processId===n.ir.process_id).length+1,c=`${n.ir.process_id}@v${a}-${i.slice(0,8)}`;const l=new Set(s.map(p=>p.definitionVersionId));for(;l.has(c);)a+=1,c=`${n.ir.process_id}@v${a}-${i.slice(0,8)}`;const d={definitionVersionId:c,processId:n.ir.process_id,name:t||n.ir.name||n.ir.process_id,version:a,digest:i,xml:e,ir:n.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()};return await this.store.putDefinition(d),{ok:!0,definition:d,warnings:n.warnings}}inspectInstanceCompatibility(e,t){const n=[];if(!t)return{compatible:!1,missingDefinition:!0,missingForms:n};for(const i of e.work_items??[])i.status==="open"&&i.form_ref&&!this.forms[i.form_ref]&&n.push(i.form_ref);return{compatible:n.length===0,missingDefinition:!1,missingForms:[...new Set(n)]}}async startInstance({definitionVersionId:e,instanceId:t=be("case"),commandId:n=be("cmd"),actor:i="local-user",variables:s={}}){var w;const r=await this.store.getDefinition(e);if(!r)return{ok:!1,error_code:"definition-not-found",error_message:`Definition not found: ${e}`};const a=this.clock(),c=Q({op:"start",definitionVersionId:e,instanceId:t,actor:i,variables:s}),l=await this.store.getReceipt(t,n);if(l)return K({op:"check_receipt",existing_state:l.state,existing_hash:l.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...l.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${n} reused with different payload`};const d=xe(r.xml,s),p=K({op:"start_instance",ir:r.ir,instance_id:t,definition_version_id:e,command_id:n,actor:i,conditions:d,observed_time_ms:a});if(!p.ok)return{ok:!1,error_code:p.error_code,error_message:p.error_message,diagnostics:((w=p.snapshot)==null?void 0:w.diagnostics)??[]};const m=fe(p.snapshot,s),u={instance:m,transitions:p.transitions},_=await this.store.commitPlan({instanceId:t,commandId:n,payloadHash:c,expectedRevision:0,nextInstance:m,journalEntry:p.journal_entry,response:u});return _.ok?{ok:!0,replayed:_.replayed,..._.response}:_}async claimWorkItem({instanceId:e,activationId:t,actor:n,actorRole:i,commandId:s=be("cmd")}){const r=Q({op:"claim",instanceId:e,activationId:t,actor:n,actorRole:i}),a=await this.store.getReceipt(e,s);if(a)return K({op:"check_receipt",existing_state:a.state,existing_hash:a.payloadHash,incoming_hash:r}).status==="replay"?{ok:!0,replayed:!0,...a.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${s} reused with different payload`};const c=await this.store.getInstance(e);if(!c)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const l=this.clock(),d=K({op:"claim_work_item",snapshot:c,expected_revision:c.revision,activation_id:t,command_id:s,actor:n,actor_role:i,observed_time_ms:l});if(!d.ok)return d;const p=fe(d.snapshot,c.variables??{}),m={instance:p},u=await this.store.commitPlan({instanceId:e,commandId:s,payloadHash:r,expectedRevision:c.revision,nextInstance:p,journalEntry:d.journal_entry,response:m});return u.ok?{ok:!0,replayed:u.replayed,...u.response}:u}async completeWorkItem({instanceId:e,activationId:t,actor:n,actorRole:i,input:s={},commandId:r=be("cmd"),expectedRevision:a=null}){var d;const c=Q({op:"complete",instanceId:e,activationId:t,actor:n,actorRole:i,input:s}),l=await this.store.getReceipt(e,r);if(l)return K({op:"check_receipt",existing_state:l.state,existing_hash:l.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...l.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${r} reused with different payload`};for(let p=0;p<3;p++){const m=await this.store.getInstance(e);if(!m)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const u=await this.store.getDefinition(m.definition_version_id);if(!u)return{ok:!1,error_code:"definition-missing",error_message:`Pinned definition missing: ${m.definition_version_id}`};const _=a??m.revision,w=this.clock(),R=m.work_items.find(L=>L.activation_id===t),h={...m.variables??{},...s,...R?{[`branch_${R.node_id}`]:structuredClone(s)}:{}},v=xe(u.xml,h),k=K({op:"complete_work_item",ir:u.ir,snapshot:m,expected_revision:_,activation_id:t,command_id:r,actor:n,actor_role:i,conditions:v,observed_time_ms:w});if(!k.ok){if(k.error_code==="deadline-preempted"&&(await this.tickDueTimers(),a===null))continue;return{ok:!1,error_code:k.error_code,error_message:k.error_message,diagnostics:((d=k.snapshot)==null?void 0:d.diagnostics)??[]}}const $=fe(k.snapshot,h),T={instance:$,transitions:k.transitions},M=await this.store.commitPlan({instanceId:e,commandId:r,payloadHash:c,expectedRevision:_,nextInstance:$,journalEntry:k.journal_entry,response:T});if(M.ok)return{ok:!0,replayed:M.replayed,...M.response};if(!(M.error_code==="revision-conflict"&&a===null))return M}return{ok:!1,error_code:"revision-conflict",error_message:"Concurrent update conflict after retries"}}async tickDueTimers(){const e=this.clock(),t=await this.store.listPendingTimers(e),n=[];for(const i of t){const s=await this.store.getInstance(i.instance_id);if(!s)continue;const r=await this.store.getDefinition(s.definition_version_id);if(!r)continue;const a=`timer:${i.step_key}`,c=Q({op:"fire_timer",timerId:i.timer_id,stepKey:i.step_key}),l=xe(r.xml,s.variables??{}),d=K({op:"fire_timer",ir:r.ir,snapshot:s,expected_revision:s.revision,timer_id:i.timer_id,command_id:a,conditions:l,observed_time_ms:e});if(!d.ok)continue;const p=fe(d.snapshot,s.variables??{}),m={instance:p,transitions:d.transitions},u=await this.store.commitPlan({instanceId:i.instance_id,commandId:a,payloadHash:c,expectedRevision:s.revision,nextInstance:p,journalEntry:d.journal_entry,response:m});u.ok&&!u.replayed&&n.push({instanceId:i.instance_id,timerId:i.timer_id,stepKey:i.step_key})}return{observedTimeMs:e,fired:n}}renderDiagramSvg(e){const t=ie(e);return He(ft(t))}renderBusinessFlowView(e){const t=ie(e);return He(bt(t))}diffDefinitions(e,t){const n=ie(e),i=ie(t);return gt(n,i)}}function B(o){return new Promise((e,t)=>{o.onsuccess=()=>e(o.result),o.onerror=()=>t(o.error??new Error("IndexedDB request failed"))})}function F(o){return new Promise((e,t)=>{o.oncomplete=()=>e(),o.onabort=()=>t(o.error??H("tx-aborted","IndexedDB transaction aborted")),o.onerror=()=>t(o.error??new Error("IndexedDB transaction error"))})}class at{constructor({dbName:e=tt,channelName:t=nt,onBlocked:n=null,onVersionChange:i=null}={}){var s,r;this.dbName=e,this.channelName=t,this.onBlocked=n,this.onVersionChange=i,this.dbPromise=null,this.channel=typeof BroadcastChannel<"u"?new BroadcastChannel(t):null,(r=(s=this.channel)==null?void 0:s.unref)==null||r.call(s)}open(){return this.dbPromise?this.dbPromise:(this.dbPromise=new Promise((e,t)=>{let n=!1;const i=indexedDB.open(this.dbName,we);i.onblocked=()=>{var r;const s=H("db-blocked","他のタブで旧バージョンの接続が開いているためデータベースを更新できません。他のタブを閉じて再試行してください。");try{(r=this.onBlocked)==null||r.call(this,s)}catch{}n||(n=!0,this.dbPromise=null,t(s))},i.onupgradeneeded=s=>{const r=i.result;if(r.objectStoreNames.contains("definitions")||r.createObjectStore("definitions",{keyPath:"definitionVersionId"}),r.objectStoreNames.contains("instances")||r.createObjectStore("instances",{keyPath:"instance_id"}),!r.objectStoreNames.contains("workItems")){const c=r.createObjectStore("workItems",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_role_status",["candidate_role","status"],{unique:!1})}if(!r.objectStoreNames.contains("timers")){const c=r.createObjectStore("timers",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_status_due",["status","due_at_ms"],{unique:!1})}r.objectStoreNames.contains("receipts")||r.createObjectStore("receipts",{keyPath:"key"}),r.objectStoreNames.contains("journal")||r.createObjectStore("journal",{keyPath:"key"}).createIndex("by_instance","instance_id",{unique:!1}),r.objectStoreNames.contains("meta")||r.createObjectStore("meta",{keyPath:"key"}),r.objectStoreNames.contains("archivedLegacy")||r.createObjectStore("archivedLegacy",{keyPath:"key"}).createIndex("by_store","store",{unique:!1});const a=i.transaction;if(a){const c=a.objectStore("meta"),l=c.get(W);l.onsuccess=()=>{l.result||c.put({key:W,status:"pending",schemaVersion:we,fromVersion:s.oldVersion??0,initialDeployDone:!1,updatedAtMs:Date.now()})}}},i.onsuccess=()=>{const s=i.result;s.onversionchange=()=>{var r;s.close(),this.dbPromise=null;try{(r=this.onVersionChange)==null||r.call(this)}catch{}},n?s.close():(n=!0,e(s))},i.onerror=()=>{const s=i.error??new Error("Failed to open IndexedDB");let r=s;(s==null?void 0:s.name)==="VersionError"&&(r=H("db-version-too-new","このブラウザにはより新しいスキーマ版のデータベースが存在するため、保護のため初期化せずに停止しました。")),n||(n=!0,this.dbPromise=null,t(r))}}),this.dbPromise)}async close(){var e;if(this.dbPromise){try{(await this.dbPromise).close()}catch{}this.dbPromise=null}try{(e=this.channel)==null||e.close()}catch{}}notify(e,t={}){var n;try{(n=this.channel)==null||n.postMessage({kind:e,detail:t,ts:Date.now()})}catch{}}onSync(e){if(!this.channel)return()=>{};const t=n=>e(n.data);return this.channel.addEventListener("message",t),()=>this.channel.removeEventListener("message",t)}async _readActiveSnapshot(e){const t=e.transaction(te,"readonly"),n=F(t),[i,s,r,a,c,l]=await Promise.all([B(t.objectStore("definitions").getAll()),B(t.objectStore("instances").getAll()),B(t.objectStore("workItems").getAll()),B(t.objectStore("timers").getAll()),B(t.objectStore("receipts").getAll()),B(t.objectStore("journal").getAll())]);return await n,{definitions:i,instances:s,workItems:r,timers:a,receipts:c,journal:l}}async getMeta(e){const n=(await this.open()).transaction(["meta"],"readonly"),i=F(n),s=await B(n.objectStore("meta").get(e));return await i,s??null}async runMigration({initialDefinition:e=null,testLegacyDigests:t=void 0,beforeCommitHook:n=null}={}){var r,a;const i=await this.open(),s=De(t);for(let c=0;c<3;c+=1){const l=await this.getMeta(W);if((l==null?void 0:l.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:l.archivedCounts??q(),initialDeployAction:"already-completed",initialDefinitionVersionId:l.initialDefinitionVersionId??null};const d=await this._readActiveSnapshot(i),p=ue(d),{digestByDefId:m,unverifiableIds:u}=await Ae(d.definitions),_=Ce(d,m,s,u);let w={action:"none",definition:null};if(e&&!(l!=null&&l.initialDeployDone)){const E=await ae(e.xml);w=ot({initialDef:e,initialDigest:E,existingDefinitions:_.activeRecords.definitions,existingDigestByDefId:m})}const R=Date.now(),h=je(_.archivedRecords,R,Be),v=i.transaction(me,"readwrite"),k=F(v),$=v.objectStore("meta"),T=v.objectStore("definitions"),M=v.objectStore("instances"),L=v.objectStore("workItems"),g=v.objectStore("timers"),N=v.objectStore("receipts"),x=v.objectStore("journal"),P=v.objectStore("archivedLegacy"),j=await B($.get(W));if((j==null?void 0:j.status)==="completed")return await k,{migrated:!1,alreadyCompleted:!0,archivedCounts:j.archivedCounts??q(),initialDeployAction:"already-completed",initialDefinitionVersionId:j.initialDefinitionVersionId??null};const[S,D,z,Z,Ee,pe]=await Promise.all([B(T.getAll()),B(M.getAll()),B(L.getAll()),B(g.getAll()),B(N.getAll()),B(x.getAll())]);if(ue({definitions:S,instances:D,workItems:z,timers:Z,receipts:Ee,journal:pe})!==p){v.abort();try{await k}catch{}continue}for(const E of h)P.put(E);for(const E of _.archivedRecords.definitions)T.delete(E.definitionVersionId);for(const E of _.archivedRecords.instances)M.delete(E.instance_id);for(const E of _.archivedRecords.workItems)L.delete(E.key);for(const E of _.archivedRecords.timers)g.delete(E.key);for(const E of _.archivedRecords.receipts)N.delete(E.key??`${E.instanceId}::${E.commandId}`);for(const E of _.archivedRecords.journal)x.delete(E.key??`${E.instance_id}::${String(E.revision).padStart(8,"0")}`);return(w.action==="deploy"||w.action==="deploy-renamed")&&T.put(w.definition),$.put({key:W,status:"completed",schemaVersion:we,initialDeployDone:!0,migratedAtMs:R,archivedCounts:_.archivedCounts,initialDefinitionVersionId:((r=w.definition)==null?void 0:r.definitionVersionId)??null}),typeof n=="function"&&n(v),await k,this.notify("migration-completed",{archivedDefinitions:_.archivedCounts.definitions,archivedInstances:_.archivedCounts.instances}),{migrated:!0,alreadyCompleted:!1,archivedCounts:_.archivedCounts,initialDeployAction:w.action,initialDefinitionVersionId:((a=w.definition)==null?void 0:a.definitionVersionId)??null}}throw H("migration-conflict","Concurrent storage updates prevented migration from completing after retries")}async getArchivedSummary(){const t=(await this.open()).transaction(["archivedLegacy"],"readonly"),n=F(t),i=await B(t.objectStore("archivedLegacy").getAll());return await n,Te(i)}async exportArchivedLegacy(){const t=(await this.open()).transaction(["archivedLegacy"],"readonly"),n=F(t),i=await B(t.objectStore("archivedLegacy").getAll());return await n,st(i)}async purgeArchivedLegacy(){const t=(await this.open()).transaction(["archivedLegacy"],"readwrite"),n=F(t),i=t.objectStore("archivedLegacy"),s=await B(i.getAllKeys());return i.clear(),await n,this.notify("archive-purged",{count:s.length}),{purged:s.length}}async putDefinition(e){const n=(await this.open()).transaction(["definitions"],"readwrite"),i=F(n);return n.objectStore("definitions").put(e),await i,this.notify("definition-deployed",{definitionVersionId:e.definitionVersionId}),e}async getDefinition(e){const n=(await this.open()).transaction(["definitions"],"readonly");return await B(n.objectStore("definitions").get(e))??null}async deleteDefinition(e){const n=(await this.open()).transaction(["definitions"],"readwrite"),i=F(n);n.objectStore("definitions").delete(e),await i,this.notify("definition-deleted",{definitionVersionId:e})}async listDefinitions(){const t=(await this.open()).transaction(["definitions"],"readonly");return(await B(t.objectStore("definitions").getAll())).sort((i,s)=>(s.deployedAtMs??0)-(i.deployedAtMs??0))}async getInstance(e){const n=(await this.open()).transaction(["instances"],"readonly");return await B(n.objectStore("instances").get(e))??null}async listInstances(){const t=(await this.open()).transaction(["instances"],"readonly");return(await B(t.objectStore("instances").getAll())).sort((i,s)=>(s.updated_at_ms??0)-(i.updated_at_ms??0))}async listWorkItems({role:e=null,status:t=null}={}){const i=(await this.open()).transaction(["workItems"],"readonly");return(await B(i.objectStore("workItems").getAll())).filter(r=>(!e||e==="admin"||r.candidate_role===e)&&(!t||r.status===t)).sort((r,a)=>(a.created_at_ms??0)-(r.created_at_ms??0))}async listPendingTimers(e=1/0){const n=(await this.open()).transaction(["timers"],"readonly");return(await B(n.objectStore("timers").getAll())).filter(s=>s.status==="pending"&&s.due_at_ms<=e).sort((s,r)=>s.due_at_ms-r.due_at_ms||s.timer_id.localeCompare(r.timer_id))}async getReceipt(e,t){const i=(await this.open()).transaction(["receipts"],"readonly");return await B(i.objectStore("receipts").get(`${e}::${t}`))??null}async getJournal(e){const i=(await this.open()).transaction(["journal"],"readonly").objectStore("journal").index("by_instance");return(await B(i.getAll(e))).sort((r,a)=>r.revision-a.revision)}async commitPlan({instanceId:e,commandId:t,payloadHash:n,expectedRevision:i,nextInstance:s,journalEntry:r,response:a}){const c=await this.open(),l=`${e}::${t}`,d=c.transaction(["instances","workItems","timers","receipts","journal"],"readwrite"),p=F(d),m=d.objectStore("instances"),u=d.objectStore("workItems"),_=d.objectStore("timers"),w=d.objectStore("receipts"),R=d.objectStore("journal"),h=await B(w.get(l));if(h)return await p,h.payloadHash!==n?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${t} reused with different payload`}:{ok:!0,replayed:!0,response:h.response};const v=await B(m.get(e)),k=v?v.revision:0;if(k!==i){d.abort();try{await p}catch{}return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${i}, actual ${k}`}}m.put(s);const $=await B(u.index("by_instance").getAllKeys(e));for(const M of $)u.delete(M);for(const M of s.work_items)u.put({...M,key:`${e}::${M.activation_id}`});const T=await B(_.index("by_instance").getAllKeys(e));for(const M of T)_.delete(M);for(const M of s.timers)_.put({...M,key:`${e}::${M.timer_id}`});return r&&R.put({...r,key:`${e}::${String(r.revision).padStart(8,"0")}`}),w.put({key:l,instanceId:e,commandId:t,payloadHash:n,state:"completed",response:a}),await p,this.notify("instance-updated",{instanceId:e,revision:s.revision}),{ok:!0,replayed:!1,response:a}}async exportBackup(){const t=(await this.open()).transaction(te,"readonly"),n=F(t),[i,s,r,a]=await Promise.all([B(t.objectStore("definitions").getAll()),B(t.objectStore("instances").getAll()),B(t.objectStore("receipts").getAll()),B(t.objectStore("journal").getAll())]);return await n,{format:ve,exportedAtMs:Date.now(),definitions:i,instances:s,receipts:r,journal:a}}async inspectBackup(e,t={}){const n=await this.open(),i=await this._readActiveSnapshot(n),s=n.transaction(["archivedLegacy"],"readonly"),r=F(s),a=await B(s.objectStore("archivedLegacy").getAllKeys());return await r,$e(e,i,{currentArchivedKeys:new Set(a),testLegacyDigests:t.testLegacyDigests,conflictPolicy:t.conflictPolicy})}async importBackup(e,t={}){const n=await this.open();for(let i=0;i<3;i+=1){const s=await this._readActiveSnapshot(n),r=ue(s),a=n.transaction(["archivedLegacy"],"readonly"),c=F(a),l=await B(a.objectStore("archivedLegacy").getAllKeys());await c;const d=await $e(e,s,{currentArchivedKeys:new Set(l),testLegacyDigests:t.testLegacyDigests,conflictPolicy:t.conflictPolicy});if(!d.ok)throw H("invalid-backup",d.errors.join("; "),d);const{activeUpserts:p,archiveEntries:m}=d.plan,u=n.transaction(me,"readwrite"),_=F(u),w=u.objectStore("definitions"),R=u.objectStore("instances"),h=u.objectStore("workItems"),v=u.objectStore("timers"),k=u.objectStore("receipts"),$=u.objectStore("journal"),T=u.objectStore("archivedLegacy"),[M,L,g,N,x,P]=await Promise.all([B(w.getAll()),B(R.getAll()),B(h.getAll()),B(v.getAll()),B(k.getAll()),B($.getAll())]);if(ue({definitions:M,instances:L,workItems:g,timers:N,receipts:x,journal:P})!==r){u.abort();try{await _}catch{}continue}for(const S of p.definitions)w.put(S);for(const S of p.instances){R.put(S);const D=await B(h.index("by_instance").getAllKeys(S.instance_id));for(const Z of D)h.delete(Z);const z=await B(v.index("by_instance").getAllKeys(S.instance_id));for(const Z of z)v.delete(Z)}for(const S of p.workItems)h.put(S);for(const S of p.timers)v.put(S);for(const S of p.receipts)k.put(S);for(const S of p.journal)$.put(S);for(const S of m)T.put(S);return await _,this.notify("backup-imported",{definitions:d.counts.definitions,instances:d.counts.instances,archivedDefinitions:d.legacyArchiveCounts.definitions}),{definitions:d.counts.definitions,instances:d.counts.instances,journal:d.counts.journal,archivedDefinitions:d.legacyArchiveCounts.definitions,archivedInstances:d.legacyArchiveCounts.instances,unchangedCount:d.unchangedCount,conflicts:d.conflicts.length}}throw H("backup-conflict","Concurrent storage updates prevented backup restore from completing after retries")}async clearAll(){const t=(await this.open()).transaction(me,"readwrite"),n=F(t);for(const i of me)t.objectStore(i).clear();await n,this.notify("cleared",{})}}const Me=480,Re=268,U=Object.freeze({kiosk:{id:"kiosk",label:"予約端末",gx:1.5,gy:5.3,color:"#3b82f6",rugColor:"#dbeafe",role:"patron"},counter:{id:"counter",label:"窓口カウンター",gx:4.4,gy:5.2,color:"#1f6f54",rugColor:"#d1fae5",role:"library.counter"},upperShelf:{id:"upperShelf",label:"上巻・一般書架",gx:1.8,gy:1.9,color:"#0f766e",rugColor:"#ccfbf1",role:"library.upper"},lowerShelf:{id:"lowerShelf",label:"下巻書架",gx:5.2,gy:1.9,color:"#c2410c",rugColor:"#ffedd5",role:"library.lower"},holdShelf:{id:"holdShelf",label:"予約受取棚",gx:7.4,gy:3.1,color:"#d97706",rugColor:"#fef3c7",role:"library.counter"},transferDock:{id:"transferDock",label:"他館連絡口",gx:8.1,gy:1.6,color:"#7c3aed",rugColor:"#ede9fe",role:"library.counter"},returnDrop:{id:"returnDrop",label:"返却ポスト",gx:7.4,gy:5.5,color:"#0284c7",rugColor:"#e0f2fe",role:"library.counter"},readingLounge:{id:"readingLounge",label:"閲覧ラウンジ",gx:4.5,gy:7.2,color:"#15803d",rugColor:"#dcfce7",role:"patron"}}),$t=Object.freeze({submitReservation:{zoneId:"kiosk",role:"patron",actionLabel:"予約申込",icon:"form",carryingBook:!1},registerReservation:{zoneId:"kiosk",role:"library.counter",actionLabel:"予約受付確認",icon:"form",carryingBook:!1},reviewRequest:{zoneId:"counter",role:"library.counter",actionLabel:"窓口確認",icon:"review",carryingBook:!1},verifyHoldStatus:{zoneId:"counter",role:"library.counter",actionLabel:"延滞確認",icon:"review",carryingBook:!1},reserveUpperVolume:{zoneId:"upperShelf",role:"library.upper",actionLabel:"上巻を確保",icon:"book",carryingBook:!0,bookColor:"#0f766e"},pickLocalShelf:{zoneId:"upperShelf",role:"library.upper",actionLabel:"書架確保",icon:"book",carryingBook:!0,bookColor:"#0f766e"},reserveLowerVolume:{zoneId:"lowerShelf",role:"library.lower",actionLabel:"下巻を確保",icon:"book",carryingBook:!0,bookColor:"#c2410c"},waitNotificationTimer:{zoneId:"holdShelf",role:"timer",actionLabel:"模擬通知待機",icon:"timer",carryingBook:!0,bookColor:"#d97706"},notifyReady:{zoneId:"holdShelf",role:"library.counter",actionLabel:"用意完了案内",icon:"bell",carryingBook:!0,bookColor:"#d97706"},checkoutBooks:{zoneId:"counter",role:"library.counter",actionLabel:"窓口貸出",icon:"checkout",carryingBook:!0,bookColor:"#1f6f54"},checkoutBook:{zoneId:"counter",role:"library.counter",actionLabel:"窓口貸出",icon:"checkout",carryingBook:!0,bookColor:"#1f6f54"},transferFromBranch:{zoneId:"transferDock",role:"library.counter",actionLabel:"他館取寄せ",icon:"transfer",carryingBook:!0,bookColor:"#7c3aed"},confirmReturn:{zoneId:"returnDrop",role:"library.counter",actionLabel:"返却確認",icon:"return",carryingBook:!0,bookColor:"#0284c7"},waitForReturn:{zoneId:"returnDrop",role:"library.counter",actionLabel:"返却待ち確認",icon:"return",carryingBook:!1}}),ze=Object.freeze({patron:{coat:"#3b82f6",coatDark:"#1d4ed8",hair:"#3f2d21",skin:"#f6cfa6",accent:"#fef08a"},"library.counter":{coat:"#1f6f54",coatDark:"#14533e",hair:"#24292f",skin:"#f4cca3",accent:"#ffffff"},"library.upper":{coat:"#0f766e",coatDark:"#115e59",hair:"#4a3328",skin:"#f5cea8",accent:"#99f6e4"},"library.lower":{coat:"#c2410c",coatDark:"#9a3412",hair:"#2c221e",skin:"#f2c69c",accent:"#fed7aa"},timer:{coat:"#d97706",coatDark:"#b45309",hair:"#31241c",skin:"#f6cfa6",accent:"#fef3c7"}});function Ke(o){let e=0;const t=String(o??"");for(let s=0;s<t.length;s+=1)e=e*31+t.charCodeAt(s)|0;const n=((e&7)-3.5)/10,i=((e>>3&7)-3.5)/10;return{dx:n,dy:i}}function Nt(o,e,t){const n=(o.timers??[]).find(a=>a.status==="pending"&&a.node_id===e);if(!n)return null;const i=Math.max(1e3,n.duration_ms||1e4),s=Math.max(0,n.due_at_ms-t),r=Math.max(0,Math.min(1,1-s/i));return{timerId:n.timer_id,dueAtMs:n.due_at_ms,remainSec:Math.ceil(s/1e3),progress:r}}function ct({instances:o=[],definitions:e=[],selectedInstanceId:t=null,nowMs:n=Date.now()}={}){var _,w,R;const i=new Map(e.map(h=>[h.definitionVersionId,h])),s=o.filter(h=>h.status!=="completed"),r=o.filter(h=>h.status==="completed"),a=[...s].sort((h,v)=>h.instance_id===t?-1:v.instance_id===t?1:(v.updated_at_ms??0)-(h.updated_at_ms??0)),c=[],l=new Set;let d=0,p=!1,m=!1;for(const h of a){const v=Array.isArray(h.active_nodes)?h.active_nodes:[];v.length>=2&&(p=!0);const k=v.includes("submitReservation")&&((h.revision??0)>1||((_=h.variables)==null?void 0:_.reviewDecision)==="revise");k&&(m=!0);const $=i.get(h.definition_version_id),T=((w=h.variables)==null?void 0:w.bookTitle)||($==null?void 0:$.name)||h.definition_version_id;for(let M=0;M<v.length;M+=1){const L=v[M],g=$t[L]??{zoneId:"counter",role:"library.counter",actionLabel:L,icon:"review",carryingBook:!1},N=U[g.zoneId]??U.counter,x=(h.work_items??[]).find(D=>D.status==="open"&&D.node_id===L),P=Nt(h,L,n);P&&(d+=1),l.add(N.id);const j=Ke(`${h.instance_id}:${L}:${M}`),S=(x==null?void 0:x.candidate_role)||g.role;c.push({id:`${h.instance_id}::${L}`,instanceId:h.instance_id,nodeId:L,zoneId:N.id,role:S,actionLabel:k&&L==="submitReservation"?"差戻し再提出":g.actionLabel,title:T,icon:k&&L==="submitReservation"?"rework":g.icon,carryingBook:!!g.carryingBook,bookColor:g.bookColor||N.color,gx:N.gx+j.dx,gy:N.gy+j.dy,selected:h.instance_id===t,completed:!1,ambient:!1,timer:P})}}for(const h of r.slice(0,4)){const v=i.get(h.definition_version_id),k=U.readingLounge;l.add(k.id);const $=Ke(`done:${h.instance_id}`);c.push({id:`${h.instance_id}::completed`,instanceId:h.instance_id,nodeId:"completed",zoneId:k.id,role:"patron",actionLabel:"貸出完了・閲覧中",title:((R=h.variables)==null?void 0:R.bookTitle)||(v==null?void 0:v.name)||h.definition_version_id,icon:"done",carryingBook:!0,bookColor:"#15803d",gx:k.gx+$.dx*1.4,gy:k.gy+$.dy*.9,selected:h.instance_id===t,completed:!0,ambient:!1,timer:null})}c.length===0&&c.push({id:"ambient::counter",instanceId:null,nodeId:"idle-counter",zoneId:"counter",role:"library.counter",actionLabel:"開館待機中",title:"みどり市立図書館",icon:"idle",carryingBook:!1,bookColor:"#1f6f54",gx:U.counter.gx,gy:U.counter.gy-.15,selected:!1,completed:!1,ambient:!0,timer:null},{id:"ambient::lounge",instanceId:null,nodeId:"idle-lounge",zoneId:"readingLounge",role:"patron",actionLabel:"館内閲覧中",title:"みどり市立図書館",icon:"idle",carryingBook:!0,bookColor:"#3b82f6",gx:U.readingLounge.gx-.5,gy:U.readingLounge.gy+.1,selected:!1,completed:!1,ambient:!0,timer:null});let u="idle";return s.length>0?d>0?u="timer":p?u="parallel":m?u="rework":u="running":r.length>0&&(u="completed"),{actors:c.slice(0,14),activeZones:[...l],summary:{total:o.length,running:s.length,completed:r.length,activeTokens:s.reduce((h,v)=>{var k;return h+(((k=v.active_nodes)==null?void 0:k.length)??0)},0),pendingTimers:d,stage:u}}}const Lt=240,Dt=74,At=24,Ct=12;function I(o,e,t=0){return{x:Math.round(Lt+(o-e)*(At/2)),y:Math.round(Dt+(o+e)*(Ct/2)-t)}}function G(o,e,t){o.fillStyle=t,o.beginPath(),o.moveTo(e[0].x,e[0].y);for(let n=1;n<e.length;n+=1)o.lineTo(e[n].x,e[n].y);o.closePath(),o.fill()}function ke(o,e,t){o.strokeStyle=t,o.lineWidth=1,o.beginPath(),o.moveTo(e[0].x+.5,e[0].y+.5);for(let n=1;n<e.length;n+=1)o.lineTo(e[n].x+.5,e[n].y+.5);o.closePath(),o.stroke()}function X(o,e,t,n,i,s,r){const a=I(e+n,t,0),c=I(e+n,t+i,0),l=I(e,t+i,0),d=I(e,t,s),p=I(e+n,t,s),m=I(e+n,t+i,s),u=I(e,t+i,s);G(o,[l,c,m,u],r.left),G(o,[a,c,m,p],r.right),G(o,[d,p,m,u],r.top),r.outline&&ke(o,[d,p,m,u],r.outline)}function Ue(o,e,t,n){X(o,e,t,1.5,.55,28,{top:"#9c6b3f",left:"#6b4423",right:"#7f522b",outline:"#4c2e16"});for(let i=0;i<3;i+=1){const s=5+i*8,r=I(e+.15,t+.55,s);for(let a=0;a<5;a+=1){const c=r.x+a*3,l=r.y+Math.floor(a*1.5),d=n[(i*5+a)%n.length];o.fillStyle=d,o.fillRect(c,l-5,2,5),o.fillStyle="rgba(255,255,255,0.28)",o.fillRect(c,l-5,1,2)}}}function We(o,e,t){X(o,e,t,.55,.55,7,{top:"#b45309",left:"#92400e",right:"#78350f"});const n=I(e+.28,t+.28,9);o.fillStyle="#166534",o.fillRect(n.x-5,n.y-7,10,7),o.fillStyle="#15803d",o.fillRect(n.x-4,n.y-10,8,5),o.fillStyle="#4ade80",o.fillRect(n.x-2,n.y-9,3,2)}function jt(o,e,t){X(o,e,t,2,.75,13,{top:"#d6b084",left:"#8c5c34",right:"#a67042",outline:"#5e3b1f"});const n=I(e+.75,t+.35,14);o.fillStyle="#1e293b",o.fillRect(n.x-4,n.y-7,8,6),o.fillStyle="#38bdf8",o.fillRect(n.x-3,n.y-6,6,4),o.fillStyle="#475569",o.fillRect(n.x-1,n.y-1,2,2)}function Tt(o,e,t,n){X(o,e,t,.7,.7,18,{top:"#e2e8f0",left:"#64748b",right:"#94a3b8",outline:"#334155"});const i=I(e+.35,t+.35,18);o.fillStyle=n%40<20?"#38bdf8":"#60a5fa",o.fillRect(i.x-4,i.y-5,8,5),o.fillStyle="#f8fafc",o.fillRect(i.x-3,i.y-4,4,1)}function Vt(o,e,t){X(o,e,t,1.3,.65,22,{top:"#f59e0b",left:"#b45309",right:"#d97706",outline:"#78350f"});const n=I(e+.2,t+.65,12);o.fillStyle="#fef3c7",o.fillRect(n.x,n.y-4,10,3),o.fillStyle="#1f6f54",o.fillRect(n.x+2,n.y-11,5,4)}function Ft(o,e,t){X(o,e,t,.85,.75,14,{top:"#38bdf8",left:"#0369a1",right:"#0284c7",outline:"#0c4a6e"});const n=I(e+.42,t+.75,10);o.fillStyle="#082f49",o.fillRect(n.x-4,n.y-2,8,2)}function qt(o,e,t){X(o,e,t,1,.65,10,{top:"#c4b5fd",left:"#6d28d9",right:"#7c3aed",outline:"#4c1d95"});const n=I(e+.5,t+.3,11);o.fillStyle="#fef08a",o.fillRect(n.x-4,n.y-4,7,3)}function Ot(o,e,t){X(o,e,t,1.8,1,9,{top:"#e7c9a0",left:"#9c6b3f",right:"#b5804f",outline:"#6b4423"});const n=I(e+.9,t+.5,10);o.fillStyle="#ffffff",o.fillRect(n.x-4,n.y-2,8,4),o.fillStyle="#94a3b8",o.fillRect(n.x,n.y-2,1,4)}function Gt(o,e,t,n,i,s){const r=Math.round(Math.sin(s*.14)*1.5),a=t-27+r;if(n==="timer"&&i){o.fillStyle="#1e293b",o.fillRect(e-13,a-6,26,7),o.fillStyle="#fef3c7",o.fillRect(e-12,a-5,24,5),o.fillStyle="#d97706",o.fillRect(e-12,a-5,Math.max(2,Math.round(24*i.progress)),5);return}n!=="idle"&&(o.fillStyle="#ffffff",o.fillRect(e-6,a-6,12,10),o.fillStyle="#1e293b",o.fillRect(e-6,a-7,12,1),o.fillRect(e-6,a+4,12,1),o.fillRect(e-7,a-6,1,10),o.fillRect(e+6,a-6,1,10),o.fillRect(e-1,a+5,2,2),n==="rework"?(o.fillStyle="#dc2626",o.fillRect(e-1,a-4,2,5),o.fillRect(e-1,a+2,2,1)):n==="done"?(o.fillStyle="#16a34a",o.fillRect(e-3,a-1,2,2),o.fillRect(e-1,a+1,2,2),o.fillRect(e+1,a-3,2,4)):n==="bell"?(o.fillStyle="#d97706",o.fillRect(e-2,a-4,4,5),o.fillRect(e-3,a,6,2),o.fillRect(e-1,a+2,2,1)):n==="book"||n==="checkout"||n==="transfer"?(o.fillStyle="#0f766e",o.fillRect(e-3,a-4,6,6),o.fillStyle="#fef08a",o.fillRect(e-1,a-3,3,4)):(o.fillStyle="#2563eb",o.fillRect(e-3,a-4,6,1),o.fillRect(e-3,a-2,6,1),o.fillRect(e-3,a,4,1)))}function Ht(o,e,t){const n=I(e.renderGx,e.renderGy,0),i=n.x,s=n.y,r=ze[e.role]??ze["library.counter"],a=e.moving,c=a?Math.floor(t/5)%2:0,l=a?c===0?-1:0:Math.floor(t/24)%2===0?0:-1;if(e.selected){const d=Math.floor(t/10)%2===0?"#f59e0b":"#fbbf24";ke(o,[{x:i,y:s-5},{x:i+10,y:s},{x:i,y:s+5},{x:i-10,y:s}],d)}return o.fillStyle="rgba(15, 23, 20, 0.24)",o.fillRect(i-5,s-1,10,3),o.fillStyle="#1e293b",a?(o.fillRect(i-3,s-5+(c===0?-1:0),2,5),o.fillRect(i+1,s-5+(c===1?-1:0),2,5)):(o.fillRect(i-3,s-5,2,5),o.fillRect(i+1,s-5,2,5)),o.fillStyle=r.coatDark,o.fillRect(i-5,s-13+l,10,8),o.fillStyle=r.coat,o.fillRect(i-4,s-13+l,8,7),o.fillStyle=r.accent,o.fillRect(i-2,s-12+l,4,2),o.fillStyle=r.skin,o.fillRect(i-4,s-20+l,8,7),o.fillStyle=r.hair,o.fillRect(i-4,s-21+l,8,3),o.fillRect(i-5,s-19+l,1,3),o.fillRect(i+4,s-19+l,1,3),o.fillStyle="#111827",o.fillRect(i-2,s-17+l,1,2),o.fillRect(i+1,s-17+l,1,2),e.carryingBook&&(o.fillStyle=e.bookColor||"#0f766e",o.fillRect(i+4,s-12+l,5,4),o.fillStyle="#f8fafc",o.fillRect(i+5,s-11+l,3,1)),Gt(o,i,s+l,e.icon,e.timer,t),{actor:e,hitBox:{x:i-11,y:s-28,w:22,h:32}}}class zt{constructor(e,{onSelectActor:t=null}={}){this.canvas=e,this.ctx=e.getContext("2d"),this.onSelectActor=t,this.canvas.width=Me,this.canvas.height=Re,this.scene=ct(),this.actorStates=new Map,this.hitBoxes=[],this.tick=0,this.playing=!0,this.rafId=null,this._boundClick=n=>this._handleClick(n),this.canvas.addEventListener("click",this._boundClick),this.setScene(this.scene),this.renderFrame(),this.start()}setScene(e){this.scene=e;const t=new Set;for(const n of e.actors){t.add(n.id);const i=this.actorStates.get(n.id);i?Object.assign(i,n,{targetGx:n.gx,targetGy:n.gy}):this.actorStates.set(n.id,{...n,renderGx:n.gx,renderGy:n.gy,targetGx:n.gx,targetGy:n.gy,moving:!1})}for(const n of[...this.actorStates.keys()])t.has(n)||this.actorStates.delete(n);this.canvas.dataset.simStage=e.summary.stage,this.canvas.dataset.simActors=String(e.actors.length),this.renderFrame()}start(){if(this.playing=!0,this.rafId!==null)return;const e=()=>{if(!this.playing){this.rafId=null;return}this.tick+=1,this._stepActors(),this.renderFrame(),this.rafId=window.requestAnimationFrame(e)};this.rafId=window.requestAnimationFrame(e)}pause(){this.playing=!1,this.rafId!==null&&(window.cancelAnimationFrame(this.rafId),this.rafId=null),this.renderFrame()}togglePlay(){return this.playing?this.pause():this.start(),this.playing}isPlaying(){return this.playing}destroy(){this.pause(),this.canvas.removeEventListener("click",this._boundClick)}_stepActors(){for(const e of this.actorStates.values()){const t=e.targetGx-e.renderGx,n=e.targetGy-e.renderGy,i=Math.hypot(t,n);i>.04?(e.renderGx+=t/i*Math.min(.08,i),e.renderGy+=n/i*Math.min(.08,i),e.moving=!0):(e.renderGx=e.targetGx,e.renderGy=e.targetGy,e.moving=!1)}}_handleClick(e){if(!this.onSelectActor)return;const t=this.canvas.getBoundingClientRect();if(!t.width||!t.height)return;const n=(e.clientX-t.left)/t.width*Me,i=(e.clientY-t.top)/t.height*Re;for(let s=this.hitBoxes.length-1;s>=0;s-=1){const{actor:r,hitBox:a}=this.hitBoxes[s];if(!r.ambient&&n>=a.x&&n<=a.x+a.w&&i>=a.y&&i<=a.y+a.h){this.onSelectActor(r);return}}}renderFrame(){const e=this.ctx;if(!e)return;e.imageSmoothingEnabled=!1,e.fillStyle="#e6efe9",e.fillRect(0,0,Me,Re);const t=I(0,0,56),n=I(0,9,56),i=I(9,0,56),s=I(0,0,0),r=I(0,9,0),a=I(9,0,0);G(e,[t,n,r,s],"#d8e3db"),G(e,[t,i,a,s],"#e4ece6");const c=Math.floor(this.tick/14%14);for(const m of[2,5.2]){const u=I(m,0,44),_=I(m+1.6,0,44),w=I(m+1.6,0,18),R=I(m,0,18);G(e,[u,_,w,R],"#bae6fd"),ke(e,[u,_,w,R],"#7c5a3a"),e.fillStyle="#ffffff",e.fillRect(u.x+3+c%8,u.y+8,5,2)}for(let m=0;m<9;m+=1)for(let u=0;u<9;u+=1){const _=I(m,u,0),w=I(m+1,u,0),R=I(m+1,u+1,0),h=I(m,u+1,0),v=(m+u)%2===0;G(e,[_,w,R,h],v?"#efe4cf":"#e7d8be")}const l=I(9,9,0);G(e,[r,l,{x:l.x,y:l.y+8},{x:r.x,y:r.y+8}],"#8c6d4f"),G(e,[l,a,{x:a.x,y:a.y+8},{x:l.x,y:l.y+8}],"#73573d");const d=new Set(this.scene.activeZones??[]);for(const m of Object.values(U)){const u=I(m.gx-.85,m.gy-.65,0),_=I(m.gx+.85,m.gy-.65,0),w=I(m.gx+.85,m.gy+.65,0),R=I(m.gx-.85,m.gy+.65,0);if(G(e,[u,_,w,R],m.rugColor),d.has(m.id)){const h=Math.floor(this.tick/14)%2===0;ke(e,[u,_,w,R],h?m.color:"#f59e0b")}}const p=[{depth:1.8+1.1,draw:()=>Ue(e,1,.9,["#0f766e","#14b8a6","#1d4ed8","#0284c7","#38bdf8"])},{depth:5+1.1,draw:()=>Ue(e,4.4,.9,["#c2410c","#ea580c","#d97706","#b91c1c","#f59e0b"])},{depth:7.8+1.1,draw:()=>qt(e,7.6,.9)},{depth:7.4+2.8,draw:()=>Vt(e,7.1,2.5)},{depth:1.2+5,draw:()=>Tt(e,.8,4.7,this.tick)},{depth:4.5+4.8,draw:()=>jt(e,3.6,4.4)},{depth:7.6+5.3,draw:()=>Ft(e,7.2,5.1)},{depth:4.6+7.1,draw:()=>Ot(e,3.7,6.7)},{depth:.6+7.8,draw:()=>We(e,.4,7.6)},{depth:8.1+7.7,draw:()=>We(e,7.9,7.5)}];for(const m of this.actorStates.values())p.push({depth:m.renderGx+m.renderGy+.15,actor:m,draw:()=>Ht(e,m,this.tick)});p.sort((m,u)=>m.depth-u.depth),this.hitBoxes=[];for(const m of p){const u=m.draw();u&&u.hitBox&&this.hitBoxes.push(u)}e.fillStyle="rgba(27, 36, 32, 0.78)",e.fillRect(8,8,134,20),e.fillStyle="#1f6f54",e.fillRect(8,8,4,20),e.fillStyle="#f8fafc",e.font="bold 10px monospace",e.fillText("MIDORI LIBRARY 2.5D",17,21)}}const y={activeTab:"definitions",currentRole:"patron",previewMode:"bpmn",instanceViewMode:"bpmn",selectedInstanceId:null,definitions:[],instances:[],workItems:[],archivedSummary:null,pendingRestoreBundle:null,initialized:!1};let A=null,V=null,ge=null,ye=null,Xe=0,ce=null;const b=o=>document.getElementById(o);function f(o){return String(o??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function _e(o){return o?new Date(o).toLocaleString("ja-JP",{hour12:!1,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"-"}function Je(o,e){const t=new Blob([JSON.stringify(e,null,2)],{type:"application/json"}),n=URL.createObjectURL(t),i=document.createElement("a");i.href=n,i.download=o,document.body.appendChild(i),i.click(),i.remove(),setTimeout(()=>URL.revokeObjectURL(n),1e3)}function C(o,{isError:e=!1}={}){const t=b("statusBanner");t.textContent=o,t.classList.toggle("is-error",e),t.hidden=!1}function ne(o,e,{allowRetry:t=!0}={}){b("dbErrorTitle").textContent=o,b("dbErrorMessage").textContent=e,b("btnRetryDb").hidden=!t,b("dbErrorBanner").hidden=!1}function dt(){b("dbErrorBanner").hidden=!0}function Kt(){const o=b("roleSelect");o.innerHTML=Ne.map(e=>`<option value="${f(e.id)}">${f(e.label)}</option>`).join(""),o.value=y.currentRole}function Ut(){const o=b("templateList");o.innerHTML=et.map(e=>{const t=e.deployable?e.defaultAutoDeploy?'<span class="badge badge-running">初期配備</span>':'<span class="badge badge-completed">配備可</span>':'<span class="badge badge-reject">配備拒否例</span>';return`
      <button type="button" class="template-card ${e.deployable?"":"is-reject"}" data-template-key="${f(e.key)}">
        <div class="template-title">
          <span>${f(e.title)}</span>
          ${t}
        </div>
        <p class="template-desc">${f(e.description)}</p>
      </button>
    `}).join("")}function J(){const o=b("xmlPreviewViewport"),e=b("xmlInput").value.trim();if(!e){o.innerHTML='<p class="empty-state">BPMN XML を入力すると図面をプレビュー表示します。</p>';return}try{const t=y.previewMode==="flow"?V.renderBusinessFlowView(e):V.renderDiagramSvg(e);o.innerHTML=t}catch(t){o.innerHTML=`<p class="empty-state">プレビューを描画できません: ${f(t.message)}</p>`}}function Ye(o){const e=b("validationOutput");if(e.hidden=!1,o.ok){e.className="validation-box ok",e.innerHTML=`<strong>検証OK:</strong> プロセス <code>${f(o.ir.process_id)}</code>（ノード ${o.ir.nodes.length}件）は配備可能です。`;return}e.className="validation-box err";const t=(o.diagnostics??[]).map(n=>`<li><code>${f(n.element_id||"-")}</code> [${f(n.code)}]: ${f(n.reason)}<br /><span class="muted">修正案: ${f(n.fix||"-")}</span></li>`).join("");e.innerHTML=`<strong>検証エラー（配備不可）:</strong><ul class="diag-list">${t}</ul>`}function Wt(){const o=b("archiveBanner"),e=y.archivedSummary;if(!e||e.total===0){o.hidden=!0;return}const t=e.counts.definitions??0,n=e.counts.instances??0;b("archiveSummaryText").textContent=` — 定義 ${t}件 / 案件 ${n}件（計 ${e.total}レコード）が通常一覧から分離して退避されています。`,o.hidden=!1}function Xt(){b("defCount").textContent=String(y.definitions.length);const o=b("deployedList");if(y.definitions.length===0){o.innerHTML='<p class="empty-state">配備済みの定義はまだありません。上のテンプレートまたは XML から配備してください。</p>';return}o.innerHTML=y.definitions.map(e=>`
      <div class="item-card" data-def-id="${f(e.definitionVersionId)}">
        <div class="item-top">
          <strong>${f(e.name)}</strong>
          <span class="badge badge-running">v${f(e.version)}</span>
        </div>
        <div class="item-meta">
          ID: <code>${f(e.definitionVersionId)}</code> / 配備: ${f(_e(e.deployedAtMs))}
        </div>
        <div class="button-row">
          <button type="button" class="btn btn-primary" data-action="start-instance" data-def-id="${f(e.definitionVersionId)}">案件を開始</button>
          <button type="button" class="btn btn-secondary" data-action="load-def-xml" data-def-id="${f(e.definitionVersionId)}">XML読込</button>
          <button type="button" class="btn btn-secondary" data-action="delete-def" data-def-id="${f(e.definitionVersionId)}">削除</button>
        </div>
      </div>
    `).join("")}function Jt(o,e,t){return o.fields.map(n=>{const i=`fld-${e.instance_id}-${e.activation_id}-${n.name}`,s=t==null?void 0:t[n.name],r=s!==void 0?s:n.defaultValue,a=n.required?"required":"";if(n.type==="boolean"){const c=r?"checked":"";return`
          <label class="checkbox-row" for="${f(i)}">
            <input id="${f(i)}" name="${f(n.name)}" type="checkbox" ${c} />
            <span>${f(n.label)}</span>
          </label>
        `}if(n.type==="select"){const c=(n.options??[]).map(l=>`<option value="${f(l)}" ${String(r)===String(l)?"selected":""}>${f(l)}</option>`).join("");return`
          <div class="field-row">
            <label for="${f(i)}">${f(n.label)}</label>
            <select id="${f(i)}" name="${f(n.name)}" ${a}>${c}</select>
          </div>
        `}return n.type==="integer"?`
          <div class="field-row">
            <label for="${f(i)}">${f(n.label)}</label>
            <input id="${f(i)}" name="${f(n.name)}" type="number" step="1" value="${f(r??"")}" ${a} />
          </div>
        `:`
        <div class="field-row">
          <label for="${f(i)}">${f(n.label)}</label>
          <input id="${f(i)}" name="${f(n.name)}" type="text" value="${f(r??"")}" ${a} />
        </div>
      `}).join("")}function Yt(){const o=y.workItems.filter(s=>s.status==="open");b("inboxCount").textContent=String(o.length);const e=Ne.find(s=>s.id===y.currentRole);b("inboxRoleHint").textContent=`表示中ロール: ${e?e.label:y.currentRole}`;const t=b("workItemList");if(o.length===0){t.innerHTML=`<p class="empty-state">現在のロール（<code>${f(y.currentRole)}</code>）で対応可能な未完了作業はありません。ロールを切り替えるか、新しい案件を開始してください。</p>`;return}const n=new Map(y.instances.map(s=>[s.instance_id,s])),i=new Map(y.definitions.map(s=>[s.definitionVersionId,s]));t.innerHTML=o.map(s=>{const r=n.get(s.instance_id),a=r?i.get(r.definition_version_id):null,c=s.form_ref?Le[s.form_ref]:null,l=s.assignee?`担当: ${f(s.assignee)}`:"未引受",d=c?`
          <form class="work-form" data-instance-id="${f(s.instance_id)}" data-activation-id="${f(s.activation_id)}" data-form-ref="${f(s.form_ref)}">
            ${Jt(c,s,(r==null?void 0:r.variables)??{})}
            <div class="button-row">
              ${s.assignee?"":`<button type="button" class="btn btn-secondary" data-action="claim-work" data-instance-id="${f(s.instance_id)}" data-activation-id="${f(s.activation_id)}">担当を引き受ける</button>`}
              <button type="submit" class="btn btn-primary">作業を完了する</button>
            </div>
          </form>
        `:`
          <div class="validation-box err">
            <strong>要確認:</strong> フォーム定義 <code>${f(s.form_ref||"(未指定)")}</code> が見つかりません。案件詳細から内容を確認・バックアップできます。
          </div>
        `;return`
        <div class="item-card" data-work-activation="${f(s.activation_id)}">
          <div class="item-top">
            <div>
              <strong>${f(s.node_name||s.node_id)}</strong>
              <span class="badge badge-running">${f(s.candidate_role)}</span>
            </div>
            ${c?`<span class="muted">${l}</span>`:'<span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">
            案件: <code>${f(s.instance_id)}</code> / 定義: ${f((a==null?void 0:a.name)??(r==null?void 0:r.definition_version_id)??"-")} / activation: <code>${f(s.activation_id)}</code>
          </div>
          ${d}
        </div>
      `}).join("")}function Zt(o,e){if(!(!o||!Array.isArray(e)))for(const t of e){const n=typeof CSS<"u"&&CSS.escape?CSS.escape(t):t,i=o.querySelectorAll(`[data-element-id="${n}"], [data-node-id="${n}"], #${n}`);for(const s of i)s.classList.add("bpms-active-node")}}async function de(){const o=++Xe,e=b("instanceDetail"),t=y.instances.find(p=>p.instance_id===y.selectedInstanceId);if(!t){e.innerHTML='<p class="empty-state">左の一覧から案件を選択してください。</p>';return}const n=y.definitions.find(p=>p.definitionVersionId===t.definition_version_id),i=V.inspectInstanceCompatibility(t,n),s=await A.getJournal(t.instance_id);if(o!==Xe)return;const r=Date.now();let a=`<p class="empty-state">固定された定義（<code>${f(t.definition_version_id)}</code>）が見つかりません。</p>`;if(n!=null&&n.xml)try{a=y.instanceViewMode==="flow"?V.renderBusinessFlowView(n.xml):V.renderDiagramSvg(n.xml)}catch(p){a=`<p class="empty-state">図面の描画に失敗しました: ${f(p.message)}</p>`}const c=(t.timers??[]).length?`
      <table class="data-table">
        <thead>
          <tr><th>Timer ID</th><th>Node</th><th>状態</th><th>予定時刻 / 残り</th></tr>
        </thead>
        <tbody>
          ${t.timers.map(p=>{const m=Math.max(0,Math.ceil((p.due_at_ms-r)/1e3)),u=p.status==="pending"?`${_e(p.due_at_ms)}（残り約 ${m}秒）`:_e(p.due_at_ms);return`
                <tr>
                  <td><code>${f(p.timer_id)}</code></td>
                  <td><code>${f(p.node_id)}</code></td>
                  <td><span class="badge ${p.status==="fired"?"badge-completed":"badge-warn"}">${f(p.status)}</span></td>
                  <td>${f(u)}</td>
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
          ${s.map(p=>`
              <tr>
                <td>${f(p.revision)}</td>
                <td><code>${f(p.command_kind||p.action||"-")}</code></td>
                <td>${f(p.actor)}</td>
                <td><code>${f(p.command_id)}</code></td>
                <td>${f(_e(p.observed_time_ms))}</td>
              </tr>
            `).join("")}
        </tbody>
      </table>
    `:'<p class="empty-state">監査ログはまだありません。</p>';e.innerHTML=`
    <div class="item-top">
      <div>
        <strong>案件 <code>${f(t.instance_id)}</code></strong>
        <span class="badge ${t.status==="completed"?"badge-completed":"badge-running"}">${f(t.status)}</span>
        ${i.compatible?"":'<span class="badge badge-warn">要確認</span>'}
      </div>
      <span class="muted">Revision: ${f(t.revision)} / 固定定義: <code>${f(t.definition_version_id)}</code></span>
    </div>
    ${i.compatible?"":`<div class="validation-box err" style="margin-top:0.6rem;"><strong>互換性注意:</strong> 未登録フォーム（${f(i.missingForms.join(", ")||"定義欠損")}）を参照しているため、閲覧とバックアップ出力のみ可能です。</div>`}

    <div class="detail-section">
      <h3>プロセス図面（現在トークン: ${f((t.active_nodes??[]).join(", ")||"なし")}）</h3>
      <div id="instanceSvgViewport" class="svg-viewport">${a}</div>
    </div>

    <div class="detail-section">
      <h3>タイマー（模擬待機・ブラウザ稼働中に自動評価）</h3>
      ${c}
    </div>

    <div class="detail-section">
      <h3>案件変数</h3>
      <pre class="json-pre">${f(JSON.stringify(t.variables??{},null,2))}</pre>
    </div>

    <div class="detail-section">
      <h3>ローカル監査ログ（ブラウザ内 IndexedDB 記録）</h3>
      ${l}
    </div>
  `;const d=e.querySelector("#instanceSvgViewport svg");Zt(d,t.active_nodes)}function Ve(){b("instanceCount").textContent=String(y.instances.length);const o=b("instanceList");if(y.instances.length===0){o.innerHTML='<p class="empty-state">実行中または完了済みの案件はまだありません。</p>',de();return}(!y.selectedInstanceId||!y.instances.some(t=>t.instance_id===y.selectedInstanceId))&&(y.selectedInstanceId=y.instances[0].instance_id);const e=new Map(y.definitions.map(t=>[t.definitionVersionId,t]));o.innerHTML=y.instances.map(t=>{const n=e.get(t.definition_version_id),i=V.inspectInstanceCompatibility(t,n);return`
        <button type="button" class="item-card ${t.instance_id===y.selectedInstanceId?"selected":""}" style="text-align:left;cursor:pointer;" data-select-instance="${f(t.instance_id)}">
          <div class="item-top">
            <strong>${f((n==null?void 0:n.name)??t.definition_version_id)}</strong>
            <span class="badge ${t.status==="completed"?"badge-completed":"badge-running"}">${f(t.status)}</span>
          </div>
          <div class="item-meta">
            <code>${f(t.instance_id)}</code> / Rev ${f(t.revision)}
            ${i.compatible?"":' / <span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">現在: ${f((t.active_nodes??[]).join(", ")||"完了")}</div>
        </button>
      `}).join(""),de()}function le(){const o=ct({instances:y.instances,definitions:y.definitions,selectedInstanceId:y.selectedInstanceId,nowMs:Date.now()});ce&&ce.setScene(o);const e=b("simStatusSummary");if(!e)return;const t=o.summary;if(t.total===0){e.textContent="待機中 — 案件を開始すると館内の司書と利用者が連動します";return}const n={idle:"待機中",running:"業務進行中",rework:"差戻し対応中",parallel:"上下巻 並列確保中",timer:"模擬通知待機（タイマー稼働中）",completed:"全案件完了（閲覧ラウンジ）"};e.textContent=`${n[t.stage]??"稼働中"} — 進行中 ${t.running}件 / 完了 ${t.completed}件 / 稼働トークン ${t.activeTokens}`}function Qt(){const o=b("librarySimCanvas");o&&(ce=new zt(o,{onSelectActor:async e=>{if(e!=null&&e.instanceId){if(y.selectedInstanceId=e.instanceId,e.completed||e.role==="timer"){Se("instances"),Ve(),le(),C(`案件 ${e.instanceId}（${e.actionLabel}）を選択しました。`);return}Ne.some(t=>t.id===e.role)&&(y.currentRole=e.role,b("roleSelect").value=e.role),await O(),Se("inbox"),C(`案件 ${e.instanceId} の「${e.actionLabel}」（${e.role}）を表示しました。`)}}}),le())}async function O(){if(!A)return;const[o,e,t,n]=await Promise.all([A.listDefinitions(),A.listInstances(),A.listWorkItems({role:y.currentRole}),A.getArchivedSummary()]);y.definitions=o,y.instances=e,y.workItems=t,y.archivedSummary=n,Wt(),Xt(),Yt(),Ve(),le()}function Se(o){y.activeTab=o;for(const e of document.querySelectorAll(".tab-btn")){const t=e.dataset.tab===o;e.classList.toggle("active",t),e.setAttribute("aria-selected",t?"true":"false")}for(const e of document.querySelectorAll(".tab-panel")){const t=e.id===`tab-${o}`;e.hidden=!t,e.classList.toggle("active",t)}}function en(o,e){const t={};for(const n of e.fields){const i=o.elements.namedItem(n.name);if(i)if(n.type==="boolean")t[n.name]=!!i.checked;else if(n.type==="integer"){const s=Number.parseInt(i.value,10);if(Number.isNaN(s))throw new Error(`${n.label} は整数で入力してください。`);t[n.name]=s}else{const s=String(i.value??"").trim();if(n.required&&!s)throw new Error(`${n.label} を入力してください。`);t[n.name]=s}}return t}async function tn(){var r,a;const o=b("selfTestReport");o.hidden=!1,o.dataset.selftestStatus="running",o.innerHTML=`<h3>▶ 統合検証を実行中...（隔離DB: <code>${f(Ge)}</code>）</h3>`;const e=[],t=(c,l,d="")=>{if(e.push({label:c,ok:!!l,detail:d}),!l)throw new Error(`${c}${d?`: ${d}`:""}`)},n=new at({dbName:Ge,channelName:St});let i=Date.now();const s=new rt({store:n,clock:()=>i});try{await n.clearAll();const c=await s.deployDefinition({xml:oe,label:"上下巻の一括予約 (v1)"});t("1. 上下巻の一括予約（v1 / PT10S）を配備",c.ok);const l=await s.startInstance({definitionVersionId:c.definition.definitionVersionId,actor:"patron-selftest"});t("2. 案件を開始（予約申込が発行される）",l.ok&&l.instance.active_nodes.includes("submitReservation"));const d=l.instance.instance_id,p=l.instance.work_items[0].activation_id,m=await s.completeWorkItem({instanceId:d,activationId:p,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"初回申込"}});t("3. 予約申込を完了し窓口確認へ遷移",m.ok&&m.instance.active_nodes.includes("reviewRequest"));const u=m.instance.work_items.find(E=>E.status==="open").activation_id,_=await s.completeWorkItem({instanceId:d,activationId:u,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"revise",revisionReason:"受取館の再確認"}});t("4. 窓口確認で要修正を選択し予約申込へ差戻し",_.ok&&_.instance.active_nodes.includes("submitReservation"));const w=await s.completeWorkItem({instanceId:d,activationId:p,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"stale",pickupBranch:"中央館"}});t("5. 旧 activationId の再完了を拒否",!w.ok);const R=_.instance.work_items.find(E=>E.status==="open").activation_id,v=(await s.completeWorkItem({instanceId:d,activationId:R,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"再提出"}})).instance.work_items.find(E=>E.status==="open").activation_id,k=await s.completeWorkItem({instanceId:d,activationId:v,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"accept",revisionReason:"確認済み"}}),$=k.instance.work_items.filter(E=>E.status==="open");t("6. 再提出→受付で上巻・下巻の並列確保へ分岐",k.ok&&$.length===2);const T=oe.replace("PT10S","PT30S"),M=await s.deployDefinition({xml:T,label:"上下巻の一括予約 (v2 / PT30S)"});t("7. 実行中案件がある状態で v2 (PT30S) を配備",M.ok);const L=$.find(E=>E.node_id==="reserveUpperVolume"),g=$.find(E=>E.node_id==="reserveLowerVolume"),N=await s.completeWorkItem({instanceId:d,activationId:L.activation_id,actor:"upper-selftest",actorRole:"library.upper",input:{upperVolumeReady:!0,upperShelfCode:"010-M-1",upperNote:"確保済み"}});t("8. 上巻確保のみ完了時点では合流せず待機",N.ok&&N.instance.timers.length===0);const x=await s.completeWorkItem({instanceId:d,activationId:g.activation_id,actor:"lower-selftest",actorRole:"library.lower",input:{lowerVolumeReady:!0,lowerShelfCode:"010-M-2",lowerNote:"確保済み"}}),P=x.instance.timers[0];t("9. 両巻完了で1回だけ合流し、旧版固定の PT10S タイマーが1件登録",x.ok&&x.instance.timers.length===1&&P.due_at_ms-i===1e4),i+=5e3;const j=await s.tickDueTimers();t("10. 10秒未満ではタイマー未発火",j.fired.length===0),i+=6e3;const S=await s.tickDueTimers();t("11. 10秒経過後に模擬通知待機タイマーが1回発火",S.fired.length===1);const z=(r=(await n.getInstance(d)).work_items.find(E=>E.status==="open"&&E.node_id==="notifyReady"))==null?void 0:r.activation_id,Ee=(a=(await s.completeWorkItem({instanceId:d,activationId:z,actor:"counter-selftest",actorRole:"library.counter",input:{noticeChannel:"マイページ表示",holdShelfNo:"R-12"}})).instance.work_items.find(E=>E.status==="open"&&E.node_id==="checkoutBooks"))==null?void 0:a.activation_id,pe=await s.completeWorkItem({instanceId:d,activationId:Ee,actor:"counter-selftest",actorRole:"library.counter",input:{checkoutVerified:!0,loanDays:14,checkoutNote:"貸出完了"}});t("12. 用意完了案内→窓口貸出で案件完了",pe.ok&&pe.instance.status==="completed");const Ie=await s.deployDefinition({xml:Qe});t("13. 未対応 ScriptTask 定義を要素ID付きで配備拒否",!Ie.ok&&Ie.diagnostics.some(E=>E.element_id==="autoCatalogScript")),o.dataset.selftestStatus="passed",o.innerHTML=`
      <h3>✅ 統合検証 完了（全 ${e.length}項目 合格 / 本番DB未変更）</h3>
      <ol class="selftest-steps">
        ${e.map(E=>`<li class="pass">${f(E.label)}</li>`).join("")}
      </ol>
    `}catch(c){o.dataset.selftestStatus="failed",o.innerHTML=`
      <h3>❌ 統合検証 失敗: ${f(c.message)}</h3>
      <ol class="selftest-steps">
        ${e.map(l=>`<li class="${l.ok?"pass":"fail"}">${f(l.label)}</li>`).join("")}
      </ol>
    `}finally{await n.close()}}async function nn(o){const e=await A.inspectBackup(o),t=b("restorePreviewBody"),n=b("btnConfirmRestore");if(!e.ok)y.pendingRestoreBundle=null,n.disabled=!0,t.innerHTML=`
      <strong style="color:#991b1b;">バックアップファイルに問題があるため復元できません:</strong>
      <ul class="diag-list">${e.errors.map(i=>`<li>${f(i)}</li>`).join("")}</ul>
    `;else{y.pendingRestoreBundle=o,n.disabled=!1;const i=e.legacyArchiveCounts.definitions>0||e.legacyArchiveCounts.instances>0?`<li>以前のサンプルの退避対象: 定義 ${e.legacyArchiveCounts.definitions}件 / 案件 ${e.legacyArchiveCounts.instances}件（通常一覧には混入せず退避ストアへ分離）</li>`:"",s=e.conflicts.length>0?`<li>既存レコードとのID重複（安全のため既存データを保持・スキップ）: ${e.conflicts.length}件</li>`:"",r=e.warnings.length>0?`<li>注意事項: ${f(e.warnings.join(" / "))}</li>`:"";t.innerHTML=`
      <ul>
        <li>取り込み対象の定義: ${e.counts.definitions}件</li>
        <li>取り込み対象の案件: ${e.counts.instances}件</li>
        <li>取り込み対象のローカル監査ログ: ${e.counts.journal}件</li>
        <li>既に同一内容のため変更なし: ${e.unchangedCount}件</li>
        ${i}
        ${s}
        ${r}
      </ul>
    `}b("restoreModal").hidden=!1}function Ze(){y.pendingRestoreBundle=null,b("restoreModal").hidden=!0}function on(){var o,e;b("roleSelect").addEventListener("change",async t=>{y.currentRole=t.target.value,await O()});for(const t of document.querySelectorAll(".tab-btn"))t.addEventListener("click",()=>Se(t.dataset.tab));b("templateList").addEventListener("click",t=>{const n=t.target.closest("[data-template-key]");if(!n)return;const i=et.find(s=>s.key===n.dataset.templateKey);i&&(b("xmlInput").value=i.xml,b("defLabelInput").value="",b("validationOutput").hidden=!0,J())}),b("xmlInput").addEventListener("input",()=>J()),b("bpmnFileInput").addEventListener("change",async t=>{var i;const n=(i=t.target.files)==null?void 0:i[0];n&&(b("xmlInput").value=await n.text(),J(),t.target.value="")}),b("btnPreviewBpmn").addEventListener("click",()=>{y.previewMode="bpmn",b("btnPreviewBpmn").classList.add("active"),b("btnPreviewFlow").classList.remove("active"),J()}),b("btnPreviewFlow").addEventListener("click",()=>{y.previewMode="flow",b("btnPreviewFlow").classList.add("active"),b("btnPreviewBpmn").classList.remove("active"),J()}),b("btnInstBpmn").addEventListener("click",()=>{y.instanceViewMode="bpmn",b("btnInstBpmn").classList.add("active"),b("btnInstFlow").classList.remove("active"),de()}),b("btnInstFlow").addEventListener("click",()=>{y.instanceViewMode="flow",b("btnInstFlow").classList.add("active"),b("btnInstBpmn").classList.remove("active"),de()}),b("btnValidate").addEventListener("click",()=>{const t=V.validateDefinition(b("xmlInput").value);Ye(t)}),b("btnDeploy").addEventListener("click",async()=>{const t=await V.deployDefinition({xml:b("xmlInput").value,label:b("defLabelInput").value.trim()});Ye(t.ok?{ok:!0,ir:t.definition.ir}:t),t.ok?(C(`定義「${t.definition.name}」(${t.definition.definitionVersionId}) を配備しました。`),await O()):C("定義の検証に失敗したため配備を中止しました。",{isError:!0})}),b("deployedList").addEventListener("click",async t=>{const n=t.target.closest("[data-action]");if(!n)return;const i=n.dataset.defId,s=n.dataset.action;if(s==="start-instance"){const r=await V.startInstance({definitionVersionId:i,actor:`local-${y.currentRole}`});if(!r.ok){C(`案件開始に失敗しました: ${r.error_message}`,{isError:!0});return}y.selectedInstanceId=r.instance.instance_id,C(`案件 ${r.instance.instance_id} を開始しました。`),await O(),Se("inbox");return}if(s==="load-def-xml"){const r=y.definitions.find(a=>a.definitionVersionId===i);r&&(b("xmlInput").value=r.xml,b("defLabelInput").value=r.name,J());return}if(s==="delete-def"){if(!window.confirm(`定義 ${i} を一覧から削除しますか？`))return;await A.deleteDefinition(i),C(`定義 ${i} を削除しました。`),await O()}}),b("workItemList").addEventListener("click",async t=>{const n=t.target.closest('[data-action="claim-work"]');if(!n)return;const i=await V.claimWorkItem({instanceId:n.dataset.instanceId,activationId:n.dataset.activationId,actor:`local-${y.currentRole}`,actorRole:y.currentRole});if(!i.ok){C(`担当引受に失敗しました: ${i.error_message}`,{isError:!0});return}C("作業の担当を引き受けました。"),await O()}),b("workItemList").addEventListener("submit",async t=>{const n=t.target.closest(".work-form");if(!n)return;t.preventDefault();const i=Le[n.dataset.formRef];if(!i)return;let s;try{s=en(n,i)}catch(a){C(a.message,{isError:!0});return}const r=await V.completeWorkItem({instanceId:n.dataset.instanceId,activationId:n.dataset.activationId,actor:`local-${y.currentRole}`,actorRole:y.currentRole,input:s});if(!r.ok){C(`作業完了に失敗しました: ${r.error_message}`,{isError:!0});return}y.selectedInstanceId=r.instance.instance_id,C(`案件 ${r.instance.instance_id} の作業を完了しました（状態: ${r.instance.status}）。`),await O()}),b("instanceList").addEventListener("click",t=>{const n=t.target.closest("[data-select-instance]");n&&(y.selectedInstanceId=n.dataset.selectInstance,Ve(),le())}),(o=b("btnSimTogglePlay"))==null||o.addEventListener("click",()=>{if(!ce)return;const t=ce.togglePlay(),n=b("btnSimTogglePlay");n.textContent=t?"一時停止":"再生",n.setAttribute("aria-pressed",t?"false":"true")}),(e=b("btnSimCollapse"))==null||e.addEventListener("click",()=>{const t=b("librarySimBody"),n=b("btnSimCollapse");if(!t||!n)return;const i=!t.hidden;t.hidden=i,n.textContent=i?"展開する":"折りたたむ",n.setAttribute("aria-expanded",i?"false":"true")}),b("btnSelfTest").addEventListener("click",()=>tn()),b("btnExport").addEventListener("click",async()=>{const t=await A.exportBackup(),n=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);Je(`bpms-backup-${n}.json`,t),C(`バックアップを出力しました（定義 ${t.definitions.length}件 / 案件 ${t.instances.length}件）。`)}),b("btnImport").addEventListener("click",()=>b("importFile").click()),b("importFile").addEventListener("change",async t=>{var i;const n=(i=t.target.files)==null?void 0:i[0];if(n){t.target.value="";try{const s=JSON.parse(await n.text());await nn(s)}catch(s){C(`バックアップ JSON の読込に失敗しました: ${s.message}`,{isError:!0})}}}),b("btnCancelRestore").addEventListener("click",()=>Ze()),b("btnConfirmRestore").addEventListener("click",async()=>{if(y.pendingRestoreBundle)try{const t=await A.importBackup(y.pendingRestoreBundle);Ze(),C(`バックアップを復元しました（定義 ${t.definitions}件 / 案件 ${t.instances}件 / 退避分離 ${t.archivedDefinitions}件）。`),await O()}catch(t){C(`復元に失敗しました: ${t.message}`,{isError:!0})}}),b("btnExportArchive").addEventListener("click",async()=>{const t=await A.exportArchivedLegacy(),n=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);Je(`bpms-legacy-archive-${n}.json`,t),C(`退避データ（${t.total}レコード）を JSON 出力しました。`)}),b("btnPurgeArchive").addEventListener("click",async()=>{if(!window.confirm("以前のサンプルの退避データを完全に削除しますか？この操作は取り消せません。"))return;const t=await A.purgeArchivedLegacy();C(`退避データ（${t.purged}レコード）を削除しました。`),await O()}),b("btnRetryDb").addEventListener("click",()=>{dt(),lt()})}async function lt(){ge&&(clearInterval(ge),ge=null),ye&&(ye(),ye=null),A&&await A.close(),A=new at({dbName:tt,channelName:nt,onBlocked:e=>{ne("他のタブでデータベースが開かれています",e.message,{allowRetry:!0})},onVersionChange:()=>{ne("別タブでデータベースが更新されました","最新バージョンへ切り替えるため接続を閉じました。ページを再読み込みまたは再試行してください。",{allowRetry:!0})}}),V=new rt({store:A});try{await A.open(),dt()}catch(e){const t=(e==null?void 0:e.code)!=="db-version-too-new";ne("データベースを開けませんでした",e.message,{allowRetry:t});return}const o=await V.prepareDefinitionRecord({xml:oe,label:"上下巻の一括予約",versionNumber:1});if(!o.ok){ne("初期定義の準備に失敗しました",JSON.stringify(o.diagnostics),{allowRetry:!0});return}try{await A.runMigration({initialDefinition:o.definition})}catch(e){ne("データベース移行に失敗しました",e.message,{allowRetry:!0});return}b("xmlInput").value=oe,J(),await V.tickDueTimers(),await O(),ye=A.onSync(async()=>{await O()}),ge=setInterval(async()=>{var e;try{if((await V.tickDueTimers()).fired.length>0)await O();else if(y.instances.some(i=>{var s;return(s=i.timers)==null?void 0:s.some(r=>r.status==="pending")})&&le(),y.activeTab==="instances"&&y.selectedInstanceId){const i=y.instances.find(s=>s.instance_id===y.selectedInstanceId);(e=i==null?void 0:i.timers)!=null&&e.some(s=>s.status==="pending")&&await de()}}catch{}},1e3),y.initialized=!0}Kt();Ut();Qt();on();lt();
