"use strict";
(() => {
const M=DemoModel;
let inventoryLayout="list";
let policyRole="Designer",policySeniority="Intermediate",policyCategory="Laptop";
let businessGuide=null;
let continuousWorkday=false,pausedWorkdayGuide=null;
let completedCases=new Map();
let detailOpener=null,createOpener=null,feedbackTimer=null,detailFeedbackTimer=null;
let reportSnapshot=null,assetStatus="All",assetCategory="All",reconcileKind="All",detailTab="overview";
let state=M.create(),view="overview",selected=null,query="",site="All sites",queueFilter="All",journalFilter="All",activityFilter="All",error="";
let workdayStart={report:M.operationalReport(state,"All sites"),staffCount:state.staff.length,eventIds:new Set(state.events.map(e=>e.id))};
const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const h=esc;
const staffName=id=>id?(state.staff.find(s=>s.id===id)?.name||"Unknown staff"):"Unassigned";
const asset=id=>state.assets.find(a=>a.id===id);
const fieldLabel=k=>({staffId:"Assigned user",name:"Device name",category:"Category",site:"Site",status:"Status"}[k]||k);
const value=(k,v)=>k==="staffId"?staffName(v):v||"—";
const time=v=>new Date(v).toLocaleString();
const pill=s=>'<span class="pill '+({"Available":"green","Checked Out":"blue","In Repair":"amber","Retired":"gray","Pending":"amber","Completed":"green","Discarded":"gray","Different":"amber","Reality only":"blue","Reference only":"gray","Authority conflict":"red","Stale":"red","Await Official Update":"amber","Keep Reality":"blue","Investigate":"amber"}[s]||"gray")+'">'+h(s)+'</span>';
const opt=(v,label,current)=>'<option value="'+h(v)+'"'+(v===current?" selected":"")+'>'+h(label)+'</option>';
const button=(label,action,id="",style="")=>'<button type="button" class="btn '+style+'" data-action="'+action+'" data-id="'+h(id)+'"'+(["activity-filter","journal-filter","detail-tab"].includes(action)?' aria-pressed="'+String(style==="active")+'"':"")+'>'+h(label)+'</button>';
const uiIcon=(key)=>{
 const paths={Laptop:'<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M2 19h20l-2-3H4z"/>',PC:'<rect x="3" y="3" width="13" height="13" rx="2"/><path d="M6 20h7m-3.5-4v4"/><rect x="18" y="4" width="3" height="16" rx="1"/>',"Mac Computer":'<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',Monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',"Audio Equipment":'<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/>',compare:'<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',empty:'<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 10h8m-8 4h5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>'};
 return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(Object.prototype.hasOwnProperty.call(paths,key)?paths[key]:paths.Monitor)+'</svg>';
};
const empty=message=>'<div class="empty"><span class="empty-illustration">'+uiIcon("empty")+'</span>'+h(message)+'</div>';
const card=(label,n,detail)=>{
 const tone=({"Assigned":"blue","Assigned devices":"blue","Available":"green","Ready for allocation":"green","Completed":"green","In repair":"amber","Pending":"amber","Different":"amber","Awaiting official update":"amber","Await official update":"amber","Health":"neutral","Discarded":"neutral","Reference only":"neutral","Reality only":"blue"})[label]||"brand";
 return '<div class="metric" data-tone="'+tone+'"><span>'+h(label)+'</span><strong>'+h(n)+'</strong><small>'+h(detail)+'</small></div>';
};
const table=(headers,rows,kind="")=>'<div class="table-wrap"><table class="'+kind+'"><thead><tr>'+headers.map(x=>'<th scope="col">'+h(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
const row=cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join("")+'</tr>';
const filter=(label,name,options,current)=>'<label class="compact-filter"><span>'+h(label)+'</span><select data-filter="'+name+'">'+options.map(x=>opt(x,x,current)).join("")+'</select></label>';
const initials=name=>name.split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
const person=(name,sub="")=>'<div class="person"><span class="avatar" aria-hidden="true">'+h(initials(name))+'</span><div><strong>'+h(name)+'</strong>'+(sub?'<small>'+h(sub)+'</small>':"")+'</div></div>';
const changes=cs=>cs.map(c=>'<div class="diff"><span>'+h(fieldLabel(c.field))+'</span><del>'+h(c.beforeLabel??value(c.field,c.before))+'</del><b>→</b><strong>'+h(c.afterLabel??value(c.field,c.after))+'</strong></div>').join("");
const matches=(...xs)=>xs.join(" ").toLowerCase().includes(query.toLowerCase().trim());
const inSite=a=>Boolean(a)&&(site==="All sites"||a.site===site);
const siteOptions=current=>["Demo Office A","Demo Office B"].map(s=>opt(s,s,current)).join("");
// Native dialogs retain their focus trap and Escape behavior. Restore focus after any redraw.
function rememberFocus(){
 const el=document.activeElement;
 return {el,action:el?.dataset?.action,id:el?.dataset?.id,view:el?.dataset?.view};
}
function restoreFocus(saved,fallback){
 if(saved?.el?.isConnected&&saved.el.getClientRects().length){saved.el.focus({preventScroll:true});return;}
 const target=[...document.querySelectorAll("button[data-action],button[data-view]")].find(b=>b.getClientRects().length&&((saved?.action&&b.dataset.action===saved.action&&b.dataset.id===saved.id)||(saved?.view&&b.dataset.view===saved.view)));
 (target||fallback)?.focus({preventScroll:true});
}
function showFeedback(message){
 const detail=$("#detail"),inside=detail.open;
 const node=$(inside?"#detail-feedback":"#feedback");
 if(!node)return;
 if(inside){clearTimeout(detailFeedbackTimer);}else{clearTimeout(feedbackTimer);}
 node.textContent=message;node.hidden=false;
 const timer=setTimeout(()=>{node.hidden=true;node.textContent="";},6500);
 if(inside)detailFeedbackTimer=timer;else feedbackTimer=timer;
}
function presentCreate(kind,subtitle){
 const dlg=$("#create-dialog"),form=$("#create-content form");
 createOpener=rememberFocus();
 dlg.dataset.kind=kind;
 $("#create-subtitle").textContent=subtitle;
 const actions=form.querySelector(".actions");
 const body=document.createElement("div");body.className="modal-form-body";
 for(const child of [...form.children])if(child!==actions)body.append(child);
 form.insertBefore(body,actions);
 actions.classList.add("modal-form-actions");
 dlg.showModal();
 body.scrollTop=0;
 (body.querySelector("input:not([type=checkbox]),textarea,select")||$("#create-title")).focus({preventScroll:true});
}
// Preserve the other mounted editor after a successful mutation, without carrying
// confirmation evidence across changes to the device's operational baseline.
function captureDraft(formId){
 const form=document.getElementById(formId);if(!form)return null;
 return {values:[...form.elements].filter(el=>el.name&&el.type!=="submit").map(el=>({name:el.name,value:el.value,checked:el.type==="checkbox"?el.checked:null})),open:form.closest("details")?.open};
}
function restoreDraft(formId,draft,{assignmentChanged=false}={}){
 const form=document.getElementById(formId);if(!form||!draft)return;
 function setField(entry){
  const el=form.elements.namedItem(entry.name);if(!el)return;
  if(el.type==="checkbox"){el.checked=Boolean(entry.checked);return;}
  if(el.tagName==="SELECT"&&![...el.options].some(o=>o.value===entry.value))return;
  el.value=entry.value;
 }
 draft.values.filter(x=>x.checked===null&&x.name!=="reason").forEach(setField);
 if(formId==="edit-form"){refreshEvidence(form);draft.values.filter(x=>x.name==="reason"||x.checked!==null).forEach(setField);}
 if(formId==="note-form"&&draft.values.some(x=>x.name==="scope"&&(x.value===""||(assignmentChanged&&x.value==="Assignment")))){
  const scope=form.elements.namedItem("scope");
  const option=document.createElement("option");option.value="";option.textContent="Choose scope again";scope.prepend(option);scope.value="";
  $("#detail-error").textContent="Assignment context changed. Choose the note scope again before saving.";
 }
 const details=form.closest("details");if(details)details.open=Boolean(draft.open);
}
function openCreate(kind){
 const current=site==="All sites"?"Demo Office A":site;
 const isAsset=kind==="asset";
 $("#create-title").textContent=isAsset?"Add a device":"Add a person";
 $("#create-content").innerHTML='<form id="create-form" data-kind="'+kind+'"><p class="subtle">Demo only. Identifiers and email addresses are generated automatically. Do not enter real employee or device information.</p>'+(isAsset?"":requestHint("staff"))+'<div class="form-grid">'+
 (isAsset?'<label>Device name<input name="name" required maxlength="100" placeholder="Demo laptop"></label><label>Category<select name="category">'+M.categories.map(c=>opt(c,c,"Laptop")).join("")+'</select></label>':'<label>Fictional name<input name="name" required maxlength="80" placeholder="Demo Person"></label><label>Role<input name="role" required maxlength="80" placeholder="Designer"></label>')+
 '<label>Site<select name="site">'+siteOptions(current)+'</select></label>'+
 (isAsset?'<label>Assigned user<select name="staffId">'+opt("","Unassigned","")+state.staff.filter(s=>s.active!==false).map(s=>opt(s.id,s.name+" · "+s.site,"")).join("")+'</select></label><label>Status<select name="status">'+M.statuses.map(s=>opt(s,s,"Available")).join("")+'</select></label>':'')+
 '</div>'+(isAsset?'<p class="subtle">Select the actual device site. Assigning a person does not move the device.</p><div data-evidence></div>':"")+'<p id="create-error" class="error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button class="btn primary" type="submit">'+(isAsset?"Register asset":"Create staff profile")+'</button></div></form>';
 if(isAsset)refreshEvidence($("#create-form"));
 presentCreate(isAsset?"device":"person",isAsset?"Set up a fictional device in your inventory.":"Create a fictional staff profile.");
}
const checkLabels={
 recovered:"Previous holder returned the device / custody was verified",
 handover:"Handover to the selected staff member is confirmed",
 ready:"Device is physically available and ready for allocation",
 transfer:"Physical transfer to the selected destination site is confirmed",
 retirement:"Retirement is confirmed and custody is accounted for",
 reactivation:"Reactivation is authorized and the device was reviewed",
 repair:"Repair intake or repair requirement is confirmed"
};
function evidenceFields(before,after,creating=false,withReason=true){
 const checks=M.requiredChecks(before,after,creating);
 const sensitive=checks.length>0||!creating&&["staffId","status","site","category"].some(k=>before[k]!==after[k]);
 return (withReason?'<label class="review-reason">Reason / operational context<textarea name="reason" maxlength="500" rows="2" '+(sensitive?'required minlength="5"':"")+' placeholder="Fictional reason for this change"></textarea></label>':"")+
 checks.map(k=>'<label class="verify-check"><input type="checkbox" name="'+k+'" required> '+h(checkLabels[k])+'</label>').join("");
}
function refreshEvidence(form){
 const panel=form.querySelector("[data-evidence]");
 if(!panel)return;
 const creating=form.id==="create-form";
 const before=creating?{staffId:"",status:"Available",site:"Demo Office A",category:"Laptop"}:asset(selected);
 if(!before)return;
 const next=Object.fromEntries(new FormData(form));
 const reason=panel.querySelector('[name="reason"]')?.value||"";
 // Recompute and reset attestations whenever the operational target changes.
 panel.innerHTML=evidenceFields(before,next,creating);
 const field=panel.querySelector('[name="reason"]');if(field)field.value=reason;
}
function syncAssignment(form,changed){
 const person=form.elements.staffId,status=form.elements.status;
 if(!person||!status)return;
 if(changed==="staffId"&&person.value&&(status.value==="Available"||status.value==="Retired"))status.value="Checked Out";
 else if(changed==="staffId"&&!person.value)status.value="Available";
 else if(changed==="status"&&(status.value==="Available"||status.value==="Retired"))person.value="";
 // Never infer physical site from staff selection; mismatched sites remain invalid.
}
function readEvidence(form){
 const input=Object.fromEntries(new FormData(form));
 for(const k of Object.keys(checkLabels))input[k]=input[k]==="on";
 return input;
}
// DP-14: a read-only progress evaluator over real application records.
// The guide only navigates; all business mutations stay in existing forms and model methods.
const guideSteps=[
 {title:"Retain verified inventory",view:"reconcile",tag:"DEMO-004",action:"Open comparison",task:"Compare the spare laptop. In this fictional case, you checked that it is physically in Office A and unassigned. Choose Keep reality and record that evidence.",why:"A reference spreadsheet is not proof of physical custody. Keep a documented decision without overwriting inventory."},
 {title:"Verify a repair return",view:"queue",tag:"DEMO-007",action:"Open pending review",task:"The repair laptop in Office B has passed a fictional return inspection. Open its pending correction, enter your verification reason and complete the required checks.",why:"Staged changes require human verification and the model rejects outdated snapshots."},
 {title:"Review the management report",view:"report",tag:"",action:"Open all-site report",task:"Inspect the updated inventory totals, unresolved discrepancies and recent activity. You can export the report using the existing Export report button.",why:"Management reporting uses the same inventory, reconciliation and audit records rather than separately maintained totals."}
];
const onboardingSteps=[
 {title:"Register the new designer",view:"staff",action:"Open People",task:"Sam Demo joins the creative team at Demo Office A. Add a person with fictional name Sam Demo, role Designer and site Demo Office A.",why:"The staff directory provides a single identity for assignment, rather than manually typing names into device records."},
 {title:"Allocate available equipment",view:"assets",tag:"DEMO-020",action:"Find the spare Mac",task:"Open DEMO-020, Spare Mac, and select Edit details. Assign Sam Demo, confirm Checked Out, enter the fictional handover reason and complete the required checks.",why:"The application checks identity, site, custody and operational status before accepting the assignment."},
 {title:"Document the handover",view:"assets",tag:"DEMO-020",action:"Open the assigned device",task:"Open the same device and go to Journal. Write an Assignment note with session Equipment handover. Describe the fictional setup and handover, then save it.",why:"An assignment note belongs to the person-device relationship. The historical context is retained if custody changes later."},
 {title:"Review the employee profile",view:"staff",action:"View linked equipment",task:"Check that Sam Demo's People profile lists DEMO-020 as Checked Out. Open the filtered profile to complete the case.",why:"Staff, inventory and journal information remain connected through stable identifiers."}
];
const onboardingSpec={name:"Sam Demo",role:"Designer",site:"Demo Office A",assetId:"DEMO-ASSET-020",tag:"DEMO-020",session:"Equipment handover"};
const guideTextMatch=(a,b)=>String(a??"").trim().toLowerCase()===String(b??"").trim().toLowerCase();
function onboardingReadiness(){
 const a=asset(onboardingSpec.assetId);
 return Boolean(a?.category==="Mac Computer"&&a.site===onboardingSpec.site&&a.status==="Available"&&!a.staffId&&!state.queue.some(q=>q.assetId===a.id&&q.status==="Pending")&&!state.staff.some(p=>guideTextMatch(p.name,onboardingSpec.name)));
}
function onboardingProgress(g){
 const spec=onboardingSpec,a=asset(spec.assetId);
 const fresh=state.events.filter(e=>!g.eventIds.has(e.id));
 const candidates=state.staff.filter(p=>!g.staffIds.has(p.id)&&guideTextMatch(p.name,spec.name)&&guideTextMatch(p.role,spec.role)&&p.site===spec.site&&fresh.some(e=>e.type==="Staff"&&e.context?.id===p.id));
 const person=candidates.length===1?candidates[0]:null;
 const created=Boolean(person),staffIndex=person?fresh.findIndex(e=>e.type==="Staff"&&e.context?.id===person.id):-1;
 const custody=fresh.find(e=>e.assetId===spec.assetId&&e.type==="Change"&&e.changes.some(c=>["staffId","site","status","category"].includes(c.field)));
 const custodyIndex=fresh.indexOf(custody);
 const allocated=Boolean(created&&a?.staffId===person.id&&a.site===spec.site&&a.category==="Mac Computer"&&a.status==="Checked Out"&&custody&&custodyIndex<staffIndex&&custody.changes.some(c=>c.field==="staffId"&&c.before===""&&c.after===person.id)&&custody.confirmed?.includes("handover"));
 const note=allocated?fresh.find((e,i)=>i<custodyIndex&&e.assetId===spec.assetId&&e.type==="Note"&&e.scope==="Assignment"&&e.context?.staffId===person.id&&e.context?.site===spec.site&&guideTextMatch(e.session,spec.session)):null;
 const documented=Boolean(note);
 const available=Boolean(a?.category==="Mac Computer"&&a.site===spec.site&&a.status==="Available"&&!a.staffId);
 const blocked=candidates.length>1||state.staff.some(p=>guideTextMatch(p.name,spec.name)&&p.id!==person?.id)||(!allocated&&!available)||state.queue.some(q=>q.assetId===spec.assetId&&q.status==="Pending");
 const complete=Boolean(created&&allocated&&documented&&g.profileViewed&&!blocked);
 return {created,allocated,documented,person,note,blocked,step:!created?0:!allocated?1:!documented?2:3,complete,completed:[created,allocated,documented,complete]};
}
// Maintenance keeps the existing staff link; repair status is not a health score.
const maintenanceSpec={assetId:"DEMO-ASSET-001",tag:"DEMO-001",staffId:"DEMO-EMP-001",site:"Demo Office A",category:"Laptop",inspection:"Fault inspection",completion:"Repair completion"};
const maintenanceSteps=[
 {title:"Record the reported fault",view:"assets",tag:"DEMO-001",action:"Find the studio laptop",task:"Alex Example reports intermittent keyboard failure on DEMO-001. Open its Journal and save a Device note titled Fault inspection. Record the fictional inspection findings and repair requirement.",why:"Device notes keep a hardware issue attached to the equipment, even when assignments change."},
 {title:"Confirm repair intake",view:"assets",tag:"DEMO-001",action:"Open the device",task:"Edit DEMO-001 and set its status to In Repair. Keep Alex Example as the recorded assignee. Enter a fictional intake reason and confirm the repair requirement.",why:"Repair status identifies equipment needing attention without treating it as available stock or erasing its staff relationship."},
 {title:"Document the repair result",view:"assets",tag:"DEMO-001",action:"Open the repair journal",task:"In Journal, save a Device note titled Repair completion. In this fictional case the keyboard was repaired and tested successfully. Record that outcome while the device is still In Repair.",why:"The journal retains the reported fault and the subsequent repair result as separate records."},
 {title:"Return equipment to service",view:"assets",tag:"DEMO-001",action:"Review the device",task:"Edit the device, change In Repair to Checked Out and keep Alex Example assigned. Enter a fictional return reason and confirm the handover to the existing assignee.",why:"Returning a device to service is an explicit operational change, not an automatic consequence of writing a note."}
];
function maintenanceIdentity(a){
 const spec=maintenanceSpec,person=state.staff.find(p=>p.id===spec.staffId);
 return Boolean(a&&a.staffId===spec.staffId&&a.site===spec.site&&a.category===spec.category&&person?.site===spec.site);
}
function maintenanceReadiness(){
 const a=asset(maintenanceSpec.assetId);
 return maintenanceIdentity(a)&&a.status==="Checked Out"&&!state.queue.some(q=>q.assetId===a.id&&q.status==="Pending");
}
function maintenanceProgress(g){
 const spec=maintenanceSpec,a=asset(spec.assetId);
 // Events are stored newest first; reverse a detached filtered array for chronology.
 const fresh=state.events.filter(e=>e.assetId===spec.assetId&&!g.eventIds.has(e.id)).reverse();
 const contextMatches=(c,status)=>c?.staffId===spec.staffId&&c.site===spec.site&&c.category===spec.category&&c.status===status;
 const scopedNote=(e,title,status)=>e.type==="Note"&&e.scope==="Device"&&guideTextMatch(e.session,title)&&contextMatches(e.context,status);
 const relevant=fresh.map((e,i)=>({e,i})).filter(({e})=>e.type==="Change"&&e.changes.some(c=>["staffId","site","status","category"].includes(c.field)));
 const first=relevant[0],second=relevant[1];
 const inspectionIndex=fresh.findIndex(e=>scopedNote(e,spec.inspection,"Checked Out"));
 const inspected=inspectionIndex>=0&&(!first||inspectionIndex<first.i);
 const transition=(row,from,to,check)=>Boolean(row&&row.e.changes.length>=1&&row.e.changes.some(c=>c.field==="status"&&c.before===from&&c.after===to)&&!row.e.changes.some(c=>["staffId","site","category"].includes(c.field))&&row.e.confirmed?.includes(check)&&contextMatches(row.e.beforeContext,from)&&contextMatches(row.e.afterContext,to));
 const intake=inspected&&transition(first,"Checked Out","In Repair","repair");
 const completionIndex=intake?fresh.findIndex((e,i)=>i>first.i&&(!second||i<second.i)&&scopedNote(e,spec.completion,"In Repair")):-1;
 const documented=intake&&completionIndex>=0;
 const returned=documented&&transition(second,"In Repair","Checked Out","handover");
 const expectedStatus=returned?"Checked Out":intake?"In Repair":"Checked Out";
 const blocked=!maintenanceIdentity(a)||a.status!==expectedStatus||Boolean(first&&!intake)||Boolean(second&&!returned)||relevant.length>2||state.queue.some(q=>q.assetId===spec.assetId&&q.status==="Pending");
 const complete=Boolean(returned&&!blocked);
 const completed=[Boolean(inspected),Boolean(intake),Boolean(documented),complete];
 return {blocked,complete,completed,step:!inspected?0:!intake?1:!documented?2:3,inspected,intake,documented,returned};
}
const returnSpec={assetId:"DEMO-ASSET-017",tag:"DEMO-017",staffId:"DEMO-EMP-012",site:"Demo Office A",category:"Laptop",receipt:"Equipment return",inspection:"Return inspection"};
const returnSteps=[
 {title:"Record equipment recovery",view:"assets",tag:"DEMO-017",action:"Find the training notebook",task:"Robin Example has finished a fictional internship and returned DEMO-017. Open Journal and save an Assignment note titled Equipment return, recording the return of the notebook and its accessories. Keep the original assignment until verification is complete.",why:"The receipt preserves the original employee-device relationship before custody is changed."},
 {title:"Inspect the returned device",view:"assets",tag:"DEMO-017",action:"Open the device journal",task:"Save a separate Device note titled Return inspection. In this fictional case, the notebook is complete, tested and ready for another allocation. Do not use this example to infer real hardware health.",why:"Device-scoped condition observations remain attached to the equipment after the employee link is removed."},
 {title:"Verify and release equipment",view:"assets",tag:"DEMO-017",action:"Open the device",task:"Edit DEMO-017. Set the assigned user to Unassigned and confirm Available. Enter the fictional recovery reason and complete both required custody and readiness checks. Keep the device at Office A.",why:"Available means unassigned and ready for allocation. A return must not delete the device or the employee's history."},
 {title:"Review released custody",view:"staff",action:"Review former assignee",task:"Review Robin Example's People profile. DEMO-017 should no longer appear among assigned devices. The employee profile remains in the demo; this is equipment return, not full HR offboarding.",why:"A current assignment can end without deleting the historical relationship or inventing an employment-status change."}
];
function returnIdentity(a){
 const p=state.staff.find(x=>x.id===returnSpec.staffId);
 return Boolean(a&&a.site===returnSpec.site&&a.category===returnSpec.category&&p?.site===returnSpec.site);
}
function returnReadiness(){
 const a=asset(returnSpec.assetId);
 return returnIdentity(a)&&a.staffId===returnSpec.staffId&&a.status==="Checked Out"&&!state.queue.some(q=>q.assetId===a.id&&q.status==="Pending");
}
function returnProgress(g){
 const spec=returnSpec,a=asset(spec.assetId),person=state.staff.find(x=>x.id===spec.staffId);
 const fresh=state.events.filter(e=>e.assetId===spec.assetId&&!g.eventIds.has(e.id)).reverse();
 const contextMatches=(c,holder,status)=>c?.staffId===holder&&c.site===spec.site&&c.category===spec.category&&c.status===status;
 const relevant=fresh.map((e,i)=>({e,i})).filter(({e})=>e.type==="Change"&&e.changes.some(c=>["staffId","site","status","category"].includes(c.field)));
 const release=relevant[0],beforeRelease=i=>!release||i<release.i;
 const receiptIndex=fresh.findIndex((e,i)=>beforeRelease(i)&&e.type==="Note"&&e.scope==="Assignment"&&guideTextMatch(e.session,spec.receipt)&&contextMatches(e.context,spec.staffId,"Checked Out"));
 const received=receiptIndex>=0;
 const inspectionIndex=received?fresh.findIndex((e,i)=>i>receiptIndex&&beforeRelease(i)&&e.type==="Note"&&e.scope==="Device"&&guideTextMatch(e.session,spec.inspection)&&contextMatches(e.context,spec.staffId,"Checked Out")):-1;
 const inspected=inspectionIndex>=0;
 const released=Boolean(inspected&&release&&release.e.changes.some(c=>c.field==="staffId"&&c.before===spec.staffId&&c.after==="")&&release.e.changes.some(c=>c.field==="status"&&c.before==="Checked Out"&&c.after==="Available")&&!release.e.changes.some(c=>["site","category"].includes(c.field))&&release.e.confirmed?.includes("recovered")&&release.e.confirmed?.includes("ready")&&contextMatches(release.e.beforeContext,spec.staffId,"Checked Out")&&contextMatches(release.e.afterContext,"","Available"));
 const currentMatches=returnIdentity(a)&&(released?a.staffId===""&&a.status==="Available":a.staffId===spec.staffId&&a.status==="Checked Out");
 const blocked=!currentMatches||Boolean(release&&!released)||relevant.length>1||state.queue.some(q=>q.assetId===spec.assetId&&q.status==="Pending");
 const complete=Boolean(released&&!blocked&&g.profileViewed);
 return {received,inspected,released,person,blocked,complete,step:!received?0:!inspected?1:!released?2:3,completed:[received,inspected,released,complete]};
}
function guideReadiness(){
 const d=M.differences(state).find(x=>x.assetId==="DEMO-ASSET-004"),a=asset("DEMO-ASSET-004");
 const repair=asset("DEMO-ASSET-007"),rd=M.differences(state).find(x=>x.assetId==="DEMO-ASSET-007");
 const q=state.queue.find(x=>x.assetId==="DEMO-ASSET-007"&&x.status==="Pending"&&x.signature===rd?.signature);
 return a?.site==="Demo Office A"&&!a.staffId&&a.status==="Available"&&d?.kind==="Different"&&!d.pending&&!d.authorityConflict&&repair?.site==="Demo Office B"&&repair.status==="In Repair"&&!repair.staffId&&q?.changes.length===1&&q.changes[0].field==="status"&&q.changes[0].after==="Available"?{difference:d,queue:q}:null;
}
function guideProgress(g=businessGuide){
 if(!g)return null;
 if(g.kind==="onboarding")return onboardingProgress(g);
 if(g.kind==="maintenance")return maintenanceProgress(g);
 if(g.kind==="return")return returnProgress(g);
 const d=M.differences(state).find(x=>x.assetId==="DEMO-ASSET-004"),a=asset("DEMO-ASSET-004"),repair=asset("DEMO-ASSET-007"),q=state.queue.find(x=>x.id===g.queueId);
 const keep=Boolean(d?.signature===g.signature&&d.decision?.choice==="Keep Reality"&&!g.decisionIds.has(d.decision.id)&&a?.site==="Demo Office A"&&!a.staffId&&a.status==="Available");
 const accepted=state.decisions.find(x=>x.assetId==="DEMO-ASSET-007"&&x.choice==="Accepted Reference"&&x.signature===g.queueSignature&&!g.decisionIds.has(x.id));
 const applied=Boolean(q?.status==="Completed"&&accepted&&repair?.status==="Available"&&!repair.staffId&&repair.site==="Demo Office B");
 const blockedKeep=!keep&&(!d||d.signature!==g.signature||d.pending);
 const blockedRepair=!applied&&(!q||q.status!=="Pending"||!M.differences(state).some(x=>x.assetId===q.assetId&&x.signature===q.signature));
 return {keep,applied,blocked:blockedKeep||blockedRepair,step:!keep?0:!applied?1:2,complete:keep&&applied&&g.reportViewed};
}
const workdayCases=[
 {kind:"inventory",title:"Inventory control",description:"Retain verified custody and approve the repair return.",action:"guide-inventory",start:"Start inventory case",icon:"compare"},
 {kind:"onboarding",title:"Employee onboarding",description:"Register a designer, allocate a device and document the handover.",action:"guide-onboarding",start:"Start onboarding",icon:"people"},
 {kind:"maintenance",title:"Maintenance and repair",description:"Inspect the studio laptop and confirm repair and return to service.",action:"guide-maintenance",start:"Start maintenance",icon:"repair"},
 {kind:"return",title:"Equipment return",description:"Recover the training notebook and verify availability.",action:"guide-return",start:"Start equipment return",icon:"ready"}
];
// Presentation-only narrative metadata, not live tickets or notifications.
const requestBriefs={
 inventory:{id:"CASE-01",from:"Inventory coordinator",subject:"Check spare inventory and the repair return",message:"The reference register disagrees with physical inventory. Verify the spare laptop at Office A and the repaired laptop at Office B before reporting.",target:"DEMO-004 · DEMO-007",technical:"Field-level comparison, immutable review evidence, staged corrections and stale-snapshot rejection.",hints:[{form:"review",asset:"DEMO-ASSET-004",action:"review-keep",text:"Record why the physically available spare laptop should remain unassigned in Office A."},{form:"review",asset:"DEMO-ASSET-007",action:"apply",text:"The fictional inspection confirms availability. Enter your reason and explicitly confirm the required checks."}]},
 onboarding:{id:"CASE-02",from:"People operations",subject:"Prepare equipment for a new designer",message:"Sam Demo is joining the creative team in Office A. Register the fictional employee, allocate the available spare Mac and document the handover.",target:"Sam Demo · DEMO-020",technical:"Stable staff identifiers, same-site assignment validation, explicit handover evidence and assignment-scoped journal history.",hints:[{form:"staff",text:"Name: Sam Demo. Role: Designer. Site: Demo Office A. The demo generates the ID and fictional email."},{form:"edit",asset:"DEMO-ASSET-020",text:"Select Sam Demo, retain Office A and confirm Checked Out. Provide a fictional handover reason and check the required evidence."},{form:"note",asset:"DEMO-ASSET-020",text:"Scope: Assignment. Session: Equipment handover. Describe the fictional setup and handover in your own words."}]},
 maintenance:{id:"CASE-03",from:"Alex Example · Designer",subject:"Studio laptop keyboard is unreliable",message:"The keyboard on my studio laptop intermittently stops responding. Please inspect the fault, record repair intake and confirm return to service after the fictional repair.",target:"DEMO-001 · Office A",technical:"Chronological event checks, device-scoped notes, status transition evidence and historical custody context.",hints:[{form:"note",asset:"DEMO-ASSET-001",text:"Scope: Device. Session: Fault inspection. Describe the reported keyboard issue and fictional inspection."},{form:"edit",asset:"DEMO-ASSET-001",text:"Choose In Repair, keep Alex Example assigned, provide a fictional intake reason and confirm the repair check."},{form:"note",asset:"DEMO-ASSET-001",text:"Scope: Device. Session: Repair completion. Document fictional repair and testing while status is In Repair."},{form:"edit",asset:"DEMO-ASSET-001",text:"Choose Checked Out, keep Alex Example assigned, provide the return reason and confirm handover."}]},
 return:{id:"CASE-04",from:"Robin Example · Intern",subject:"Return internship equipment",message:"My fictional internship is complete and I have returned the training notebook and accessories. Please record receipt, inspect readiness and release the device for reuse.",target:"DEMO-017 · Office A",technical:"Scope-specific historical notes, explicit custody release, current assignment integrity and inventory availability validation.",hints:[{form:"note",asset:"DEMO-ASSET-017",text:"Scope: Assignment. Session: Equipment return. Record the notebook and accessory receipt before removing the assignment."},{form:"note",asset:"DEMO-ASSET-017",text:"Scope: Device. Session: Return inspection. Describe the fictional readiness inspection."},{form:"edit",asset:"DEMO-ASSET-017",text:"Select Unassigned and Available, retain Office A, enter the reason and confirm recovery and readiness."}]}
};
function requestContext(){
 if(!businessGuide)return null;
 const p=guideProgress(),brief=requestBriefs[businessGuide.kind];
 return p&&!p.complete&&!p.blocked&&brief?{brief,step:p.step,hint:brief.hints[p.step]}:null;
}
function requestHint(form,assetId="",action=""){
 const ctx=requestContext(),hint=ctx?.hint;
 if(!hint||hint.form!==form||(hint.asset&&hint.asset!==assetId)||(hint.action&&hint.action!==action))return "";
 return '<aside class="request-hint"><small>FICTIONAL REQUEST · '+h(ctx.brief.id)+'</small><strong>What to record</strong><p>'+h(hint.text)+'</p><small>Use your own fictional evidence. Nothing is confirmed automatically.</small></aside>';
}
function requestBrief(){
 const b=requestBriefs[businessGuide?.kind];if(!b)return "";
 return '<section class="request-brief" aria-label="Fictional business request"><div class="request-brief-head"><span class="request-label">DEMO REQUEST · '+h(b.id)+'</span><small>'+h(b.from)+'</small></div><h3>'+h(b.subject)+'</h3><p>'+h(b.message)+'</p><div class="request-target"><small>Related records</small><strong>'+h(b.target)+'</strong></div><details><summary>Engineering notes</summary><p>'+h(b.technical)+'</p></details></section>';
}
function rememberCompletedCase(g=businessGuide){
 const p=guideProgress(g);if(!g||!p?.complete||p.blocked)return;
 if(!completedCases.has(g.kind))completedCases.set(g.kind,{guide:{...g},at:new Date().toISOString()});
}
function workdaySnapshot(){
 const current=M.operationalReport(state,"All sites"),initial=workdayStart.report;
 const cases=workdayCases.map(c=>{
  const saved=completedCases.get(c.kind);
  const p=saved?guideProgress(saved.guide):null;
  return {kind:c.kind,title:c.title,completed:Boolean(saved),currentMatches:Boolean(p?.complete&&!p.blocked),completedAt:saved?.at||null};
 });
 const recent=state.events.filter(e=>!workdayStart.eventIds.has(e.id));
 const counts=[
  ["People",workdayStart.staffCount,state.staff.length],
  ["Devices",initial.counts.total,current.counts.total],
  ["Assigned devices",initial.counts.assigned,current.counts.assigned],
  ["Available devices",initial.counts.available,current.counts.available],
  ["In repair",initial.counts.inRepair,current.counts.inRepair],
  ["Pending reviews",initial.queue.pending,current.queue.pending],
  ["Reference differences",initial.comparison?.discrepancies??null,current.comparison?.discrepancies??null]
 ].map(([label,before,after])=>({label,before,after,delta:typeof before==="number"&&typeof after==="number"?after-before:null}));
 return {demo:true,scope:"All sites; changes since the current sample or empty workspace was loaded. Includes independent edits, not just guided cases.",startedAt:initial.generatedAt,generatedAt:current.generatedAt,cases,counts,newActivity:recent,comparison:current.comparison,queue:current.queue,health:current.health};
}
function workdayReview(){
 const snapshot=workdaySnapshot(),done=snapshot.cases.filter(c=>c.completed).length;
 return '<section class="workday-review panel" aria-labelledby="workday-title"><div class="panel-head"><div><span class="guide-kicker">MANAGEMENT REVIEW · ALL SITES</span><h2 id="workday-title" tabindex="-1">Workday outcomes</h2><p>Compare the current session with its starting point. Independent edits are included.</p></div>'+button("Export workday summary","export-workday","","secondary")+'</div>'+
 '<div class="workday-body"><p class="workday-progress"><strong>'+done+' of '+snapshot.cases.length+'</strong> business cases completed <span>· historical completion, not a guarantee of current inventory alignment</span></p>'+
 '<div class="workday-cases">'+snapshot.cases.map(c=>'<div class="workday-case"><strong>'+h(c.title)+'</strong><small>'+h(c.completed?(c.currentMatches?"Completed · current outcome matches":"Completed earlier · outcome changed"):"Not completed")+'</small></div>').join("")+'</div>'+
 '<div class="workday-metrics">'+snapshot.counts.map(x=>'<div><small>'+h(x.label)+'</small><strong>'+h(x.before??"Unknown")+' <span aria-hidden="true">→</span> '+h(x.after??"Unknown")+'</strong><small>'+h(x.delta===null?"Not assessed":x.delta===0?"No net change":(x.delta>0?"+":"")+x.delta+" net change")+'</small></div>').join("")+'</div>'+
 '<div class="workday-notes"><strong>Recorded activity since the session began</strong><p>'+snapshot.newActivity.length+' new records, including notes, changes and decisions. A completed case can still leave reference differences outstanding.</p>'+ (snapshot.newActivity.length?'<details><summary>Inspect the latest '+Math.min(6,snapshot.newActivity.length)+' session records</summary>'+snapshot.newActivity.slice(0,6).map(e=>eventCard(e,true)).join("")+'</details>':'')+'<p class="subtle">No measured health, real hardware repairs, cost savings or productivity claims are inferred.</p></div></div></section>';
}
function businessCaseAction(kind,label,action){
 if(pausedWorkdayGuide)return pausedWorkdayGuide.kind===kind?button("Resume workday","guide-workday","","secondary"):'<p class="subtle">Resume or end the paused workday first.</p>';
 if(businessGuide)return businessGuide.kind===kind?button("Resume active case","guide-open","","secondary"):'<p class="subtle">Exit the active case to start another.</p>';
 const saved=completedCases.get(kind);
 return saved?'<span class="case-status">✓ Completed this session</span>'+button("Review workday","guide-management","","secondary"):button(label,action,"","secondary");
}
function updateGuideMilestones(){
 if(!businessGuide)return;
 const onboarding=businessGuide.kind==="onboarding",maintenance=businessGuide.kind==="maintenance",returning=businessGuide.kind==="return";
 const p=guideProgress();
 if(onboarding){
  if(!p.documented||p.blocked)businessGuide.profileViewed=false;
  else if(!selected&&view==="staff"&&(site==="All sites"||site===onboardingSpec.site)&&matches(p.person.name,p.person.email,p.person.role,p.person.site))businessGuide.profileViewed=true;
 }else if(returning){
  if(!p.released||p.blocked)businessGuide.profileViewed=false;
  else if(!selected&&view==="staff"&&(site==="All sites"||site===returnSpec.site)&&matches(p.person.name,p.person.email,p.person.role,p.person.site))businessGuide.profileViewed=true;
 }else if(!maintenance){if(!p.keep||!p.applied)businessGuide.reportViewed=false;else if(view==="report"&&site==="All sites")businessGuide.reportViewed=true;}
 rememberCompletedCase();
}
// Sequence is presentation state only: the existing guide evaluators own completion.
function nextWorkdayCase(){
 return workdayCases.find(c=>!completedCases.has(c.kind))||null;
}
function workdayReady(kind){
 return Boolean(({inventory:guideReadiness,onboarding:onboardingReadiness,maintenance:maintenanceReadiness,return:returnReadiness})[kind]?.());
}
function workdayAction(){
 const p=guideProgress();
 if(businessGuide&&(!p?.complete||p.blocked)){openBusinessStep();return;}
 rememberCompletedCase();
 const next=nextWorkdayCase();
 if(!next){businessGuide=null;continuousWorkday=false;openManagementReview();return;}
 if(!workdayReady(next.kind)){
  if(businessGuide)renderBusinessGuide();
  error="The next case ("+next.title+") needs its original fictional records. Review the workspace or explicitly reload sample data. No records were reset.";
  $("#notice").textContent=error;
  $("#notice").scrollIntoView({block:"nearest"});
  return;
 }
 businessGuide=null;
 continuousWorkday=true;
 startBusinessGuide(next.kind);
}
function startWorkday(){
 if(!businessGuide&&pausedWorkdayGuide){businessGuide=pausedWorkdayGuide;pausedWorkdayGuide=null;}
 continuousWorkday=true;
 workdayAction();
 // If an ineligible case could not start, leave independent exploration intact.
 if(!businessGuide)continuousWorkday=false;
}
function pauseWorkday(){
 if(!continuousWorkday||!businessGuide)return;
 rememberCompletedCase();pausedWorkdayGuide=businessGuide;
 businessGuide=null;continuousWorkday=false;render();
 $("#workspace").focus({preventScroll:true});
}
function endPausedWorkday(){
 if(!pausedWorkdayGuide)return;
 if(!confirm("End the paused walkthrough? Recorded inventory changes and completed cases will remain."))return;
 pausedWorkdayGuide=null;render();
 $("#workspace").focus({preventScroll:true});
}
function workdaySequence(){
 return '<div class="workday-sequence"><span class="guide-kicker">A DAY IN IT OPERATIONS · '+completedCases.size+' OF '+workdayCases.length+' CASES COMPLETED</span><ol>'+workdayCases.map((c,i)=>{
  const done=completedCases.has(c.kind),active=businessGuide?.kind===c.kind&&!done;
  const period=["Morning","Late morning","Afternoon","Late afternoon"][i];
  return '<li class="'+(done?"is-done":active?"is-current":"")+'"'+(active?' aria-current="step"':"")+'><small>'+period+'</small><strong>'+h(c.title)+'</strong><span>'+ (done?"Completed":active?"In progress":"Upcoming")+'</span></li>';
 }).join("")+'<li><small>End of day</small><strong>Management review</strong><span>'+ (completedCases.size===workdayCases.length?"Ready":"Upcoming")+'</span></li></ol></div>';
}
function renderBusinessGuide(){
 const root=$("#business-guide");if(!root)return;
 root.hidden=!businessGuide;if(!businessGuide){root.innerHTML="";return;}
 const onboarding=businessGuide.kind==="onboarding",maintenance=businessGuide.kind==="maintenance",returning=businessGuide.kind==="return",steps=returning?returnSteps:maintenance?maintenanceSteps:onboarding?onboardingSteps:guideSteps;
 const progress=guideProgress(),step=steps[progress.step];
 const current=M.operationalReport(state,"All sites");
 const completed=onboarding||maintenance||returning?progress.completed:[progress.keep,progress.applied,progress.complete];
 const baseline=businessGuide.baseline;
 const stats=returning?[["Device status","Checked Out",asset(returnSpec.assetId)?.status||"Unknown"],["Recorded assignee",staffName(returnSpec.staffId),staffName(asset(returnSpec.assetId)?.staffId)],["Available devices",baseline.counts.available,current.counts.available],["Inventory total",baseline.counts.total,current.counts.total]]:maintenance?[["Device status","Checked Out",asset(maintenanceSpec.assetId)?.status||"Unknown"],["Recorded assignee",staffName(maintenanceSpec.staffId),staffName(asset(maintenanceSpec.assetId)?.staffId)],["Repair devices",baseline.counts.inRepair,current.counts.inRepair],["New journal/activity records",0,state.events.filter(e=>e.assetId===maintenanceSpec.assetId&&!businessGuide.eventIds.has(e.id)).length]]:onboarding?[["People",businessGuide.staffIds.size,state.staff.length],["Assigned devices",baseline.counts.assigned,current.counts.assigned],["Available",baseline.counts.available,current.counts.available],["Inventory total",baseline.counts.total,current.counts.total]]:[["Available",baseline.counts.available,current.counts.available],["In repair",baseline.counts.inRepair,current.counts.inRepair],["Pending reviews",baseline.queue.pending,current.queue.pending],["Differences",baseline.comparison?.discrepancies??"Unknown",current.comparison?.discrepancies??"Unknown"]];
 root.innerHTML='<div class="guide-head"><div><span class="guide-kicker">GUIDED BUSINESS CASE · '+(returning?"EQUIPMENT RETURN":maintenance?"MAINTENANCE & REPAIR":onboarding?"EMPLOYEE ONBOARDING":"INVENTORY CONTROL")+'</span><h2 id="guide-title" tabindex="-1">'+(progress.complete?"Your workday summary":h(step.title))+'</h2></div>'+button(continuousWorkday?"Pause workday":"Exit guide",continuousWorkday?"guide-pause":"guide-exit","","secondary")+'</div>'+(continuousWorkday?workdaySequence():"")+(progress.complete||progress.blocked?"":requestBrief())+
 '<ol class="guide-steps'+(steps.length===4?" four-steps":"")+'">'+steps.map((x,i)=>'<li class="'+(completed[i]?"is-done":i===progress.step?"is-current":"")+'"'+(!progress.complete&&i===progress.step?' aria-current="step"':"")+'><span>'+ (completed[i]?"✓":String(i+1))+'</span><strong>'+h(x.title)+'</strong><small>'+ (completed[i]?"Done":i===progress.step?"Current":"Upcoming")+'</small></li>').join("")+'</ol>'+
 (progress.blocked?'<div class="callout">The case records changed outside the expected path. Exit the guide and reload fictional sample data using Demo controls if you want a fresh case. Your current changes are not reset automatically.</div>':progress.complete?'<p>'+ (returning?"The receipt, device inspection and verified custody release are recorded. You reviewed the former assignee profile.":maintenance?"The fault, repair intake, repair result and return handover are recorded. The device is back in service with its existing assignee.":onboarding?"The new employee, confirmed assignment and handover note are recorded. You opened the linked employee profile.":"Both documented decisions are complete and you opened the all-site report.")+' Here is the actual change in this session.</p><div class="guide-summary">'+stats.map(([label,before,after])=>'<div><small>'+h(label)+'</small><strong>'+h(before)+' <span aria-hidden="true">→</span> '+h(after)+'</strong></div>').join("")+'</div><p class="subtle">Other changes you made during the guide are also included. '+(returning?"The employee profile and historical notes remain; equipment return does not establish employment termination or measured health.":maintenance?"The repair case documents fictional operational checks, not a measured health score or real hardware repair.":onboarding?"Inventory totals reflect actual devices; a handover does not create a new device.":"Retaining reality does not eliminate a discrepancy.")+' No cost or time savings are inferred.</p>'+(continuousWorkday?'<div class="guide-actions">'+button(nextWorkdayCase()?"Continue to "+nextWorkdayCase().title:"Finish with management review","guide-next-case","","primary")+button("Pause workday","guide-pause","","secondary")+'</div>':button("Return to workspace","guide-exit","","primary")):'<p>'+h(step.task)+'</p><div class="guide-actions">'+button(step.action,"guide-open","","primary")+'<details><summary>Why this matters</summary><p>'+h(step.why)+'</p></details></div>')+
 '<p class="guide-foot">Fictional training scenario · No external system updates · Progress comes from recorded actions.</p>';
}
function startBusinessGuide(kind="inventory"){
 if(pausedWorkdayGuide){startWorkday();return;}
 if(businessGuide){openBusinessStep();return;}
 if(completedCases.has(kind)){openManagementReview();return;}
 if(kind==="return"){
  if(!returnReadiness()){error="Equipment return needs DEMO-017 checked out to Robin Example in Office A, with no pending correction. Reload fictional sample data if you want a fresh case.";$("#notice").textContent=error;$("#notice").scrollIntoView({block:"nearest"});return;}
  businessGuide={kind:"return",eventIds:new Set(state.events.map(x=>x.id)),baseline:M.operationalReport(state,"All sites"),profileViewed:false};
  openBusinessStep();return;
 }
 if(kind==="maintenance"){
  if(!maintenanceReadiness()){error="Maintenance needs DEMO-001 checked out to its original assignee in Office A, with no pending correction. Reload fictional sample data if you want a fresh case.";$("#notice").textContent=error;$("#notice").scrollIntoView({block:"nearest"});return;}
  businessGuide={kind:"maintenance",eventIds:new Set(state.events.map(x=>x.id)),baseline:M.operationalReport(state,"All sites")};
  openBusinessStep();return;
 }
 if(kind==="onboarding"){
  if(!onboardingReadiness()){error="Onboarding needs an available DEMO-020 in Office A and no existing Sam Demo profile. Reload fictional sample data using Demo controls if you want a fresh case.";$("#notice").textContent=error;$("#notice").scrollIntoView({block:"nearest"});return;}
  businessGuide={kind:"onboarding",staffIds:new Set(state.staff.map(x=>x.id)),eventIds:new Set(state.events.map(x=>x.id)),baseline:M.operationalReport(state,"All sites"),profileViewed:false};
  openBusinessStep();return;
 }
 const ready=guideReadiness();
 if(!ready){error="This case needs its original comparison and pending repair record. Use Demo controls to reload fictional sample data, then start again.";$("#notice").textContent=error;$("#notice").scrollIntoView({block:"nearest"});return;}
 businessGuide={kind:"inventory",signature:ready.difference.signature,queueId:ready.queue.id,queueSignature:ready.queue.signature,decisionIds:new Set(state.decisions.map(x=>x.id)),baseline:M.operationalReport(state,"All sites"),reportViewed:false};
 openBusinessStep();
}
function openManagementReview(){
 rememberCompletedCase();
 selected=null;view="report";site="All sites";query="";render();
 $("#workday-title")?.scrollIntoView({block:"nearest"});
 $("#workday-title")?.focus({preventScroll:true});
}
function openBusinessStep(){
 const p=guideProgress();if(!p)return;if(p.blocked||p.complete){renderBusinessGuide();$("#guide-title")?.focus({preventScroll:true});$("#business-guide")?.scrollIntoView({block:"nearest"});return;}
 const onboarding=businessGuide.kind==="onboarding",maintenance=businessGuide.kind==="maintenance",returning=businessGuide.kind==="return";
 const step=(returning?returnSteps:maintenance?maintenanceSteps:onboarding?onboardingSteps:guideSteps)[p.step];
 view=step.view;site=returning?returnSpec.site:maintenance?maintenanceSpec.site:onboarding?onboardingSpec.site:"All sites";
 query=(onboarding||returning)&&p.step===3?p.person.email:step.tag||"";
 selected=null;queueFilter="All";reconcileKind="All";assetStatus="All";assetCategory="All";render();
 if(view==="reconcile"){const card=$('#workspace .comparison-record[data-asset-id="DEMO-ASSET-004"]');if(card)card.open=true;}
 // The panel sits outside #workspace and remains visible when switching views.
 $("#guide-title")?.focus({preventScroll:true});
}
function render(){
 updateGuideMilestones();
 $("#workspace").dataset.page=view;
 $("#banner").textContent=(state.assets.length||state.staff.length)?"Sample workspace · session only":"Empty workspace · session only";
 $("#workspace-name").textContent=({overview:"Overview",assets:"Asset Master",staff:"Staff Directory",reconcile:"Legacy comparison",queue:"Legacy review",activity:"Activity Log",fleet:"Fleet Intelligence",report:"Reports",inventory:"Inventory",capex:"CapEx",settings:"Settings",recycle:"Recycle Bin",alerts:"Notifications"})[view];
 document.querySelectorAll(".sidebar [data-view]").forEach(b=>{const active=b.dataset.view===view;b.setAttribute("aria-current",active?"page":"false");});
 $("#workspace").innerHTML=({overview:overviewView,assets:assetsView,staff:staffView,reconcile:reconcileView,queue:queueView,activity:activityView,fleet:fleetView,report:reportView,inventory:inventoryReportView,capex:capexView,settings:settingsView,recycle:recycleView,alerts:alertsView}[view])();
 $("#notice").textContent=error;
 $("#search").value=query;$("#search").disabled=["overview","report","fleet","inventory","capex","settings","recycle","alerts"].includes(view);$("#search").placeholder=({overview:"Overview by site",assets:"Search devices…",staff:"Search people…",reconcile:"Search differences…",queue:"Search updates…",activity:"Search activity…",fleet:"Fleet by site",report:"Report by site",inventory:"Inventory by site",capex:"CapEx by site",settings:"Global policy",recycle:"Archived records by site",alerts:"Review items by site"})[view];$("#site").value=site;
 renderDetail();
 renderBusinessGuide();
}

function overviewView(){
 const report=M.operationalReport(state,site),c=report.counts;
 const icons={
 device:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
 people:'<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 ready:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
 repair:'<path d="M12 3v11m0 4v2M4 20h16"/>',
 compare:'<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
 history:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 chart:'<path d="M3 20h18M6 16V9m6 7V4m6 12v-5"/>'
 };
 const icon=k=>'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>';
 const stat=(k,label,n,desc)=>'<div class="home-stat"><span class="home-stat-icon">'+icon(k)+'</span><span>'+h(label)+'</span><strong>'+h(n)+'</strong><small>'+h(desc)+'</small></div>';
 const link=(k,target,label,desc)=>'<button class="home-link" type="button" data-view="'+target+'"><span class="home-link-icon">'+icon(k)+'</span><span class="home-link-text"><strong>'+h(label)+'</strong><small>'+h(desc)+'</small></span><span class="home-arrow" aria-hidden="true">→</span></button>';
 const breakdown=[["available","Available",c.available],["checked","Checked out",c.checkedOut],["repair","In repair",c.inRepair],["retired","Retired",c.retired]];
 const chart='<div class="home-chart" aria-hidden="true">'+breakdown.filter(x=>x[2]>0).map(([k,label,n])=>'<span class="home-segment '+k+'" style="flex:'+n+'"></span>').join("")+'</div><div class="home-legend">'+breakdown.map(([k,label,n])=>'<div><span class="home-dot '+k+'" aria-hidden="true"></span>'+h(label)+'<strong>'+h(n)+'</strong></div>').join("")+'</div>';
 const artwork='<div class="home-art" aria-hidden="true"><svg viewBox="0 0 240 180" fill="none"><circle cx="123" cy="90" r="76" fill="#d8e7d4"/><rect x="30" y="30" width="158" height="105" rx="14" fill="#fff" stroke="#91ad93" stroke-width="2"/><rect x="42" y="43" width="134" height="76" rx="7" fill="#edf4eb"/><rect x="55" y="57" width="45" height="48" rx="6" fill="#c0d6bb"/><rect x="110" y="57" width="53" height="11" rx="5" fill="#9fbfa1"/><rect x="110" y="76" width="40" height="7" rx="3" fill="#c6d9c3"/><rect x="110" y="90" width="49" height="7" rx="3" fill="#c6d9c3"/><path d="M109 135v17m-28 0h56" stroke="#73967a" stroke-width="4" stroke-linecap="round"/><rect x="159" y="99" width="56" height="67" rx="11" fill="#fff" stroke="#91ad93" stroke-width="2"/><circle cx="187" cy="127" r="13" fill="#d7e7d3"/><path d="m181 127 4 4 8-9" stroke="#537e5d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="173" y="148" width="28" height="5" rx="2.5" fill="#b4cdb1"/></svg></div>';
 return '<section class="home-hero"><div class="home-hero-copy"><div class="home-kicker">INTERACTIVE BUSINESS CASE</div><h1>IT operations, in practice.</h1><p>Manage equipment across a fictional creative company. Experience a full fictional IT workday, choose individual business cases, or explore the workspace independently.</p><div class="actions">'+button(businessGuide||pausedWorkdayGuide?"Resume guided workday":completedCases.size===workdayCases.length?"Review workday":completedCases.size?"Continue your workday":"Start your workday","guide-workday","","primary")+'<button type="button" class="btn secondary" data-view="assets">Explore workspace →</button></div></div>'+artwork+'</section>'+
 '<section class="case-intro"><div><span class="guide-kicker">THE BUSINESS CHALLENGE</span><h2>Manage equipment throughout its working life</h2><p>Keep inventory accurate, equip new colleagues and record operational decisions. Work through actual records, not a simulated tour.</p></div><div class="case-intro-counts"><div><strong>'+state.staff.length+'</strong><small>Fictional people</small></div><div><strong>'+state.assets.length+'</strong><small>Devices</small></div><div><strong>'+new Set([...state.assets,...state.staff].map(x=>x.site)).size+'</strong><small>Represented offices</small></div></div></section>'+
 '<section class="business-cases"><div class="case-heading"><div><span class="guide-kicker">CHOOSE A BUSINESS CASE</span><h2>Experience everyday IT operations</h2><p>'+completedCases.size+' of '+workdayCases.length+' cases completed this session. Each case uses the actual workspace.</p></div>'+button("Management review","guide-management","","secondary")+(pausedWorkdayGuide?button("End paused workday","guide-end-paused","","secondary"):"")+'</div><div class="case-grid">'+workdayCases.map((c,i)=>'<article class="case-card"><span class="component-icon">'+(c.icon==="compare"?uiIcon("compare"):icon(c.icon))+'</span><div><small>CASE '+String(i+1).padStart(2,"0")+'</small><h3>'+h(c.title)+'</h3><p>'+h(c.description)+'</p></div>'+businessCaseAction(c.kind,c.start,c.action)+'</article>').join("")+'</div></section>'+
 '<section class="portfolio-context"><div><span class="guide-kicker">ABOUT THIS PROJECT</span><h2>Business rules behind the interface</h2><p>An independent browser adaptation of a local IT asset administration tool. Fictional records and real in-browser operations; no connection to AssetTiger or the original backend.</p></div><details><summary>Technical overview &amp; scope</summary><div class="portfolio-rules">'+workdayCases.map(c=>'<div><strong>'+h(c.title)+'</strong><p>'+h(requestBriefs[c.kind].technical)+'</p></div>').join("")+'</div><p class="subtle">Session-only state. No production credentials, live imports, encrypted vault or component diagnostic measurements. Manual inspections, plans and accounting are fictional session records.</p></details></section>'+
 '<div class="home-metrics">'+stat("device","Devices",c.total,"In this location")+stat("people","Assigned",c.assigned,"Linked to a person")+stat("ready","Available",c.available,"Ready to use")+stat("repair","In repair",c.inRepair,"Needs attention")+'</div>'+
 '<div class="home-grid"><section class="home-panel"><h2>Where things stand</h2><p>Device status · '+h(report.site)+'</p>'+chart+(c.total?'':'<p class="home-tip">No devices here yet. Add one to get started.</p>')+'<p class="home-tip">Assigned includes devices in repair that still have a holder.</p></section>'+
 '<section class="home-panel"><h2>What would you like to do?</h2><p>Explore the everyday workflows.</p><div class="home-links">'+link("people","staff","Find a person","See who is using each device")+link("compare","reconcile","Compare records","Review differences with the reference inventory")+link("history","activity","See recent activity","Follow notes and changes")+link("chart","fleet","Explore your fleet","See the mix of devices")+'</div></section></div>'+
 '<p class="home-tip">This interactive demo uses fictional records. Changes last for this browser session only.</p>';
}

function assetCard(a){
 const owner=state.staff.find(s=>s.id===a.staffId);
 const isComputer=["Laptop","PC","Mac Computer"].includes(a.category);
 const specs=[a.ram?{label:"Memory",value:a.ram}:null,a.storage?{label:"Storage",value:a.storage}:null].filter(Boolean);
 const ownerText=staffName(a.staffId);
 return '<article class="asset-card"><div class="asset-card-head"><span class="device-icon" aria-hidden="true">'+uiIcon(a.category)+'</span><div class="asset-card-title"><h3>'+h(a.name)+'</h3><small>'+h(a.tag)+' · '+h(a.category)+'</small></div></div><div class="asset-card-status">'+pill(a.status)+'</div><div class="asset-card-meta"><div class="asset-owner"><span class="avatar" aria-hidden="true">'+h(owner?initials(owner.name):"—")+'</span><div><small>Assigned to</small><strong>'+h(ownerText)+'</strong></div></div><div class="asset-location"><small>Location</small><strong>'+h(a.site)+'</strong></div></div>'+
 (specs.length?'<div class="asset-specs">'+specs.map(spec=>'<span class="asset-spec"><small>'+h(spec.label)+'</small><strong>'+h(spec.value)+'</strong></span>').join("")+'</div>':isComputer?'<p class="asset-spec-empty">Specifications not recorded</p>':"")+
 '<div class="asset-card-footer"><button type="button" class="btn secondary asset-open" data-action="detail" data-id="'+h(a.id)+'" aria-label="View '+h(a.name)+' · '+h(a.tag)+'">View device <span aria-hidden="true">→</span></button></div></article>';
}
// Keep the exported cohort and visible inventory/staff projection identical.
function visibleAssets(){return state.assets.filter(inSite).filter(a=>(assetStatus==="All"||a.status===assetStatus)&&(assetCategory==="All"||a.category===assetCategory)&&matches(a.tag,a.name,a.category,a.site,a.status,staffName(a.staffId)));}
function visibleStaff(){return state.staff.filter(inSite).filter(p=>matches(p.name,p.email,p.role,p.site));}
function assetsView(){
 const all=state.assets.filter(inSite),shown=visibleAssets();
 return '<div class="section-head"><div><h1>Asset Master</h1><p>Find a device, see who uses it, or update its details. CSV/XLSX export the filtered list; site inventory JSON ignores search and filters.</p></div>'+'<div class="actions head-actions">'+button("Export site inventory","export","","secondary")+exportButtons("assets")+button("+ Register asset","create-asset","","primary")+'</div>'+'</div>'+
 '<div class="metrics">'+card("Total assets",all.length,"Current site selection")+card("Assigned",all.filter(a=>a.staffId).length,"Includes assigned repairs")+card("Available",all.filter(a=>a.status==="Available").length,"Ready for allocation")+card("In repair",all.filter(a=>a.status==="In Repair").length,"Requires attention")+'</div>'+
 '<section class="panel inventory-panel"><div class="panel-head"><div><h2>Inventory</h2><small>'+shown.length+' of '+all.length+' devices · current site</small></div><div class="filter-group">'+filter("Status","asset-status",["All",...M.statuses],assetStatus)+filter("Category","asset-category",["All",...M.categories],assetCategory)+button("Clear","clear-filters","","ghost")+'<div class="inventory-layout-toggle" role="group" aria-label="Inventory layout">'+["cards","list"].map(k=>'<button type="button" class="btn '+(inventoryLayout===k?"active":"")+'" aria-pressed="'+String(inventoryLayout===k)+'" data-action="inventory-layout" data-id="'+k+'">'+(k==="cards"?"Cards":"List")+'</button>').join("")+'</div></div></div>'+
 (shown.length?(inventoryLayout==="cards"?'<div class="asset-grid">'+shown.map(assetCard).join("")+'</div>':table(["Device / asset tag","Assigned user","Site","Status",""],shown.map(a=>row(['<div class="device-cell"><span class="device-icon" aria-hidden="true">'+uiIcon(a.category)+'</span><div><strong>'+h(a.name)+'</strong><small><span class="mono">'+h(a.tag)+'</span> · '+h(a.category)+'</small></div></div>',a.staffId?person(staffName(a.staffId)):'<span class="subtle">Unassigned</span>',h(a.site),pill(a.status),button("View","detail",a.id,"ghost")])),"inventory-table")):empty("No matching assets. Clear filters or register a fictional device."))+'</section>';
}
function staffView(){
 const scoped=state.staff.filter(inSite),shown=visibleStaff();
 return '<div class="section-head"><div><h1>Staff Directory</h1><p>See your team and the devices they use. CSV/XLSX export the filtered people list.</p></div><div class="actions">'+exportButtons("staff")+button("Add a person","create-staff","","primary")+'</div></div><p class="result-caption">'+shown.length+' of '+scoped.length+' people · current site</p>'+
 (shown.length?'<div class="people-grid">'+shown.map(s=>{
 const assigned=state.assets.filter(a=>a.staffId===s.id);
 return '<article class="people-card">'+person(s.name,s.email)+'<div class="people-meta"><span class="people-role">'+h(s.role)+' · '+h(s.seniority||"Intermediate")+'</span><span>'+h(s.site)+'</span></div><div class="actions">'+pill(s.active===false?"Offboarded":"Active")+button("Edit profile","parity-staff",s.id,"secondary")+'</div><div class="people-devices"><h3>Assigned devices · '+assigned.length+'</h3>'+
 (assigned.length?assigned.map(a=>'<button type="button" class="people-device" data-action="detail" data-id="'+h(a.id)+'"><span class="device-icon">'+uiIcon(a.category)+'</span><span class="people-device-copy"><strong>'+h(a.name)+'</strong><small>'+h(a.tag)+' · '+h(a.status)+'</small></span><span class="arrow" aria-hidden="true">→</span></button>').join(""):'<p class="people-none">No assigned devices.</p>')+'</div></article>';
 }).join("")+'</div>':'<section class="panel">'+empty("No people match this view. Add a fictional person or change your search.")+'</section>');
}
function comparisonVisible(d){
 const records=[d.local,d.reference].filter(Boolean);
 return records.some(inSite)&&records.some(r=>matches(r.tag,r.name,r.site,staffName(r.staffId),d.kind,d.decision?.choice||""));
}
function reviewHistory(records){
 return records.length?'<details class="review-history"><summary>Decision history ('+records.length+')</summary>'+records.map(d=>'<div class="review-line"><strong>'+h(d.tag+" · "+d.choice)+'</strong><small>'+h(time(d.at))+'</small><p>'+h(d.reason)+'</p></div>').join("")+'</details>':"";
}
function reconcileView(){
 const all=M.differences(state).filter(comparisonVisible),ds=all.filter(d=>reconcileKind==="All"||d.kind===reconcileKind||(reconcileKind==="Authority conflict"&&d.authorityConflict));
 const history=state.decisions.filter(d=>comparisonVisible({local:d.local,reference:d.reference,kind:d.kind,decision:d}));
 const count=k=>all.filter(d=>d.kind===k).length;
 const pendingOfficial=all.filter(d=>d.decision?.choice==="Await Official Update").length;
 return '<div class="section-head"><div><h1>Compare records</h1><p>Legacy training case: compare inventory against a fictional AssetTiger reference. This is not a current operational import workflow.</p></div></div>'+
 '<div class="review-guide"><strong>How it works</strong><span>1. Compare</span><span class="guide-arrow" aria-hidden="true">→</span><span>2. Check the difference</span><span class="guide-arrow" aria-hidden="true">→</span><span>3. Record a decision</span></div><div class="callout neutral">'+(state.referenceAt?'Fictional reference snapshot: '+h(time(state.referenceAt))+' · No live connection or write-back.':'No reference snapshot loaded. Absence of a snapshot is not evidence of a missing device.')+'</div>'+
 '<div class="metrics">'+card("Different",count("Different"),"Matched identities with field differences")+card("Reality only",count("Reality only"),"Missing from reference")+card("Reference only",count("Reference only"),"Requires investigation")+card("Awaiting official update",pendingOfficial,"Still different; not resolved")+'</div>'+
 '<section class="panel"><div class="panel-head"><div><h2>Current comparison</h2><small>'+ds.length+' of '+all.length+' records</small></div>'+filter("Show","reconcile-kind",["All","Different","Reality only","Reference only","Authority conflict"],reconcileKind)+'</div>'+
 (ds.length?ds.map(d=>{const r=d.local||d.reference;
 const decision=d.decision?'<div class="review-note">'+pill(d.decision.choice)+'<p>'+h(d.decision.reason)+'</p><small>'+h(time(d.decision.at))+'</small></div>':"";
 const actions=d.pending?'<div class="callout">'+(d.stale?"Stale pending item — discard in Tiger Update.":"Pending review in Tiger Update.")+'</div>':'<div class="actions">'+button("Investigate","review-investigate",d.assetId,"secondary")+(d.local?button("Keep reality","review-keep",d.assetId,"secondary")+button("Await official update","review-await",d.assetId,"secondary"):"")+(d.kind==="Different"&&!d.authorityConflict?button("Stage reference","stage",d.assetId,"primary"):"")+'</div>';
 return '<details class="comparison-record" data-asset-id="'+h(d.assetId)+'"><summary><div class="comparison-name"><span class="component-icon">'+uiIcon("compare")+'</span><div><strong>'+h(r.name)+'</strong><small><span class="mono">'+h(r.tag)+'</span> · '+h([d.local?.site,d.reference?.site].filter(Boolean).filter((v,i,x)=>x.indexOf(v)===i).join(" / "))+'</small></div></div><div class="comparison-badges">'+pill(d.kind)+(d.authorityConflict?pill("Authority conflict"):d.pending?pill(d.stale?"Stale":"Pending"):d.decision?pill(d.decision.choice):"")+'<span class="chevron" aria-hidden="true">⌄</span></div></summary><div class="comparison-body">'+
 (d.kind==="Different"?'<div class="diff-label"><span>Field</span><span>Your inventory</span><span></span><span>Reference</span></div>'+changes(d.changes):'<p class="note-text">'+h(d.kind==="Reality only"?"No matching reference record. Keep the local device; verify the official register.":"No matching local record. Verify identity and physical existence before registering anything.")+'</p>')+(d.authorityConflict?'<div class="callout">Staff Directory owns this assignment. Reference correction is blocked; investigate or retain reality.</div>':"")+decision+actions+'</div></details>';
 }).join(""):empty(state.referenceAt?"No differences in this view.":"Load the fictional sample scenario to compare a reference."))+'</section>'+reviewHistory(history);
}
function queueView(){
 const scoped=state.queue.filter(q=>comparisonVisible({local:asset(q.assetId)||q.baseline,reference:q.reference,kind:q.status}));
 const list=scoped.filter(q=>queueFilter==="All"||q.status===queueFilter);
 return '<div class="section-head"><div><h1>Review updates</h1><p>Legacy training case: review fictional staged corrections. This is not the current operational queue; nothing is sent to AssetTiger.</p></div></div><div class="metrics">'+card("All updates",scoped.length,"Matching site and search")+card("Pending",scoped.filter(q=>q.status==="Pending").length,"Waiting for a decision")+card("Completed",scoped.filter(q=>q.status==="Completed").length,"Verified and applied")+card("Discarded",scoped.filter(q=>q.status==="Discarded").length,"Not applied")+'</div><div class="tabs">'+["All","Pending","Completed","Discarded"].map(s=>'<button type="button" class="btn '+(s===queueFilter?"active":"secondary")+'" aria-pressed="'+String(s===queueFilter)+'" data-action="queue-filter" data-id="'+s+'">'+s+'</button>').join("")+'</div><section class="panel queue-list">'+(list.length?list.map(q=>{
 const r=asset(q.assetId)||q.baseline,d=M.differences(state).find(x=>x.assetId===q.assetId),stale=q.status==="Pending"&&(!d||d.signature!==q.signature);
 return '<article class="record"><div class="record-top"><div><strong>'+h(r.tag+" · "+r.name)+'</strong><small>'+h(time(q.at))+'</small></div>'+pill(q.status)+'</div>'+changes(q.changes)+'<p class="note-text">Staging reason: '+h(q.reason)+'</p>'+(q.resolutionReason?'<p class="note-text">Decision: '+h(q.resolutionReason)+'</p><small>'+h(time(q.resolvedAt))+'</small>':"")+(stale?'<div class="callout">Stale comparison. Discard and review again.</div>':"")+(q.status==="Pending"?'<div class="actions">'+button("Discard","discard",q.id,"secondary")+(!stale?button("Verify & apply","apply",q.id,"primary"):"")+'</div>':"")+'</article>';
 }).join(""):empty("No updates in this view. Compare records to prepare a correction."))+'</section>';
}
function openReview(action,id){
 const labels={stage:"Stage reference correction",apply:"Verify and apply reference correction",discard:"Discard staged correction","review-keep":"Keep operational reality","review-await":"Await official update","review-investigate":"Investigate difference"};
 $("#create-title").textContent=labels[action];
 const queued=["apply","discard"].includes(action)?state.queue.find(q=>q.id===id):null;
 const current=queued?asset(queued.assetId):null;
 const proof=action==="apply"&&current?evidenceFields(current,{...current,...Object.fromEntries(queued.changes.map(c=>[c.field,c.after]))},false,false):"";
 const difference=queued?null:M.differences(state).find(d=>d.assetId===id);
 const record=current||queued?.baseline||difference?.local||difference?.reference;
 const previewChanges=queued?.changes||difference?.changes||[];
 const previousLabel=queued?"Staged previous value":"Your inventory";
 const preview=record?'<section class="modal-context"><div class="modal-context-title"><span class="component-icon">'+uiIcon("compare")+'</span><div><strong>'+h(record.name)+'</strong><small>'+h(record.tag)+'</small></div></div>'+(previewChanges.length?'<div class="modal-diff">'+(queued?'<p class="subtle">Values captured when this correction was staged, not a live comparison.</p>':"")+'<div class="diff-label"><span>Field</span><span>'+previousLabel+'</span><span></span><span>Reference</span></div>'+changes(previewChanges)+'</div>':"")+'</section>':"";
 const submitLabel=({stage:"Stage correction",apply:"Verify & apply",discard:"Discard correction","review-keep":"Keep reality","review-await":"Record follow-up","review-investigate":"Record investigation"})[action];
 $("#create-content").innerHTML='<form id="review-form" data-action="'+h(action)+'" data-id="'+h(id)+'"><p class="subtle">Record why this decision is appropriate. This demo does not contact managers or update AssetTiger.</p>'+requestHint("review",record?.id||"",action)+preview+'<label class="review-reason">Reason / evidence<textarea name="reason" required minlength="5" maxlength="500" rows="4" placeholder="Fictional verification or follow-up reason"></textarea></label>'+(action==="apply"?'<fieldset class="modal-checks"><legend>Required verification</legend><label class="verify-check"><input type="checkbox" name="verified" required> I verified these fictional values against the actual device and assignment.</label>'+proof+'</fieldset>':"")+'<p id="review-error" class="error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button type="submit" class="btn primary">'+h(submitLabel)+'</button></div></form>';
 presentCreate(action==="discard"?"discard":"review","Review the record and explain your decision.");
}
function eventContexts(e){return [e.context,e.beforeContext,e.afterContext,e.recordedContext,e.comparison?.local,e.comparison?.reference].filter(Boolean);}
function eventVisible(e){
 const contexts=eventContexts(e);
 return contexts.some(inSite)&&matches(e.type,e.detail,e.session,e.source,e.operation,...contexts.flatMap(c=>[c.tag,c.name,c.site,c.staffName,c.staffEmail]),...e.changes.flatMap(c=>[c.field,c.before,c.after,c.beforeLabel,c.afterLabel]));
}
const eventKind=e=>e.type==="Correction"?"Note":e.type;
function eventCard(e,includeAsset=false){
 const c=e.context||{},current=asset(e.assetId);
 const title=[c.tag,c.name].filter(Boolean).join(" · ")||"Historical record";
 const original=e.corrects?state.events.find(x=>x.id===e.corrects):null;
 const contextLine=[c.site,c.staffName&&c.staffName!=="Unassigned"?"Assigned to "+c.staffName:"",c.staffRole].filter(Boolean).join(" · ");
 const isNote=["Note","Correction"].includes(e.type);
 const tone=isNote?"note":e.type==="Review"?"review":e.type==="Staff"?"staff":"change";
 const typeLabel=({Note:"Note",Correction:"Correction",Change:"Device updated",Created:"Record created",Review:"Review decision",Staff:"Staff activity"})[e.type]||e.type;
 const heading=e.session||e.operation||typeLabel;
 const iconPaths={note:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',change:'<path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',review:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="m8 12 3 3 5-6"/>',staff:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>'};
 const glyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+iconPaths[tone]+'</svg>';
 const assetLink=includeAsset?'<div class="event-asset">'+(current?button(title,"detail",current.id,"secondary"):'<strong>'+h(title)+'</strong>')+'</div>':"";
 const scope=e.scope?'<small class="event-context">'+h(e.scope==="Assignment"?"Assignment note":"Device note")+'</small>':"";
 const correction=original?'<small class="event-context">Correction to '+h(time(original.at))+' · original retained</small>':"";
 return '<article class="event event-card" data-tone="'+tone+'"><div class="event-card-head"><span class="event-icon">'+glyph+'</span><div class="event-heading"><strong>'+h(heading)+'</strong><small>'+h(time(e.at))+'</small></div><span class="event-type">'+h(typeLabel)+'</span></div>'+assetLink+scope+
 (contextLine?'<p class="event-context">At time of record: '+h(contextLine)+'</p>':"")+
 '<p class="note-text">'+h(e.detail)+'</p>'+correction+
 (e.changes?.length?'<div class="event-change-list"><div class="diff-label"><span>Field</span><span>Previous</span><span></span><span>Updated</span></div>'+changes(e.changes)+'</div>':"")+
 '<div class="event-card-footer"><details class="event-meta"><summary>Record details</summary><small>'+h(e.source+" · "+e.actor)+'</small>'+
 (e.operation&&e.operation!==heading?'<small>'+h(e.operation)+'</small>':"")+
 (e.confirmed?.length?'<small>Confirmed: '+h(e.confirmed.map(k=>checkLabels[k]||k).join("; "))+'</small>':"")+'</details>'+
 (!includeAsset&&current&&isNote?'<div class="actions">'+button("Add correction","correct-note",e.id,"secondary")+'</div>':"")+'</div></article>';
}
function recentJournalPreview(e){
 const isNote=["Note","Correction"].includes(e.type);
 const label=({Note:"Note",Correction:"Correction",Change:"Device updated",Created:"Record created",Review:"Review decision",Staff:"Staff activity"})[e.type]||e.type;
 const scope=e.scope?e.scope==="Assignment"?"Assignment note":"Device note":label;
 return '<article class="journal-preview"><span class="journal-preview-icon" aria-hidden="true">'+uiIcon(isNote?"empty":"compare")+'</span><div class="journal-preview-copy"><strong>'+h(e.session||e.operation||label)+'</strong><small>'+h(scope)+' · '+h(time(e.at))+'</small><p>'+h(e.detail)+'</p></div></article>';
}
function activityView(){
 const es=state.events.filter(e=>eventVisible(e)&&(activityFilter==="All"||eventKind(e)===activityFilter));
 return '<div class="section-head"><div><h1>Activity</h1><p>Recorded operations, journal entries and review decisions. Filter using the site at the time of the event.</p></div>'+button("Export audit","export-audit","","secondary")+'</div>'+
 '<div class="tabs">'+["All","Note","Change","Created","Review","Staff"].map(k=>button(k==="Note"?"Notes":k==="Change"?"Changes":k,"activity-filter",k,k===activityFilter?"active":"secondary")).join("")+'</div><p class="result-caption">'+es.length+' recorded events · matching filters</p><section class="panel activity-feed">'+(es.length?es.map(e=>eventCard(e,true)).join(""):empty("No recorded activity in this view."))+'</section>';
}
function openCorrection(id){
 const prior=state.events.find(e=>e.id===id&&e.assetId===selected&&["Note","Correction"].includes(e.type));
 if(!prior)throw Error("Note not found for this device.");
 $("#create-title").textContent="Add journal correction";
 $("#create-content").innerHTML='<form id="correction-form" data-id="'+h(id)+'"><p class="subtle">Original note is retained. The correction inherits its original scope and assignment context.</p><div class="review-note modal-original"><small>Original record · retained</small><strong>'+h(prior.session)+'</strong><small>'+h(time(prior.at))+'</small><p>'+h(prior.detail)+'</p></div><label class="review-reason">Correction<textarea name="detail" rows="4" required maxlength="1000"></textarea></label><p id="correction-error" class="error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button class="btn primary" type="submit">Add correction</button></div></form>';
 presentCreate("correction","Add a follow-up without changing the original note.");
}
function exportAudit(){
 const events=state.events.filter(e=>eventVisible(e)&&(activityFilter==="All"||eventKind(e)===activityFilter));
 const report={demo:true,generatedAt:new Date().toISOString(),site,search:query,eventFilter:activityFilter,events};
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
 const link=document.createElement("a");link.href=url;link.download="synthetic-audit-history.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function reportView(){
 const report=reportSnapshot=M.operationalReport(state,site),c=report.counts,d=report.comparison;
 const summaryRows=[["Available",c.available],["Checked Out",c.checkedOut],["In Repair",c.inRepair],["Retired",c.retired]];
 const scope='<div class="report-meta"><strong>'+h(report.site)+'</strong><small>Generated '+h(time(report.generatedAt))+' · Current session, not a historical reconstruction</small><small>Inventory uses actual site. Comparisons and activity include either involved site; site totals may overlap.</small></div>';
 const comparison=d?'<div class="metrics">'+card("Different",d.different,"Matched identities")+card("Reality only",d.realityOnly,"Absent from reference")+card("Reference only",d.referenceOnly,"Verify existence")+card("Await official update",d.awaitingOfficial,"Still discrepancies")+'</div><p class="subtle report-caption">Reference captured '+h(time(d.referenceAt))+' · '+d.discrepancies+' outstanding comparison records · '+d.unreviewed+' without a current decision</p>': '<div class="callout">No reference snapshot loaded. Alignment is unknown, not zero discrepancies.</div>';
 const issues=d&&d.records.length?table(["Asset","Comparison","Sites (reality / reference)","Decision / follow-up"],d.records.map(x=>row(['<strong>'+h(x.tag)+'</strong><small>'+h(x.name)+'</small>',pill(x.kind),h((x.localSite||"—")+" / "+(x.referenceSite||"—")),pill(x.stale?"Stale queue":x.pending?"Pending review":x.decision||"Not reviewed")+(x.authorityConflict?'<small>Staff Directory authority conflict</small>':"")+(x.reason?'<small>'+h(x.reason)+'</small>':"")]))):empty(d?"No outstanding differences in this site scope.":"No comparison available.");
 return '<div class="section-head"><div><h1>Reports</h1><p>Current inventory, outstanding discrepancies and recorded changes.</p></div>'+button("Export report","export-report","","primary")+'</div>'+scope+(site==="All sites"?workdayReview():'<div class="callout neutral">Workday review combines both offices. Select All sites to see session outcomes.</div>')+
 '<div class="metrics">'+card("Total inventory",c.total,"Actual device site")+card("Ready for allocation",c.available,"Available only")+card("Assigned devices",c.assigned,"Includes assigned repair devices")+card("In repair",c.inRepair,c.repairWithAssignee+" still assigned")+'</div>'+
 '<section class="panel"><div class="panel-head"><h2>Inventory by operational status</h2><span>'+c.total+' devices</span></div><div class="report-status"><div class="home-chart" aria-hidden="true">'+summaryRows.map(([label,n],i)=>n?'<span class="home-segment '+["available","checked","repair","retired"][i]+'" style="flex:'+n+'"></span>':"").join("")+'</div><div class="home-legend">'+summaryRows.map(([label,n],i)=>'<div><span class="home-dot '+["available","checked","repair","retired"][i]+'" aria-hidden="true"></span>'+h(label)+'<strong>'+h(n)+'</strong></div>').join("")+'</div></div></section>'+
 '<section class="panel report-panel"><div class="panel-head"><h2>Reference alignment</h2></div>'+comparison+issues+'</section>'+
 '<section class="panel"><div class="panel-head"><h2>Pending Tiger Update</h2><span>'+report.queue.pending+' pending · '+report.queue.stale+' stale</span></div>'+(report.queue.items.length?table(["Asset tag","Staged at","State","Reason"],report.queue.items.map(q=>row([h(q.tag),h(time(q.at)),pill(q.stale?"Stale":"Pending"),h(q.reason)]))):empty("No pending items in this site scope."))+'</section>'+
 '<section class="panel"><div class="panel-head"><h2>Recent recorded activity</h2><span>'+report.activity.shown+' of '+report.activity.total+' events</span></div>'+(report.activity.recent.length?report.activity.recent.map(e=>eventCard(e,true)).join(""):empty("No recorded activity."))+'</section>'+
 '<div class="callout">Review fictional manual condition and confirmed service plans in Fleet Intelligence. No replacement or upgrade forecast is inferred from inventory status.</div>';
}
function exportWorkday(){
 if(view!=="report"||site!=="All sites")return;
 const snapshot=workdaySnapshot();
 const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"}));
 const link=document.createElement("a");link.href=url;link.download="synthetic-workday-summary.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportReport(){
 if(!reportSnapshot||view!=="report")return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(reportSnapshot,null,2)],{type:"application/json"}));
 const link=document.createElement("a");link.href=url;link.download="synthetic-operational-report.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function amount(v){return v==null?"Unknown":"USD "+Number(v).toLocaleString("en-US",{maximumFractionDigits:2});}
function fld(label,name,value="",type="text",attrs=""){return '<label>'+h(label)+'<input name="'+h(name)+'" type="'+type+'" value="'+h(value??"")+'" '+attrs+'></label>';}
function choice(label,name,values,current){return '<label>'+h(label)+'<select name="'+h(name)+'">'+values.map(v=>opt(v,v,current)).join("")+'</select></label>';}
function head(title,desc,actions=""){return '<div class="section-head"><div><h1>'+h(title)+'</h1><p>'+h(desc)+'</p></div><div class="actions head-actions">'+actions+'</div></div>';}
function section(title,body){return '<section class="panel parity-panel"><div class="panel-head"><h2>'+h(title)+'</h2></div><div class="parity-panel-body">'+body+'</div></section>';}
function reasonField(){return '<label>Reason<textarea name="reason" required minlength="5" maxlength="500" rows="2" placeholder="Fictional operational context"></textarea></label>';}
function checkField(label){return '<label class="verify-check"><input name="confirmed" type="checkbox" required> '+h(label)+'</label>';}
function exportButtons(kind){return button("CSV","parity-export",kind+"-csv","secondary")+button("XLSX","parity-export",kind+"-xlsx","secondary");}
function openParity(kind,id,key=""){
 const a=asset(id),p=state.staff.find(x=>x.id===id),f=state.finance[id]||{},plan=M.latest(state.plans,id);
 let title="",body="";
 if(kind==="inspection"&&a){title="Record physical inspection";body=choice("Manual condition","condition",["Good","Fair","Degraded","Critical"],"Good")+fld("Inspection date","date",M.today(),"date","required")+'<label>Evidence / observation<textarea name="evidence" required maxlength="500" rows="3"></textarea></label>';}
 else if(kind==="plan"&&a){title="Confirm service-life plan";body='<div class="form-grid">'+fld("Actual service start","start",plan?.start||"","date","required")+fld("Planned replacement","end",plan?.end||"","date","required")+'</div>'+reasonField()+checkField("I confirm these fictional dates. No automatic retirement.");}
 else if(kind==="specs"&&a){title="Confirm current specifications";body='<div class="form-grid">'+fld("RAM (GB)","ram",M.gigabytes(a.ram),"number",'min="1" max="4096" step="any"')+fld("Storage (GB)","storage",M.gigabytes(a.storage),"number",'min="1" max="1000000" step="any"')+'</div>'+reasonField();}
 else if(kind==="upgrade"&&a){title="Record component upgrade";body=choice("Component","component",["RAM","Storage","CPU","GPU","Other"],"RAM")+fld("Upgrade date","date",M.today(),"date","required")+'<div class="form-grid">'+fld("Previous specification","previous","","text",'required maxlength="100"')+fld("New specification","next","","text",'required maxlength="100"')+'</div>'+reasonField()+checkField("Actual fictional upgrade verified. Does not change specifications or service life.");}
 else if(kind==="finance"&&a){title="Accounting inputs";body='<div class="form-grid">'+fld("Purchase date","purchased",f.purchased,"date")+fld("Cost (USD)","cost",f.cost,"number",'min="0" step="0.01"')+fld("Recorded NBV (USD)","recordedNBV",f.recordedNBV,"number",'min="0" step="0.01"')+'</div><p class="subtle">Leave unknown amounts blank, not zero. Recorded NBV is separate from estimated value and service life.</p>'+reasonField();}
 else if(kind==="staff"&&p){title="Edit fictional staff profile";body='<div class="form-grid">'+fld("Name","name",p.name,"text",'required maxlength="80"')+fld("Role","role",p.role,"text",'required maxlength="80"')+choice("Seniority","seniority",M.seniorities,p.seniority||"Intermediate")+choice("Employment status","employment",["Active","Offboarded"],p.active===false?"Offboarded":"Active")+'</div><p class="subtle">Stable identity retained. Return all devices before offboarding.</p>'+reasonField();}
 else if(kind==="archive"&&a){title="Archive "+a.tag;body='<p>Move an unassigned device to the session recycle bin. Pending corrections must be resolved first.</p>'+reasonField()+checkField("Confirm archive.");}
 else if(kind==="restore"){title="Restore archived asset";body='<p>Restore the original identity after checking for collisions.</p>'+reasonField()+checkField("Confirm restore.");}
 else if(kind==="ack"){title="Acknowledge review item";body='<p>Acknowledgement does not repair a device or approve replacement.</p>'+reasonField();}
 else throw Error("The requested record is no longer available.");
 $("#create-title").textContent=title;
 $("#create-content").innerHTML='<form id="parity-form" data-kind="'+h(kind)+'" data-id="'+h(id)+'" data-key="'+h(key)+'">'+body+'<p class="error" id="parity-error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button class="btn primary" type="submit">Save</button></div></form>';
 const dlg=$("#create-dialog"),form=$("#parity-form");createOpener=rememberFocus();dlg.dataset.kind=kind;
 $("#create-subtitle").textContent="Fictional records only. Current browser session.";
 const actions=form.querySelector(".actions"),wrapper=document.createElement("div");wrapper.className="modal-form-body";
 for(const child of [...form.children])if(child!==actions)wrapper.append(child);form.insertBefore(wrapper,actions);actions.classList.add("modal-form-actions");dlg.showModal();(wrapper.querySelector("input,select,textarea")||$("#create-title")).focus({preventScroll:true});
}
function hardwarePanel(a){
 const c=M.condition(state,a),w=M.workload(state,a),p=M.latest(state.plans,a.id),f=M.financial(state,a);
 return '<section class="detail-box"><div class="panel-head"><h3>Device Health &amp; Planning</h3>'+button("Inspection","parity-inspection",a.id,"secondary")+'</div><div class="spec-grid"><div><small>Memory</small><strong>'+h(a.ram||"Not recorded")+'</strong></div><div><small>Storage</small><strong>'+h(a.storage||"Not recorded")+'</strong></div><div><small>Physical condition</small><strong>'+h(c.status)+'</strong></div><div><small>Service-life plan</small><strong>'+h(p?p.end:"Not confirmed")+'</strong></div></div><p class="subtle">'+h(c.conflict?"Conflicting same-day manual evidence":c.record?(c.fresh?"Manual inspection · ":"Stale inspection · ")+c.record.date+" · "+c.record.evidence:"No inspection evidence")+'</p><div class="actions">'+button("Confirm service plan","parity-plan",a.id,"secondary")+(M.computer(a)?button("Confirm specifications","parity-specs",a.id,"secondary"):"")+'</div></section>'+
 '<section class="detail-box"><h3>Assignment &amp; Workload</h3><div class="spec-grid"><div><small>Workload readiness</small><strong>'+h(w.status)+'</strong></div><div><small>Role</small><strong>'+h(w.role||"Not applicable")+'</strong></div><div><small>Minimum memory / storage</small><strong>'+h(w.target?w.target.ram+" / "+w.target.storage+" GB":"Not configured")+'</strong></div></div><p class="subtle">Recorded RAM/storage only; no CPU or GPU benchmark.</p></section>'+
 '<section class="detail-box"><div class="panel-head"><h3>Accounting &amp; lifecycle</h3>'+button("Edit accounting","parity-finance",a.id,"secondary")+'</div><div class="spec-grid"><div><small>Cost</small><strong>'+h(amount(f.cost))+'</strong></div><div><small>NBV · '+h(f.nbvSource)+'</small><strong>'+h(amount(f.nbv))+'</strong></div><div><small>Policy age</small><strong>'+h(f.aging)+'</strong></div><div><small>Purchase date</small><strong>'+h(f.purchased||"Unknown")+'</strong></div></div><p class="subtle">Accounting, policy aging and confirmed replacement are independent.</p></section>';
}
function upgradesPanel(a){
 const rs=state.upgrades.filter(x=>x.assetId===a.id);
 return '<section class="detail-box"><div class="panel-head"><h3>Component upgrades</h3>'+(M.computer(a)?button("Record upgrade","parity-upgrade",a.id,"secondary"):"")+'</div>'+(rs.length?table(["Component","Date","Previous","New","Reason"],rs.map(x=>row([h(x.component),h(x.date),h(x.previous),h(x.next),h(x.reason)]))):empty("No recorded upgrades."))+'<p class="subtle">Append-only history. Confirm current specifications separately. Photos unavailable.</p></section>';
}
function fleetView(){
 const rs=M.fleetRows(state,site),computers=rs.filter(r=>M.computer(r.asset)),review=rs.flatMap(r=>r.alerts).filter(x=>!x.acknowledged);
 return head("Fleet Intelligence","Manual condition, workload readiness and explicitly confirmed plans.")+
 '<div class="metrics">'+card("Operational fleet",rs.length,"Retired devices excluded")+card("Condition unknown",rs.filter(x=>x.condition.status==="Unknown").length,"Missing, stale or conflicting evidence")+card("Workload review",computers.filter(x=>x.workload.status==="Review required").length,"Computing devices only")+card("Open review items",review.length,"Explicit acknowledgement")+'</div>'+
 section("Device review",rs.length?table(["Device","Condition","Workload","Confirmed replacement","Review"],rs.map(r=>row([button(r.asset.tag+" · "+r.asset.name,"detail",r.asset.id,"ghost"),h(r.condition.status),h(r.workload.status),h(r.plan?.end||"Not confirmed"),h(r.alerts.filter(x=>!x.acknowledged).length)]))):empty("No operational devices."))+
 section("Planning boundaries",'<p class="subtle">Manual condition is subjective. No diagnostic score, automatic EOL extension or purchase recommendation. Workload uses configured RAM/storage thresholds only.</p>');
}
function inventoryReportView(){
 const rs=state.assets.filter(inSite),groups=M.categories.map(c=>({c,items:rs.filter(a=>a.category===c)}));
 return head("Inventory","Site inventory and category-level status distribution. CSV/XLSX include every asset at the selected site, including retired assets.",exportButtons("inventory"))+
 '<div class="metrics">'+card("Inventory",rs.length,"All tracked status groups")+card("Available",rs.filter(a=>a.status==="Available").length,"Unassigned")+card("In repair",rs.filter(a=>a.status==="In Repair").length,"Custody may remain assigned")+card("Retired",rs.filter(a=>a.status==="Retired").length,"Not in operational fleet")+'</div>'+
 section("Inventory by category",table(["Category","Total",...M.statuses],groups.map(g=>row([h(g.c),g.items.length,...M.statuses.map(s=>g.items.filter(a=>a.status===s).length)]))))+
 section("Age review",rs.length?table(["Device","Site","Status","Purchase date","Policy age"],rs.map(a=>{const f=M.financial(state,a);return row([button(a.tag,"detail",a.id,"ghost"),h(a.site),pill(a.status),h(f.purchased||"Unknown"),h(f.aging)])})):empty("No assets."));
}
function capexRows(){return state.assets.filter(inSite).filter(a=>a.status!=="Retired").map(a=>M.financial(state,a));}
function capexView(){
 const rs=capexRows(),known=rs.filter(r=>r.nbv!==null),cost=rs.filter(r=>r.cost!==null);
 return head("CapEx","Fictional USD accounting. Recorded NBV takes precedence over the illustrative estimate. CSV/XLSX include the selected-site operational ledger, excluding retired assets.",exportButtons("capex"))+
 '<div class="metrics">'+card("Known cost",amount(cost.reduce((s,r)=>s+r.cost,0)),cost.length+" recorded costs")+card("Known NBV",amount(known.reduce((s,r)=>s+r.nbv,0)),known.length+" known values")+card("Unknown NBV",rs.length-known.length,"Excluded from known totals")+card("Zero NBV",known.filter(r=>r.nbv===0).length,"Unknown is not zero")+'</div>'+
 section("Operational asset ledger",rs.length?table(["Asset","Category / site","Cost","Book years","Estimated NBV","Recorded NBV","Effective NBV",""],rs.map(r=>row([button(r.tag,"detail",r.assetId,"ghost"),h(r.category+" · "+r.site),h(amount(r.cost)),h(r.bookYears??"Unknown"),h(amount(r.estimatedNBV)),h(amount(r.recordedNBV)),h(amount(r.nbv))+'<small>'+h(r.nbvSource)+'</small>',button("Edit","parity-finance",r.assetId,"secondary")]))):empty("No operational assets."))+
 '<p class="callout neutral">Illustrative policy, not an accounting ledger. Retired assets excluded from this operational report. Confirmed replacement dates do not alter NBV.</p>';
}
function settingsView(){
 const p=state.policy,r=p.roles[policyRole]?.[policySeniority]||{ram:8,storage:256},life=p.lifecycle[policyCategory];
 return head("Settings","Configurable fictional planning thresholds. Global across demo sites.")+
 section("Workload policy &amp; lifecycle defaults",'<form id="policy-form"><div class="form-grid">'+choice("Existing role","policyRole",Object.keys(p.roles),policyRole)+choice("Seniority","policySeniority",M.seniorities,policySeniority)+fld("Custom role (optional)","customRole","","text",'maxlength="80"')+fld("Minimum RAM (GB)","ram",r.ram,"number",'required min="1" max="4096"')+fld("Minimum storage (GB)","storage",r.storage,"number",'required min="1" max="1000000"')+fld("Inspection interval (days)","reviewDays",p.reviewDays,"number",'required min="1" max="3650"')+choice("Lifecycle category","policyCategory",M.categories,policyCategory)+fld("Book years","bookYears",life.bookYears,"number",'required min="1" max="30"')+fld("Lifecycle years","lifeYears",life.lifeYears,"number",'required min="1" max="30"')+'</div><p class="subtle">Changing defaults never rewrites approved dates or historical observations. Save before switching policy selectors.</p><p class="error" id="policy-error" role="alert"></p><button type="submit" class="btn primary">Save policy</button></form>');
}
function recycleView(){
 const rs=state.recycle.filter(x=>inSite(x.asset));
 return head("Recycle Bin","Session-only archive and restore with original identity.")+
 section("Archived assets",rs.length?table(["Asset","Site","Archived","Reason",""],rs.map(x=>row([h(x.asset.tag+" · "+x.asset.name),h(x.asset.site),h(time(x.at)),h(x.reason),button("Restore","parity-restore",x.asset.id,"secondary")]))):empty("Recycle bin is empty."));
}
function alertsView(){
 const rs=M.fleetRows(state,site).flatMap(r=>r.alerts);
 return head("Notification Center","Fictional hardware and planning review items, not live offboarding notifications. Acknowledgement is not resolution.")+
 section("Review queue",rs.length?table(["Asset","Review item","State",""],rs.map(x=>row([button(x.tag,"detail",x.assetId,"ghost"),h(x.label),h(x.acknowledged?"Acknowledged":"Open"),x.acknowledged?"":'<button type="button" class="btn secondary" data-action="parity-ack" data-id="'+h(x.assetId)+'" data-key="'+h(x.key)+'">Acknowledge</button>']))):empty("No active evidence-based review items."));
}
function exportParity(id){
 const [kind,format]=id.split("-");if(!["csv","xlsx"].includes(format)||view!==kind)return;let headers,rows;
 if(kind==="assets"){headers=["Tag","Name","Category","Site","Status","Assigned user","RAM","Storage"];rows=visibleAssets().map(a=>[a.tag,a.name,a.category,a.site,a.status,staffName(a.staffId),a.ram,a.storage]);}
 else if(kind==="staff"){headers=["ID","Name","Email","Role","Seniority","Site","Status","Assigned devices"];rows=visibleStaff().map(p=>[p.id,p.name,p.email,p.role,p.seniority,p.site,p.active===false?"Offboarded":"Active",state.assets.filter(a=>a.staffId===p.id).length]);}
 else if(kind==="inventory"){headers=["Tag","Name","Category","Site","Status","Purchase date","Policy age"];rows=state.assets.filter(inSite).map(a=>{const f=M.financial(state,a);return [a.tag,a.name,a.category,a.site,a.status,f.purchased,f.aging]});}
 else if(kind==="capex"){headers=["Tag","Category","Site","Status","Cost USD","Book years","Estimated NBV USD","Recorded NBV USD","Effective NBV USD","NBV source"];rows=capexRows().map(r=>[r.tag,r.category,r.site,r.status,r.cost,r.bookYears,r.estimatedNBV,r.recordedNBV,r.nbv,r.nbvSource]);}
 else return;
 if(!rows.length){showFeedback("No matching records to export.");return;}
 DemoExport.download("synthetic-"+kind+"."+format,[headers,...rows],format);showFeedback("Exported "+rows.length+" fictional records from the displayed scope.");
}

function updateDetailTab(){
 document.querySelectorAll("[data-detail-panel]").forEach(p=>p.hidden=p.dataset.detailPanel!==detailTab);
 document.querySelectorAll('[data-action="detail-tab"]').forEach(b=>{const active=b.dataset.id===detailTab;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});
}
function updateJournalFilter(){
 document.querySelectorAll("[data-journal-kind]").forEach(e=>e.hidden=journalFilter!=="All"&&e.dataset.journalKind!==journalFilter);
 document.querySelectorAll('[data-action="journal-filter"]').forEach(b=>{const active=b.dataset.id===journalFilter;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});
 const emptyState=$("#journal-filter-empty");if(emptyState)emptyState.hidden=Boolean(document.querySelector("[data-journal-kind]:not([hidden])"));
}
function renderDetail(){
 const dlg=$("#detail");if(!selected){if(dlg.open)dlg.close();return;}
 const a=asset(selected);if(!a){selected=null;if(dlg.open)dlg.close();return;}
 const s=state.staff.find(s=>s.id===a.staffId),events=state.events.filter(e=>e.assetId===a.id);
 const overview='<section class="detail-box"><div class="panel-head"><h3>Who uses this device?</h3>'+button("Edit","detail-tab","edit","secondary")+'</div><div class="profile-owner"><span class="avatar" aria-hidden="true">'+h(s?initials(s.name):"—")+'</span><div><strong>'+h(staffName(a.staffId))+'</strong><small>'+h(s?.email||"No staff member assigned")+'</small></div></div><div class="profile-summary"><div><small>Role</small><strong>'+h(s?.role||"Not assigned")+'</strong></div><div><small>Location</small><strong>'+h(a.site)+'</strong></div></div>'+(a.directoryOwned?'<p class="callout neutral">Directory-owned assignment. Reference corrections cannot replace linked staff or site.</p>':"")+'</section>'+
 hardwarePanel(a)+
 '<section class="detail-box"><div class="panel-head"><div><h3>Recent journal</h3><small>'+events.length+' recorded events</small></div>'+button("View journal","detail-tab","journal","secondary")+'</div>'+(events.length?'<div class="journal-preview-list">'+events.slice(0,2).map(recentJournalPreview).join("")+'</div>':empty("No recorded activity."))+'</section>';
 const edit='<section class="detail-box"><h3>Edit device information</h3><p class="detail-section-copy">Update the device details and confirm any changes to its assignment or status.</p><form id="edit-form">'+requestHint("edit",a.id)+'<fieldset class="edit-form-group"><legend>Device and assignment</legend><div class="form-grid"><label>Device name<input name="name" required maxlength="100" value="'+h(a.name)+'"></label><label>Category<select name="category">'+M.categories.map(c=>opt(c,c,a.category)).join("")+'</select></label><label>Site<select name="site">'+siteOptions(a.site)+'</select></label><label>Assigned user<select name="staffId">'+opt("","Unassigned",a.staffId)+state.staff.filter(p=>p.active!==false).map(p=>opt(p.id,p.name+" · "+p.site,a.staffId)).join("")+'</select></label><label>Status<select name="status">'+M.statuses.map(v=>opt(v,v,a.status)).join("")+'</select></label></div></fieldset><p class="subtle">Confirm the actual site and assignment. Required checks appear when relevant fields change.</p><div data-evidence></div><p id="edit-error" class="error" role="alert"></p><div class="actions"><button type="submit" class="btn primary">Save changes</button></div></form><small>Changes are recorded automatically.</small><div class="actions">'+button("Archive device","parity-archive",a.id,"secondary")+'</div></section>';
 const journal='<section class="detail-box journal-box"><div class="panel-head"><div><h3>Device journal</h3><small>'+events.length+' recorded events</small></div></div><details class="note-compose"><summary>Write a note</summary><form id="note-form">'+requestHint("note",a.id)+'<div class="form-grid"><label>Scope<select name="scope" required><option>Device</option>'+(s?'<option>Assignment</option>':"")+'</select></label><label>Session<input name="session" placeholder="Monthly inspection" required maxlength="80"></label></div><label>Note<textarea name="detail" rows="3" required maxlength="1000" placeholder="Use fictional information only"></textarea></label><p id="detail-error" role="alert" class="error"></p><div class="actions"><button type="submit" class="btn primary">Save note</button></div></form></details><div class="tabs">'+["All","Note","Change","Created","Review"].map(k=>button(k==="Note"?"Notes":k==="Change"?"Changes":k,"journal-filter",k,k===journalFilter?"active":"secondary")).join("")+'</div><div class="journal-timeline">'+events.map(e=>'<div data-journal-kind="'+h(eventKind(e))+'">'+eventCard(e)+'</div>').join("")+'<div id="journal-filter-empty">'+empty("No events match this filter.")+'</div></div></section>'+upgradesPanel(a);
 $("#detail-content").innerHTML='<div class="detail-header"><div class="detail-title"><div class="detail-identity"><span class="device-icon">'+uiIcon(a.category)+'</span><div><span class="mono">'+h(a.tag)+' · '+h(a.category)+'</span><h2 id="detail-title">'+h(a.name)+'</h2><div class="detail-meta">'+pill(a.status)+'<small>'+h(a.site)+'</small></div></div></div>'+button("Close","close","","secondary")+'</div><div class="tabs detail-tabs">'+[["overview","Overview"],["edit","Edit details"],["journal","Journal ("+events.length+")"]].map(([k,label])=>button(label,"detail-tab",k,k===detailTab?"active":"secondary")).join("")+'</div></div><div id="detail-feedback" class="action-feedback detail-feedback" role="status" hidden></div><div class="detail-body"><div data-detail-panel="overview">'+overview+'</div><div data-detail-panel="edit">'+edit+'</div><div data-detail-panel="journal">'+journal+'</div></div>';
 refreshEvidence($("#edit-form"));updateDetailTab();updateJournalFilter();
 if(!dlg.open){dlg.showModal();dlg.querySelector(".detail-title>.btn")?.focus({preventScroll:true});}
}
function reset(sample){businessGuide=null;continuousWorkday=false;pausedWorkdayGuide=null;completedCases.clear();state=M.create(sample);policyRole="Designer";policySeniority="Intermediate";policyCategory="Laptop";workdayStart={report:M.operationalReport(state,"All sites"),staffCount:state.staff.length,eventIds:new Set(state.events.map(e=>e.id))};view="assets";selected=null;site="All sites";query="";queueFilter="All";journalFilter="All";activityFilter="All";assetStatus="All";assetCategory="All";reconcileKind="All";detailTab="overview";render()}
function exportSummary(){const report={demo:true,generatedAt:new Date().toISOString(),site,scope:"All inventory at selected actual site, independent of search",assets:state.assets.filter(inSite).map(a=>({tag:a.tag,device:a.name,category:a.category,status:a.status,site:a.site,assignedUser:staffName(a.staffId)}))};const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="synthetic-asset-summary.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 const a=b.dataset.action,id=b.dataset.id;
 if(!a&&!b.dataset.view)return;error="";
 try{
 if(b.dataset.view){view=b.dataset.view;query="";selected=null;render();return;}
 if(a?.startsWith("parity-")){if(a==="parity-export"){exportParity(id);return;}openParity(a.slice(7),id,b.dataset.key||"");return;}
 switch(a){
 case "guide-workday":startWorkday();return;
 case "guide-pause":pauseWorkday();return;
 case "guide-end-paused":endPausedWorkday();return;
 case "guide-next-case":if(continuousWorkday&&guideProgress()?.complete&&!guideProgress()?.blocked)workdayAction();return;
 case "guide-start":case "guide-inventory":startBusinessGuide();return;
 case "guide-onboarding":startBusinessGuide("onboarding");return;
 case "guide-maintenance":startBusinessGuide("maintenance");return;
 case "guide-return":startBusinessGuide("return");return;
 case "guide-open":openBusinessStep();return;
 case "guide-management":openManagementReview();return;
 case "export-workday":exportWorkday();return;
 case "guide-exit":rememberCompletedCase();businessGuide=null;continuousWorkday=false;if(view==="overview")render();else renderBusinessGuide();$("#workspace").focus({preventScroll:true});return;
 case "detail":if(selected===id&&$("#detail").open)return;detailOpener=rememberFocus();selected=id;journalFilter="All";detailTab="overview";break;
 case "detail-tab":detailTab=id;updateDetailTab();$(".detail-body").scrollTop=0;return;
 case "inventory-layout":if(id==="cards"||id==="list")inventoryLayout=id;else return;break;
 case "clear-filters":assetStatus="All";assetCategory="All";query="";render();return;
 case "create-asset":openCreate("asset");return;
 case "create-staff":openCreate("staff");return;
 case "close-create":$("#create-dialog").close();return;
 case "close":$("#detail").close();return;
 case "stage":case "apply":case "discard":case "review-keep":case "review-await":case "review-investigate":openReview(a,id);return;
 case "queue-filter":queueFilter=id;break;
 case "journal-filter":journalFilter=id;updateJournalFilter();return;
 case "activity-filter":activityFilter=id;break;
 case "correct-note":openCorrection(id);return;
 case "export-audit":exportAudit();return;
 case "export-report":exportReport();return;
 case "sample":if(confirm("Replace all temporary demo data with fictional samples?"))reset(true);return;
 case "empty":if(confirm("Clear all temporary demo records and notes?"))reset(false);return;
 case "export":exportSummary();return;
 default:return;
 }render();
 }catch(err){error=err.message;render()}
});
document.addEventListener("submit",e=>{
 if(e.target.id==="policy-form"||e.target.id==="parity-form"){
  e.preventDefault();const form=e.target,kind=form.dataset.kind,id=form.dataset.id,data=Object.fromEntries(new FormData(form));data.confirmed=data.confirmed==="on";
  try{
    if(form.id==="policy-form"){M.updatePolicy(state,{...data,role:data.customRole.trim()||data.policyRole,seniority:data.policySeniority,category:data.policyCategory});policyRole=data.customRole.trim()||data.policyRole;render();showFeedback("Demo policy saved.");return;}
    const editDraft=captureDraft("edit-form"),noteDraft=captureDraft("note-form");
    if(kind==="inspection")M.recordInspection(state,id,data);
    else if(kind==="plan")M.savePlan(state,id,data);
    else if(kind==="specs")M.saveSpecs(state,id,data);
    else if(kind==="upgrade")M.addUpgrade(state,id,data);
    else if(kind==="finance")M.saveFinance(state,id,data);
    else if(kind==="staff")M.setStaff(state,id,{...data,active:data.employment==="Active"});
    else if(kind==="archive"){if(!data.confirmed)throw Error("Confirm archive.");M.archiveAsset(state,id,data.reason);selected=null;}
    else if(kind==="restore"){if(!data.confirmed)throw Error("Confirm restore.");M.restoreAsset(state,id,data.reason);}
    else if(kind==="ack")M.acknowledge(state,id,form.dataset.key,data.reason);
    else throw Error("Unknown action.");
    $("#create-dialog").close();render();if(selected){restoreDraft("edit-form",editDraft);restoreDraft("note-form",noteDraft);}showFeedback("Fictional record updated.");
  }catch(err){const node=$(form.id==="policy-form"?"#policy-error":"#parity-error");if(node)node.textContent=err.message;else{error=err.message;$("#notice").textContent=error;}}
  return;
 }
 if(!["edit-form","note-form","create-form","review-form","correction-form"].includes(e.target.id))return;e.preventDefault();error="";
 if(e.target.id==="correction-form"){
   try{const editDraft=captureDraft("edit-form"),noteDraft=captureDraft("note-form");const data=Object.fromEntries(new FormData(e.target));M.correctNote(state,selected,e.target.dataset.id,data.detail);$("#create-dialog").close();journalFilter="Note";detailTab="journal";render();restoreDraft("edit-form",editDraft);restoreDraft("note-form",noteDraft);showFeedback("Correction added. The original note is retained.");}
   catch(err){$("#correction-error").textContent=err.message;}
   return;
 }
 if(e.target.id==="review-form"){
   try{
     const input=readEvidence(e.target),action=e.target.dataset.action,id=e.target.dataset.id;
     if(action==="stage")M.stage(state,id,input.reason);
     else if(action==="apply"||action==="discard")M.decide(state,id,action==="apply",input.reason,input.verified==="on",input);
     else M.review(state,id,{"review-keep":"Keep Reality","review-await":"Await Official Update","review-investigate":"Investigate"}[action],input.reason);
     $("#create-dialog").close();render();showFeedback(({stage:"Correction staged for review.",apply:"Verified correction applied to inventory.",discard:"Correction discarded.", "review-keep":"Decision recorded. Inventory retained.","review-await":"Follow-up recorded.","review-investigate":"Investigation recorded."})[action]);
   }catch(err){$("#review-error").textContent=err.message;}
   return;
 }
 if(e.target.id==="create-form"){
   try{
     const input=readEvidence(e.target);
     const isAsset=e.target.dataset.kind==="asset";
     if(isAsset){M.addAsset(state,input);assetStatus="All";assetCategory="All";}else M.addStaff(state,input);
     $("#create-dialog").close();query="";site=input.site;render();showFeedback(isAsset?"Device added to this demo session.":"Person added to this demo session.");
   }catch(err){$("#create-error").textContent=err.message;}
   return;
 }
 try{
 const data=Object.fromEntries(new FormData(e.target));
 if(e.target.id==="edit-form"){
  const noteDraft=captureDraft("note-form"),before=asset(selected),oldStaff=before.staffId,oldSite=before.site;
  const changed=M.edit(state,selected,data,"Local edit",readEvidence(e.target));detailTab="overview";render();
  const current=asset(selected);restoreDraft("note-form",noteDraft,{assignmentChanged:oldStaff!==current.staffId||oldSite!==current.site});
  showFeedback(changed?"Device details updated.":"No changes to save.");
 }else{
  const editDraft=captureDraft("edit-form");
  M.note(state,selected,data.session,data.detail,data.scope);journalFilter="Note";detailTab="journal";render();restoreDraft("edit-form",editDraft);showFeedback("Note added to the device journal.");
 }
 }
 catch(err){error=err.message;$(e.target.id==="edit-form"?"#edit-error":"#detail-error").textContent=error;}
});
document.addEventListener("change",e=>{
 if(e.target.closest("form")?.id==="policy-form"&&["policyRole","policySeniority","policyCategory"].includes(e.target.name)){
  const f=e.target.closest("form");policyRole=f.elements.policyRole.value;policySeniority=f.elements.policySeniority.value;policyCategory=f.elements.policyCategory.value;
  const r=state.policy.roles[policyRole][policySeniority],p=state.policy.lifecycle[policyCategory];f.elements.ram.value=r.ram;f.elements.storage.value=r.storage;f.elements.bookYears.value=p.bookYears;f.elements.lifeYears.value=p.lifeYears;return;
 }
 const filterName=e.target.dataset.filter;
 if(filterName){if(filterName==="asset-status")assetStatus=e.target.value;else if(filterName==="asset-category")assetCategory=e.target.value;else if(filterName==="reconcile-kind")reconcileKind=e.target.value;render();return;}
 const form=e.target.closest("form");
 if(form?.id==="note-form"&&e.target.name==="scope"&&e.target.value&&$("#detail-error").textContent==="Assignment context changed. Choose the note scope again before saving.")$("#detail-error").textContent="";
 if(form&&["edit-form","create-form"].includes(form.id)&&["staffId","status","site","category"].includes(e.target.name)){syncAssignment(form,e.target.name);refreshEvidence(form);}
});
$("#search").addEventListener("input",e=>{query=e.target.value;updateGuideMilestones();$("#workspace").innerHTML=({overview:overviewView,assets:assetsView,staff:staffView,reconcile:reconcileView,queue:queueView,activity:activityView,fleet:fleetView,report:reportView,inventory:inventoryReportView,capex:capexView,settings:settingsView,recycle:recycleView,alerts:alertsView}[view])();renderBusinessGuide()});
$("#site").addEventListener("change",e=>{site=e.target.value;render()});
$("#create-dialog").addEventListener("close",()=>{if($("#create-dialog").open)return;const saved=createOpener;createOpener=null;restoreFocus(saved,$("#detail").open?$("#detail").querySelector('.detail-tabs .btn.active'):$("#workspace"));});
$("#detail").addEventListener("close",()=>{if($("#detail").open)return;selected=null;error="";clearTimeout(detailFeedbackTimer);const saved=detailOpener;detailOpener=null;updateGuideMilestones();renderBusinessGuide();restoreFocus(saved,$("#workspace"));});
// Responsive disclosure: one navigation tree for desktop and compact screens.
// The unenhanced navigation remains visible if JavaScript/media-query support is unavailable.
function setupCompactNavigation(){
 const toggle=$("#compact-nav-toggle"),desktop=$("#desktop-nav-toggle"),sidebar=$("#workspace-navigation"),shell=$(".app-shell");
 if(!toggle||!desktop||!sidebar||!shell||typeof window.matchMedia!=="function")return;
 let desktopExpanded=true;
 const setDesktop=expanded=>{
  desktopExpanded=expanded;
  if(!expanded&&sidebar.contains(document.activeElement))desktop.focus({preventScroll:true});
  desktop.setAttribute("aria-expanded",String(expanded));
  desktop.querySelector("span").textContent=expanded?"Hide navigation":"Show navigation";
  shell.dataset.navHidden=String(!expanded);
 };
 const compact=window.matchMedia("(max-width: 900px)");
 const setExpanded=expanded=>{
  toggle.setAttribute("aria-expanded",String(expanded));
  sidebar.dataset.expanded=String(expanded);
 };
 const sync=()=>{
  if(compact.matches){
   const hadDesktopFocus=document.activeElement===desktop;
   toggle.hidden=false;
   setExpanded(sidebar.contains(document.activeElement));
   desktop.hidden=true;
   if(hadDesktopFocus)toggle.focus({preventScroll:true});
  }else{
   const hadToggleFocus=document.activeElement===toggle;
   desktop.hidden=false;
   setExpanded(true);
   setDesktop(desktopExpanded);
   toggle.hidden=true;
   if(hadToggleFocus)desktop.focus({preventScroll:true});
  }
 };
 toggle.addEventListener("click",()=>{
  if(compact.matches)setExpanded(toggle.getAttribute("aria-expanded")!=="true");
 });
 desktop.addEventListener("click",()=>{if(!compact.matches)setDesktop(!desktopExpanded);});
 sidebar.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||!compact.matches||toggle.getAttribute("aria-expanded")!=="true")return;
  e.preventDefault();setExpanded(false);toggle.focus({preventScroll:true});
 });
 toggle.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&compact.matches&&toggle.getAttribute("aria-expanded")==="true"){e.preventDefault();setExpanded(false);}
 });
 // Runs after the existing delegated navigation handler; only collapse on a successful navigation.
 document.addEventListener("click",e=>{
  const button=e.target.closest?.("#workspace-navigation button[data-view]");
  if(!button||!compact.matches||button.getAttribute("aria-current")!=="page")return;
  setExpanded(false);window.scrollTo(0,0);$("#workspace").focus({preventScroll:true});
 });
 if(typeof compact.addEventListener==="function")compact.addEventListener("change",sync);
 else if(typeof compact.addListener==="function")compact.addListener(sync);
 sync();
}
render();
setupCompactNavigation();
})();