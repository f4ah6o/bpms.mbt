import{p as re,v as yt,l as gt,e as ht,r as wt,a as _t,d as vt}from"./vendor-bpmn-BelqZIeE.js";import{_ as kt}from"./bpms-core-HMGp07ru.js";(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))t(i);new MutationObserver(i=>{for(const s of i)if(s.type==="childList")for(const r of s.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&t(r)}).observe(document,{childList:!0,subtree:!0});function n(i){const s={};return i.integrity&&(s.integrity=i.integrity),i.referrerPolicy&&(s.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?s.credentials="include":i.crossOrigin==="anonymous"?s.credentials="omit":s.credentials="same-origin",s}function t(i){if(i.ep)return;i.ep=!0;const s=n(i);fetch(i.href,s)}})();const He={startEvent:"StartEvent",endEvent:"EndEvent",userTask:"UserTask",exclusiveGateway:"ExclusiveGateway",parallelGateway:"ParallelGateway",intermediateCatchEvent:"IntermediateCatchEvent",scriptTask:"ScriptTask",serviceTask:"ServiceTask",sendTask:"SendTask",receiveTask:"ReceiveTask",manualTask:"ManualTask",businessRuleTask:"BusinessRuleTask",task:"Task",inclusiveGateway:"InclusiveGateway",eventBasedGateway:"EventBasedGateway",complexGateway:"ComplexGateway",subProcess:"SubProcess",callActivity:"CallActivity",boundaryEvent:"BoundaryEvent",intermediateThrowEvent:"IntermediateThrowEvent"};function Le(o){return String(o??"").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&")}function we(o){const e={},n=/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;let t;for(;(t=n.exec(o))!==null;)e[t[1]]=Le(t[2]??t[3]??"");return e}function St(o){const e=String(o??"").trim(),n=/^PT([1-9]\d*)([SMH])$/.exec(e);if(!n)return 0;const t=Number(n[1]),i=n[2];return i==="S"?t*1e3:i==="M"?t*6e4:i==="H"?t*36e5:0}function Bt(o){const n=/<(?:[\w-]+:)?process\b([^>]*)>/i.exec(o);if(!n)return null;const t=we(n[1]),i=n.index+n[0].length,s=/<\/(?:[\w-]+:)?process\s*>/i,r=o.slice(i),a=s.exec(r),c=a?r.slice(0,a.index):r;return{attrs:t,body:c}}function ze(o){const e=Bt(o);if(!e)return{process_id:"",name:"",is_executable:!1,nodes:[],flows:[]};const{attrs:n,body:t}=e,i=[],s=[],r=Object.keys(He).join("|"),a=new RegExp(`<(?:[\\w-]+:)?(${r})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w-]+:)?\\1\\s*>)`,"g");let c;for(;(c=a.exec(t))!==null;){const p=c[1],m=we(c[2]??""),u=c[3]??"",_=He[p]??p;let w="",x="";const g=/<(?:[\w-]+:)?work\b([^>]*?)\/?>/.exec(u);if(g){const k=we(g[1]);w=k.candidateRole??"",x=k.formRef??""}let v=0;if(_==="IntermediateCatchEvent"){const k=/<(?:[\w-]+:)?timeDuration\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?timeDuration\s*>/.exec(u);k&&(v=St(Le(k[1])))}i.push({id:m.id??"",kind:_,name:m.name??m.id??"",candidate_role:w,form_ref:x,default_flow:m.default??"",timer_duration_ms:v})}const l=/<(?:[\w-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?sequenceFlow\s*>)/g,d=new Set(i.map(p=>p.default_flow).filter(Boolean));for(;(c=l.exec(t))!==null;){const p=we(c[1]??""),m=c[2]??"";let u="";const _=/<(?:[\w-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?conditionExpression\s*>/.exec(m);_&&(u=Le(_[1]).trim());const w=p.id??"";s.push({id:w,source:p.sourceRef??"",target:p.targetRef??"",condition_expr:u,is_default:d.has(w)})}return{process_id:n.id??"",name:n.name??n.id??"",is_executable:String(n.isExecutable??"").toLowerCase()==="true",nodes:i,flows:s}}function It(o){var a;let e;const n=[];try{e=re(o)}catch(c){return{ok:!1,doc:null,ir:ze(o),bpmnDiagnostics:[{element_id:"",code:((a=c==null?void 0:c.diagnostic)==null?void 0:a.code)??"xml-parse-error",reason:(c==null?void 0:c.message)??"Failed to parse BPMN XML",fix:"Check BPMN 2.0 XML syntax and namespaces"}]}}const t=yt(e)??[];for(const c of t)c.severity==="error"&&n.push({element_id:c.element_id??c.id??"",code:c.code??"bpmn-semantics",reason:c.message??"BPMN semantic error",fix:"Fix the BPMN semantic violation reported by @f12o/bpmn"});const s=(gt(e)??[]).filter(c=>c.severity!=="error"),r=ze(o);return{ok:n.length===0,doc:e,ir:r,bpmnDiagnostics:n,warnings:s}}function Re(o,e={}){let n;try{n=ht({xml:o},e)}catch(i){return[{flow_id:"*",ok:!1,matched:!1,error:(i==null?void 0:i.message)??"Failed to evaluate BPMN expressions"}]}const t=[];for(const i of n)i.role==="conditionExpression"&&(i.status==="evaluated"&&typeof i.value=="boolean"?t.push({flow_id:i.element_id,ok:!0,matched:i.value,error:""}):t.push({flow_id:i.element_id,ok:!1,matched:!1,error:i.message||`Condition on ${i.element_id} did not evaluate to a boolean`}));return t}const Ae=[{id:"patron",label:"利用者 (patron)"},{id:"library.counter",label:"図書館窓口 (library.counter)"},{id:"library.upper",label:"上巻担当 (library.upper)"},{id:"library.lower",label:"下巻担当 (library.lower)"},{id:"admin",label:"管理者 (admin / 検証用・全ロール操作可)"}],Ue=["中央館","みどり東分館","みどり南分館"],Ce={"library.request@1":{id:"library.request@1",title:"上下巻 一括予約申込フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0142"},{name:"bookTitle",label:"書名（上下巻セット）",type:"text",required:!0,defaultValue:"森の図書館学入門（上・下）"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Ue,defaultValue:"中央館"},{name:"requestNote",label:"申込メモ",type:"text",required:!1,defaultValue:"上下巻そろってから受取希望"}]},"library.review@1":{id:"library.review@1",title:"窓口確認フォーム",fields:[{name:"reviewDecision",label:"受付判定",type:"select",required:!0,options:["accept","revise"],defaultValue:"accept"},{name:"revisionReason",label:"訂正理由・確認メモ",type:"text",required:!1,defaultValue:"利用者番号・書誌情報を確認済み"}]},"library.upper@1":{id:"library.upper@1",title:"上巻 確保フォーム",fields:[{name:"upperVolumeReady",label:"上巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"upperShelfCode",label:"上巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-1"},{name:"upperNote",label:"上巻 確保メモ",type:"text",required:!1,defaultValue:"中央館2階書架より確保"}]},"library.lower@1":{id:"library.lower@1",title:"下巻 確保フォーム",fields:[{name:"lowerVolumeReady",label:"下巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"lowerShelfCode",label:"下巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-2"},{name:"lowerNote",label:"下巻 確保メモ",type:"text",required:!1,defaultValue:"みどり東分館より連絡便で確保"}]},"library.notify@1":{id:"library.notify@1",title:"用意完了案内フォーム",fields:[{name:"noticeChannel",label:"案内方法（模擬）",type:"select",required:!0,options:["窓口掲示","電話連絡","マイページ表示"],defaultValue:"マイページ表示"},{name:"holdShelfNo",label:"予約棚番号",type:"text",required:!0,defaultValue:"R-12"}]},"library.checkout@1":{id:"library.checkout@1",title:"窓口貸出フォーム",fields:[{name:"checkoutVerified",label:"利用者カード提示を確認",type:"boolean",required:!0,defaultValue:!0},{name:"loanDays",label:"貸出期間（日・整数）",type:"integer",required:!0,defaultValue:14},{name:"checkoutNote",label:"貸出メモ",type:"text",required:!1,defaultValue:"上下巻2冊を貸出処理済み"}]},"library.standard_request@1":{id:"library.standard_request@1",title:"通常予約 受付確認フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0288"},{name:"bookTitle",label:"書名",type:"text",required:!0,defaultValue:"星めぐりの植物図鑑"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Ue,defaultValue:"中央館"},{name:"hasOverdue",label:"延滞資料あり",type:"boolean",required:!0,defaultValue:!1},{name:"stock",label:"在庫区分",type:"select",required:!0,options:["local","remote","onLoan"],defaultValue:"local"}]},"library.fulfill@1":{id:"library.fulfill@1",title:"資料確保フォーム",fields:[{name:"itemSecured",label:"資料を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"fulfillNote",label:"確保メモ",type:"text",required:!1,defaultValue:"予約棚へ回送済み"}]},"library.return@1":{id:"library.return@1",title:"返却確認フォーム",fields:[{name:"bookTitle",label:"返却書名",type:"text",required:!0,defaultValue:"水辺の建築スケッチ"},{name:"conditionOk",label:"汚破損なしを確認",type:"boolean",required:!0,defaultValue:!0},{name:"returnNote",label:"返却メモ",type:"text",required:!1,defaultValue:"通常返却完了"}]}},ne=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,Et=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,xt=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,ot=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,st=[{key:"library-batch-reservation",file:"examples/library-batch-reservation.bpmn",processId:"library_batch_reservation",title:"上下巻の一括予約（要修正ループ・並列確保・PT10S模擬通知・貸出）",description:"予約申込 → 窓口確認 → XOR(要修正/受付) → 並列(上巻・下巻の確保) → 合流 → 模擬通知待機(PT10S) → 用意完了案内 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!0,xml:ne},{key:"library-reservation",file:"examples/library-reservation.bpmn",processId:"library_reservation",title:"通常予約（延滞判定・在庫区分分岐・窓口貸出）",description:"予約受付確認 → 延滞確認(延滞ありは受付不可) → 在庫区分(local/remote/onLoan) → 資料確保 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!1,xml:Et},{key:"library-return",file:"examples/library-return.bpmn",processId:"library_return",title:"返却受付（最小例：開始 → 返却確認 → 完了）",description:"窓口職員が返却を確認して完了する最小ワークフロー",deployable:!0,defaultAutoDeploy:!1,xml:xt},{key:"library-unsupported-script",file:"examples/library-unsupported-script.bpmn",processId:"library_unsupported_script",title:"【配備拒否例】未対応要素（ScriptTask含む）",description:"配備拒否の動作確認用サンプルです。未対応の ScriptTask に対して要素ID・理由・修正案を表示し、配備を拒否します（初期配備されません）。",deployable:!1,defaultAutoDeploy:!1,xml:ot}],rt="bpms_mbt_v1",_e=2,at="bpms-mbt-sync",Ke="bpms_mbt_selftest_v2",Mt="bpms-selftest-v2",Se="bpms.mbt/backup@1",Rt="bpms.mbt/legacy-archive@1",W="migration_v2",Ee="previous-sample-fingerprint-match",Pt="7d040ce51b47da6a70ce6be9ed89fe59d13ab53295ebc12293c14164d2747438",ie=Object.freeze(["definitions","instances","workItems","timers","receipts","journal"]),ue=Object.freeze([...ie,"meta","archivedLegacy"]),ct=Object.freeze({definitions:"definitionVersionId",instances:"instance_id",workItems:"key",timers:"key",receipts:"key",journal:"key",meta:"key",archivedLegacy:"key"});function O(){return{definitions:0,instances:0,workItems:0,timers:0,receipts:0,journal:0}}function ce(){return{definitions:[],instances:[],workItems:[],timers:[],receipts:[],journal:[]}}function H(o,e,n=void 0){const t=new Error(e);return t.code=o,n!==void 0&&(t.details=n),t}function de(o){return o!==null&&typeof o=="object"&&!Array.isArray(o)}function ee(o){const e=te(o??null);let n=2166136261;for(let t=0;t<e.length;t++)n^=e.charCodeAt(t),n=Math.imul(n,16777619);return(n>>>0).toString(16).padStart(8,"0")+":"+e.length}async function le(o){var i;if(typeof o!="string")throw new TypeError("Expected raw XML string for SHA-256 calculation");const e=(i=globalThis.crypto)==null?void 0:i.subtle;if(!e||typeof e.digest!="function")throw H("crypto-unavailable","Web Crypto subtle.digest is required for SHA-256 verification");const n=new TextEncoder().encode(o),t=await e.digest("SHA-256",n);return Array.from(new Uint8Array(t)).map(s=>s.toString(16).padStart(2,"0")).join("")}function je(o){if(o===void 0)return new Set([Pt]);const e=new Set;for(const n of o)typeof n=="string"&&/^[0-9a-f]{64}$/i.test(n.trim())&&e.add(n.trim().toLowerCase());return e}function Z(o,e){if(!de(e))return;const n=ct[o];if(!n)return;const t=e[n];return typeof t=="string"&&t.length>0?t:void 0}function $t(o,e){return`${o}::${e}`}function te(o){if(o===null||typeof o!="object")return JSON.stringify(o);if(Array.isArray(o))return`[${o.map(te).join(",")}]`;const e=Object.keys(o).sort(),n=[];for(const t of e)o[t]!==void 0&&n.push(`${JSON.stringify(t)}:${te(o[t])}`);return`{${n.join(",")}}`}function fe(o){const e=(o.definitions??[]).map(a=>`${a.definitionVersionId}:${typeof a.xml=="string"?ee(a.xml):"non-string"}`).sort(),n=(o.instances??[]).map(a=>`${a.instance_id}:${a.revision}:${a.definition_version_id}`).sort(),t=(o.workItems??[]).map(a=>`${a.key??`${a.instance_id}::${a.activation_id}`}:${a.status}:${a.assignee??""}`).sort(),i=(o.timers??[]).map(a=>`${a.key??`${a.instance_id}::${a.timer_id}`}:${a.status}:${a.due_at_ms}`).sort(),s=(o.receipts??[]).map(a=>a.key??`${a.instanceId}::${a.commandId}`).sort(),r=(o.journal??[]).map(a=>a.key??`${a.instance_id}::${String(a.revision).padStart(8,"0")}`).sort();return ee({defIds:e,insts:n,workKeys:t,timerKeys:i,receiptKeys:s,journalKeys:r})}async function Te(o){const e=new Map,n=new Set;for(const t of o??[]){const i=Z("definitions",t);if(!i)continue;if(typeof t.xml!="string"){n.add(i);continue}const s=await le(t.xml);e.set(i,s)}return{digestByDefId:e,unverifiableIds:n}}function Ve(o,e,n,t=new Set){const i=new Set,s=new Set,r=ce(),a=ce(),c=O(),l=[];for(const d of o.definitions??[]){const p=Z("definitions",d);if(!p){l.push("Skipping definition without valid definitionVersionId");continue}if(t.has(p)){l.push(`Definition ${p} has non-string xml; preserved in active store`),a.definitions.push(d);continue}const m=e.get(p);m&&n.has(m)?(i.add(p),r.definitions.push(d),c.definitions+=1):a.definitions.push(d)}for(const d of o.instances??[]){const p=Z("instances",d);if(!p){l.push("Instance record missing valid instance_id; preserved"),a.instances.push(d);continue}typeof d.definition_version_id=="string"&&i.has(d.definition_version_id)?(s.add(p),r.instances.push(d),c.instances+=1):a.instances.push(d)}for(const d of o.workItems??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.workItems.push(d),c.workItems+=1):a.workItems.push(d);for(const d of o.timers??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.timers.push(d),c.timers+=1):a.timers.push(d);for(const d of o.receipts??[])typeof d.instanceId=="string"&&s.has(d.instanceId)?(r.receipts.push(d),c.receipts+=1):a.receipts.push(d);for(const d of o.journal??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.journal.push(d),c.journal+=1):a.journal.push(d);return{quarantinedDefIds:i,quarantinedInstanceIds:s,archivedRecords:r,activeRecords:a,archivedCounts:c,warnings:l}}function Nt(o){const e=[],n=[],t=o==null?void 0:o.instance_id;if(typeof t!="string"||!t)return{workItems:e,timers:n};if(Array.isArray(o.work_items))for(const i of o.work_items){if(!de(i))continue;const s=i.activation_id??i.work_item_id??i.id??i.key;if(typeof s!="string"||!s)continue;const r=typeof i.key=="string"&&i.key.length>0?i.key:`${t}::${s}`;e.push({...structuredClone(i),key:r,instance_id:typeof i.instance_id=="string"?i.instance_id:t})}if(Array.isArray(o.timers))for(const i of o.timers){if(!de(i))continue;const s=i.timer_id??i.timerId??i.id??i.key;if(typeof s!="string"||!s)continue;const r=typeof i.key=="string"&&i.key.length>0?i.key:`${t}::${s}`;n.push({...structuredClone(i),key:r,instance_id:typeof i.instance_id=="string"?i.instance_id:t})}return{workItems:e,timers:n}}function dt({initialDef:o,initialDigest:e,existingDefinitions:n,existingDigestByDefId:t}){if(!o)return{action:"none",definition:null};const i=o.definitionVersionId;if(typeof i!="string"||!i)throw H("invalid-initial-definition","Initial definition is missing definitionVersionId");for(const p of n){const m=p.definitionVersionId;if(t.get(m)===e)return{action:"skip-existing-digest",definition:p}}const s=new Set(n.map(p=>p.definitionVersionId));if(!s.has(i))return{action:"deploy",definition:structuredClone(o)};const r=o.processId||"library_batch_reservation";let a=(typeof o.version=="number"?o.version:1)+1;const c=e.slice(0,8);let l=`${r}@v${a}-${c}`;for(;s.has(l);)a+=1,l=`${r}@v${a}-${c}`;return{action:"deploy-renamed",definition:{...structuredClone(o),definitionVersionId:l,version:a},collidedWithId:i}}function Fe(o,e=Date.now(),n=Ee){const t=[];for(const i of ie)for(const s of o[i]??[]){const r=Z(i,s);r&&t.push({key:$t(i,r),store:i,record:structuredClone(s),archivedAtMs:e,reason:n})}return t}function qe(o){const e=O();let n=0;for(const t of o??[])t&&typeof t.store=="string"&&t.store in e&&(e[t.store]+=1,n+=1);return{total:n,counts:e}}function lt(o,e=Date.now()){const n=qe(o),t={format:Rt,exportedAtMs:e,total:n.total,counts:n.counts,...ce()};for(const i of o??[])i&&typeof i.store=="string"&&i.store in t&&t[i.store].push(structuredClone(i.record));return t}async function De(o,e,{currentArchivedKeys:n=new Set,testLegacyDigests:t=void 0,conflictPolicy:i="keep-existing"}={}){const s=[],r=[],a=[],c=[],l=[];if(!de(o))return{ok:!1,format:null,errors:["Backup payload must be a JSON object"],warnings:r,counts:O(),legacyArchiveCounts:O(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};o.format!==Se&&s.push(`Invalid backup format (expected ${Se})`);for(const y of["definitions","instances","receipts","journal"])Array.isArray(o[y])||s.push(`Missing or invalid required array "${y}"`);for(const y of["workItems","timers"])o[y]!==void 0&&!Array.isArray(o[y])&&s.push(`Invalid optional array "${y}"`);if(s.length>0)return{ok:!1,format:o.format??null,errors:s,warnings:r,counts:O(),legacyArchiveCounts:O(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};const d=ce();for(const y of ie){const N=Array.isArray(o[y])?o[y]:[],M=new Map;for(let P=0;P<N.length;P+=1){const T=N[P];if(!de(T)){s.push(`${y}[${P}] must be a plain object`);continue}const S=structuredClone(T);y==="receipts"&&!S.key&&S.instanceId&&S.commandId&&(S.key=`${S.instanceId}::${S.commandId}`),y==="journal"&&!S.key&&S.instance_id&&typeof S.revision=="number"&&(S.key=`${S.instance_id}::${String(S.revision).padStart(8,"0")}`);const j=Z(y,S);if(!j){s.push(`${y}[${P}] is missing string primary key "${ct[y]}"`);continue}if(y==="definitions"&&typeof S.xml!="string"){s.push(`definitions[${P}] (${j}) is missing string "xml"`);continue}if(y==="instances"&&typeof S.definition_version_id!="string"){s.push(`instances[${P}] (${j}) is missing string "definition_version_id"`);continue}if(y==="receipts"&&(typeof S.instanceId!="string"||typeof S.commandId!="string")){s.push(`receipts[${P}] (${j}) must include string "instanceId" and "commandId"`);continue}if(y==="journal"&&typeof S.instance_id!="string"){s.push(`journal[${P}] (${j}) is missing string "instance_id"`);continue}if((y==="workItems"||y==="timers")&&typeof S.instance_id!="string"){s.push(`${y}[${P}] (${j}) is missing string "instance_id"`);continue}const z=te(S);if(M.has(j)){M.get(j)===z?a.push({store:y,id:j,kind:"identical-in-bundle"}):s.push(`Conflicting duplicate records in bundle for ${y} key "${j}"`);continue}M.set(j,z),d[y].push(S)}}if(s.length>0)return{ok:!1,format:o.format,errors:s,warnings:r,counts:O(),legacyArchiveCounts:O(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:l,plan:null};const p=new Set(d.workItems.map(y=>y.key)),m=new Set(d.timers.map(y=>y.key));for(const y of d.instances){const N=Nt(y);for(const M of N.workItems)p.has(M.key)||(p.add(M.key),d.workItems.push(M));for(const M of N.timers)m.has(M.key)||(m.add(M.key),d.timers.push(M))}const u=new Set([...d.definitions.map(y=>y.definitionVersionId),...((e==null?void 0:e.definitions)??[]).map(y=>y.definitionVersionId)]);for(const y of d.instances)u.has(y.definition_version_id)||(l.push({store:"instances",id:y.instance_id,missingDefinitionVersionId:y.definition_version_id}),r.push(`Instance "${y.instance_id}" references missing definition "${y.definition_version_id}"`));const _=je(t),{digestByDefId:w,unverifiableIds:x}=await Te(d.definitions),g=Ve(d,w,_,x);r.push(...g.warnings);const v=ce(),k=O();let $=0;for(const y of ie){const N=new Map;for(const M of(e==null?void 0:e[y])??[]){const P=Z(y,M);P&&N.set(P,M)}for(const M of g.activeRecords[y]){const P=Z(y,M);if(P)if(N.has(P)){const T=N.get(P);te(T)===te(M)?($+=1,a.push({store:y,id:P,kind:"already-present"})):(c.push({store:y,id:P}),i==="overwrite"&&(v[y].push(M),k[y]+=1))}else v[y].push(M),k[y]+=1}}const F=Fe(g.archivedRecords,Date.now(),Ee),R=[],A=O();for(const y of F){if(n.has(y.key)){a.push({store:"archivedLegacy",id:y.key,kind:"already-archived"});continue}R.push(y),A[y.store]+=1}return{ok:!0,format:o.format,errors:s,warnings:r,counts:k,legacyArchiveCounts:A,unchangedCount:$,duplicates:a,conflicts:c,missingReferences:l,plan:{activeUpserts:v,archiveEntries:R,quarantinedDefIds:[...g.quarantinedDefIds],quarantinedInstanceIds:[...g.quarantinedInstanceIds]}}}class Lt{constructor(){this.definitions=new Map,this.instances=new Map,this.workItems=new Map,this.timers=new Map,this.receipts=new Map,this.journal=new Map,this.meta=new Map,this.archivedLegacy=new Map}async open(){return this}close(){}notify(){}onSync(){return()=>{}}async putDefinition(e){return this.definitions.set(e.definitionVersionId,structuredClone(e)),e}async getDefinition(e){const n=this.definitions.get(e);return n?structuredClone(n):null}async deleteDefinition(e){this.definitions.delete(e)}async listDefinitions(){return Array.from(this.definitions.values()).map(e=>structuredClone(e)).sort((e,n)=>(n.deployedAtMs??0)-(e.deployedAtMs??0))}async getInstance(e){const n=this.instances.get(e);return n?structuredClone(n):null}async listInstances(){return Array.from(this.instances.values()).map(e=>structuredClone(e)).sort((e,n)=>(n.updated_at_ms??0)-(e.updated_at_ms??0))}async listWorkItems({role:e=null,status:n=null}={}){return Array.from(this.workItems.values()).filter(t=>(!e||e==="admin"||t.candidate_role===e)&&(!n||t.status===n)).map(t=>structuredClone(t)).sort((t,i)=>(i.created_at_ms??0)-(t.created_at_ms??0))}async listPendingTimers(e=1/0){return Array.from(this.timers.values()).filter(n=>n.status==="pending"&&n.due_at_ms<=e).map(n=>structuredClone(n)).sort((n,t)=>n.due_at_ms-t.due_at_ms||n.timer_id.localeCompare(t.timer_id))}async getReceipt(e,n){const t=`${e}::${n}`,i=this.receipts.get(t);return i?structuredClone(i):null}async getJournal(e){return Array.from(this.journal.values()).filter(n=>n.instance_id===e).map(n=>structuredClone(n)).sort((n,t)=>n.revision-t.revision)}async getMeta(e){const n=this.meta.get(e);return n?structuredClone(n):null}async putMeta(e){return this.meta.set(e.key,structuredClone(e)),e}async _readActiveSnapshot(){return{definitions:Array.from(this.definitions.values()).map(e=>structuredClone(e)),instances:Array.from(this.instances.values()).map(e=>structuredClone(e)),workItems:Array.from(this.workItems.values()).map(e=>structuredClone(e)),timers:Array.from(this.timers.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e)),journal:Array.from(this.journal.values()).map(e=>structuredClone(e))}}async runMigration({initialDefinition:e=null,testLegacyDigests:n=void 0}={}){var u,_;const t=await this.getMeta(W);if((t==null?void 0:t.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:t.archivedCounts??O(),initialDeployAction:"already-completed"};const i=await this._readActiveSnapshot(),s=je(n),{digestByDefId:r,unverifiableIds:a}=await Te(i.definitions),c=Ve(i,r,s,a);let l={action:"none",definition:null};if(e&&!(t!=null&&t.initialDeployDone)){const w=await le(e.xml);l=dt({initialDef:e,initialDigest:w,existingDefinitions:c.activeRecords.definitions,existingDigestByDefId:r})}const d=Date.now(),p=Fe(c.archivedRecords,d,Ee);for(const w of p)this.archivedLegacy.set(w.key,w);for(const w of c.archivedRecords.definitions)this.definitions.delete(w.definitionVersionId);for(const w of c.archivedRecords.instances)this.instances.delete(w.instance_id);for(const w of c.archivedRecords.workItems)this.workItems.delete(w.key);for(const w of c.archivedRecords.timers)this.timers.delete(w.key);for(const w of c.archivedRecords.receipts)this.receipts.delete(w.key??`${w.instanceId}::${w.commandId}`);for(const w of c.archivedRecords.journal)this.journal.delete(w.key??`${w.instance_id}::${String(w.revision).padStart(8,"0")}`);(l.action==="deploy"||l.action==="deploy-renamed")&&this.definitions.set(l.definition.definitionVersionId,structuredClone(l.definition));const m={key:W,status:"completed",schemaVersion:_e,initialDeployDone:!0,migratedAtMs:d,archivedCounts:c.archivedCounts,initialDefinitionVersionId:((u=l.definition)==null?void 0:u.definitionVersionId)??null};return this.meta.set(W,m),{migrated:!0,alreadyCompleted:!1,archivedCounts:c.archivedCounts,initialDeployAction:l.action,initialDefinitionVersionId:((_=l.definition)==null?void 0:_.definitionVersionId)??null}}async getArchivedSummary(){return qe(Array.from(this.archivedLegacy.values()))}async exportArchivedLegacy(){return lt(Array.from(this.archivedLegacy.values()))}async purgeArchivedLegacy(){const e=this.archivedLegacy.size;return this.archivedLegacy.clear(),{purged:e}}async commitPlan({instanceId:e,commandId:n,payloadHash:t,expectedRevision:i,nextInstance:s,journalEntry:r,response:a}){const c=`${e}::${n}`,l=this.receipts.get(c);if(l)return l.payloadHash!==t?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${n} reused with different payload`}:{ok:!0,replayed:!0,response:structuredClone(l.response)};const d=this.instances.get(e),p=d?d.revision:0;if(p!==i)return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${i}, actual ${p}`};this.instances.set(e,structuredClone(s));for(const[m,u]of this.workItems.entries())u.instance_id===e&&this.workItems.delete(m);for(const m of s.work_items){const u=`${e}::${m.activation_id}`;this.workItems.set(u,{...structuredClone(m),key:u})}for(const[m,u]of this.timers.entries())u.instance_id===e&&this.timers.delete(m);for(const m of s.timers){const u=`${e}::${m.timer_id}`;this.timers.set(u,{...structuredClone(m),key:u})}if(r){const m=`${e}::${String(r.revision).padStart(8,"0")}`;this.journal.set(m,{...structuredClone(r),key:m})}return this.receipts.set(c,{key:c,instanceId:e,commandId:n,payloadHash:t,state:"completed",response:structuredClone(a)}),{ok:!0,replayed:!1,response:structuredClone(a)}}async exportBackup(){return{format:Se,exportedAtMs:Date.now(),definitions:await this.listDefinitions(),instances:await this.listInstances(),journal:Array.from(this.journal.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e))}}async inspectBackup(e,n={}){const t=await this._readActiveSnapshot(),i=new Set(this.archivedLegacy.keys());return De(e,t,{currentArchivedKeys:i,testLegacyDigests:n.testLegacyDigests})}async importBackup(e,n={}){const t=await this.inspectBackup(e,n);if(!t.ok)throw H("invalid-backup",t.errors.join("; "),t);const{activeUpserts:i,archiveEntries:s}=t.plan;for(const r of i.definitions)this.definitions.set(r.definitionVersionId,structuredClone(r));for(const r of i.instances){this.instances.set(r.instance_id,structuredClone(r));for(const[a,c]of this.workItems.entries())c.instance_id===r.instance_id&&this.workItems.delete(a);for(const[a,c]of this.timers.entries())c.instance_id===r.instance_id&&this.timers.delete(a)}for(const r of i.workItems)this.workItems.set(r.key,structuredClone(r));for(const r of i.timers)this.timers.set(r.key,structuredClone(r));for(const r of i.receipts)this.receipts.set(r.key,structuredClone(r));for(const r of i.journal)this.journal.set(r.key,structuredClone(r));for(const r of s)this.archivedLegacy.set(r.key,structuredClone(r));return{definitions:t.counts.definitions,instances:t.counts.instances,journal:t.counts.journal,archivedDefinitions:t.legacyArchiveCounts.definitions,archivedInstances:t.legacyArchiveCounts.instances,unchangedCount:t.unchangedCount,conflicts:t.conflicts.length}}async clearAll(){this.definitions.clear(),this.instances.clear(),this.workItems.clear(),this.timers.clear(),this.receipts.clear(),this.journal.clear(),this.meta.clear(),this.archivedLegacy.clear()}}function U(o){return JSON.parse(kt(JSON.stringify(o)))}function be(o,e){const n=[...new Set((o.tokens??[]).map(t=>t.node_id))];return{...o,active_nodes:n,variables:structuredClone(e??{})}}function ye(o){return typeof crypto<"u"&&crypto.randomUUID?`${o}-${crypto.randomUUID().slice(0,8)}`:`${o}-${Math.random().toString(36).slice(2,10)}`}const Dt=new Set(["svg","g","defs","marker","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","title","desc","clipPath","linearGradient","radialGradient","stop"]);function At(o){const e=String(o??"").replace(/[\u0000-\u0020]+/g,"").toLowerCase();return e.startsWith("javascript:")||e.startsWith("vbscript:")||e.startsWith("data:")}function We(o){const e=String(o??"");if(typeof DOMParser<"u"&&typeof XMLSerializer<"u")try{const n=new DOMParser().parseFromString(e,"image/svg+xml"),t=n.documentElement;if(t&&t.nodeName.toLowerCase()==="svg"&&!n.querySelector("parsererror")){const i=s=>{for(const r of Array.from(s.children)){const a=r.localName||r.nodeName;if(!Dt.has(a)){r.remove();continue}for(const c of Array.from(r.attributes)){const l=c.name.toLowerCase();if(l.startsWith("on")){r.removeAttribute(c.name);continue}if(l==="style"&&/(?:url\s*\(|@import|expression\s*\()/i.test(c.value)){r.removeAttribute(c.name);continue}(l==="href"||l==="xlink:href"||l==="src")&&At(c.value)&&r.removeAttribute(c.name)}i(r)}};for(const s of Array.from(t.attributes))s.name.toLowerCase().startsWith("on")&&t.removeAttribute(s.name);return i(t),new XMLSerializer().serializeToString(t)}}catch{}return e.replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*\/?>/gi,"").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*'|[^\s>]*(?:javascript|vbscript|data):[^\s>]*)/gi,"")}class pt{constructor({store:e=new Lt,clock:n=()=>Date.now(),forms:t=Ce}={}){this.store=e,this.clock=n,this.forms=t}validateDefinition(e){const n=It(e),t=U({op:"validate_definition",ir:n.ir}),i=[...n.bpmnDiagnostics,...t.diagnostics??[]];for(const s of n.ir.nodes)s.kind==="UserTask"&&s.form_ref&&!this.forms[s.form_ref]&&i.push({element_id:s.id,code:"unknown-form-ref",reason:`Form reference '${s.form_ref}' is not registered`,fix:`Use a registered formRef (${Object.keys(this.forms).join(", ")})`});return{ok:i.length===0,ir:n.ir,diagnostics:i,warnings:n.warnings??[]}}async prepareDefinitionRecord({xml:e,label:n="",versionNumber:t=1}){const i=this.validateDefinition(e);if(!i.ok)return{ok:!1,diagnostics:i.diagnostics,warnings:i.warnings};const s=await le(e);return{ok:!0,definition:{definitionVersionId:`${i.ir.process_id}@v${t}-${s.slice(0,8)}`,processId:i.ir.process_id,name:n||i.ir.name||i.ir.process_id,version:t,digest:s,xml:e,ir:i.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()},warnings:i.warnings}}async deployDefinition({xml:e,label:n=""}){const t=this.validateDefinition(e);if(!t.ok)return{ok:!1,diagnostics:t.diagnostics,warnings:t.warnings};const i=await le(e),s=await this.store.listDefinitions();let a=s.filter(p=>p.processId===t.ir.process_id).length+1,c=`${t.ir.process_id}@v${a}-${i.slice(0,8)}`;const l=new Set(s.map(p=>p.definitionVersionId));for(;l.has(c);)a+=1,c=`${t.ir.process_id}@v${a}-${i.slice(0,8)}`;const d={definitionVersionId:c,processId:t.ir.process_id,name:n||t.ir.name||t.ir.process_id,version:a,digest:i,xml:e,ir:t.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()};return await this.store.putDefinition(d),{ok:!0,definition:d,warnings:t.warnings}}inspectInstanceCompatibility(e,n){const t=[];if(!n)return{compatible:!1,missingDefinition:!0,missingForms:t};for(const i of e.work_items??[])i.status==="open"&&i.form_ref&&!this.forms[i.form_ref]&&t.push(i.form_ref);return{compatible:t.length===0,missingDefinition:!1,missingForms:[...new Set(t)]}}async startInstance({definitionVersionId:e,instanceId:n=ye("case"),commandId:t=ye("cmd"),actor:i="local-user",variables:s={}}){var w;const r=await this.store.getDefinition(e);if(!r)return{ok:!1,error_code:"definition-not-found",error_message:`Definition not found: ${e}`};const a=this.clock(),c=ee({op:"start",definitionVersionId:e,instanceId:n,actor:i,variables:s}),l=await this.store.getReceipt(n,t);if(l)return U({op:"check_receipt",existing_state:l.state,existing_hash:l.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...l.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${t} reused with different payload`};const d=Re(r.xml,s),p=U({op:"start_instance",ir:r.ir,instance_id:n,definition_version_id:e,command_id:t,actor:i,conditions:d,observed_time_ms:a});if(!p.ok)return{ok:!1,error_code:p.error_code,error_message:p.error_message,diagnostics:((w=p.snapshot)==null?void 0:w.diagnostics)??[]};const m=be(p.snapshot,s),u={instance:m,transitions:p.transitions},_=await this.store.commitPlan({instanceId:n,commandId:t,payloadHash:c,expectedRevision:0,nextInstance:m,journalEntry:p.journal_entry,response:u});return _.ok?{ok:!0,replayed:_.replayed,..._.response}:_}async claimWorkItem({instanceId:e,activationId:n,actor:t,actorRole:i,commandId:s=ye("cmd")}){const r=ee({op:"claim",instanceId:e,activationId:n,actor:t,actorRole:i}),a=await this.store.getReceipt(e,s);if(a)return U({op:"check_receipt",existing_state:a.state,existing_hash:a.payloadHash,incoming_hash:r}).status==="replay"?{ok:!0,replayed:!0,...a.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${s} reused with different payload`};const c=await this.store.getInstance(e);if(!c)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const l=this.clock(),d=U({op:"claim_work_item",snapshot:c,expected_revision:c.revision,activation_id:n,command_id:s,actor:t,actor_role:i,observed_time_ms:l});if(!d.ok)return d;const p=be(d.snapshot,c.variables??{}),m={instance:p},u=await this.store.commitPlan({instanceId:e,commandId:s,payloadHash:r,expectedRevision:c.revision,nextInstance:p,journalEntry:d.journal_entry,response:m});return u.ok?{ok:!0,replayed:u.replayed,...u.response}:u}async completeWorkItem({instanceId:e,activationId:n,actor:t,actorRole:i,input:s={},commandId:r=ye("cmd"),expectedRevision:a=null}){var d;const c=ee({op:"complete",instanceId:e,activationId:n,actor:t,actorRole:i,input:s}),l=await this.store.getReceipt(e,r);if(l)return U({op:"check_receipt",existing_state:l.state,existing_hash:l.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...l.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${r} reused with different payload`};for(let p=0;p<3;p++){const m=await this.store.getInstance(e);if(!m)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const u=await this.store.getDefinition(m.definition_version_id);if(!u)return{ok:!1,error_code:"definition-missing",error_message:`Pinned definition missing: ${m.definition_version_id}`};const _=a??m.revision,w=this.clock(),x=m.work_items.find(A=>A.activation_id===n),g={...m.variables??{},...s,...x?{[`branch_${x.node_id}`]:structuredClone(s)}:{}},v=Re(u.xml,g),k=U({op:"complete_work_item",ir:u.ir,snapshot:m,expected_revision:_,activation_id:n,command_id:r,actor:t,actor_role:i,conditions:v,observed_time_ms:w});if(!k.ok){if(k.error_code==="deadline-preempted"&&(await this.tickDueTimers(),a===null))continue;return{ok:!1,error_code:k.error_code,error_message:k.error_message,diagnostics:((d=k.snapshot)==null?void 0:d.diagnostics)??[]}}const $=be(k.snapshot,g),F={instance:$,transitions:k.transitions},R=await this.store.commitPlan({instanceId:e,commandId:r,payloadHash:c,expectedRevision:_,nextInstance:$,journalEntry:k.journal_entry,response:F});if(R.ok)return{ok:!0,replayed:R.replayed,...R.response};if(!(R.error_code==="revision-conflict"&&a===null))return R}return{ok:!1,error_code:"revision-conflict",error_message:"Concurrent update conflict after retries"}}async tickDueTimers(){const e=this.clock(),n=await this.store.listPendingTimers(e),t=[];for(const i of n){const s=await this.store.getInstance(i.instance_id);if(!s)continue;const r=await this.store.getDefinition(s.definition_version_id);if(!r)continue;const a=`timer:${i.step_key}`,c=ee({op:"fire_timer",timerId:i.timer_id,stepKey:i.step_key}),l=Re(r.xml,s.variables??{}),d=U({op:"fire_timer",ir:r.ir,snapshot:s,expected_revision:s.revision,timer_id:i.timer_id,command_id:a,conditions:l,observed_time_ms:e});if(!d.ok)continue;const p=be(d.snapshot,s.variables??{}),m={instance:p,transitions:d.transitions},u=await this.store.commitPlan({instanceId:i.instance_id,commandId:a,payloadHash:c,expectedRevision:s.revision,nextInstance:p,journalEntry:d.journal_entry,response:m});u.ok&&!u.replayed&&t.push({instanceId:i.instance_id,timerId:i.timer_id,stepKey:i.step_key})}return{observedTimeMs:e,fired:t}}renderDiagramSvg(e){const n=re(e);return We(wt(n))}renderBusinessFlowView(e){const n=re(e);return We(_t(n))}diffDefinitions(e,n){const t=re(e),i=re(n);return vt(t,i)}}function B(o){return new Promise((e,n)=>{o.onsuccess=()=>e(o.result),o.onerror=()=>n(o.error??new Error("IndexedDB request failed"))})}function q(o){return new Promise((e,n)=>{o.oncomplete=()=>e(),o.onabort=()=>n(o.error??H("tx-aborted","IndexedDB transaction aborted")),o.onerror=()=>n(o.error??new Error("IndexedDB transaction error"))})}class mt{constructor({dbName:e=rt,channelName:n=at,onBlocked:t=null,onVersionChange:i=null}={}){var s,r;this.dbName=e,this.channelName=n,this.onBlocked=t,this.onVersionChange=i,this.dbPromise=null,this.channel=typeof BroadcastChannel<"u"?new BroadcastChannel(n):null,(r=(s=this.channel)==null?void 0:s.unref)==null||r.call(s)}open(){return this.dbPromise?this.dbPromise:(this.dbPromise=new Promise((e,n)=>{let t=!1;const i=indexedDB.open(this.dbName,_e);i.onblocked=()=>{var r;const s=H("db-blocked","他のタブで旧バージョンの接続が開いているためデータベースを更新できません。他のタブを閉じて再試行してください。");try{(r=this.onBlocked)==null||r.call(this,s)}catch{}t||(t=!0,this.dbPromise=null,n(s))},i.onupgradeneeded=s=>{const r=i.result;if(r.objectStoreNames.contains("definitions")||r.createObjectStore("definitions",{keyPath:"definitionVersionId"}),r.objectStoreNames.contains("instances")||r.createObjectStore("instances",{keyPath:"instance_id"}),!r.objectStoreNames.contains("workItems")){const c=r.createObjectStore("workItems",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_role_status",["candidate_role","status"],{unique:!1})}if(!r.objectStoreNames.contains("timers")){const c=r.createObjectStore("timers",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_status_due",["status","due_at_ms"],{unique:!1})}r.objectStoreNames.contains("receipts")||r.createObjectStore("receipts",{keyPath:"key"}),r.objectStoreNames.contains("journal")||r.createObjectStore("journal",{keyPath:"key"}).createIndex("by_instance","instance_id",{unique:!1}),r.objectStoreNames.contains("meta")||r.createObjectStore("meta",{keyPath:"key"}),r.objectStoreNames.contains("archivedLegacy")||r.createObjectStore("archivedLegacy",{keyPath:"key"}).createIndex("by_store","store",{unique:!1});const a=i.transaction;if(a){const c=a.objectStore("meta"),l=c.get(W);l.onsuccess=()=>{l.result||c.put({key:W,status:"pending",schemaVersion:_e,fromVersion:s.oldVersion??0,initialDeployDone:!1,updatedAtMs:Date.now()})}}},i.onsuccess=()=>{const s=i.result;s.onversionchange=()=>{var r;s.close(),this.dbPromise=null;try{(r=this.onVersionChange)==null||r.call(this)}catch{}},t?s.close():(t=!0,e(s))},i.onerror=()=>{const s=i.error??new Error("Failed to open IndexedDB");let r=s;(s==null?void 0:s.name)==="VersionError"&&(r=H("db-version-too-new","このブラウザにはより新しいスキーマ版のデータベースが存在するため、保護のため初期化せずに停止しました。")),t||(t=!0,this.dbPromise=null,n(r))}}),this.dbPromise)}async close(){var e;if(this.dbPromise){try{(await this.dbPromise).close()}catch{}this.dbPromise=null}try{(e=this.channel)==null||e.close()}catch{}}notify(e,n={}){var t;try{(t=this.channel)==null||t.postMessage({kind:e,detail:n,ts:Date.now()})}catch{}}onSync(e){if(!this.channel)return()=>{};const n=t=>e(t.data);return this.channel.addEventListener("message",n),()=>this.channel.removeEventListener("message",n)}async _readActiveSnapshot(e){const n=e.transaction(ie,"readonly"),t=q(n),[i,s,r,a,c,l]=await Promise.all([B(n.objectStore("definitions").getAll()),B(n.objectStore("instances").getAll()),B(n.objectStore("workItems").getAll()),B(n.objectStore("timers").getAll()),B(n.objectStore("receipts").getAll()),B(n.objectStore("journal").getAll())]);return await t,{definitions:i,instances:s,workItems:r,timers:a,receipts:c,journal:l}}async getMeta(e){const t=(await this.open()).transaction(["meta"],"readonly"),i=q(t),s=await B(t.objectStore("meta").get(e));return await i,s??null}async runMigration({initialDefinition:e=null,testLegacyDigests:n=void 0,beforeCommitHook:t=null}={}){var r,a;const i=await this.open(),s=je(n);for(let c=0;c<3;c+=1){const l=await this.getMeta(W);if((l==null?void 0:l.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:l.archivedCounts??O(),initialDeployAction:"already-completed",initialDefinitionVersionId:l.initialDefinitionVersionId??null};const d=await this._readActiveSnapshot(i),p=fe(d),{digestByDefId:m,unverifiableIds:u}=await Te(d.definitions),_=Ve(d,m,s,u);let w={action:"none",definition:null};if(e&&!(l!=null&&l.initialDeployDone)){const I=await le(e.xml);w=dt({initialDef:e,initialDigest:I,existingDefinitions:_.activeRecords.definitions,existingDigestByDefId:m})}const x=Date.now(),g=Fe(_.archivedRecords,x,Ee),v=i.transaction(ue,"readwrite"),k=q(v),$=v.objectStore("meta"),F=v.objectStore("definitions"),R=v.objectStore("instances"),A=v.objectStore("workItems"),y=v.objectStore("timers"),N=v.objectStore("receipts"),M=v.objectStore("journal"),P=v.objectStore("archivedLegacy"),T=await B($.get(W));if((T==null?void 0:T.status)==="completed")return await k,{migrated:!1,alreadyCompleted:!0,archivedCounts:T.archivedCounts??O(),initialDeployAction:"already-completed",initialDefinitionVersionId:T.initialDefinitionVersionId??null};const[S,j,z,Q,xe,me]=await Promise.all([B(F.getAll()),B(R.getAll()),B(A.getAll()),B(y.getAll()),B(N.getAll()),B(M.getAll())]);if(fe({definitions:S,instances:j,workItems:z,timers:Q,receipts:xe,journal:me})!==p){v.abort();try{await k}catch{}continue}for(const I of g)P.put(I);for(const I of _.archivedRecords.definitions)F.delete(I.definitionVersionId);for(const I of _.archivedRecords.instances)R.delete(I.instance_id);for(const I of _.archivedRecords.workItems)A.delete(I.key);for(const I of _.archivedRecords.timers)y.delete(I.key);for(const I of _.archivedRecords.receipts)N.delete(I.key??`${I.instanceId}::${I.commandId}`);for(const I of _.archivedRecords.journal)M.delete(I.key??`${I.instance_id}::${String(I.revision).padStart(8,"0")}`);return(w.action==="deploy"||w.action==="deploy-renamed")&&F.put(w.definition),$.put({key:W,status:"completed",schemaVersion:_e,initialDeployDone:!0,migratedAtMs:x,archivedCounts:_.archivedCounts,initialDefinitionVersionId:((r=w.definition)==null?void 0:r.definitionVersionId)??null}),typeof t=="function"&&t(v),await k,this.notify("migration-completed",{archivedDefinitions:_.archivedCounts.definitions,archivedInstances:_.archivedCounts.instances}),{migrated:!0,alreadyCompleted:!1,archivedCounts:_.archivedCounts,initialDeployAction:w.action,initialDefinitionVersionId:((a=w.definition)==null?void 0:a.definitionVersionId)??null}}throw H("migration-conflict","Concurrent storage updates prevented migration from completing after retries")}async getArchivedSummary(){const n=(await this.open()).transaction(["archivedLegacy"],"readonly"),t=q(n),i=await B(n.objectStore("archivedLegacy").getAll());return await t,qe(i)}async exportArchivedLegacy(){const n=(await this.open()).transaction(["archivedLegacy"],"readonly"),t=q(n),i=await B(n.objectStore("archivedLegacy").getAll());return await t,lt(i)}async purgeArchivedLegacy(){const n=(await this.open()).transaction(["archivedLegacy"],"readwrite"),t=q(n),i=n.objectStore("archivedLegacy"),s=await B(i.getAllKeys());return i.clear(),await t,this.notify("archive-purged",{count:s.length}),{purged:s.length}}async putDefinition(e){const t=(await this.open()).transaction(["definitions"],"readwrite"),i=q(t);return t.objectStore("definitions").put(e),await i,this.notify("definition-deployed",{definitionVersionId:e.definitionVersionId}),e}async getDefinition(e){const t=(await this.open()).transaction(["definitions"],"readonly");return await B(t.objectStore("definitions").get(e))??null}async deleteDefinition(e){const t=(await this.open()).transaction(["definitions"],"readwrite"),i=q(t);t.objectStore("definitions").delete(e),await i,this.notify("definition-deleted",{definitionVersionId:e})}async listDefinitions(){const n=(await this.open()).transaction(["definitions"],"readonly");return(await B(n.objectStore("definitions").getAll())).sort((i,s)=>(s.deployedAtMs??0)-(i.deployedAtMs??0))}async getInstance(e){const t=(await this.open()).transaction(["instances"],"readonly");return await B(t.objectStore("instances").get(e))??null}async listInstances(){const n=(await this.open()).transaction(["instances"],"readonly");return(await B(n.objectStore("instances").getAll())).sort((i,s)=>(s.updated_at_ms??0)-(i.updated_at_ms??0))}async listWorkItems({role:e=null,status:n=null}={}){const i=(await this.open()).transaction(["workItems"],"readonly");return(await B(i.objectStore("workItems").getAll())).filter(r=>(!e||e==="admin"||r.candidate_role===e)&&(!n||r.status===n)).sort((r,a)=>(a.created_at_ms??0)-(r.created_at_ms??0))}async listPendingTimers(e=1/0){const t=(await this.open()).transaction(["timers"],"readonly");return(await B(t.objectStore("timers").getAll())).filter(s=>s.status==="pending"&&s.due_at_ms<=e).sort((s,r)=>s.due_at_ms-r.due_at_ms||s.timer_id.localeCompare(r.timer_id))}async getReceipt(e,n){const i=(await this.open()).transaction(["receipts"],"readonly");return await B(i.objectStore("receipts").get(`${e}::${n}`))??null}async getJournal(e){const i=(await this.open()).transaction(["journal"],"readonly").objectStore("journal").index("by_instance");return(await B(i.getAll(e))).sort((r,a)=>r.revision-a.revision)}async commitPlan({instanceId:e,commandId:n,payloadHash:t,expectedRevision:i,nextInstance:s,journalEntry:r,response:a}){const c=await this.open(),l=`${e}::${n}`,d=c.transaction(["instances","workItems","timers","receipts","journal"],"readwrite"),p=q(d),m=d.objectStore("instances"),u=d.objectStore("workItems"),_=d.objectStore("timers"),w=d.objectStore("receipts"),x=d.objectStore("journal"),g=await B(w.get(l));if(g)return await p,g.payloadHash!==t?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${n} reused with different payload`}:{ok:!0,replayed:!0,response:g.response};const v=await B(m.get(e)),k=v?v.revision:0;if(k!==i){d.abort();try{await p}catch{}return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${i}, actual ${k}`}}m.put(s);const $=await B(u.index("by_instance").getAllKeys(e));for(const R of $)u.delete(R);for(const R of s.work_items)u.put({...R,key:`${e}::${R.activation_id}`});const F=await B(_.index("by_instance").getAllKeys(e));for(const R of F)_.delete(R);for(const R of s.timers)_.put({...R,key:`${e}::${R.timer_id}`});return r&&x.put({...r,key:`${e}::${String(r.revision).padStart(8,"0")}`}),w.put({key:l,instanceId:e,commandId:n,payloadHash:t,state:"completed",response:a}),await p,this.notify("instance-updated",{instanceId:e,revision:s.revision}),{ok:!0,replayed:!1,response:a}}async exportBackup(){const n=(await this.open()).transaction(ie,"readonly"),t=q(n),[i,s,r,a]=await Promise.all([B(n.objectStore("definitions").getAll()),B(n.objectStore("instances").getAll()),B(n.objectStore("receipts").getAll()),B(n.objectStore("journal").getAll())]);return await t,{format:Se,exportedAtMs:Date.now(),definitions:i,instances:s,receipts:r,journal:a}}async inspectBackup(e,n={}){const t=await this.open(),i=await this._readActiveSnapshot(t),s=t.transaction(["archivedLegacy"],"readonly"),r=q(s),a=await B(s.objectStore("archivedLegacy").getAllKeys());return await r,De(e,i,{currentArchivedKeys:new Set(a),testLegacyDigests:n.testLegacyDigests,conflictPolicy:n.conflictPolicy})}async importBackup(e,n={}){const t=await this.open();for(let i=0;i<3;i+=1){const s=await this._readActiveSnapshot(t),r=fe(s),a=t.transaction(["archivedLegacy"],"readonly"),c=q(a),l=await B(a.objectStore("archivedLegacy").getAllKeys());await c;const d=await De(e,s,{currentArchivedKeys:new Set(l),testLegacyDigests:n.testLegacyDigests,conflictPolicy:n.conflictPolicy});if(!d.ok)throw H("invalid-backup",d.errors.join("; "),d);const{activeUpserts:p,archiveEntries:m}=d.plan,u=t.transaction(ue,"readwrite"),_=q(u),w=u.objectStore("definitions"),x=u.objectStore("instances"),g=u.objectStore("workItems"),v=u.objectStore("timers"),k=u.objectStore("receipts"),$=u.objectStore("journal"),F=u.objectStore("archivedLegacy"),[R,A,y,N,M,P]=await Promise.all([B(w.getAll()),B(x.getAll()),B(g.getAll()),B(v.getAll()),B(k.getAll()),B($.getAll())]);if(fe({definitions:R,instances:A,workItems:y,timers:N,receipts:M,journal:P})!==r){u.abort();try{await _}catch{}continue}for(const S of p.definitions)w.put(S);for(const S of p.instances){x.put(S);const j=await B(g.index("by_instance").getAllKeys(S.instance_id));for(const Q of j)g.delete(Q);const z=await B(v.index("by_instance").getAllKeys(S.instance_id));for(const Q of z)v.delete(Q)}for(const S of p.workItems)g.put(S);for(const S of p.timers)v.put(S);for(const S of p.receipts)k.put(S);for(const S of p.journal)$.put(S);for(const S of m)F.put(S);return await _,this.notify("backup-imported",{definitions:d.counts.definitions,instances:d.counts.instances,archivedDefinitions:d.legacyArchiveCounts.definitions}),{definitions:d.counts.definitions,instances:d.counts.instances,journal:d.counts.journal,archivedDefinitions:d.legacyArchiveCounts.definitions,archivedInstances:d.legacyArchiveCounts.instances,unchangedCount:d.unchangedCount,conflicts:d.conflicts.length}}throw H("backup-conflict","Concurrent storage updates prevented backup restore from completing after retries")}async clearAll(){const n=(await this.open()).transaction(ue,"readwrite"),t=q(n);for(const i of ue)n.objectStore(i).clear();await t,this.notify("cleared",{})}}const Pe=480,$e=268,K=Object.freeze({kiosk:{id:"kiosk",label:"予約端末",gx:1.5,gy:5.3,color:"#3b82f6",rugColor:"#dbeafe",role:"patron"},counter:{id:"counter",label:"窓口カウンター",gx:4.4,gy:5.2,color:"#1f6f54",rugColor:"#d1fae5",role:"library.counter"},upperShelf:{id:"upperShelf",label:"上巻・一般書架",gx:1.8,gy:1.9,color:"#0f766e",rugColor:"#ccfbf1",role:"library.upper"},lowerShelf:{id:"lowerShelf",label:"下巻書架",gx:5.2,gy:1.9,color:"#c2410c",rugColor:"#ffedd5",role:"library.lower"},holdShelf:{id:"holdShelf",label:"予約受取棚",gx:7.4,gy:3.1,color:"#d97706",rugColor:"#fef3c7",role:"library.counter"},transferDock:{id:"transferDock",label:"他館連絡口",gx:8.1,gy:1.6,color:"#7c3aed",rugColor:"#ede9fe",role:"library.counter"},returnDrop:{id:"returnDrop",label:"返却ポスト",gx:7.4,gy:5.5,color:"#0284c7",rugColor:"#e0f2fe",role:"library.counter"},readingLounge:{id:"readingLounge",label:"閲覧ラウンジ",gx:4.5,gy:7.2,color:"#15803d",rugColor:"#dcfce7",role:"patron"}}),Ct=Object.freeze({submitReservation:{zoneId:"kiosk",role:"patron",actionLabel:"予約申込",icon:"form",carryingBook:!1},registerReservation:{zoneId:"kiosk",role:"library.counter",actionLabel:"予約受付確認",icon:"form",carryingBook:!1},reviewRequest:{zoneId:"counter",role:"library.counter",actionLabel:"窓口確認",icon:"review",carryingBook:!1},verifyHoldStatus:{zoneId:"counter",role:"library.counter",actionLabel:"延滞確認",icon:"review",carryingBook:!1},reserveUpperVolume:{zoneId:"upperShelf",role:"library.upper",actionLabel:"上巻を確保",icon:"book",carryingBook:!0,bookColor:"#0f766e"},pickLocalShelf:{zoneId:"upperShelf",role:"library.upper",actionLabel:"書架確保",icon:"book",carryingBook:!0,bookColor:"#0f766e"},reserveLowerVolume:{zoneId:"lowerShelf",role:"library.lower",actionLabel:"下巻を確保",icon:"book",carryingBook:!0,bookColor:"#c2410c"},waitNotificationTimer:{zoneId:"holdShelf",role:"timer",actionLabel:"模擬通知待機",icon:"timer",carryingBook:!0,bookColor:"#d97706"},notifyReady:{zoneId:"holdShelf",role:"library.counter",actionLabel:"用意完了案内",icon:"bell",carryingBook:!0,bookColor:"#d97706"},checkoutBooks:{zoneId:"counter",role:"library.counter",actionLabel:"窓口貸出",icon:"checkout",carryingBook:!0,bookColor:"#1f6f54"},checkoutBook:{zoneId:"counter",role:"library.counter",actionLabel:"窓口貸出",icon:"checkout",carryingBook:!0,bookColor:"#1f6f54"},transferFromBranch:{zoneId:"transferDock",role:"library.counter",actionLabel:"他館取寄せ",icon:"transfer",carryingBook:!0,bookColor:"#7c3aed"},confirmReturn:{zoneId:"returnDrop",role:"library.counter",actionLabel:"返却確認",icon:"return",carryingBook:!0,bookColor:"#0284c7"},waitForReturn:{zoneId:"returnDrop",role:"library.counter",actionLabel:"返却待ち確認",icon:"return",carryingBook:!1}}),Xe=Object.freeze({patron:{coat:"#3b82f6",coatDark:"#1d4ed8",hair:"#3f2d21",skin:"#f6cfa6",accent:"#fef08a"},"library.counter":{coat:"#1f6f54",coatDark:"#14533e",hair:"#24292f",skin:"#f4cca3",accent:"#ffffff"},"library.upper":{coat:"#0f766e",coatDark:"#115e59",hair:"#4a3328",skin:"#f5cea8",accent:"#99f6e4"},"library.lower":{coat:"#c2410c",coatDark:"#9a3412",hair:"#2c221e",skin:"#f2c69c",accent:"#fed7aa"},timer:{coat:"#d97706",coatDark:"#b45309",hair:"#31241c",skin:"#f6cfa6",accent:"#fef3c7"}});function Je(o){let e=0;const n=String(o??"");for(let s=0;s<n.length;s+=1)e=e*31+n.charCodeAt(s)|0;const t=((e&7)-3.5)/10,i=((e>>3&7)-3.5)/10;return{dx:t,dy:i}}function jt(o,e,n){const t=(o.timers??[]).find(a=>a.status==="pending"&&a.node_id===e);if(!t)return null;const i=Math.max(1e3,t.duration_ms||1e4),s=Math.max(0,t.due_at_ms-n),r=Math.max(0,Math.min(1,1-s/i));return{timerId:t.timer_id,dueAtMs:t.due_at_ms,remainSec:Math.ceil(s/1e3),progress:r}}function ut({instances:o=[],definitions:e=[],selectedInstanceId:n=null,nowMs:t=Date.now()}={}){var _,w,x;const i=new Map(e.map(g=>[g.definitionVersionId,g])),s=o.filter(g=>g.status!=="completed"),r=o.filter(g=>g.status==="completed"),a=[...s].sort((g,v)=>g.instance_id===n?-1:v.instance_id===n?1:(v.updated_at_ms??0)-(g.updated_at_ms??0)),c=[],l=new Set;let d=0,p=!1,m=!1;for(const g of a){const v=Array.isArray(g.active_nodes)?g.active_nodes:[];v.length>=2&&(p=!0);const k=v.includes("submitReservation")&&((g.revision??0)>1||((_=g.variables)==null?void 0:_.reviewDecision)==="revise");k&&(m=!0);const $=i.get(g.definition_version_id),F=((w=g.variables)==null?void 0:w.bookTitle)||($==null?void 0:$.name)||g.definition_version_id;for(let R=0;R<v.length;R+=1){const A=v[R],y=Ct[A]??{zoneId:"counter",role:"library.counter",actionLabel:A,icon:"review",carryingBook:!1},N=K[y.zoneId]??K.counter,M=(g.work_items??[]).find(j=>j.status==="open"&&j.node_id===A),P=jt(g,A,t);P&&(d+=1),l.add(N.id);const T=Je(`${g.instance_id}:${A}:${R}`),S=(M==null?void 0:M.candidate_role)||y.role;c.push({id:`${g.instance_id}::${A}`,instanceId:g.instance_id,nodeId:A,zoneId:N.id,role:S,actionLabel:k&&A==="submitReservation"?"差戻し再提出":y.actionLabel,title:F,icon:k&&A==="submitReservation"?"rework":y.icon,carryingBook:!!y.carryingBook,bookColor:y.bookColor||N.color,gx:N.gx+T.dx,gy:N.gy+T.dy,selected:g.instance_id===n,completed:!1,ambient:!1,timer:P})}}for(const g of r.slice(0,4)){const v=i.get(g.definition_version_id),k=K.readingLounge;l.add(k.id);const $=Je(`done:${g.instance_id}`);c.push({id:`${g.instance_id}::completed`,instanceId:g.instance_id,nodeId:"completed",zoneId:k.id,role:"patron",actionLabel:"貸出完了・閲覧中",title:((x=g.variables)==null?void 0:x.bookTitle)||(v==null?void 0:v.name)||g.definition_version_id,icon:"done",carryingBook:!0,bookColor:"#15803d",gx:k.gx+$.dx*1.4,gy:k.gy+$.dy*.9,selected:g.instance_id===n,completed:!0,ambient:!1,timer:null})}c.length===0&&c.push({id:"ambient::counter",instanceId:null,nodeId:"idle-counter",zoneId:"counter",role:"library.counter",actionLabel:"開館待機中",title:"みどり市立図書館",icon:"idle",carryingBook:!1,bookColor:"#1f6f54",gx:K.counter.gx,gy:K.counter.gy-.15,selected:!1,completed:!1,ambient:!0,timer:null},{id:"ambient::lounge",instanceId:null,nodeId:"idle-lounge",zoneId:"readingLounge",role:"patron",actionLabel:"館内閲覧中",title:"みどり市立図書館",icon:"idle",carryingBook:!0,bookColor:"#3b82f6",gx:K.readingLounge.gx-.5,gy:K.readingLounge.gy+.1,selected:!1,completed:!1,ambient:!0,timer:null});let u="idle";return s.length>0?d>0?u="timer":p?u="parallel":m?u="rework":u="running":r.length>0&&(u="completed"),{actors:c.slice(0,14),activeZones:[...l],summary:{total:o.length,running:s.length,completed:r.length,activeTokens:s.reduce((g,v)=>{var k;return g+(((k=v.active_nodes)==null?void 0:k.length)??0)},0),pendingTimers:d,stage:u}}}const Tt=240,Vt=74,Ft=24,qt=12;function E(o,e,n=0){return{x:Math.round(Tt+(o-e)*(Ft/2)),y:Math.round(Vt+(o+e)*(qt/2)-n)}}function G(o,e,n){o.fillStyle=n,o.beginPath(),o.moveTo(e[0].x,e[0].y);for(let t=1;t<e.length;t+=1)o.lineTo(e[t].x,e[t].y);o.closePath(),o.fill()}function Be(o,e,n){o.strokeStyle=n,o.lineWidth=1,o.beginPath(),o.moveTo(e[0].x+.5,e[0].y+.5);for(let t=1;t<e.length;t+=1)o.lineTo(e[t].x+.5,e[t].y+.5);o.closePath(),o.stroke()}function J(o,e,n,t,i,s,r){const a=E(e+t,n,0),c=E(e+t,n+i,0),l=E(e,n+i,0),d=E(e,n,s),p=E(e+t,n,s),m=E(e+t,n+i,s),u=E(e,n+i,s);G(o,[l,c,m,u],r.left),G(o,[a,c,m,p],r.right),G(o,[d,p,m,u],r.top),r.outline&&Be(o,[d,p,m,u],r.outline)}function Ye(o,e,n,t){J(o,e,n,1.5,.55,28,{top:"#9c6b3f",left:"#6b4423",right:"#7f522b",outline:"#4c2e16"});for(let i=0;i<3;i+=1){const s=5+i*8,r=E(e+.15,n+.55,s);for(let a=0;a<5;a+=1){const c=r.x+a*3,l=r.y+Math.floor(a*1.5),d=t[(i*5+a)%t.length];o.fillStyle=d,o.fillRect(c,l-5,2,5),o.fillStyle="rgba(255,255,255,0.28)",o.fillRect(c,l-5,1,2)}}}function Ze(o,e,n){J(o,e,n,.55,.55,7,{top:"#b45309",left:"#92400e",right:"#78350f"});const t=E(e+.28,n+.28,9);o.fillStyle="#166534",o.fillRect(t.x-5,t.y-7,10,7),o.fillStyle="#15803d",o.fillRect(t.x-4,t.y-10,8,5),o.fillStyle="#4ade80",o.fillRect(t.x-2,t.y-9,3,2)}function Ot(o,e,n){J(o,e,n,2,.75,13,{top:"#d6b084",left:"#8c5c34",right:"#a67042",outline:"#5e3b1f"});const t=E(e+.75,n+.35,14);o.fillStyle="#1e293b",o.fillRect(t.x-4,t.y-7,8,6),o.fillStyle="#38bdf8",o.fillRect(t.x-3,t.y-6,6,4),o.fillStyle="#475569",o.fillRect(t.x-1,t.y-1,2,2)}function Gt(o,e,n,t){J(o,e,n,.7,.7,18,{top:"#e2e8f0",left:"#64748b",right:"#94a3b8",outline:"#334155"});const i=E(e+.35,n+.35,18);o.fillStyle=t%40<20?"#38bdf8":"#60a5fa",o.fillRect(i.x-4,i.y-5,8,5),o.fillStyle="#f8fafc",o.fillRect(i.x-3,i.y-4,4,1)}function Ht(o,e,n){J(o,e,n,1.3,.65,22,{top:"#f59e0b",left:"#b45309",right:"#d97706",outline:"#78350f"});const t=E(e+.2,n+.65,12);o.fillStyle="#fef3c7",o.fillRect(t.x,t.y-4,10,3),o.fillStyle="#1f6f54",o.fillRect(t.x+2,t.y-11,5,4)}function zt(o,e,n){J(o,e,n,.85,.75,14,{top:"#38bdf8",left:"#0369a1",right:"#0284c7",outline:"#0c4a6e"});const t=E(e+.42,n+.75,10);o.fillStyle="#082f49",o.fillRect(t.x-4,t.y-2,8,2)}function Ut(o,e,n){J(o,e,n,1,.65,10,{top:"#c4b5fd",left:"#6d28d9",right:"#7c3aed",outline:"#4c1d95"});const t=E(e+.5,n+.3,11);o.fillStyle="#fef08a",o.fillRect(t.x-4,t.y-4,7,3)}function Kt(o,e,n){J(o,e,n,1.8,1,9,{top:"#e7c9a0",left:"#9c6b3f",right:"#b5804f",outline:"#6b4423"});const t=E(e+.9,n+.5,10);o.fillStyle="#ffffff",o.fillRect(t.x-4,t.y-2,8,4),o.fillStyle="#94a3b8",o.fillRect(t.x,t.y-2,1,4)}function Wt(o,e,n,t,i,s){const r=Math.round(Math.sin(s*.14)*1.5),a=n-27+r;if(t==="timer"&&i){o.fillStyle="#1e293b",o.fillRect(e-13,a-6,26,7),o.fillStyle="#fef3c7",o.fillRect(e-12,a-5,24,5),o.fillStyle="#d97706",o.fillRect(e-12,a-5,Math.max(2,Math.round(24*i.progress)),5);return}t!=="idle"&&(o.fillStyle="#ffffff",o.fillRect(e-6,a-6,12,10),o.fillStyle="#1e293b",o.fillRect(e-6,a-7,12,1),o.fillRect(e-6,a+4,12,1),o.fillRect(e-7,a-6,1,10),o.fillRect(e+6,a-6,1,10),o.fillRect(e-1,a+5,2,2),t==="rework"?(o.fillStyle="#dc2626",o.fillRect(e-1,a-4,2,5),o.fillRect(e-1,a+2,2,1)):t==="done"?(o.fillStyle="#16a34a",o.fillRect(e-3,a-1,2,2),o.fillRect(e-1,a+1,2,2),o.fillRect(e+1,a-3,2,4)):t==="bell"?(o.fillStyle="#d97706",o.fillRect(e-2,a-4,4,5),o.fillRect(e-3,a,6,2),o.fillRect(e-1,a+2,2,1)):t==="book"||t==="checkout"||t==="transfer"?(o.fillStyle="#0f766e",o.fillRect(e-3,a-4,6,6),o.fillStyle="#fef08a",o.fillRect(e-1,a-3,3,4)):(o.fillStyle="#2563eb",o.fillRect(e-3,a-4,6,1),o.fillRect(e-3,a-2,6,1),o.fillRect(e-3,a,4,1)))}function Xt(o,e,n){const t=E(e.renderGx,e.renderGy,0),i=t.x,s=t.y,r=Xe[e.role]??Xe["library.counter"],a=e.moving,c=a?Math.floor(n/5)%2:0,l=a?c===0?-1:0:Math.floor(n/24)%2===0?0:-1;if(e.selected){const d=Math.floor(n/10)%2===0?"#f59e0b":"#fbbf24";Be(o,[{x:i,y:s-5},{x:i+10,y:s},{x:i,y:s+5},{x:i-10,y:s}],d)}return o.fillStyle="rgba(15, 23, 20, 0.24)",o.fillRect(i-5,s-1,10,3),o.fillStyle="#1e293b",a?(o.fillRect(i-3,s-5+(c===0?-1:0),2,5),o.fillRect(i+1,s-5+(c===1?-1:0),2,5)):(o.fillRect(i-3,s-5,2,5),o.fillRect(i+1,s-5,2,5)),o.fillStyle=r.coatDark,o.fillRect(i-5,s-13+l,10,8),o.fillStyle=r.coat,o.fillRect(i-4,s-13+l,8,7),o.fillStyle=r.accent,o.fillRect(i-2,s-12+l,4,2),o.fillStyle=r.skin,o.fillRect(i-4,s-20+l,8,7),o.fillStyle=r.hair,o.fillRect(i-4,s-21+l,8,3),o.fillRect(i-5,s-19+l,1,3),o.fillRect(i+4,s-19+l,1,3),o.fillStyle="#111827",o.fillRect(i-2,s-17+l,1,2),o.fillRect(i+1,s-17+l,1,2),e.carryingBook&&(o.fillStyle=e.bookColor||"#0f766e",o.fillRect(i+4,s-12+l,5,4),o.fillStyle="#f8fafc",o.fillRect(i+5,s-11+l,3,1)),Wt(o,i,s+l,e.icon,e.timer,n),{actor:e,hitBox:{x:i-11,y:s-28,w:22,h:32}}}class Jt{constructor(e,{onSelectActor:n=null}={}){this.canvas=e,this.ctx=e.getContext("2d"),this.onSelectActor=n,this.canvas.width=Pe,this.canvas.height=$e,this.scene=ut(),this.actorStates=new Map,this.hitBoxes=[],this.tick=0,this.playing=!0,this.rafId=null,this._boundClick=t=>this._handleClick(t),this.canvas.addEventListener("click",this._boundClick),this.setScene(this.scene),this.renderFrame(),this.start()}setScene(e){this.scene=e;const n=new Map;for(const i of this.actorStates.values())i.instanceId&&!n.has(i.instanceId)&&n.set(i.instanceId,{gx:i.renderGx,gy:i.renderGy});const t=new Set;for(const i of e.actors){t.add(i.id);const s=this.actorStates.get(i.id);if(s)Object.assign(s,i,{targetGx:i.gx,targetGy:i.gy});else{const r=i.instanceId?n.get(i.instanceId):null,a=r?r.gx:i.ambient?i.gx:.4,c=r?r.gy:i.ambient?i.gy:6.2;this.actorStates.set(i.id,{...i,renderGx:a,renderGy:c,targetGx:i.gx,targetGy:i.gy,moving:Math.hypot(i.gx-a,i.gy-c)>.04})}}for(const i of[...this.actorStates.keys()])t.has(i)||this.actorStates.delete(i);this.canvas.dataset.simStage=e.summary.stage,this.canvas.dataset.simActors=String(e.actors.length),this.renderFrame()}start(){if(this.playing=!0,this.rafId!==null)return;const e=()=>{if(!this.playing){this.rafId=null;return}this.tick+=1,this._stepActors(),this.renderFrame(),this.rafId=window.requestAnimationFrame(e)};this.rafId=window.requestAnimationFrame(e)}pause(){this.playing=!1,this.rafId!==null&&(window.cancelAnimationFrame(this.rafId),this.rafId=null),this.renderFrame()}togglePlay(){return this.playing?this.pause():this.start(),this.playing}isPlaying(){return this.playing}destroy(){this.pause(),this.canvas.removeEventListener("click",this._boundClick)}_stepActors(){for(const e of this.actorStates.values()){const n=e.targetGx-e.renderGx,t=e.targetGy-e.renderGy,i=Math.hypot(n,t);i>.04?(e.renderGx+=n/i*Math.min(.06,i),e.renderGy+=t/i*Math.min(.06,i),e.moving=!0):(e.renderGx=e.targetGx,e.renderGy=e.targetGy,e.moving=!1)}}_handleClick(e){if(!this.onSelectActor)return;const n=this.canvas.getBoundingClientRect();if(!n.width||!n.height)return;const t=(e.clientX-n.left)/n.width*Pe,i=(e.clientY-n.top)/n.height*$e;for(let s=this.hitBoxes.length-1;s>=0;s-=1){const{actor:r,hitBox:a}=this.hitBoxes[s];if(!r.ambient&&t>=a.x&&t<=a.x+a.w&&i>=a.y&&i<=a.y+a.h){this.onSelectActor(r);return}}}renderFrame(){const e=this.ctx;if(!e)return;e.imageSmoothingEnabled=!1,e.fillStyle="#e6efe9",e.fillRect(0,0,Pe,$e);const n=E(0,0,56),t=E(0,9,56),i=E(9,0,56),s=E(0,0,0),r=E(0,9,0),a=E(9,0,0);G(e,[n,t,r,s],"#d8e3db"),G(e,[n,i,a,s],"#e4ece6");const c=Math.floor(this.tick/14%14);for(const m of[2,5.2]){const u=E(m,0,44),_=E(m+1.6,0,44),w=E(m+1.6,0,18),x=E(m,0,18);G(e,[u,_,w,x],"#bae6fd"),Be(e,[u,_,w,x],"#7c5a3a"),e.fillStyle="#ffffff",e.fillRect(u.x+3+c%8,u.y+8,5,2)}for(let m=0;m<9;m+=1)for(let u=0;u<9;u+=1){const _=E(m,u,0),w=E(m+1,u,0),x=E(m+1,u+1,0),g=E(m,u+1,0),v=(m+u)%2===0;G(e,[_,w,x,g],v?"#efe4cf":"#e7d8be")}const l=E(9,9,0);G(e,[r,l,{x:l.x,y:l.y+8},{x:r.x,y:r.y+8}],"#8c6d4f"),G(e,[l,a,{x:a.x,y:a.y+8},{x:l.x,y:l.y+8}],"#73573d");const d=new Set(this.scene.activeZones??[]);for(const m of Object.values(K)){const u=E(m.gx-.85,m.gy-.65,0),_=E(m.gx+.85,m.gy-.65,0),w=E(m.gx+.85,m.gy+.65,0),x=E(m.gx-.85,m.gy+.65,0);if(G(e,[u,_,w,x],m.rugColor),d.has(m.id)){const g=Math.floor(this.tick/14)%2===0;Be(e,[u,_,w,x],g?m.color:"#f59e0b")}}const p=[{depth:1.8+1.1,draw:()=>Ye(e,1,.9,["#0f766e","#14b8a6","#1d4ed8","#0284c7","#38bdf8"])},{depth:5+1.1,draw:()=>Ye(e,4.4,.9,["#c2410c","#ea580c","#d97706","#b91c1c","#f59e0b"])},{depth:7.8+1.1,draw:()=>Ut(e,7.6,.9)},{depth:7.4+2.8,draw:()=>Ht(e,7.1,2.5)},{depth:1.2+5,draw:()=>Gt(e,.8,4.7,this.tick)},{depth:4.5+4.8,draw:()=>Ot(e,3.6,4.4)},{depth:7.6+5.3,draw:()=>zt(e,7.2,5.1)},{depth:4.6+7.1,draw:()=>Kt(e,3.7,6.7)},{depth:.6+7.8,draw:()=>Ze(e,.4,7.6)},{depth:8.1+7.7,draw:()=>Ze(e,7.9,7.5)}];for(const m of this.actorStates.values())p.push({depth:m.renderGx+m.renderGy+.15,actor:m,draw:()=>Xt(e,m,this.tick)});p.sort((m,u)=>m.depth-u.depth),this.hitBoxes=[];for(const m of p){const u=m.draw();u&&u.hitBox&&this.hitBoxes.push(u)}e.fillStyle="rgba(27, 36, 32, 0.78)",e.fillRect(8,8,134,20),e.fillStyle="#1f6f54",e.fillRect(8,8,4,20),e.fillStyle="#f8fafc",e.font="bold 10px monospace",e.fillText("MIDORI LIBRARY 2.5D",17,21)}}const h={activeTab:"definitions",currentRole:"patron",previewMode:"bpmn",instanceViewMode:"bpmn",selectedInstanceId:null,definitions:[],instances:[],workItems:[],archivedSummary:null,pendingRestoreBundle:null,initialized:!1};let D=null,C=null,ge=null,he=null,Qe=0,X=null,ae=0,Oe=!1,Ne=0;const et=["森の図書館学入門（上・下）","銀河鉄道の蔵書目録（上・下）","四季の植物図鑑（上・下）"],b=o=>document.getElementById(o);function f(o){return String(o??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ve(o){return o?new Date(o).toLocaleString("ja-JP",{hour12:!1,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"-"}function tt(o,e){const n=new Blob([JSON.stringify(e,null,2)],{type:"application/json"}),t=URL.createObjectURL(n),i=document.createElement("a");i.href=t,i.download=o,document.body.appendChild(i),i.click(),i.remove(),setTimeout(()=>URL.revokeObjectURL(t),1e3)}function L(o,{isError:e=!1}={}){const n=b("statusBanner");n.textContent=o,n.classList.toggle("is-error",e),n.hidden=!1}function se(o,e,{allowRetry:n=!0}={}){b("dbErrorTitle").textContent=o,b("dbErrorMessage").textContent=e,b("btnRetryDb").hidden=!n,b("dbErrorBanner").hidden=!1}function ft(){b("dbErrorBanner").hidden=!0}function Yt(){const o=b("roleSelect");o.innerHTML=Ae.map(e=>`<option value="${f(e.id)}">${f(e.label)}</option>`).join(""),o.value=h.currentRole}function Zt(){const o=b("templateList");o.innerHTML=st.map(e=>{const n=e.deployable?e.defaultAutoDeploy?'<span class="badge badge-running">初期配備</span>':'<span class="badge badge-completed">配備可</span>':'<span class="badge badge-reject">配備拒否例</span>';return`
      <button type="button" class="template-card ${e.deployable?"":"is-reject"}" data-template-key="${f(e.key)}">
        <div class="template-title">
          <span>${f(e.title)}</span>
          ${n}
        </div>
        <p class="template-desc">${f(e.description)}</p>
      </button>
    `}).join("")}function Y(){const o=b("xmlPreviewViewport"),e=b("xmlInput").value.trim();if(!e){o.innerHTML='<p class="empty-state">BPMN XML を入力すると図面をプレビュー表示します。</p>';return}try{const n=h.previewMode==="flow"?C.renderBusinessFlowView(e):C.renderDiagramSvg(e);o.innerHTML=n}catch(n){o.innerHTML=`<p class="empty-state">プレビューを描画できません: ${f(n.message)}</p>`}}function nt(o){const e=b("validationOutput");if(e.hidden=!1,o.ok){e.className="validation-box ok",e.innerHTML=`<strong>検証OK:</strong> プロセス <code>${f(o.ir.process_id)}</code>（ノード ${o.ir.nodes.length}件）は配備可能です。`;return}e.className="validation-box err";const n=(o.diagnostics??[]).map(t=>`<li><code>${f(t.element_id||"-")}</code> [${f(t.code)}]: ${f(t.reason)}<br /><span class="muted">修正案: ${f(t.fix||"-")}</span></li>`).join("");e.innerHTML=`<strong>検証エラー（配備不可）:</strong><ul class="diag-list">${n}</ul>`}function Qt(){const o=b("archiveBanner"),e=h.archivedSummary;if(!e||e.total===0){o.hidden=!0;return}const n=e.counts.definitions??0,t=e.counts.instances??0;b("archiveSummaryText").textContent=` — 定義 ${n}件 / 案件 ${t}件（計 ${e.total}レコード）が通常一覧から分離して退避されています。`,o.hidden=!1}function en(){b("defCount").textContent=String(h.definitions.length);const o=b("deployedList");if(h.definitions.length===0){o.innerHTML='<p class="empty-state">配備済みの定義はまだありません。上のテンプレートまたは XML から配備してください。</p>';return}o.innerHTML=h.definitions.map(e=>`
      <div class="item-card" data-def-id="${f(e.definitionVersionId)}">
        <div class="item-top">
          <strong>${f(e.name)}</strong>
          <span class="badge badge-running">v${f(e.version)}</span>
        </div>
        <div class="item-meta">
          ID: <code>${f(e.definitionVersionId)}</code> / 配備: ${f(ve(e.deployedAtMs))}
        </div>
        <div class="button-row">
          <button type="button" class="btn btn-primary" data-action="start-instance" data-def-id="${f(e.definitionVersionId)}">案件を開始</button>
          <button type="button" class="btn btn-secondary" data-action="load-def-xml" data-def-id="${f(e.definitionVersionId)}">XML読込</button>
          <button type="button" class="btn btn-secondary" data-action="delete-def" data-def-id="${f(e.definitionVersionId)}">削除</button>
        </div>
      </div>
    `).join("")}function tn(o,e,n){return o.fields.map(t=>{const i=`fld-${e.instance_id}-${e.activation_id}-${t.name}`,s=n==null?void 0:n[t.name],r=s!==void 0?s:t.defaultValue,a=t.required?"required":"";if(t.type==="boolean"){const c=r?"checked":"";return`
          <label class="checkbox-row" for="${f(i)}">
            <input id="${f(i)}" name="${f(t.name)}" type="checkbox" ${c} />
            <span>${f(t.label)}</span>
          </label>
        `}if(t.type==="select"){const c=(t.options??[]).map(l=>`<option value="${f(l)}" ${String(r)===String(l)?"selected":""}>${f(l)}</option>`).join("");return`
          <div class="field-row">
            <label for="${f(i)}">${f(t.label)}</label>
            <select id="${f(i)}" name="${f(t.name)}" ${a}>${c}</select>
          </div>
        `}return t.type==="integer"?`
          <div class="field-row">
            <label for="${f(i)}">${f(t.label)}</label>
            <input id="${f(i)}" name="${f(t.name)}" type="number" step="1" value="${f(r??"")}" ${a} />
          </div>
        `:`
        <div class="field-row">
          <label for="${f(i)}">${f(t.label)}</label>
          <input id="${f(i)}" name="${f(t.name)}" type="text" value="${f(r??"")}" ${a} />
        </div>
      `}).join("")}function nn(){const o=h.workItems.filter(s=>s.status==="open");b("inboxCount").textContent=String(o.length);const e=Ae.find(s=>s.id===h.currentRole);b("inboxRoleHint").textContent=`表示中ロール: ${e?e.label:h.currentRole}`;const n=b("workItemList");if(o.length===0){n.innerHTML=`<p class="empty-state">現在のロール（<code>${f(h.currentRole)}</code>）で対応可能な未完了作業はありません。ロールを切り替えるか、新しい案件を開始してください。</p>`;return}const t=new Map(h.instances.map(s=>[s.instance_id,s])),i=new Map(h.definitions.map(s=>[s.definitionVersionId,s]));n.innerHTML=o.map(s=>{const r=t.get(s.instance_id),a=r?i.get(r.definition_version_id):null,c=s.form_ref?Ce[s.form_ref]:null,l=s.assignee?`担当: ${f(s.assignee)}`:"未引受",d=c?`
          <form class="work-form" data-instance-id="${f(s.instance_id)}" data-activation-id="${f(s.activation_id)}" data-form-ref="${f(s.form_ref)}">
            ${tn(c,s,(r==null?void 0:r.variables)??{})}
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
      `}).join("")}function on(o,e){if(!(!o||!Array.isArray(e)))for(const n of e){const t=typeof CSS<"u"&&CSS.escape?CSS.escape(n):n,i=o.querySelectorAll(`[data-element-id="${t}"], [data-node-id="${t}"], #${t}`);for(const s of i)s.classList.add("bpms-active-node")}}async function pe(){const o=++Qe,e=b("instanceDetail"),n=h.instances.find(p=>p.instance_id===h.selectedInstanceId);if(!n){e.innerHTML='<p class="empty-state">左の一覧から案件を選択してください。</p>';return}const t=h.definitions.find(p=>p.definitionVersionId===n.definition_version_id),i=C.inspectInstanceCompatibility(n,t),s=await D.getJournal(n.instance_id);if(o!==Qe)return;const r=Date.now();let a=`<p class="empty-state">固定された定義（<code>${f(n.definition_version_id)}</code>）が見つかりません。</p>`;if(t!=null&&t.xml)try{a=h.instanceViewMode==="flow"?C.renderBusinessFlowView(t.xml):C.renderDiagramSvg(t.xml)}catch(p){a=`<p class="empty-state">図面の描画に失敗しました: ${f(p.message)}</p>`}const c=(n.timers??[]).length?`
      <table class="data-table">
        <thead>
          <tr><th>Timer ID</th><th>Node</th><th>状態</th><th>予定時刻 / 残り</th></tr>
        </thead>
        <tbody>
          ${n.timers.map(p=>{const m=Math.max(0,Math.ceil((p.due_at_ms-r)/1e3)),u=p.status==="pending"?`${ve(p.due_at_ms)}（残り約 ${m}秒）`:ve(p.due_at_ms);return`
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
                <td>${f(ve(p.observed_time_ms))}</td>
              </tr>
            `).join("")}
        </tbody>
      </table>
    `:'<p class="empty-state">監査ログはまだありません。</p>';e.innerHTML=`
    <div class="item-top">
      <div>
        <strong>案件 <code>${f(n.instance_id)}</code></strong>
        <span class="badge ${n.status==="completed"?"badge-completed":"badge-running"}">${f(n.status)}</span>
        ${i.compatible?"":'<span class="badge badge-warn">要確認</span>'}
      </div>
      <span class="muted">Revision: ${f(n.revision)} / 固定定義: <code>${f(n.definition_version_id)}</code></span>
    </div>
    ${i.compatible?"":`<div class="validation-box err" style="margin-top:0.6rem;"><strong>互換性注意:</strong> 未登録フォーム（${f(i.missingForms.join(", ")||"定義欠損")}）を参照しているため、閲覧とバックアップ出力のみ可能です。</div>`}

    <div class="detail-section">
      <h3>プロセス図面（現在トークン: ${f((n.active_nodes??[]).join(", ")||"なし")}）</h3>
      <div id="instanceSvgViewport" class="svg-viewport">${a}</div>
    </div>

    <div class="detail-section">
      <h3>タイマー（模擬待機・ブラウザ稼働中に自動評価）</h3>
      ${c}
    </div>

    <div class="detail-section">
      <h3>案件変数</h3>
      <pre class="json-pre">${f(JSON.stringify(n.variables??{},null,2))}</pre>
    </div>

    <div class="detail-section">
      <h3>ローカル監査ログ（ブラウザ内 IndexedDB 記録）</h3>
      ${l}
    </div>
  `;const d=e.querySelector("#instanceSvgViewport svg");on(d,n.active_nodes)}function Ge(){b("instanceCount").textContent=String(h.instances.length);const o=b("instanceList");if(h.instances.length===0){o.innerHTML='<p class="empty-state">実行中または完了済みの案件はまだありません。</p>',pe();return}(!h.selectedInstanceId||!h.instances.some(n=>n.instance_id===h.selectedInstanceId))&&(h.selectedInstanceId=h.instances[0].instance_id);const e=new Map(h.definitions.map(n=>[n.definitionVersionId,n]));o.innerHTML=h.instances.map(n=>{const t=e.get(n.definition_version_id),i=C.inspectInstanceCompatibility(n,t);return`
        <button type="button" class="item-card ${n.instance_id===h.selectedInstanceId?"selected":""}" style="text-align:left;cursor:pointer;" data-select-instance="${f(n.instance_id)}">
          <div class="item-top">
            <strong>${f((t==null?void 0:t.name)??n.definition_version_id)}</strong>
            <span class="badge ${n.status==="completed"?"badge-completed":"badge-running"}">${f(n.status)}</span>
          </div>
          <div class="item-meta">
            <code>${f(n.instance_id)}</code> / Rev ${f(n.revision)}
            ${i.compatible?"":' / <span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">現在: ${f((n.active_nodes??[]).join(", ")||"完了")}</div>
        </button>
      `}).join(""),pe()}function oe(){const o=ut({instances:h.instances,definitions:h.definitions,selectedInstanceId:h.selectedInstanceId,nowMs:Date.now()});X&&X.setScene(o);const e=b("simStatusSummary");if(!e)return;const n=o.summary;if(n.total===0){e.textContent="待機中 — 案件を開始すると館内の司書と利用者が連動します";return}const t={idle:"待機中",running:"業務進行中",rework:"差戻し対応中",parallel:"上下巻 並列確保中",timer:"模擬通知待機（タイマー稼働中）",completed:"全案件完了（閲覧ラウンジ）"};e.textContent=`${t[n.stage]??"稼働中"} — 進行中 ${n.running}件 / 完了 ${n.completed}件 / 稼働トークン ${n.activeTokens}`}function sn(){const o=b("librarySimCanvas");o&&(X=new Jt(o,{onSelectActor:async e=>{if(e!=null&&e.instanceId){if(h.selectedInstanceId=e.instanceId,e.completed||e.role==="timer"){Ie("instances"),Ge(),oe(),L(`案件 ${e.instanceId}（${e.actionLabel}）を選択しました。`);return}Ae.some(n=>n.id===e.role)&&(h.currentRole=e.role,b("roleSelect").value=e.role),await V(),Ie("inbox"),L(`案件 ${e.instanceId} の「${e.actionLabel}」（${e.role}）を表示しました。`)}}}),oe())}function ke(o){Oe=o;const e=b("btnSimAutoDemo"),n=b("librarySimCanvas");e&&(e.textContent=o?"■ 自動デモ停止":"▶ 自動デモ",e.setAttribute("aria-pressed",o?"true":"false"),e.classList.toggle("btn-danger",o),e.classList.toggle("btn-accent",!o)),n&&(n.dataset.simAutoDemo=o?"true":"false")}function rn({silent:o=!1}={}){ae+=1,Oe&&(ke(!1),o||L("自動デモを停止しました。"))}function an(o,e){return new Promise(n=>{setTimeout(()=>n(e===ae),o)})}async function cn(){var t;if(!C||!D)return;const o=++ae;ke(!0);const e=b("librarySimBody"),n=b("btnSimCollapse");if(e!=null&&e.hidden&&(e.hidden=!1,n&&(n.textContent="折りたたむ",n.setAttribute("aria-expanded","true"))),X&&!X.isPlaying()){X.start();const i=b("btnSimTogglePlay");i&&(i.textContent="一時停止",i.setAttribute("aria-pressed","false"))}try{let i=h.definitions.find(d=>d.processId==="library_batch_reservation");if(!i){const d=await C.deployDefinition({xml:ne,label:"上下巻の一括予約"});if(!d.ok)throw new Error("自動デモ用の定義配備に失敗しました。");i=d.definition,await V()}const s=et[Ne%et.length];Ne+=1;const r=await C.startInstance({definitionVersionId:i.definitionVersionId,actor:"auto-demo-patron"});if(!r.ok)throw new Error(r.error_message||"案件の開始に失敗しました。");const a=r.instance.instance_id;h.selectedInstanceId=a,L(`自動デモ開始: 「${s}」（${a}）の予約申込から貸出完了まで自動進行します。`),await V();const c=async d=>await an(d,o),l=async(d,p,m)=>{var x;const u=await D.getInstance(a),_=(x=u==null?void 0:u.work_items)==null?void 0:x.find(g=>g.status==="open"&&g.node_id===d);if(!_)return!1;const w=await C.completeWorkItem({instanceId:a,activationId:_.activation_id,actor:`auto-demo-${p}`,actorRole:p,input:m});if(!w.ok)throw new Error(w.error_message||`${d} の完了に失敗しました。`);return await V(),!0};if(!await c(1600)||(await l("submitReservation","patron",{patronCardNo:`M-2026-${String(100+Ne).padStart(4,"0")}`,bookTitle:s,pickupBranch:"中央館",requestNote:"自動デモ予約"}),!await c(1700))||(await l("reviewRequest","library.counter",{reviewDecision:"accept",revisionReason:"確認済み（自動デモ）"}),!await c(2e3))||(await l("reserveUpperVolume","library.upper",{upperVolumeReady:!0,upperShelfCode:"010-M-1",upperNote:"上巻確保（自動デモ）"}),!await c(1800)))return;await l("reserveLowerVolume","library.lower",{lowerVolumeReady:!0,lowerShelfCode:"010-M-2",lowerNote:"下巻確保（自動デモ）"});for(let d=0;d<30;d+=1){if(!await c(500))return;(await C.tickDueTimers()).fired.length>0?await V():oe();const m=await D.getInstance(a);if((t=m==null?void 0:m.work_items)!=null&&t.some(u=>u.status==="open"&&u.node_id==="notifyReady"))break}if(!await c(1500)||(await l("notifyReady","library.counter",{noticeChannel:"マイページ表示",holdShelfNo:"R-12"}),!await c(1700)))return;await l("checkoutBooks","library.counter",{checkoutVerified:!0,loanDays:14,checkoutNote:"貸出完了（自動デモ）"}),o===ae&&(ke(!1),L(`自動デモを完了しました（案件 ${a}）。もう一度押すと新しい案件で再生できます。`))}catch(i){o===ae&&(ke(!1),L(`自動デモでエラーが発生しました: ${i.message}`,{isError:!0}))}}async function V(){if(!D)return;const[o,e,n,t]=await Promise.all([D.listDefinitions(),D.listInstances(),D.listWorkItems({role:h.currentRole}),D.getArchivedSummary()]);h.definitions=o,h.instances=e,h.workItems=n,h.archivedSummary=t,Qt(),en(),nn(),Ge(),oe()}function Ie(o){h.activeTab=o;for(const e of document.querySelectorAll(".tab-btn")){const n=e.dataset.tab===o;e.classList.toggle("active",n),e.setAttribute("aria-selected",n?"true":"false")}for(const e of document.querySelectorAll(".tab-panel")){const n=e.id===`tab-${o}`;e.hidden=!n,e.classList.toggle("active",n)}}function dn(o,e){const n={};for(const t of e.fields){const i=o.elements.namedItem(t.name);if(i)if(t.type==="boolean")n[t.name]=!!i.checked;else if(t.type==="integer"){const s=Number.parseInt(i.value,10);if(Number.isNaN(s))throw new Error(`${t.label} は整数で入力してください。`);n[t.name]=s}else{const s=String(i.value??"").trim();if(t.required&&!s)throw new Error(`${t.label} を入力してください。`);n[t.name]=s}}return n}async function ln(){var r,a;const o=b("selfTestReport");o.hidden=!1,o.dataset.selftestStatus="running",o.innerHTML=`<h3>▶ 統合検証を実行中...（隔離DB: <code>${f(Ke)}</code>）</h3>`;const e=[],n=(c,l,d="")=>{if(e.push({label:c,ok:!!l,detail:d}),!l)throw new Error(`${c}${d?`: ${d}`:""}`)},t=new mt({dbName:Ke,channelName:Mt});let i=Date.now();const s=new pt({store:t,clock:()=>i});try{await t.clearAll();const c=await s.deployDefinition({xml:ne,label:"上下巻の一括予約 (v1)"});n("1. 上下巻の一括予約（v1 / PT10S）を配備",c.ok);const l=await s.startInstance({definitionVersionId:c.definition.definitionVersionId,actor:"patron-selftest"});n("2. 案件を開始（予約申込が発行される）",l.ok&&l.instance.active_nodes.includes("submitReservation"));const d=l.instance.instance_id,p=l.instance.work_items[0].activation_id,m=await s.completeWorkItem({instanceId:d,activationId:p,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"初回申込"}});n("3. 予約申込を完了し窓口確認へ遷移",m.ok&&m.instance.active_nodes.includes("reviewRequest"));const u=m.instance.work_items.find(I=>I.status==="open").activation_id,_=await s.completeWorkItem({instanceId:d,activationId:u,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"revise",revisionReason:"受取館の再確認"}});n("4. 窓口確認で要修正を選択し予約申込へ差戻し",_.ok&&_.instance.active_nodes.includes("submitReservation"));const w=await s.completeWorkItem({instanceId:d,activationId:p,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"stale",pickupBranch:"中央館"}});n("5. 旧 activationId の再完了を拒否",!w.ok);const x=_.instance.work_items.find(I=>I.status==="open").activation_id,v=(await s.completeWorkItem({instanceId:d,activationId:x,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"再提出"}})).instance.work_items.find(I=>I.status==="open").activation_id,k=await s.completeWorkItem({instanceId:d,activationId:v,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"accept",revisionReason:"確認済み"}}),$=k.instance.work_items.filter(I=>I.status==="open");n("6. 再提出→受付で上巻・下巻の並列確保へ分岐",k.ok&&$.length===2);const F=ne.replace("PT10S","PT30S"),R=await s.deployDefinition({xml:F,label:"上下巻の一括予約 (v2 / PT30S)"});n("7. 実行中案件がある状態で v2 (PT30S) を配備",R.ok);const A=$.find(I=>I.node_id==="reserveUpperVolume"),y=$.find(I=>I.node_id==="reserveLowerVolume"),N=await s.completeWorkItem({instanceId:d,activationId:A.activation_id,actor:"upper-selftest",actorRole:"library.upper",input:{upperVolumeReady:!0,upperShelfCode:"010-M-1",upperNote:"確保済み"}});n("8. 上巻確保のみ完了時点では合流せず待機",N.ok&&N.instance.timers.length===0);const M=await s.completeWorkItem({instanceId:d,activationId:y.activation_id,actor:"lower-selftest",actorRole:"library.lower",input:{lowerVolumeReady:!0,lowerShelfCode:"010-M-2",lowerNote:"確保済み"}}),P=M.instance.timers[0];n("9. 両巻完了で1回だけ合流し、旧版固定の PT10S タイマーが1件登録",M.ok&&M.instance.timers.length===1&&P.due_at_ms-i===1e4),i+=5e3;const T=await s.tickDueTimers();n("10. 10秒未満ではタイマー未発火",T.fired.length===0),i+=6e3;const S=await s.tickDueTimers();n("11. 10秒経過後に模擬通知待機タイマーが1回発火",S.fired.length===1);const z=(r=(await t.getInstance(d)).work_items.find(I=>I.status==="open"&&I.node_id==="notifyReady"))==null?void 0:r.activation_id,xe=(a=(await s.completeWorkItem({instanceId:d,activationId:z,actor:"counter-selftest",actorRole:"library.counter",input:{noticeChannel:"マイページ表示",holdShelfNo:"R-12"}})).instance.work_items.find(I=>I.status==="open"&&I.node_id==="checkoutBooks"))==null?void 0:a.activation_id,me=await s.completeWorkItem({instanceId:d,activationId:xe,actor:"counter-selftest",actorRole:"library.counter",input:{checkoutVerified:!0,loanDays:14,checkoutNote:"貸出完了"}});n("12. 用意完了案内→窓口貸出で案件完了",me.ok&&me.instance.status==="completed");const Me=await s.deployDefinition({xml:ot});n("13. 未対応 ScriptTask 定義を要素ID付きで配備拒否",!Me.ok&&Me.diagnostics.some(I=>I.element_id==="autoCatalogScript")),o.dataset.selftestStatus="passed",o.innerHTML=`
      <h3>✅ 統合検証 完了（全 ${e.length}項目 合格 / 本番DB未変更）</h3>
      <ol class="selftest-steps">
        ${e.map(I=>`<li class="pass">${f(I.label)}</li>`).join("")}
      </ol>
    `}catch(c){o.dataset.selftestStatus="failed",o.innerHTML=`
      <h3>❌ 統合検証 失敗: ${f(c.message)}</h3>
      <ol class="selftest-steps">
        ${e.map(l=>`<li class="${l.ok?"pass":"fail"}">${f(l.label)}</li>`).join("")}
      </ol>
    `}finally{await t.close()}}async function pn(o){const e=await D.inspectBackup(o),n=b("restorePreviewBody"),t=b("btnConfirmRestore");if(!e.ok)h.pendingRestoreBundle=null,t.disabled=!0,n.innerHTML=`
      <strong style="color:#991b1b;">バックアップファイルに問題があるため復元できません:</strong>
      <ul class="diag-list">${e.errors.map(i=>`<li>${f(i)}</li>`).join("")}</ul>
    `;else{h.pendingRestoreBundle=o,t.disabled=!1;const i=e.legacyArchiveCounts.definitions>0||e.legacyArchiveCounts.instances>0?`<li>以前のサンプルの退避対象: 定義 ${e.legacyArchiveCounts.definitions}件 / 案件 ${e.legacyArchiveCounts.instances}件（通常一覧には混入せず退避ストアへ分離）</li>`:"",s=e.conflicts.length>0?`<li>既存レコードとのID重複（安全のため既存データを保持・スキップ）: ${e.conflicts.length}件</li>`:"",r=e.warnings.length>0?`<li>注意事項: ${f(e.warnings.join(" / "))}</li>`:"";n.innerHTML=`
      <ul>
        <li>取り込み対象の定義: ${e.counts.definitions}件</li>
        <li>取り込み対象の案件: ${e.counts.instances}件</li>
        <li>取り込み対象のローカル監査ログ: ${e.counts.journal}件</li>
        <li>既に同一内容のため変更なし: ${e.unchangedCount}件</li>
        ${i}
        ${s}
        ${r}
      </ul>
    `}b("restoreModal").hidden=!1}function it(){h.pendingRestoreBundle=null,b("restoreModal").hidden=!0}function mn(){var o,e,n;b("roleSelect").addEventListener("change",async t=>{h.currentRole=t.target.value,await V()});for(const t of document.querySelectorAll(".tab-btn"))t.addEventListener("click",()=>Ie(t.dataset.tab));b("templateList").addEventListener("click",t=>{const i=t.target.closest("[data-template-key]");if(!i)return;const s=st.find(r=>r.key===i.dataset.templateKey);s&&(b("xmlInput").value=s.xml,b("defLabelInput").value="",b("validationOutput").hidden=!0,Y())}),b("xmlInput").addEventListener("input",()=>Y()),b("bpmnFileInput").addEventListener("change",async t=>{var s;const i=(s=t.target.files)==null?void 0:s[0];i&&(b("xmlInput").value=await i.text(),Y(),t.target.value="")}),b("btnPreviewBpmn").addEventListener("click",()=>{h.previewMode="bpmn",b("btnPreviewBpmn").classList.add("active"),b("btnPreviewFlow").classList.remove("active"),Y()}),b("btnPreviewFlow").addEventListener("click",()=>{h.previewMode="flow",b("btnPreviewFlow").classList.add("active"),b("btnPreviewBpmn").classList.remove("active"),Y()}),b("btnInstBpmn").addEventListener("click",()=>{h.instanceViewMode="bpmn",b("btnInstBpmn").classList.add("active"),b("btnInstFlow").classList.remove("active"),pe()}),b("btnInstFlow").addEventListener("click",()=>{h.instanceViewMode="flow",b("btnInstFlow").classList.add("active"),b("btnInstBpmn").classList.remove("active"),pe()}),b("btnValidate").addEventListener("click",()=>{const t=C.validateDefinition(b("xmlInput").value);nt(t)}),b("btnDeploy").addEventListener("click",async()=>{const t=await C.deployDefinition({xml:b("xmlInput").value,label:b("defLabelInput").value.trim()});nt(t.ok?{ok:!0,ir:t.definition.ir}:t),t.ok?(L(`定義「${t.definition.name}」(${t.definition.definitionVersionId}) を配備しました。`),await V()):L("定義の検証に失敗したため配備を中止しました。",{isError:!0})}),b("deployedList").addEventListener("click",async t=>{const i=t.target.closest("[data-action]");if(!i)return;const s=i.dataset.defId,r=i.dataset.action;if(r==="start-instance"){const a=await C.startInstance({definitionVersionId:s,actor:`local-${h.currentRole}`});if(!a.ok){L(`案件開始に失敗しました: ${a.error_message}`,{isError:!0});return}h.selectedInstanceId=a.instance.instance_id,L(`案件 ${a.instance.instance_id} を開始しました。`),await V(),Ie("inbox");return}if(r==="load-def-xml"){const a=h.definitions.find(c=>c.definitionVersionId===s);a&&(b("xmlInput").value=a.xml,b("defLabelInput").value=a.name,Y());return}if(r==="delete-def"){if(!window.confirm(`定義 ${s} を一覧から削除しますか？`))return;await D.deleteDefinition(s),L(`定義 ${s} を削除しました。`),await V()}}),b("workItemList").addEventListener("click",async t=>{const i=t.target.closest('[data-action="claim-work"]');if(!i)return;const s=await C.claimWorkItem({instanceId:i.dataset.instanceId,activationId:i.dataset.activationId,actor:`local-${h.currentRole}`,actorRole:h.currentRole});if(!s.ok){L(`担当引受に失敗しました: ${s.error_message}`,{isError:!0});return}L("作業の担当を引き受けました。"),await V()}),b("workItemList").addEventListener("submit",async t=>{const i=t.target.closest(".work-form");if(!i)return;t.preventDefault();const s=Ce[i.dataset.formRef];if(!s)return;let r;try{r=dn(i,s)}catch(c){L(c.message,{isError:!0});return}const a=await C.completeWorkItem({instanceId:i.dataset.instanceId,activationId:i.dataset.activationId,actor:`local-${h.currentRole}`,actorRole:h.currentRole,input:r});if(!a.ok){L(`作業完了に失敗しました: ${a.error_message}`,{isError:!0});return}h.selectedInstanceId=a.instance.instance_id,L(`案件 ${a.instance.instance_id} の作業を完了しました（状態: ${a.instance.status}）。`),await V()}),b("instanceList").addEventListener("click",t=>{const i=t.target.closest("[data-select-instance]");i&&(h.selectedInstanceId=i.dataset.selectInstance,Ge(),oe())}),(o=b("btnSimAutoDemo"))==null||o.addEventListener("click",()=>{Oe?rn():cn()}),(e=b("btnSimTogglePlay"))==null||e.addEventListener("click",()=>{if(!X)return;const t=X.togglePlay(),i=b("btnSimTogglePlay");i.textContent=t?"一時停止":"再生",i.setAttribute("aria-pressed",t?"false":"true")}),(n=b("btnSimCollapse"))==null||n.addEventListener("click",()=>{const t=b("librarySimBody"),i=b("btnSimCollapse");if(!t||!i)return;const s=!t.hidden;t.hidden=s,i.textContent=s?"展開する":"折りたたむ",i.setAttribute("aria-expanded",s?"false":"true")}),b("btnSelfTest").addEventListener("click",()=>ln()),b("btnExport").addEventListener("click",async()=>{const t=await D.exportBackup(),i=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);tt(`bpms-backup-${i}.json`,t),L(`バックアップを出力しました（定義 ${t.definitions.length}件 / 案件 ${t.instances.length}件）。`)}),b("btnImport").addEventListener("click",()=>b("importFile").click()),b("importFile").addEventListener("change",async t=>{var s;const i=(s=t.target.files)==null?void 0:s[0];if(i){t.target.value="";try{const r=JSON.parse(await i.text());await pn(r)}catch(r){L(`バックアップ JSON の読込に失敗しました: ${r.message}`,{isError:!0})}}}),b("btnCancelRestore").addEventListener("click",()=>it()),b("btnConfirmRestore").addEventListener("click",async()=>{if(h.pendingRestoreBundle)try{const t=await D.importBackup(h.pendingRestoreBundle);it(),L(`バックアップを復元しました（定義 ${t.definitions}件 / 案件 ${t.instances}件 / 退避分離 ${t.archivedDefinitions}件）。`),await V()}catch(t){L(`復元に失敗しました: ${t.message}`,{isError:!0})}}),b("btnExportArchive").addEventListener("click",async()=>{const t=await D.exportArchivedLegacy(),i=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);tt(`bpms-legacy-archive-${i}.json`,t),L(`退避データ（${t.total}レコード）を JSON 出力しました。`)}),b("btnPurgeArchive").addEventListener("click",async()=>{if(!window.confirm("以前のサンプルの退避データを完全に削除しますか？この操作は取り消せません。"))return;const t=await D.purgeArchivedLegacy();L(`退避データ（${t.purged}レコード）を削除しました。`),await V()}),b("btnRetryDb").addEventListener("click",()=>{ft(),bt()})}async function bt(){ge&&(clearInterval(ge),ge=null),he&&(he(),he=null),D&&await D.close(),D=new mt({dbName:rt,channelName:at,onBlocked:e=>{se("他のタブでデータベースが開かれています",e.message,{allowRetry:!0})},onVersionChange:()=>{se("別タブでデータベースが更新されました","最新バージョンへ切り替えるため接続を閉じました。ページを再読み込みまたは再試行してください。",{allowRetry:!0})}}),C=new pt({store:D});try{await D.open(),ft()}catch(e){const n=(e==null?void 0:e.code)!=="db-version-too-new";se("データベースを開けませんでした",e.message,{allowRetry:n});return}const o=await C.prepareDefinitionRecord({xml:ne,label:"上下巻の一括予約",versionNumber:1});if(!o.ok){se("初期定義の準備に失敗しました",JSON.stringify(o.diagnostics),{allowRetry:!0});return}try{await D.runMigration({initialDefinition:o.definition})}catch(e){se("データベース移行に失敗しました",e.message,{allowRetry:!0});return}b("xmlInput").value=ne,Y(),await C.tickDueTimers(),await V(),he=D.onSync(async()=>{await V()}),ge=setInterval(async()=>{var e;try{if((await C.tickDueTimers()).fired.length>0)await V();else if(h.instances.some(i=>{var s;return(s=i.timers)==null?void 0:s.some(r=>r.status==="pending")})&&oe(),h.activeTab==="instances"&&h.selectedInstanceId){const i=h.instances.find(s=>s.instance_id===h.selectedInstanceId);(e=i==null?void 0:i.timers)!=null&&e.some(s=>s.status==="pending")&&await pe()}}catch{}},1e3),h.initialized=!0}Yt();Zt();sn();mn();bt();
