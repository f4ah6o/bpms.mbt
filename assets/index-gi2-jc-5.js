import{p as Z,v as Ye,l as Qe,e as Ze,r as et,a as tt,d as nt}from"./vendor-bpmn-BelqZIeE.js";import{_ as it}from"./bpms-core-HMGp07ru.js";(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))n(i);new MutationObserver(i=>{for(const s of i)if(s.type==="childList")for(const r of s.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&n(r)}).observe(document,{childList:!0,subtree:!0});function t(i){const s={};return i.integrity&&(s.integrity=i.integrity),i.referrerPolicy&&(s.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?s.credentials="include":i.crossOrigin==="anonymous"?s.credentials="omit":s.credentials="same-origin",s}function n(i){if(i.ep)return;i.ep=!0;const s=t(i);fetch(i.href,s)}})();const Ie={startEvent:"StartEvent",endEvent:"EndEvent",userTask:"UserTask",exclusiveGateway:"ExclusiveGateway",parallelGateway:"ParallelGateway",intermediateCatchEvent:"IntermediateCatchEvent",scriptTask:"ScriptTask",serviceTask:"ServiceTask",sendTask:"SendTask",receiveTask:"ReceiveTask",manualTask:"ManualTask",businessRuleTask:"BusinessRuleTask",task:"Task",inclusiveGateway:"InclusiveGateway",eventBasedGateway:"EventBasedGateway",complexGateway:"ComplexGateway",subProcess:"SubProcess",callActivity:"CallActivity",boundaryEvent:"BoundaryEvent",intermediateThrowEvent:"IntermediateThrowEvent"};function we(o){return String(o??"").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&")}function me(o){const e={},t=/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;let n;for(;(n=t.exec(o))!==null;)e[n[1]]=we(n[2]??n[3]??"");return e}function ot(o){const e=String(o??"").trim(),t=/^PT([1-9]\d*)([SMH])$/.exec(e);if(!t)return 0;const n=Number(t[1]),i=t[2];return i==="S"?n*1e3:i==="M"?n*6e4:i==="H"?n*36e5:0}function st(o){const t=/<(?:[\w-]+:)?process\b([^>]*)>/i.exec(o);if(!t)return null;const n=me(t[1]),i=t.index+t[0].length,s=/<\/(?:[\w-]+:)?process\s*>/i,r=o.slice(i),a=s.exec(r),c=a?r.slice(0,a.index):r;return{attrs:n,body:c}}function Pe(o){const e=st(o);if(!e)return{process_id:"",name:"",is_executable:!1,nodes:[],flows:[]};const{attrs:t,body:n}=e,i=[],s=[],r=Object.keys(Ie).join("|"),a=new RegExp(`<(?:[\\w-]+:)?(${r})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w-]+:)?\\1\\s*>)`,"g");let c;for(;(c=a.exec(n))!==null;){const l=c[1],b=me(c[2]??""),y=c[3]??"",_=Ie[l]??l;let h="",N="";const I=/<(?:[\w-]+:)?work\b([^>]*?)\/?>/.exec(y);if(I){const x=me(I[1]);h=x.candidateRole??"",N=x.formRef??""}let S=0;if(_==="IntermediateCatchEvent"){const x=/<(?:[\w-]+:)?timeDuration\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?timeDuration\s*>/.exec(y);x&&(S=ot(we(x[1])))}i.push({id:b.id??"",kind:_,name:b.name??b.id??"",candidate_role:h,form_ref:N,default_flow:b.default??"",timer_duration_ms:S})}const p=/<(?:[\w-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?sequenceFlow\s*>)/g,d=new Set(i.map(l=>l.default_flow).filter(Boolean));for(;(c=p.exec(n))!==null;){const l=me(c[1]??""),b=c[2]??"";let y="";const _=/<(?:[\w-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?conditionExpression\s*>/.exec(b);_&&(y=we(_[1]).trim());const h=l.id??"";s.push({id:h,source:l.sourceRef??"",target:l.targetRef??"",condition_expr:y,is_default:d.has(h)})}return{process_id:t.id??"",name:t.name??t.id??"",is_executable:String(t.isExecutable??"").toLowerCase()==="true",nodes:i,flows:s}}function rt(o){var a;let e;const t=[];try{e=Z(o)}catch(c){return{ok:!1,doc:null,ir:Pe(o),bpmnDiagnostics:[{element_id:"",code:((a=c==null?void 0:c.diagnostic)==null?void 0:a.code)??"xml-parse-error",reason:(c==null?void 0:c.message)??"Failed to parse BPMN XML",fix:"Check BPMN 2.0 XML syntax and namespaces"}]}}const n=Ye(e)??[];for(const c of n)c.severity==="error"&&t.push({element_id:c.element_id??c.id??"",code:c.code??"bpmn-semantics",reason:c.message??"BPMN semantic error",fix:"Fix the BPMN semantic violation reported by @f12o/bpmn"});const s=(Qe(e)??[]).filter(c=>c.severity!=="error"),r=Pe(o);return{ok:t.length===0,doc:e,ir:r,bpmnDiagnostics:t,warnings:s}}function _e(o,e={}){let t;try{t=Ze({xml:o},e)}catch(i){return[{flow_id:"*",ok:!1,matched:!1,error:(i==null?void 0:i.message)??"Failed to evaluate BPMN expressions"}]}const n=[];for(const i of t)i.role==="conditionExpression"&&(i.status==="evaluated"&&typeof i.value=="boolean"?n.push({flow_id:i.element_id,ok:!0,matched:i.value,error:""}):n.push({flow_id:i.element_id,ok:!1,matched:!1,error:i.message||`Condition on ${i.element_id} did not evaluate to a boolean`}));return n}const Te=[{id:"patron",label:"利用者 (patron)"},{id:"library.counter",label:"図書館窓口 (library.counter)"},{id:"library.upper",label:"上巻担当 (library.upper)"},{id:"library.lower",label:"下巻担当 (library.lower)"},{id:"admin",label:"管理者 (admin / 検証用・全ロール操作可)"}],Ne=["中央館","みどり東分館","みどり南分館"],ke={"library.request@1":{id:"library.request@1",title:"上下巻 一括予約申込フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0142"},{name:"bookTitle",label:"書名（上下巻セット）",type:"text",required:!0,defaultValue:"森の図書館学入門（上・下）"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Ne,defaultValue:"中央館"},{name:"requestNote",label:"申込メモ",type:"text",required:!1,defaultValue:"上下巻そろってから受取希望"}]},"library.review@1":{id:"library.review@1",title:"窓口確認フォーム",fields:[{name:"reviewDecision",label:"受付判定",type:"select",required:!0,options:["accept","revise"],defaultValue:"accept"},{name:"revisionReason",label:"訂正理由・確認メモ",type:"text",required:!1,defaultValue:"利用者番号・書誌情報を確認済み"}]},"library.upper@1":{id:"library.upper@1",title:"上巻 確保フォーム",fields:[{name:"upperVolumeReady",label:"上巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"upperShelfCode",label:"上巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-1"},{name:"upperNote",label:"上巻 確保メモ",type:"text",required:!1,defaultValue:"中央館2階書架より確保"}]},"library.lower@1":{id:"library.lower@1",title:"下巻 確保フォーム",fields:[{name:"lowerVolumeReady",label:"下巻を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"lowerShelfCode",label:"下巻 配架・請求記号",type:"text",required:!0,defaultValue:"010-M-2"},{name:"lowerNote",label:"下巻 確保メモ",type:"text",required:!1,defaultValue:"みどり東分館より連絡便で確保"}]},"library.notify@1":{id:"library.notify@1",title:"用意完了案内フォーム",fields:[{name:"noticeChannel",label:"案内方法（模擬）",type:"select",required:!0,options:["窓口掲示","電話連絡","マイページ表示"],defaultValue:"マイページ表示"},{name:"holdShelfNo",label:"予約棚番号",type:"text",required:!0,defaultValue:"R-12"}]},"library.checkout@1":{id:"library.checkout@1",title:"窓口貸出フォーム",fields:[{name:"checkoutVerified",label:"利用者カード提示を確認",type:"boolean",required:!0,defaultValue:!0},{name:"loanDays",label:"貸出期間（日・整数）",type:"integer",required:!0,defaultValue:14},{name:"checkoutNote",label:"貸出メモ",type:"text",required:!1,defaultValue:"上下巻2冊を貸出処理済み"}]},"library.standard_request@1":{id:"library.standard_request@1",title:"通常予約 受付確認フォーム",fields:[{name:"patronCardNo",label:"利用者番号",type:"text",required:!0,defaultValue:"M-2026-0288"},{name:"bookTitle",label:"書名",type:"text",required:!0,defaultValue:"星めぐりの植物図鑑"},{name:"pickupBranch",label:"受取館",type:"select",required:!0,options:Ne,defaultValue:"中央館"},{name:"hasOverdue",label:"延滞資料あり",type:"boolean",required:!0,defaultValue:!1},{name:"stock",label:"在庫区分",type:"select",required:!0,options:["local","remote","onLoan"],defaultValue:"local"}]},"library.fulfill@1":{id:"library.fulfill@1",title:"資料確保フォーム",fields:[{name:"itemSecured",label:"資料を確保済み",type:"boolean",required:!0,defaultValue:!0},{name:"fulfillNote",label:"確保メモ",type:"text",required:!1,defaultValue:"予約棚へ回送済み"}]},"library.return@1":{id:"library.return@1",title:"返却確認フォーム",fields:[{name:"bookTitle",label:"返却書名",type:"text",required:!0,defaultValue:"水辺の建築スケッチ"},{name:"conditionOk",label:"汚破損なしを確認",type:"boolean",required:!0,defaultValue:!0},{name:"returnNote",label:"返却メモ",type:"text",required:!1,defaultValue:"通常返却完了"}]}},ee=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,at=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,ct=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,Ve=`<?xml version="1.0" encoding="UTF-8"?>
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
</bpmn:definitions>`,Fe=[{key:"library-batch-reservation",file:"examples/library-batch-reservation.bpmn",processId:"library_batch_reservation",title:"上下巻の一括予約（要修正ループ・並列確保・PT10S模擬通知・貸出）",description:"予約申込 → 窓口確認 → XOR(要修正/受付) → 並列(上巻・下巻の確保) → 合流 → 模擬通知待機(PT10S) → 用意完了案内 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!0,xml:ee},{key:"library-reservation",file:"examples/library-reservation.bpmn",processId:"library_reservation",title:"通常予約（延滞判定・在庫区分分岐・窓口貸出）",description:"予約受付確認 → 延滞確認(延滞ありは受付不可) → 在庫区分(local/remote/onLoan) → 資料確保 → 窓口貸出 → 完了",deployable:!0,defaultAutoDeploy:!1,xml:at},{key:"library-return",file:"examples/library-return.bpmn",processId:"library_return",title:"返却受付（最小例：開始 → 返却確認 → 完了）",description:"窓口職員が返却を確認して完了する最小ワークフロー",deployable:!0,defaultAutoDeploy:!1,xml:ct},{key:"library-unsupported-script",file:"examples/library-unsupported-script.bpmn",processId:"library_unsupported_script",title:"【配備拒否例】未対応要素（ScriptTask含む）",description:"配備拒否の動作確認用サンプルです。未対応の ScriptTask に対して要素ID・理由・修正案を表示し、配備を拒否します（初期配備されません）。",deployable:!1,defaultAutoDeploy:!1,xml:Ve}],qe="bpms_mbt_v1",ue=2,Oe="bpms-mbt-sync",$e="bpms_mbt_selftest_v2",dt="bpms-selftest-v2",be="bpms.mbt/backup@1",lt="bpms.mbt/legacy-archive@1",K="migration_v2",ge="previous-sample-fingerprint-match",pt="7d040ce51b47da6a70ce6be9ed89fe59d13ab53295ebc12293c14164d2747438",Y=Object.freeze(["definitions","instances","workItems","timers","receipts","journal"]),re=Object.freeze([...Y,"meta","archivedLegacy"]),Ge=Object.freeze({definitions:"definitionVersionId",instances:"instance_id",workItems:"key",timers:"key",receipts:"key",journal:"key",meta:"key",archivedLegacy:"key"});function V(){return{definitions:0,instances:0,workItems:0,timers:0,receipts:0,journal:0}}function te(){return{definitions:[],instances:[],workItems:[],timers:[],receipts:[],journal:[]}}function O(o,e,t=void 0){const n=new Error(e);return n.code=o,t!==void 0&&(n.details=t),n}function ne(o){return o!==null&&typeof o=="object"&&!Array.isArray(o)}function J(o){const e=z(o??null);let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0).toString(16).padStart(8,"0")+":"+e.length}async function ie(o){var i;if(typeof o!="string")throw new TypeError("Expected raw XML string for SHA-256 calculation");const e=(i=globalThis.crypto)==null?void 0:i.subtle;if(!e||typeof e.digest!="function")throw O("crypto-unavailable","Web Crypto subtle.digest is required for SHA-256 verification");const t=new TextEncoder().encode(o),n=await e.digest("SHA-256",t);return Array.from(new Uint8Array(n)).map(s=>s.toString(16).padStart(2,"0")).join("")}function xe(o){if(o===void 0)return new Set([pt]);const e=new Set;for(const t of o)typeof t=="string"&&/^[0-9a-f]{64}$/i.test(t.trim())&&e.add(t.trim().toLowerCase());return e}function W(o,e){if(!ne(e))return;const t=Ge[o];if(!t)return;const n=e[t];return typeof n=="string"&&n.length>0?n:void 0}function mt(o,e){return`${o}::${e}`}function z(o){if(o===null||typeof o!="object")return JSON.stringify(o);if(Array.isArray(o))return`[${o.map(z).join(",")}]`;const e=Object.keys(o).sort(),t=[];for(const n of e)o[n]!==void 0&&t.push(`${JSON.stringify(n)}:${z(o[n])}`);return`{${t.join(",")}}`}function ae(o){const e=(o.definitions??[]).map(a=>`${a.definitionVersionId}:${typeof a.xml=="string"?J(a.xml):"non-string"}`).sort(),t=(o.instances??[]).map(a=>`${a.instance_id}:${a.revision}:${a.definition_version_id}`).sort(),n=(o.workItems??[]).map(a=>`${a.key??`${a.instance_id}::${a.activation_id}`}:${a.status}:${a.assignee??""}`).sort(),i=(o.timers??[]).map(a=>`${a.key??`${a.instance_id}::${a.timer_id}`}:${a.status}:${a.due_at_ms}`).sort(),s=(o.receipts??[]).map(a=>a.key??`${a.instanceId}::${a.commandId}`).sort(),r=(o.journal??[]).map(a=>a.key??`${a.instance_id}::${String(a.revision).padStart(8,"0")}`).sort();return J({defIds:e,insts:t,workKeys:n,timerKeys:i,receiptKeys:s,journalKeys:r})}async function Se(o){const e=new Map,t=new Set;for(const n of o??[]){const i=W("definitions",n);if(!i)continue;if(typeof n.xml!="string"){t.add(i);continue}const s=await ie(n.xml);e.set(i,s)}return{digestByDefId:e,unverifiableIds:t}}function Ee(o,e,t,n=new Set){const i=new Set,s=new Set,r=te(),a=te(),c=V(),p=[];for(const d of o.definitions??[]){const l=W("definitions",d);if(!l){p.push("Skipping definition without valid definitionVersionId");continue}if(n.has(l)){p.push(`Definition ${l} has non-string xml; preserved in active store`),a.definitions.push(d);continue}const b=e.get(l);b&&t.has(b)?(i.add(l),r.definitions.push(d),c.definitions+=1):a.definitions.push(d)}for(const d of o.instances??[]){const l=W("instances",d);if(!l){p.push("Instance record missing valid instance_id; preserved"),a.instances.push(d);continue}typeof d.definition_version_id=="string"&&i.has(d.definition_version_id)?(s.add(l),r.instances.push(d),c.instances+=1):a.instances.push(d)}for(const d of o.workItems??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.workItems.push(d),c.workItems+=1):a.workItems.push(d);for(const d of o.timers??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.timers.push(d),c.timers+=1):a.timers.push(d);for(const d of o.receipts??[])typeof d.instanceId=="string"&&s.has(d.instanceId)?(r.receipts.push(d),c.receipts+=1):a.receipts.push(d);for(const d of o.journal??[])typeof d.instance_id=="string"&&s.has(d.instance_id)?(r.journal.push(d),c.journal+=1):a.journal.push(d);return{quarantinedDefIds:i,quarantinedInstanceIds:s,archivedRecords:r,activeRecords:a,archivedCounts:c,warnings:p}}function ut(o){const e=[],t=[],n=o==null?void 0:o.instance_id;if(typeof n!="string"||!n)return{workItems:e,timers:t};if(Array.isArray(o.work_items))for(const i of o.work_items){if(!ne(i))continue;const s=i.activation_id??i.work_item_id??i.id??i.key;if(typeof s!="string"||!s)continue;const r=typeof i.key=="string"&&i.key.length>0?i.key:`${n}::${s}`;e.push({...structuredClone(i),key:r,instance_id:typeof i.instance_id=="string"?i.instance_id:n})}if(Array.isArray(o.timers))for(const i of o.timers){if(!ne(i))continue;const s=i.timer_id??i.timerId??i.id??i.key;if(typeof s!="string"||!s)continue;const r=typeof i.key=="string"&&i.key.length>0?i.key:`${n}::${s}`;t.push({...structuredClone(i),key:r,instance_id:typeof i.instance_id=="string"?i.instance_id:n})}return{workItems:e,timers:t}}function He({initialDef:o,initialDigest:e,existingDefinitions:t,existingDigestByDefId:n}){if(!o)return{action:"none",definition:null};const i=o.definitionVersionId;if(typeof i!="string"||!i)throw O("invalid-initial-definition","Initial definition is missing definitionVersionId");for(const l of t){const b=l.definitionVersionId;if(n.get(b)===e)return{action:"skip-existing-digest",definition:l}}const s=new Set(t.map(l=>l.definitionVersionId));if(!s.has(i))return{action:"deploy",definition:structuredClone(o)};const r=o.processId||"library_batch_reservation";let a=(typeof o.version=="number"?o.version:1)+1;const c=e.slice(0,8);let p=`${r}@v${a}-${c}`;for(;s.has(p);)a+=1,p=`${r}@v${a}-${c}`;return{action:"deploy-renamed",definition:{...structuredClone(o),definitionVersionId:p,version:a},collidedWithId:i}}function Be(o,e=Date.now(),t=ge){const n=[];for(const i of Y)for(const s of o[i]??[]){const r=W(i,s);r&&n.push({key:mt(i,r),store:i,record:structuredClone(s),archivedAtMs:e,reason:t})}return n}function Me(o){const e=V();let t=0;for(const n of o??[])n&&typeof n.store=="string"&&n.store in e&&(e[n.store]+=1,t+=1);return{total:t,counts:e}}function Ke(o,e=Date.now()){const t=Me(o),n={format:lt,exportedAtMs:e,total:t.total,counts:t.counts,...te()};for(const i of o??[])i&&typeof i.store=="string"&&i.store in n&&n[i.store].push(structuredClone(i.record));return n}async function ve(o,e,{currentArchivedKeys:t=new Set,testLegacyDigests:n=void 0,conflictPolicy:i="keep-existing"}={}){const s=[],r=[],a=[],c=[],p=[];if(!ne(o))return{ok:!1,format:null,errors:["Backup payload must be a JSON object"],warnings:r,counts:V(),legacyArchiveCounts:V(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:p,plan:null};o.format!==be&&s.push(`Invalid backup format (expected ${be})`);for(const f of["definitions","instances","receipts","journal"])Array.isArray(o[f])||s.push(`Missing or invalid required array "${f}"`);for(const f of["workItems","timers"])o[f]!==void 0&&!Array.isArray(o[f])&&s.push(`Invalid optional array "${f}"`);if(s.length>0)return{ok:!1,format:o.format??null,errors:s,warnings:r,counts:V(),legacyArchiveCounts:V(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:p,plan:null};const d=te();for(const f of Y){const R=Array.isArray(o[f])?o[f]:[],E=new Map;for(let M=0;M<R.length;M+=1){const T=R[M];if(!ne(T)){s.push(`${f}[${M}] must be a plain object`);continue}const v=structuredClone(T);f==="receipts"&&!v.key&&v.instanceId&&v.commandId&&(v.key=`${v.instanceId}::${v.commandId}`),f==="journal"&&!v.key&&v.instance_id&&typeof v.revision=="number"&&(v.key=`${v.instance_id}::${String(v.revision).padStart(8,"0")}`);const D=W(f,v);if(!D){s.push(`${f}[${M}] is missing string primary key "${Ge[f]}"`);continue}if(f==="definitions"&&typeof v.xml!="string"){s.push(`definitions[${M}] (${D}) is missing string "xml"`);continue}if(f==="instances"&&typeof v.definition_version_id!="string"){s.push(`instances[${M}] (${D}) is missing string "definition_version_id"`);continue}if(f==="receipts"&&(typeof v.instanceId!="string"||typeof v.commandId!="string")){s.push(`receipts[${M}] (${D}) must include string "instanceId" and "commandId"`);continue}if(f==="journal"&&typeof v.instance_id!="string"){s.push(`journal[${M}] (${D}) is missing string "instance_id"`);continue}if((f==="workItems"||f==="timers")&&typeof v.instance_id!="string"){s.push(`${f}[${M}] (${D}) is missing string "instance_id"`);continue}const G=z(v);if(E.has(D)){E.get(D)===G?a.push({store:f,id:D,kind:"identical-in-bundle"}):s.push(`Conflicting duplicate records in bundle for ${f} key "${D}"`);continue}E.set(D,G),d[f].push(v)}}if(s.length>0)return{ok:!1,format:o.format,errors:s,warnings:r,counts:V(),legacyArchiveCounts:V(),unchangedCount:0,duplicates:a,conflicts:c,missingReferences:p,plan:null};const l=new Set(d.workItems.map(f=>f.key)),b=new Set(d.timers.map(f=>f.key));for(const f of d.instances){const R=ut(f);for(const E of R.workItems)l.has(E.key)||(l.add(E.key),d.workItems.push(E));for(const E of R.timers)b.has(E.key)||(b.add(E.key),d.timers.push(E))}const y=new Set([...d.definitions.map(f=>f.definitionVersionId),...((e==null?void 0:e.definitions)??[]).map(f=>f.definitionVersionId)]);for(const f of d.instances)y.has(f.definition_version_id)||(p.push({store:"instances",id:f.instance_id,missingDefinitionVersionId:f.definition_version_id}),r.push(`Instance "${f.instance_id}" references missing definition "${f.definition_version_id}"`));const _=xe(n),{digestByDefId:h,unverifiableIds:N}=await Se(d.definitions),I=Ee(d,h,_,N);r.push(...I.warnings);const S=te(),x=V();let $=0;for(const f of Y){const R=new Map;for(const E of(e==null?void 0:e[f])??[]){const M=W(f,E);M&&R.set(M,E)}for(const E of I.activeRecords[f]){const M=W(f,E);if(M)if(R.has(M)){const T=R.get(M);z(T)===z(E)?($+=1,a.push({store:f,id:M,kind:"already-present"})):(c.push({store:f,id:M}),i==="overwrite"&&(S[f].push(E),x[f]+=1))}else S[f].push(E),x[f]+=1}}const C=Be(I.archivedRecords,Date.now(),ge),B=[],F=V();for(const f of C){if(t.has(f.key)){a.push({store:"archivedLegacy",id:f.key,kind:"already-archived"});continue}B.push(f),F[f.store]+=1}return{ok:!0,format:o.format,errors:s,warnings:r,counts:x,legacyArchiveCounts:F,unchangedCount:$,duplicates:a,conflicts:c,missingReferences:p,plan:{activeUpserts:S,archiveEntries:B,quarantinedDefIds:[...I.quarantinedDefIds],quarantinedInstanceIds:[...I.quarantinedInstanceIds]}}}class ft{constructor(){this.definitions=new Map,this.instances=new Map,this.workItems=new Map,this.timers=new Map,this.receipts=new Map,this.journal=new Map,this.meta=new Map,this.archivedLegacy=new Map}async open(){return this}close(){}notify(){}onSync(){return()=>{}}async putDefinition(e){return this.definitions.set(e.definitionVersionId,structuredClone(e)),e}async getDefinition(e){const t=this.definitions.get(e);return t?structuredClone(t):null}async deleteDefinition(e){this.definitions.delete(e)}async listDefinitions(){return Array.from(this.definitions.values()).map(e=>structuredClone(e)).sort((e,t)=>(t.deployedAtMs??0)-(e.deployedAtMs??0))}async getInstance(e){const t=this.instances.get(e);return t?structuredClone(t):null}async listInstances(){return Array.from(this.instances.values()).map(e=>structuredClone(e)).sort((e,t)=>(t.updated_at_ms??0)-(e.updated_at_ms??0))}async listWorkItems({role:e=null,status:t=null}={}){return Array.from(this.workItems.values()).filter(n=>(!e||e==="admin"||n.candidate_role===e)&&(!t||n.status===t)).map(n=>structuredClone(n)).sort((n,i)=>(i.created_at_ms??0)-(n.created_at_ms??0))}async listPendingTimers(e=1/0){return Array.from(this.timers.values()).filter(t=>t.status==="pending"&&t.due_at_ms<=e).map(t=>structuredClone(t)).sort((t,n)=>t.due_at_ms-n.due_at_ms||t.timer_id.localeCompare(n.timer_id))}async getReceipt(e,t){const n=`${e}::${t}`,i=this.receipts.get(n);return i?structuredClone(i):null}async getJournal(e){return Array.from(this.journal.values()).filter(t=>t.instance_id===e).map(t=>structuredClone(t)).sort((t,n)=>t.revision-n.revision)}async getMeta(e){const t=this.meta.get(e);return t?structuredClone(t):null}async putMeta(e){return this.meta.set(e.key,structuredClone(e)),e}async _readActiveSnapshot(){return{definitions:Array.from(this.definitions.values()).map(e=>structuredClone(e)),instances:Array.from(this.instances.values()).map(e=>structuredClone(e)),workItems:Array.from(this.workItems.values()).map(e=>structuredClone(e)),timers:Array.from(this.timers.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e)),journal:Array.from(this.journal.values()).map(e=>structuredClone(e))}}async runMigration({initialDefinition:e=null,testLegacyDigests:t=void 0}={}){var y,_;const n=await this.getMeta(K);if((n==null?void 0:n.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:n.archivedCounts??V(),initialDeployAction:"already-completed"};const i=await this._readActiveSnapshot(),s=xe(t),{digestByDefId:r,unverifiableIds:a}=await Se(i.definitions),c=Ee(i,r,s,a);let p={action:"none",definition:null};if(e&&!(n!=null&&n.initialDeployDone)){const h=await ie(e.xml);p=He({initialDef:e,initialDigest:h,existingDefinitions:c.activeRecords.definitions,existingDigestByDefId:r})}const d=Date.now(),l=Be(c.archivedRecords,d,ge);for(const h of l)this.archivedLegacy.set(h.key,h);for(const h of c.archivedRecords.definitions)this.definitions.delete(h.definitionVersionId);for(const h of c.archivedRecords.instances)this.instances.delete(h.instance_id);for(const h of c.archivedRecords.workItems)this.workItems.delete(h.key);for(const h of c.archivedRecords.timers)this.timers.delete(h.key);for(const h of c.archivedRecords.receipts)this.receipts.delete(h.key??`${h.instanceId}::${h.commandId}`);for(const h of c.archivedRecords.journal)this.journal.delete(h.key??`${h.instance_id}::${String(h.revision).padStart(8,"0")}`);(p.action==="deploy"||p.action==="deploy-renamed")&&this.definitions.set(p.definition.definitionVersionId,structuredClone(p.definition));const b={key:K,status:"completed",schemaVersion:ue,initialDeployDone:!0,migratedAtMs:d,archivedCounts:c.archivedCounts,initialDefinitionVersionId:((y=p.definition)==null?void 0:y.definitionVersionId)??null};return this.meta.set(K,b),{migrated:!0,alreadyCompleted:!1,archivedCounts:c.archivedCounts,initialDeployAction:p.action,initialDefinitionVersionId:((_=p.definition)==null?void 0:_.definitionVersionId)??null}}async getArchivedSummary(){return Me(Array.from(this.archivedLegacy.values()))}async exportArchivedLegacy(){return Ke(Array.from(this.archivedLegacy.values()))}async purgeArchivedLegacy(){const e=this.archivedLegacy.size;return this.archivedLegacy.clear(),{purged:e}}async commitPlan({instanceId:e,commandId:t,payloadHash:n,expectedRevision:i,nextInstance:s,journalEntry:r,response:a}){const c=`${e}::${t}`,p=this.receipts.get(c);if(p)return p.payloadHash!==n?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${t} reused with different payload`}:{ok:!0,replayed:!0,response:structuredClone(p.response)};const d=this.instances.get(e),l=d?d.revision:0;if(l!==i)return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${i}, actual ${l}`};this.instances.set(e,structuredClone(s));for(const[b,y]of this.workItems.entries())y.instance_id===e&&this.workItems.delete(b);for(const b of s.work_items){const y=`${e}::${b.activation_id}`;this.workItems.set(y,{...structuredClone(b),key:y})}for(const[b,y]of this.timers.entries())y.instance_id===e&&this.timers.delete(b);for(const b of s.timers){const y=`${e}::${b.timer_id}`;this.timers.set(y,{...structuredClone(b),key:y})}if(r){const b=`${e}::${String(r.revision).padStart(8,"0")}`;this.journal.set(b,{...structuredClone(r),key:b})}return this.receipts.set(c,{key:c,instanceId:e,commandId:t,payloadHash:n,state:"completed",response:structuredClone(a)}),{ok:!0,replayed:!1,response:structuredClone(a)}}async exportBackup(){return{format:be,exportedAtMs:Date.now(),definitions:await this.listDefinitions(),instances:await this.listInstances(),journal:Array.from(this.journal.values()).map(e=>structuredClone(e)),receipts:Array.from(this.receipts.values()).map(e=>structuredClone(e))}}async inspectBackup(e,t={}){const n=await this._readActiveSnapshot(),i=new Set(this.archivedLegacy.keys());return ve(e,n,{currentArchivedKeys:i,testLegacyDigests:t.testLegacyDigests})}async importBackup(e,t={}){const n=await this.inspectBackup(e,t);if(!n.ok)throw O("invalid-backup",n.errors.join("; "),n);const{activeUpserts:i,archiveEntries:s}=n.plan;for(const r of i.definitions)this.definitions.set(r.definitionVersionId,structuredClone(r));for(const r of i.instances){this.instances.set(r.instance_id,structuredClone(r));for(const[a,c]of this.workItems.entries())c.instance_id===r.instance_id&&this.workItems.delete(a);for(const[a,c]of this.timers.entries())c.instance_id===r.instance_id&&this.timers.delete(a)}for(const r of i.workItems)this.workItems.set(r.key,structuredClone(r));for(const r of i.timers)this.timers.set(r.key,structuredClone(r));for(const r of i.receipts)this.receipts.set(r.key,structuredClone(r));for(const r of i.journal)this.journal.set(r.key,structuredClone(r));for(const r of s)this.archivedLegacy.set(r.key,structuredClone(r));return{definitions:n.counts.definitions,instances:n.counts.instances,journal:n.counts.journal,archivedDefinitions:n.legacyArchiveCounts.definitions,archivedInstances:n.legacyArchiveCounts.instances,unchangedCount:n.unchangedCount,conflicts:n.conflicts.length}}async clearAll(){this.definitions.clear(),this.instances.clear(),this.workItems.clear(),this.timers.clear(),this.receipts.clear(),this.journal.clear(),this.meta.clear(),this.archivedLegacy.clear()}}function H(o){return JSON.parse(it(JSON.stringify(o)))}function ce(o,e){const t=[...new Set((o.tokens??[]).map(n=>n.node_id))];return{...o,active_nodes:t,variables:structuredClone(e??{})}}function de(o){return typeof crypto<"u"&&crypto.randomUUID?`${o}-${crypto.randomUUID().slice(0,8)}`:`${o}-${Math.random().toString(36).slice(2,10)}`}const bt=new Set(["svg","g","defs","marker","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","title","desc","clipPath","linearGradient","radialGradient","stop"]);function gt(o){const e=String(o??"").replace(/[\u0000-\u0020]+/g,"").toLowerCase();return e.startsWith("javascript:")||e.startsWith("vbscript:")||e.startsWith("data:")}function Re(o){const e=String(o??"");if(typeof DOMParser<"u"&&typeof XMLSerializer<"u")try{const t=new DOMParser().parseFromString(e,"image/svg+xml"),n=t.documentElement;if(n&&n.nodeName.toLowerCase()==="svg"&&!t.querySelector("parsererror")){const i=s=>{for(const r of Array.from(s.children)){const a=r.localName||r.nodeName;if(!bt.has(a)){r.remove();continue}for(const c of Array.from(r.attributes)){const p=c.name.toLowerCase();if(p.startsWith("on")){r.removeAttribute(c.name);continue}if(p==="style"&&/(?:url\s*\(|@import|expression\s*\()/i.test(c.value)){r.removeAttribute(c.name);continue}(p==="href"||p==="xlink:href"||p==="src")&&gt(c.value)&&r.removeAttribute(c.name)}i(r)}};for(const s of Array.from(n.attributes))s.name.toLowerCase().startsWith("on")&&n.removeAttribute(s.name);return i(n),new XMLSerializer().serializeToString(n)}}catch{}return e.replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<(script|foreignObject|iframe|object|embed|style|animate|animateTransform|set|handler)\b[^>]*\/?>/gi,"").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*'|[^\s>]*(?:javascript|vbscript|data):[^\s>]*)/gi,"")}class Ue{constructor({store:e=new ft,clock:t=()=>Date.now(),forms:n=ke}={}){this.store=e,this.clock=t,this.forms=n}validateDefinition(e){const t=rt(e),n=H({op:"validate_definition",ir:t.ir}),i=[...t.bpmnDiagnostics,...n.diagnostics??[]];for(const s of t.ir.nodes)s.kind==="UserTask"&&s.form_ref&&!this.forms[s.form_ref]&&i.push({element_id:s.id,code:"unknown-form-ref",reason:`Form reference '${s.form_ref}' is not registered`,fix:`Use a registered formRef (${Object.keys(this.forms).join(", ")})`});return{ok:i.length===0,ir:t.ir,diagnostics:i,warnings:t.warnings??[]}}async prepareDefinitionRecord({xml:e,label:t="",versionNumber:n=1}){const i=this.validateDefinition(e);if(!i.ok)return{ok:!1,diagnostics:i.diagnostics,warnings:i.warnings};const s=await ie(e);return{ok:!0,definition:{definitionVersionId:`${i.ir.process_id}@v${n}-${s.slice(0,8)}`,processId:i.ir.process_id,name:t||i.ir.name||i.ir.process_id,version:n,digest:s,xml:e,ir:i.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()},warnings:i.warnings}}async deployDefinition({xml:e,label:t=""}){const n=this.validateDefinition(e);if(!n.ok)return{ok:!1,diagnostics:n.diagnostics,warnings:n.warnings};const i=await ie(e),s=await this.store.listDefinitions();let a=s.filter(l=>l.processId===n.ir.process_id).length+1,c=`${n.ir.process_id}@v${a}-${i.slice(0,8)}`;const p=new Set(s.map(l=>l.definitionVersionId));for(;p.has(c);)a+=1,c=`${n.ir.process_id}@v${a}-${i.slice(0,8)}`;const d={definitionVersionId:c,processId:n.ir.process_id,name:t||n.ir.name||n.ir.process_id,version:a,digest:i,xml:e,ir:n.ir,runtimeVersion:"bpms.mbt@0.1.0",deployedAtMs:this.clock()};return await this.store.putDefinition(d),{ok:!0,definition:d,warnings:n.warnings}}inspectInstanceCompatibility(e,t){const n=[];if(!t)return{compatible:!1,missingDefinition:!0,missingForms:n};for(const i of e.work_items??[])i.status==="open"&&i.form_ref&&!this.forms[i.form_ref]&&n.push(i.form_ref);return{compatible:n.length===0,missingDefinition:!1,missingForms:[...new Set(n)]}}async startInstance({definitionVersionId:e,instanceId:t=de("case"),commandId:n=de("cmd"),actor:i="local-user",variables:s={}}){var h;const r=await this.store.getDefinition(e);if(!r)return{ok:!1,error_code:"definition-not-found",error_message:`Definition not found: ${e}`};const a=this.clock(),c=J({op:"start",definitionVersionId:e,instanceId:t,actor:i,variables:s}),p=await this.store.getReceipt(t,n);if(p)return H({op:"check_receipt",existing_state:p.state,existing_hash:p.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...p.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${n} reused with different payload`};const d=_e(r.xml,s),l=H({op:"start_instance",ir:r.ir,instance_id:t,definition_version_id:e,command_id:n,actor:i,conditions:d,observed_time_ms:a});if(!l.ok)return{ok:!1,error_code:l.error_code,error_message:l.error_message,diagnostics:((h=l.snapshot)==null?void 0:h.diagnostics)??[]};const b=ce(l.snapshot,s),y={instance:b,transitions:l.transitions},_=await this.store.commitPlan({instanceId:t,commandId:n,payloadHash:c,expectedRevision:0,nextInstance:b,journalEntry:l.journal_entry,response:y});return _.ok?{ok:!0,replayed:_.replayed,..._.response}:_}async claimWorkItem({instanceId:e,activationId:t,actor:n,actorRole:i,commandId:s=de("cmd")}){const r=J({op:"claim",instanceId:e,activationId:t,actor:n,actorRole:i}),a=await this.store.getReceipt(e,s);if(a)return H({op:"check_receipt",existing_state:a.state,existing_hash:a.payloadHash,incoming_hash:r}).status==="replay"?{ok:!0,replayed:!0,...a.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${s} reused with different payload`};const c=await this.store.getInstance(e);if(!c)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const p=this.clock(),d=H({op:"claim_work_item",snapshot:c,expected_revision:c.revision,activation_id:t,command_id:s,actor:n,actor_role:i,observed_time_ms:p});if(!d.ok)return d;const l=ce(d.snapshot,c.variables??{}),b={instance:l},y=await this.store.commitPlan({instanceId:e,commandId:s,payloadHash:r,expectedRevision:c.revision,nextInstance:l,journalEntry:d.journal_entry,response:b});return y.ok?{ok:!0,replayed:y.replayed,...y.response}:y}async completeWorkItem({instanceId:e,activationId:t,actor:n,actorRole:i,input:s={},commandId:r=de("cmd"),expectedRevision:a=null}){var d;const c=J({op:"complete",instanceId:e,activationId:t,actor:n,actorRole:i,input:s}),p=await this.store.getReceipt(e,r);if(p)return H({op:"check_receipt",existing_state:p.state,existing_hash:p.payloadHash,incoming_hash:c}).status==="replay"?{ok:!0,replayed:!0,...p.response}:{ok:!1,error_code:"command-id-conflict",error_message:`Command ${r} reused with different payload`};for(let l=0;l<3;l++){const b=await this.store.getInstance(e);if(!b)return{ok:!1,error_code:"instance-not-found",error_message:`Instance not found: ${e}`};const y=await this.store.getDefinition(b.definition_version_id);if(!y)return{ok:!1,error_code:"definition-missing",error_message:`Pinned definition missing: ${b.definition_version_id}`};const _=a??b.revision,h=this.clock(),N=b.work_items.find(F=>F.activation_id===t),I={...b.variables??{},...s,...N?{[`branch_${N.node_id}`]:structuredClone(s)}:{}},S=_e(y.xml,I),x=H({op:"complete_work_item",ir:y.ir,snapshot:b,expected_revision:_,activation_id:t,command_id:r,actor:n,actor_role:i,conditions:S,observed_time_ms:h});if(!x.ok){if(x.error_code==="deadline-preempted"&&(await this.tickDueTimers(),a===null))continue;return{ok:!1,error_code:x.error_code,error_message:x.error_message,diagnostics:((d=x.snapshot)==null?void 0:d.diagnostics)??[]}}const $=ce(x.snapshot,I),C={instance:$,transitions:x.transitions},B=await this.store.commitPlan({instanceId:e,commandId:r,payloadHash:c,expectedRevision:_,nextInstance:$,journalEntry:x.journal_entry,response:C});if(B.ok)return{ok:!0,replayed:B.replayed,...B.response};if(!(B.error_code==="revision-conflict"&&a===null))return B}return{ok:!1,error_code:"revision-conflict",error_message:"Concurrent update conflict after retries"}}async tickDueTimers(){const e=this.clock(),t=await this.store.listPendingTimers(e),n=[];for(const i of t){const s=await this.store.getInstance(i.instance_id);if(!s)continue;const r=await this.store.getDefinition(s.definition_version_id);if(!r)continue;const a=`timer:${i.step_key}`,c=J({op:"fire_timer",timerId:i.timer_id,stepKey:i.step_key}),p=_e(r.xml,s.variables??{}),d=H({op:"fire_timer",ir:r.ir,snapshot:s,expected_revision:s.revision,timer_id:i.timer_id,command_id:a,conditions:p,observed_time_ms:e});if(!d.ok)continue;const l=ce(d.snapshot,s.variables??{}),b={instance:l,transitions:d.transitions},y=await this.store.commitPlan({instanceId:i.instance_id,commandId:a,payloadHash:c,expectedRevision:s.revision,nextInstance:l,journalEntry:d.journal_entry,response:b});y.ok&&!y.replayed&&n.push({instanceId:i.instance_id,timerId:i.timer_id,stepKey:i.step_key})}return{observedTimeMs:e,fired:n}}renderDiagramSvg(e){const t=Z(e);return Re(et(t))}renderBusinessFlowView(e){const t=Z(e);return Re(tt(t))}diffDefinitions(e,t){const n=Z(e),i=Z(t);return nt(n,i)}}function w(o){return new Promise((e,t)=>{o.onsuccess=()=>e(o.result),o.onerror=()=>t(o.error??new Error("IndexedDB request failed"))})}function j(o){return new Promise((e,t)=>{o.oncomplete=()=>e(),o.onabort=()=>t(o.error??O("tx-aborted","IndexedDB transaction aborted")),o.onerror=()=>t(o.error??new Error("IndexedDB transaction error"))})}class We{constructor({dbName:e=qe,channelName:t=Oe,onBlocked:n=null,onVersionChange:i=null}={}){var s,r;this.dbName=e,this.channelName=t,this.onBlocked=n,this.onVersionChange=i,this.dbPromise=null,this.channel=typeof BroadcastChannel<"u"?new BroadcastChannel(t):null,(r=(s=this.channel)==null?void 0:s.unref)==null||r.call(s)}open(){return this.dbPromise?this.dbPromise:(this.dbPromise=new Promise((e,t)=>{let n=!1;const i=indexedDB.open(this.dbName,ue);i.onblocked=()=>{var r;const s=O("db-blocked","他のタブで旧バージョンの接続が開いているためデータベースを更新できません。他のタブを閉じて再試行してください。");try{(r=this.onBlocked)==null||r.call(this,s)}catch{}n||(n=!0,this.dbPromise=null,t(s))},i.onupgradeneeded=s=>{const r=i.result;if(r.objectStoreNames.contains("definitions")||r.createObjectStore("definitions",{keyPath:"definitionVersionId"}),r.objectStoreNames.contains("instances")||r.createObjectStore("instances",{keyPath:"instance_id"}),!r.objectStoreNames.contains("workItems")){const c=r.createObjectStore("workItems",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_role_status",["candidate_role","status"],{unique:!1})}if(!r.objectStoreNames.contains("timers")){const c=r.createObjectStore("timers",{keyPath:"key"});c.createIndex("by_instance","instance_id",{unique:!1}),c.createIndex("by_status_due",["status","due_at_ms"],{unique:!1})}r.objectStoreNames.contains("receipts")||r.createObjectStore("receipts",{keyPath:"key"}),r.objectStoreNames.contains("journal")||r.createObjectStore("journal",{keyPath:"key"}).createIndex("by_instance","instance_id",{unique:!1}),r.objectStoreNames.contains("meta")||r.createObjectStore("meta",{keyPath:"key"}),r.objectStoreNames.contains("archivedLegacy")||r.createObjectStore("archivedLegacy",{keyPath:"key"}).createIndex("by_store","store",{unique:!1});const a=i.transaction;if(a){const c=a.objectStore("meta"),p=c.get(K);p.onsuccess=()=>{p.result||c.put({key:K,status:"pending",schemaVersion:ue,fromVersion:s.oldVersion??0,initialDeployDone:!1,updatedAtMs:Date.now()})}}},i.onsuccess=()=>{const s=i.result;s.onversionchange=()=>{var r;s.close(),this.dbPromise=null;try{(r=this.onVersionChange)==null||r.call(this)}catch{}},n?s.close():(n=!0,e(s))},i.onerror=()=>{const s=i.error??new Error("Failed to open IndexedDB");let r=s;(s==null?void 0:s.name)==="VersionError"&&(r=O("db-version-too-new","このブラウザにはより新しいスキーマ版のデータベースが存在するため、保護のため初期化せずに停止しました。")),n||(n=!0,this.dbPromise=null,t(r))}}),this.dbPromise)}async close(){var e;if(this.dbPromise){try{(await this.dbPromise).close()}catch{}this.dbPromise=null}try{(e=this.channel)==null||e.close()}catch{}}notify(e,t={}){var n;try{(n=this.channel)==null||n.postMessage({kind:e,detail:t,ts:Date.now()})}catch{}}onSync(e){if(!this.channel)return()=>{};const t=n=>e(n.data);return this.channel.addEventListener("message",t),()=>this.channel.removeEventListener("message",t)}async _readActiveSnapshot(e){const t=e.transaction(Y,"readonly"),n=j(t),[i,s,r,a,c,p]=await Promise.all([w(t.objectStore("definitions").getAll()),w(t.objectStore("instances").getAll()),w(t.objectStore("workItems").getAll()),w(t.objectStore("timers").getAll()),w(t.objectStore("receipts").getAll()),w(t.objectStore("journal").getAll())]);return await n,{definitions:i,instances:s,workItems:r,timers:a,receipts:c,journal:p}}async getMeta(e){const n=(await this.open()).transaction(["meta"],"readonly"),i=j(n),s=await w(n.objectStore("meta").get(e));return await i,s??null}async runMigration({initialDefinition:e=null,testLegacyDigests:t=void 0,beforeCommitHook:n=null}={}){var r,a;const i=await this.open(),s=xe(t);for(let c=0;c<3;c+=1){const p=await this.getMeta(K);if((p==null?void 0:p.status)==="completed")return{migrated:!1,alreadyCompleted:!0,archivedCounts:p.archivedCounts??V(),initialDeployAction:"already-completed",initialDefinitionVersionId:p.initialDefinitionVersionId??null};const d=await this._readActiveSnapshot(i),l=ae(d),{digestByDefId:b,unverifiableIds:y}=await Se(d.definitions),_=Ee(d,b,s,y);let h={action:"none",definition:null};if(e&&!(p!=null&&p.initialDeployDone)){const k=await ie(e.xml);h=He({initialDef:e,initialDigest:k,existingDefinitions:_.activeRecords.definitions,existingDigestByDefId:b})}const N=Date.now(),I=Be(_.archivedRecords,N,ge),S=i.transaction(re,"readwrite"),x=j(S),$=S.objectStore("meta"),C=S.objectStore("definitions"),B=S.objectStore("instances"),F=S.objectStore("workItems"),f=S.objectStore("timers"),R=S.objectStore("receipts"),E=S.objectStore("journal"),M=S.objectStore("archivedLegacy"),T=await w($.get(K));if((T==null?void 0:T.status)==="completed")return await x,{migrated:!1,alreadyCompleted:!0,archivedCounts:T.archivedCounts??V(),initialDeployAction:"already-completed",initialDefinitionVersionId:T.initialDefinitionVersionId??null};const[v,D,G,X,ye,se]=await Promise.all([w(C.getAll()),w(B.getAll()),w(F.getAll()),w(f.getAll()),w(R.getAll()),w(E.getAll())]);if(ae({definitions:v,instances:D,workItems:G,timers:X,receipts:ye,journal:se})!==l){S.abort();try{await x}catch{}continue}for(const k of I)M.put(k);for(const k of _.archivedRecords.definitions)C.delete(k.definitionVersionId);for(const k of _.archivedRecords.instances)B.delete(k.instance_id);for(const k of _.archivedRecords.workItems)F.delete(k.key);for(const k of _.archivedRecords.timers)f.delete(k.key);for(const k of _.archivedRecords.receipts)R.delete(k.key??`${k.instanceId}::${k.commandId}`);for(const k of _.archivedRecords.journal)E.delete(k.key??`${k.instance_id}::${String(k.revision).padStart(8,"0")}`);return(h.action==="deploy"||h.action==="deploy-renamed")&&C.put(h.definition),$.put({key:K,status:"completed",schemaVersion:ue,initialDeployDone:!0,migratedAtMs:N,archivedCounts:_.archivedCounts,initialDefinitionVersionId:((r=h.definition)==null?void 0:r.definitionVersionId)??null}),typeof n=="function"&&n(S),await x,this.notify("migration-completed",{archivedDefinitions:_.archivedCounts.definitions,archivedInstances:_.archivedCounts.instances}),{migrated:!0,alreadyCompleted:!1,archivedCounts:_.archivedCounts,initialDeployAction:h.action,initialDefinitionVersionId:((a=h.definition)==null?void 0:a.definitionVersionId)??null}}throw O("migration-conflict","Concurrent storage updates prevented migration from completing after retries")}async getArchivedSummary(){const t=(await this.open()).transaction(["archivedLegacy"],"readonly"),n=j(t),i=await w(t.objectStore("archivedLegacy").getAll());return await n,Me(i)}async exportArchivedLegacy(){const t=(await this.open()).transaction(["archivedLegacy"],"readonly"),n=j(t),i=await w(t.objectStore("archivedLegacy").getAll());return await n,Ke(i)}async purgeArchivedLegacy(){const t=(await this.open()).transaction(["archivedLegacy"],"readwrite"),n=j(t),i=t.objectStore("archivedLegacy"),s=await w(i.getAllKeys());return i.clear(),await n,this.notify("archive-purged",{count:s.length}),{purged:s.length}}async putDefinition(e){const n=(await this.open()).transaction(["definitions"],"readwrite"),i=j(n);return n.objectStore("definitions").put(e),await i,this.notify("definition-deployed",{definitionVersionId:e.definitionVersionId}),e}async getDefinition(e){const n=(await this.open()).transaction(["definitions"],"readonly");return await w(n.objectStore("definitions").get(e))??null}async deleteDefinition(e){const n=(await this.open()).transaction(["definitions"],"readwrite"),i=j(n);n.objectStore("definitions").delete(e),await i,this.notify("definition-deleted",{definitionVersionId:e})}async listDefinitions(){const t=(await this.open()).transaction(["definitions"],"readonly");return(await w(t.objectStore("definitions").getAll())).sort((i,s)=>(s.deployedAtMs??0)-(i.deployedAtMs??0))}async getInstance(e){const n=(await this.open()).transaction(["instances"],"readonly");return await w(n.objectStore("instances").get(e))??null}async listInstances(){const t=(await this.open()).transaction(["instances"],"readonly");return(await w(t.objectStore("instances").getAll())).sort((i,s)=>(s.updated_at_ms??0)-(i.updated_at_ms??0))}async listWorkItems({role:e=null,status:t=null}={}){const i=(await this.open()).transaction(["workItems"],"readonly");return(await w(i.objectStore("workItems").getAll())).filter(r=>(!e||e==="admin"||r.candidate_role===e)&&(!t||r.status===t)).sort((r,a)=>(a.created_at_ms??0)-(r.created_at_ms??0))}async listPendingTimers(e=1/0){const n=(await this.open()).transaction(["timers"],"readonly");return(await w(n.objectStore("timers").getAll())).filter(s=>s.status==="pending"&&s.due_at_ms<=e).sort((s,r)=>s.due_at_ms-r.due_at_ms||s.timer_id.localeCompare(r.timer_id))}async getReceipt(e,t){const i=(await this.open()).transaction(["receipts"],"readonly");return await w(i.objectStore("receipts").get(`${e}::${t}`))??null}async getJournal(e){const i=(await this.open()).transaction(["journal"],"readonly").objectStore("journal").index("by_instance");return(await w(i.getAll(e))).sort((r,a)=>r.revision-a.revision)}async commitPlan({instanceId:e,commandId:t,payloadHash:n,expectedRevision:i,nextInstance:s,journalEntry:r,response:a}){const c=await this.open(),p=`${e}::${t}`,d=c.transaction(["instances","workItems","timers","receipts","journal"],"readwrite"),l=j(d),b=d.objectStore("instances"),y=d.objectStore("workItems"),_=d.objectStore("timers"),h=d.objectStore("receipts"),N=d.objectStore("journal"),I=await w(h.get(p));if(I)return await l,I.payloadHash!==n?{ok:!1,error_code:"command-id-conflict",error_message:`Command ID ${t} reused with different payload`}:{ok:!0,replayed:!0,response:I.response};const S=await w(b.get(e)),x=S?S.revision:0;if(x!==i){d.abort();try{await l}catch{}return{ok:!1,error_code:"revision-conflict",error_message:`Revision mismatch: expected ${i}, actual ${x}`}}b.put(s);const $=await w(y.index("by_instance").getAllKeys(e));for(const B of $)y.delete(B);for(const B of s.work_items)y.put({...B,key:`${e}::${B.activation_id}`});const C=await w(_.index("by_instance").getAllKeys(e));for(const B of C)_.delete(B);for(const B of s.timers)_.put({...B,key:`${e}::${B.timer_id}`});return r&&N.put({...r,key:`${e}::${String(r.revision).padStart(8,"0")}`}),h.put({key:p,instanceId:e,commandId:t,payloadHash:n,state:"completed",response:a}),await l,this.notify("instance-updated",{instanceId:e,revision:s.revision}),{ok:!0,replayed:!1,response:a}}async exportBackup(){const t=(await this.open()).transaction(Y,"readonly"),n=j(t),[i,s,r,a]=await Promise.all([w(t.objectStore("definitions").getAll()),w(t.objectStore("instances").getAll()),w(t.objectStore("receipts").getAll()),w(t.objectStore("journal").getAll())]);return await n,{format:be,exportedAtMs:Date.now(),definitions:i,instances:s,receipts:r,journal:a}}async inspectBackup(e,t={}){const n=await this.open(),i=await this._readActiveSnapshot(n),s=n.transaction(["archivedLegacy"],"readonly"),r=j(s),a=await w(s.objectStore("archivedLegacy").getAllKeys());return await r,ve(e,i,{currentArchivedKeys:new Set(a),testLegacyDigests:t.testLegacyDigests,conflictPolicy:t.conflictPolicy})}async importBackup(e,t={}){const n=await this.open();for(let i=0;i<3;i+=1){const s=await this._readActiveSnapshot(n),r=ae(s),a=n.transaction(["archivedLegacy"],"readonly"),c=j(a),p=await w(a.objectStore("archivedLegacy").getAllKeys());await c;const d=await ve(e,s,{currentArchivedKeys:new Set(p),testLegacyDigests:t.testLegacyDigests,conflictPolicy:t.conflictPolicy});if(!d.ok)throw O("invalid-backup",d.errors.join("; "),d);const{activeUpserts:l,archiveEntries:b}=d.plan,y=n.transaction(re,"readwrite"),_=j(y),h=y.objectStore("definitions"),N=y.objectStore("instances"),I=y.objectStore("workItems"),S=y.objectStore("timers"),x=y.objectStore("receipts"),$=y.objectStore("journal"),C=y.objectStore("archivedLegacy"),[B,F,f,R,E,M]=await Promise.all([w(h.getAll()),w(N.getAll()),w(I.getAll()),w(S.getAll()),w(x.getAll()),w($.getAll())]);if(ae({definitions:B,instances:F,workItems:f,timers:R,receipts:E,journal:M})!==r){y.abort();try{await _}catch{}continue}for(const v of l.definitions)h.put(v);for(const v of l.instances){N.put(v);const D=await w(I.index("by_instance").getAllKeys(v.instance_id));for(const X of D)I.delete(X);const G=await w(S.index("by_instance").getAllKeys(v.instance_id));for(const X of G)S.delete(X)}for(const v of l.workItems)I.put(v);for(const v of l.timers)S.put(v);for(const v of l.receipts)x.put(v);for(const v of l.journal)$.put(v);for(const v of b)C.put(v);return await _,this.notify("backup-imported",{definitions:d.counts.definitions,instances:d.counts.instances,archivedDefinitions:d.legacyArchiveCounts.definitions}),{definitions:d.counts.definitions,instances:d.counts.instances,journal:d.counts.journal,archivedDefinitions:d.legacyArchiveCounts.definitions,archivedInstances:d.legacyArchiveCounts.instances,unchangedCount:d.unchangedCount,conflicts:d.conflicts.length}}throw O("backup-conflict","Concurrent storage updates prevented backup restore from completing after retries")}async clearAll(){const t=(await this.open()).transaction(re,"readwrite"),n=j(t);for(const i of re)t.objectStore(i).clear();await n,this.notify("cleared",{})}}const g={activeTab:"definitions",currentRole:"patron",previewMode:"bpmn",instanceViewMode:"bpmn",selectedInstanceId:null,definitions:[],instances:[],workItems:[],archivedSummary:null,pendingRestoreBundle:null,initialized:!1};let P=null,A=null,le=null,pe=null,De=0;const u=o=>document.getElementById(o);function m(o){return String(o??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function fe(o){return o?new Date(o).toLocaleString("ja-JP",{hour12:!1,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"-"}function Le(o,e){const t=new Blob([JSON.stringify(e,null,2)],{type:"application/json"}),n=URL.createObjectURL(t),i=document.createElement("a");i.href=n,i.download=o,document.body.appendChild(i),i.click(),i.remove(),setTimeout(()=>URL.revokeObjectURL(n),1e3)}function L(o,{isError:e=!1}={}){const t=u("statusBanner");t.textContent=o,t.classList.toggle("is-error",e),t.hidden=!1}function Q(o,e,{allowRetry:t=!0}={}){u("dbErrorTitle").textContent=o,u("dbErrorMessage").textContent=e,u("btnRetryDb").hidden=!t,u("dbErrorBanner").hidden=!1}function Xe(){u("dbErrorBanner").hidden=!0}function yt(){const o=u("roleSelect");o.innerHTML=Te.map(e=>`<option value="${m(e.id)}">${m(e.label)}</option>`).join(""),o.value=g.currentRole}function ht(){const o=u("templateList");o.innerHTML=Fe.map(e=>{const t=e.deployable?e.defaultAutoDeploy?'<span class="badge badge-running">初期配備</span>':'<span class="badge badge-completed">配備可</span>':'<span class="badge badge-reject">配備拒否例</span>';return`
      <button type="button" class="template-card ${e.deployable?"":"is-reject"}" data-template-key="${m(e.key)}">
        <div class="template-title">
          <span>${m(e.title)}</span>
          ${t}
        </div>
        <p class="template-desc">${m(e.description)}</p>
      </button>
    `}).join("")}function U(){const o=u("xmlPreviewViewport"),e=u("xmlInput").value.trim();if(!e){o.innerHTML='<p class="empty-state">BPMN XML を入力すると図面をプレビュー表示します。</p>';return}try{const t=g.previewMode==="flow"?A.renderBusinessFlowView(e):A.renderDiagramSvg(e);o.innerHTML=t}catch(t){o.innerHTML=`<p class="empty-state">プレビューを描画できません: ${m(t.message)}</p>`}}function Ae(o){const e=u("validationOutput");if(e.hidden=!1,o.ok){e.className="validation-box ok",e.innerHTML=`<strong>検証OK:</strong> プロセス <code>${m(o.ir.process_id)}</code>（ノード ${o.ir.nodes.length}件）は配備可能です。`;return}e.className="validation-box err";const t=(o.diagnostics??[]).map(n=>`<li><code>${m(n.element_id||"-")}</code> [${m(n.code)}]: ${m(n.reason)}<br /><span class="muted">修正案: ${m(n.fix||"-")}</span></li>`).join("");e.innerHTML=`<strong>検証エラー（配備不可）:</strong><ul class="diag-list">${t}</ul>`}function _t(){const o=u("archiveBanner"),e=g.archivedSummary;if(!e||e.total===0){o.hidden=!0;return}const t=e.counts.definitions??0,n=e.counts.instances??0;u("archiveSummaryText").textContent=` — 定義 ${t}件 / 案件 ${n}件（計 ${e.total}レコード）が通常一覧から分離して退避されています。`,o.hidden=!1}function wt(){u("defCount").textContent=String(g.definitions.length);const o=u("deployedList");if(g.definitions.length===0){o.innerHTML='<p class="empty-state">配備済みの定義はまだありません。上のテンプレートまたは XML から配備してください。</p>';return}o.innerHTML=g.definitions.map(e=>`
      <div class="item-card" data-def-id="${m(e.definitionVersionId)}">
        <div class="item-top">
          <strong>${m(e.name)}</strong>
          <span class="badge badge-running">v${m(e.version)}</span>
        </div>
        <div class="item-meta">
          ID: <code>${m(e.definitionVersionId)}</code> / 配備: ${m(fe(e.deployedAtMs))}
        </div>
        <div class="button-row">
          <button type="button" class="btn btn-primary" data-action="start-instance" data-def-id="${m(e.definitionVersionId)}">案件を開始</button>
          <button type="button" class="btn btn-secondary" data-action="load-def-xml" data-def-id="${m(e.definitionVersionId)}">XML読込</button>
          <button type="button" class="btn btn-secondary" data-action="delete-def" data-def-id="${m(e.definitionVersionId)}">削除</button>
        </div>
      </div>
    `).join("")}function vt(o,e,t){return o.fields.map(n=>{const i=`fld-${e.instance_id}-${e.activation_id}-${n.name}`,s=t==null?void 0:t[n.name],r=s!==void 0?s:n.defaultValue,a=n.required?"required":"";if(n.type==="boolean"){const c=r?"checked":"";return`
          <label class="checkbox-row" for="${m(i)}">
            <input id="${m(i)}" name="${m(n.name)}" type="checkbox" ${c} />
            <span>${m(n.label)}</span>
          </label>
        `}if(n.type==="select"){const c=(n.options??[]).map(p=>`<option value="${m(p)}" ${String(r)===String(p)?"selected":""}>${m(p)}</option>`).join("");return`
          <div class="field-row">
            <label for="${m(i)}">${m(n.label)}</label>
            <select id="${m(i)}" name="${m(n.name)}" ${a}>${c}</select>
          </div>
        `}return n.type==="integer"?`
          <div class="field-row">
            <label for="${m(i)}">${m(n.label)}</label>
            <input id="${m(i)}" name="${m(n.name)}" type="number" step="1" value="${m(r??"")}" ${a} />
          </div>
        `:`
        <div class="field-row">
          <label for="${m(i)}">${m(n.label)}</label>
          <input id="${m(i)}" name="${m(n.name)}" type="text" value="${m(r??"")}" ${a} />
        </div>
      `}).join("")}function kt(){const o=g.workItems.filter(s=>s.status==="open");u("inboxCount").textContent=String(o.length);const e=Te.find(s=>s.id===g.currentRole);u("inboxRoleHint").textContent=`表示中ロール: ${e?e.label:g.currentRole}`;const t=u("workItemList");if(o.length===0){t.innerHTML=`<p class="empty-state">現在のロール（<code>${m(g.currentRole)}</code>）で対応可能な未完了作業はありません。ロールを切り替えるか、新しい案件を開始してください。</p>`;return}const n=new Map(g.instances.map(s=>[s.instance_id,s])),i=new Map(g.definitions.map(s=>[s.definitionVersionId,s]));t.innerHTML=o.map(s=>{const r=n.get(s.instance_id),a=r?i.get(r.definition_version_id):null,c=s.form_ref?ke[s.form_ref]:null,p=s.assignee?`担当: ${m(s.assignee)}`:"未引受",d=c?`
          <form class="work-form" data-instance-id="${m(s.instance_id)}" data-activation-id="${m(s.activation_id)}" data-form-ref="${m(s.form_ref)}">
            ${vt(c,s,(r==null?void 0:r.variables)??{})}
            <div class="button-row">
              ${s.assignee?"":`<button type="button" class="btn btn-secondary" data-action="claim-work" data-instance-id="${m(s.instance_id)}" data-activation-id="${m(s.activation_id)}">担当を引き受ける</button>`}
              <button type="submit" class="btn btn-primary">作業を完了する</button>
            </div>
          </form>
        `:`
          <div class="validation-box err">
            <strong>要確認:</strong> フォーム定義 <code>${m(s.form_ref||"(未指定)")}</code> が見つかりません。案件詳細から内容を確認・バックアップできます。
          </div>
        `;return`
        <div class="item-card" data-work-activation="${m(s.activation_id)}">
          <div class="item-top">
            <div>
              <strong>${m(s.node_name||s.node_id)}</strong>
              <span class="badge badge-running">${m(s.candidate_role)}</span>
            </div>
            ${c?`<span class="muted">${p}</span>`:'<span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">
            案件: <code>${m(s.instance_id)}</code> / 定義: ${m((a==null?void 0:a.name)??(r==null?void 0:r.definition_version_id)??"-")} / activation: <code>${m(s.activation_id)}</code>
          </div>
          ${d}
        </div>
      `}).join("")}function xt(o,e){if(!(!o||!Array.isArray(e)))for(const t of e){const n=typeof CSS<"u"&&CSS.escape?CSS.escape(t):t,i=o.querySelectorAll(`[data-element-id="${n}"], [data-node-id="${n}"], #${n}`);for(const s of i)s.classList.add("bpms-active-node")}}async function oe(){const o=++De,e=u("instanceDetail"),t=g.instances.find(l=>l.instance_id===g.selectedInstanceId);if(!t){e.innerHTML='<p class="empty-state">左の一覧から案件を選択してください。</p>';return}const n=g.definitions.find(l=>l.definitionVersionId===t.definition_version_id),i=A.inspectInstanceCompatibility(t,n),s=await P.getJournal(t.instance_id);if(o!==De)return;const r=Date.now();let a=`<p class="empty-state">固定された定義（<code>${m(t.definition_version_id)}</code>）が見つかりません。</p>`;if(n!=null&&n.xml)try{a=g.instanceViewMode==="flow"?A.renderBusinessFlowView(n.xml):A.renderDiagramSvg(n.xml)}catch(l){a=`<p class="empty-state">図面の描画に失敗しました: ${m(l.message)}</p>`}const c=(t.timers??[]).length?`
      <table class="data-table">
        <thead>
          <tr><th>Timer ID</th><th>Node</th><th>状態</th><th>予定時刻 / 残り</th></tr>
        </thead>
        <tbody>
          ${t.timers.map(l=>{const b=Math.max(0,Math.ceil((l.due_at_ms-r)/1e3)),y=l.status==="pending"?`${fe(l.due_at_ms)}（残り約 ${b}秒）`:fe(l.due_at_ms);return`
                <tr>
                  <td><code>${m(l.timer_id)}</code></td>
                  <td><code>${m(l.node_id)}</code></td>
                  <td><span class="badge ${l.status==="fired"?"badge-completed":"badge-warn"}">${m(l.status)}</span></td>
                  <td>${m(y)}</td>
                </tr>
              `}).join("")}
        </tbody>
      </table>
    `:'<p class="empty-state">タイマーはありません。</p>',p=s.length?`
      <table class="data-table">
        <thead>
          <tr><th>Rev</th><th>操作</th><th>実行者</th><th>コマンドID</th><th>記録時刻</th></tr>
        </thead>
        <tbody>
          ${s.map(l=>`
              <tr>
                <td>${m(l.revision)}</td>
                <td><code>${m(l.command_kind||l.action||"-")}</code></td>
                <td>${m(l.actor)}</td>
                <td><code>${m(l.command_id)}</code></td>
                <td>${m(fe(l.observed_time_ms))}</td>
              </tr>
            `).join("")}
        </tbody>
      </table>
    `:'<p class="empty-state">監査ログはまだありません。</p>';e.innerHTML=`
    <div class="item-top">
      <div>
        <strong>案件 <code>${m(t.instance_id)}</code></strong>
        <span class="badge ${t.status==="completed"?"badge-completed":"badge-running"}">${m(t.status)}</span>
        ${i.compatible?"":'<span class="badge badge-warn">要確認</span>'}
      </div>
      <span class="muted">Revision: ${m(t.revision)} / 固定定義: <code>${m(t.definition_version_id)}</code></span>
    </div>
    ${i.compatible?"":`<div class="validation-box err" style="margin-top:0.6rem;"><strong>互換性注意:</strong> 未登録フォーム（${m(i.missingForms.join(", ")||"定義欠損")}）を参照しているため、閲覧とバックアップ出力のみ可能です。</div>`}

    <div class="detail-section">
      <h3>プロセス図面（現在トークン: ${m((t.active_nodes??[]).join(", ")||"なし")}）</h3>
      <div id="instanceSvgViewport" class="svg-viewport">${a}</div>
    </div>

    <div class="detail-section">
      <h3>タイマー（模擬待機・ブラウザ稼働中に自動評価）</h3>
      ${c}
    </div>

    <div class="detail-section">
      <h3>案件変数</h3>
      <pre class="json-pre">${m(JSON.stringify(t.variables??{},null,2))}</pre>
    </div>

    <div class="detail-section">
      <h3>ローカル監査ログ（ブラウザ内 IndexedDB 記録）</h3>
      ${p}
    </div>
  `;const d=e.querySelector("#instanceSvgViewport svg");xt(d,t.active_nodes)}function Je(){u("instanceCount").textContent=String(g.instances.length);const o=u("instanceList");if(g.instances.length===0){o.innerHTML='<p class="empty-state">実行中または完了済みの案件はまだありません。</p>',oe();return}(!g.selectedInstanceId||!g.instances.some(t=>t.instance_id===g.selectedInstanceId))&&(g.selectedInstanceId=g.instances[0].instance_id);const e=new Map(g.definitions.map(t=>[t.definitionVersionId,t]));o.innerHTML=g.instances.map(t=>{const n=e.get(t.definition_version_id),i=A.inspectInstanceCompatibility(t,n);return`
        <button type="button" class="item-card ${t.instance_id===g.selectedInstanceId?"selected":""}" style="text-align:left;cursor:pointer;" data-select-instance="${m(t.instance_id)}">
          <div class="item-top">
            <strong>${m((n==null?void 0:n.name)??t.definition_version_id)}</strong>
            <span class="badge ${t.status==="completed"?"badge-completed":"badge-running"}">${m(t.status)}</span>
          </div>
          <div class="item-meta">
            <code>${m(t.instance_id)}</code> / Rev ${m(t.revision)}
            ${i.compatible?"":' / <span class="badge badge-warn">要確認</span>'}
          </div>
          <div class="item-meta">現在: ${m((t.active_nodes??[]).join(", ")||"完了")}</div>
        </button>
      `}).join(""),oe()}async function q(){if(!P)return;const[o,e,t,n]=await Promise.all([P.listDefinitions(),P.listInstances(),P.listWorkItems({role:g.currentRole}),P.getArchivedSummary()]);g.definitions=o,g.instances=e,g.workItems=t,g.archivedSummary=n,_t(),wt(),kt(),Je()}function je(o){g.activeTab=o;for(const e of document.querySelectorAll(".tab-btn")){const t=e.dataset.tab===o;e.classList.toggle("active",t),e.setAttribute("aria-selected",t?"true":"false")}for(const e of document.querySelectorAll(".tab-panel")){const t=e.id===`tab-${o}`;e.hidden=!t,e.classList.toggle("active",t)}}function St(o,e){const t={};for(const n of e.fields){const i=o.elements.namedItem(n.name);if(i)if(n.type==="boolean")t[n.name]=!!i.checked;else if(n.type==="integer"){const s=Number.parseInt(i.value,10);if(Number.isNaN(s))throw new Error(`${n.label} は整数で入力してください。`);t[n.name]=s}else{const s=String(i.value??"").trim();if(n.required&&!s)throw new Error(`${n.label} を入力してください。`);t[n.name]=s}}return t}async function Et(){var r,a;const o=u("selfTestReport");o.hidden=!1,o.dataset.selftestStatus="running",o.innerHTML=`<h3>▶ 統合検証を実行中...（隔離DB: <code>${m($e)}</code>）</h3>`;const e=[],t=(c,p,d="")=>{if(e.push({label:c,ok:!!p,detail:d}),!p)throw new Error(`${c}${d?`: ${d}`:""}`)},n=new We({dbName:$e,channelName:dt});let i=Date.now();const s=new Ue({store:n,clock:()=>i});try{await n.clearAll();const c=await s.deployDefinition({xml:ee,label:"上下巻の一括予約 (v1)"});t("1. 上下巻の一括予約（v1 / PT10S）を配備",c.ok);const p=await s.startInstance({definitionVersionId:c.definition.definitionVersionId,actor:"patron-selftest"});t("2. 案件を開始（予約申込が発行される）",p.ok&&p.instance.active_nodes.includes("submitReservation"));const d=p.instance.instance_id,l=p.instance.work_items[0].activation_id,b=await s.completeWorkItem({instanceId:d,activationId:l,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"初回申込"}});t("3. 予約申込を完了し窓口確認へ遷移",b.ok&&b.instance.active_nodes.includes("reviewRequest"));const y=b.instance.work_items.find(k=>k.status==="open").activation_id,_=await s.completeWorkItem({instanceId:d,activationId:y,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"revise",revisionReason:"受取館の再確認"}});t("4. 窓口確認で要修正を選択し予約申込へ差戻し",_.ok&&_.instance.active_nodes.includes("submitReservation"));const h=await s.completeWorkItem({instanceId:d,activationId:l,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"stale",pickupBranch:"中央館"}});t("5. 旧 activationId の再完了を拒否",!h.ok);const N=_.instance.work_items.find(k=>k.status==="open").activation_id,S=(await s.completeWorkItem({instanceId:d,activationId:N,actor:"patron-selftest",actorRole:"patron",input:{patronCardNo:"M-2026-0142",bookTitle:"森の図書館学入門（上・下）",pickupBranch:"中央館",requestNote:"再提出"}})).instance.work_items.find(k=>k.status==="open").activation_id,x=await s.completeWorkItem({instanceId:d,activationId:S,actor:"counter-selftest",actorRole:"library.counter",input:{reviewDecision:"accept",revisionReason:"確認済み"}}),$=x.instance.work_items.filter(k=>k.status==="open");t("6. 再提出→受付で上巻・下巻の並列確保へ分岐",x.ok&&$.length===2);const C=ee.replace("PT10S","PT30S"),B=await s.deployDefinition({xml:C,label:"上下巻の一括予約 (v2 / PT30S)"});t("7. 実行中案件がある状態で v2 (PT30S) を配備",B.ok);const F=$.find(k=>k.node_id==="reserveUpperVolume"),f=$.find(k=>k.node_id==="reserveLowerVolume"),R=await s.completeWorkItem({instanceId:d,activationId:F.activation_id,actor:"upper-selftest",actorRole:"library.upper",input:{upperVolumeReady:!0,upperShelfCode:"010-M-1",upperNote:"確保済み"}});t("8. 上巻確保のみ完了時点では合流せず待機",R.ok&&R.instance.timers.length===0);const E=await s.completeWorkItem({instanceId:d,activationId:f.activation_id,actor:"lower-selftest",actorRole:"library.lower",input:{lowerVolumeReady:!0,lowerShelfCode:"010-M-2",lowerNote:"確保済み"}}),M=E.instance.timers[0];t("9. 両巻完了で1回だけ合流し、旧版固定の PT10S タイマーが1件登録",E.ok&&E.instance.timers.length===1&&M.due_at_ms-i===1e4),i+=5e3;const T=await s.tickDueTimers();t("10. 10秒未満ではタイマー未発火",T.fired.length===0),i+=6e3;const v=await s.tickDueTimers();t("11. 10秒経過後に模擬通知待機タイマーが1回発火",v.fired.length===1);const G=(r=(await n.getInstance(d)).work_items.find(k=>k.status==="open"&&k.node_id==="notifyReady"))==null?void 0:r.activation_id,ye=(a=(await s.completeWorkItem({instanceId:d,activationId:G,actor:"counter-selftest",actorRole:"library.counter",input:{noticeChannel:"マイページ表示",holdShelfNo:"R-12"}})).instance.work_items.find(k=>k.status==="open"&&k.node_id==="checkoutBooks"))==null?void 0:a.activation_id,se=await s.completeWorkItem({instanceId:d,activationId:ye,actor:"counter-selftest",actorRole:"library.counter",input:{checkoutVerified:!0,loanDays:14,checkoutNote:"貸出完了"}});t("12. 用意完了案内→窓口貸出で案件完了",se.ok&&se.instance.status==="completed");const he=await s.deployDefinition({xml:Ve});t("13. 未対応 ScriptTask 定義を要素ID付きで配備拒否",!he.ok&&he.diagnostics.some(k=>k.element_id==="autoCatalogScript")),o.dataset.selftestStatus="passed",o.innerHTML=`
      <h3>✅ 統合検証 完了（全 ${e.length}項目 合格 / 本番DB未変更）</h3>
      <ol class="selftest-steps">
        ${e.map(k=>`<li class="pass">${m(k.label)}</li>`).join("")}
      </ol>
    `}catch(c){o.dataset.selftestStatus="failed",o.innerHTML=`
      <h3>❌ 統合検証 失敗: ${m(c.message)}</h3>
      <ol class="selftest-steps">
        ${e.map(p=>`<li class="${p.ok?"pass":"fail"}">${m(p.label)}</li>`).join("")}
      </ol>
    `}finally{await n.close()}}async function Bt(o){const e=await P.inspectBackup(o),t=u("restorePreviewBody"),n=u("btnConfirmRestore");if(!e.ok)g.pendingRestoreBundle=null,n.disabled=!0,t.innerHTML=`
      <strong style="color:#991b1b;">バックアップファイルに問題があるため復元できません:</strong>
      <ul class="diag-list">${e.errors.map(i=>`<li>${m(i)}</li>`).join("")}</ul>
    `;else{g.pendingRestoreBundle=o,n.disabled=!1;const i=e.legacyArchiveCounts.definitions>0||e.legacyArchiveCounts.instances>0?`<li>以前のサンプルの退避対象: 定義 ${e.legacyArchiveCounts.definitions}件 / 案件 ${e.legacyArchiveCounts.instances}件（通常一覧には混入せず退避ストアへ分離）</li>`:"",s=e.conflicts.length>0?`<li>既存レコードとのID重複（安全のため既存データを保持・スキップ）: ${e.conflicts.length}件</li>`:"",r=e.warnings.length>0?`<li>注意事項: ${m(e.warnings.join(" / "))}</li>`:"";t.innerHTML=`
      <ul>
        <li>取り込み対象の定義: ${e.counts.definitions}件</li>
        <li>取り込み対象の案件: ${e.counts.instances}件</li>
        <li>取り込み対象のローカル監査ログ: ${e.counts.journal}件</li>
        <li>既に同一内容のため変更なし: ${e.unchangedCount}件</li>
        ${i}
        ${s}
        ${r}
      </ul>
    `}u("restoreModal").hidden=!1}function Ce(){g.pendingRestoreBundle=null,u("restoreModal").hidden=!0}function Mt(){u("roleSelect").addEventListener("change",async o=>{g.currentRole=o.target.value,await q()});for(const o of document.querySelectorAll(".tab-btn"))o.addEventListener("click",()=>je(o.dataset.tab));u("templateList").addEventListener("click",o=>{const e=o.target.closest("[data-template-key]");if(!e)return;const t=Fe.find(n=>n.key===e.dataset.templateKey);t&&(u("xmlInput").value=t.xml,u("defLabelInput").value="",u("validationOutput").hidden=!0,U())}),u("xmlInput").addEventListener("input",()=>U()),u("bpmnFileInput").addEventListener("change",async o=>{var t;const e=(t=o.target.files)==null?void 0:t[0];e&&(u("xmlInput").value=await e.text(),U(),o.target.value="")}),u("btnPreviewBpmn").addEventListener("click",()=>{g.previewMode="bpmn",u("btnPreviewBpmn").classList.add("active"),u("btnPreviewFlow").classList.remove("active"),U()}),u("btnPreviewFlow").addEventListener("click",()=>{g.previewMode="flow",u("btnPreviewFlow").classList.add("active"),u("btnPreviewBpmn").classList.remove("active"),U()}),u("btnInstBpmn").addEventListener("click",()=>{g.instanceViewMode="bpmn",u("btnInstBpmn").classList.add("active"),u("btnInstFlow").classList.remove("active"),oe()}),u("btnInstFlow").addEventListener("click",()=>{g.instanceViewMode="flow",u("btnInstFlow").classList.add("active"),u("btnInstBpmn").classList.remove("active"),oe()}),u("btnValidate").addEventListener("click",()=>{const o=A.validateDefinition(u("xmlInput").value);Ae(o)}),u("btnDeploy").addEventListener("click",async()=>{const o=await A.deployDefinition({xml:u("xmlInput").value,label:u("defLabelInput").value.trim()});Ae(o.ok?{ok:!0,ir:o.definition.ir}:o),o.ok?(L(`定義「${o.definition.name}」(${o.definition.definitionVersionId}) を配備しました。`),await q()):L("定義の検証に失敗したため配備を中止しました。",{isError:!0})}),u("deployedList").addEventListener("click",async o=>{const e=o.target.closest("[data-action]");if(!e)return;const t=e.dataset.defId,n=e.dataset.action;if(n==="start-instance"){const i=await A.startInstance({definitionVersionId:t,actor:`local-${g.currentRole}`});if(!i.ok){L(`案件開始に失敗しました: ${i.error_message}`,{isError:!0});return}g.selectedInstanceId=i.instance.instance_id,L(`案件 ${i.instance.instance_id} を開始しました。`),await q(),je("inbox");return}if(n==="load-def-xml"){const i=g.definitions.find(s=>s.definitionVersionId===t);i&&(u("xmlInput").value=i.xml,u("defLabelInput").value=i.name,U());return}if(n==="delete-def"){if(!window.confirm(`定義 ${t} を一覧から削除しますか？`))return;await P.deleteDefinition(t),L(`定義 ${t} を削除しました。`),await q()}}),u("workItemList").addEventListener("click",async o=>{const e=o.target.closest('[data-action="claim-work"]');if(!e)return;const t=await A.claimWorkItem({instanceId:e.dataset.instanceId,activationId:e.dataset.activationId,actor:`local-${g.currentRole}`,actorRole:g.currentRole});if(!t.ok){L(`担当引受に失敗しました: ${t.error_message}`,{isError:!0});return}L("作業の担当を引き受けました。"),await q()}),u("workItemList").addEventListener("submit",async o=>{const e=o.target.closest(".work-form");if(!e)return;o.preventDefault();const t=ke[e.dataset.formRef];if(!t)return;let n;try{n=St(e,t)}catch(s){L(s.message,{isError:!0});return}const i=await A.completeWorkItem({instanceId:e.dataset.instanceId,activationId:e.dataset.activationId,actor:`local-${g.currentRole}`,actorRole:g.currentRole,input:n});if(!i.ok){L(`作業完了に失敗しました: ${i.error_message}`,{isError:!0});return}g.selectedInstanceId=i.instance.instance_id,L(`案件 ${i.instance.instance_id} の作業を完了しました（状態: ${i.instance.status}）。`),await q()}),u("instanceList").addEventListener("click",o=>{const e=o.target.closest("[data-select-instance]");e&&(g.selectedInstanceId=e.dataset.selectInstance,Je())}),u("btnSelfTest").addEventListener("click",()=>Et()),u("btnExport").addEventListener("click",async()=>{const o=await P.exportBackup(),e=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);Le(`bpms-backup-${e}.json`,o),L(`バックアップを出力しました（定義 ${o.definitions.length}件 / 案件 ${o.instances.length}件）。`)}),u("btnImport").addEventListener("click",()=>u("importFile").click()),u("importFile").addEventListener("change",async o=>{var t;const e=(t=o.target.files)==null?void 0:t[0];if(e){o.target.value="";try{const n=JSON.parse(await e.text());await Bt(n)}catch(n){L(`バックアップ JSON の読込に失敗しました: ${n.message}`,{isError:!0})}}}),u("btnCancelRestore").addEventListener("click",()=>Ce()),u("btnConfirmRestore").addEventListener("click",async()=>{if(g.pendingRestoreBundle)try{const o=await P.importBackup(g.pendingRestoreBundle);Ce(),L(`バックアップを復元しました（定義 ${o.definitions}件 / 案件 ${o.instances}件 / 退避分離 ${o.archivedDefinitions}件）。`),await q()}catch(o){L(`復元に失敗しました: ${o.message}`,{isError:!0})}}),u("btnExportArchive").addEventListener("click",async()=>{const o=await P.exportArchivedLegacy(),e=new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);Le(`bpms-legacy-archive-${e}.json`,o),L(`退避データ（${o.total}レコード）を JSON 出力しました。`)}),u("btnPurgeArchive").addEventListener("click",async()=>{if(!window.confirm("以前のサンプルの退避データを完全に削除しますか？この操作は取り消せません。"))return;const o=await P.purgeArchivedLegacy();L(`退避データ（${o.purged}レコード）を削除しました。`),await q()}),u("btnRetryDb").addEventListener("click",()=>{Xe(),ze()})}async function ze(){le&&(clearInterval(le),le=null),pe&&(pe(),pe=null),P&&await P.close(),P=new We({dbName:qe,channelName:Oe,onBlocked:e=>{Q("他のタブでデータベースが開かれています",e.message,{allowRetry:!0})},onVersionChange:()=>{Q("別タブでデータベースが更新されました","最新バージョンへ切り替えるため接続を閉じました。ページを再読み込みまたは再試行してください。",{allowRetry:!0})}}),A=new Ue({store:P});try{await P.open(),Xe()}catch(e){const t=(e==null?void 0:e.code)!=="db-version-too-new";Q("データベースを開けませんでした",e.message,{allowRetry:t});return}const o=await A.prepareDefinitionRecord({xml:ee,label:"上下巻の一括予約",versionNumber:1});if(!o.ok){Q("初期定義の準備に失敗しました",JSON.stringify(o.diagnostics),{allowRetry:!0});return}try{await P.runMigration({initialDefinition:o.definition})}catch(e){Q("データベース移行に失敗しました",e.message,{allowRetry:!0});return}u("xmlInput").value=ee,U(),await A.tickDueTimers(),await q(),pe=P.onSync(async()=>{await q()}),le=setInterval(async()=>{var e;try{if((await A.tickDueTimers()).fired.length>0)await q();else if(g.activeTab==="instances"&&g.selectedInstanceId){const n=g.instances.find(i=>i.instance_id===g.selectedInstanceId);(e=n==null?void 0:n.timers)!=null&&e.some(i=>i.status==="pending")&&await oe()}}catch{}},1e3),g.initialized=!0}yt();ht();Mt();ze();
