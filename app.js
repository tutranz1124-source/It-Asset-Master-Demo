"use strict";
(() => {
const M=DemoModel;
let reportSnapshot=null;
let state=M.create(),view="assets",selected=null,query="",site="All sites",queueFilter="All",journalFilter="All",activityFilter="All",error="";
const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const h=esc;
const staffName=id=>state.staff.find(s=>s.id===id)?.name||"Unassigned";
const asset=id=>state.assets.find(a=>a.id===id);
const fieldLabel=k=>({staffId:"Assigned user",name:"Device name",category:"Category",site:"Site",status:"Status"}[k]||k);
const value=(k,v)=>k==="staffId"?staffName(v):v||"—";
const time=v=>new Date(v).toLocaleString();
const pill=s=>'<span class="pill '+({"Available":"green","Checked Out":"blue","In Repair":"amber","Retired":"gray","Pending":"amber","Completed":"green","Discarded":"gray"}[s]||"gray")+'">'+h(s)+'</span>';
const opt=(v,label,current)=>'<option value="'+h(v)+'"'+(v===current?" selected":"")+'>'+h(label)+'</option>';
const button=(label,action,id="",style="")=>'<button type="button" class="btn '+style+'" data-action="'+action+'" data-id="'+h(id)+'">'+h(label)+'</button>';
const empty=message=>'<div class="empty">'+h(message)+'</div>';
const card=(label,n,detail)=>'<div class="metric"><span>'+h(label)+'</span><strong>'+h(n)+'</strong><small>'+h(detail)+'</small></div>';
const table=(headers,rows)=>'<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+h(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
const row=cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join("")+'</tr>';
const changes=cs=>cs.map(c=>'<div class="diff"><span>'+h(fieldLabel(c.field))+'</span><del>'+h(c.beforeLabel??value(c.field,c.before))+'</del><b>→</b><strong>'+h(c.afterLabel??value(c.field,c.after))+'</strong></div>').join("");
const matches=(...xs)=>xs.join(" ").toLowerCase().includes(query.toLowerCase().trim());
const inSite=a=>Boolean(a)&&(site==="All sites"||a.site===site);
const siteOptions=current=>["Demo Office A","Demo Office B"].map(s=>opt(s,s,current)).join("");
function openCreate(kind){
 const dlg=$("#create-dialog"),current=site==="All sites"?"Demo Office A":site;
 const isAsset=kind==="asset";
 $("#create-title").textContent=isAsset?"Register new asset":"Add fictional staff profile";
 $("#create-content").innerHTML='<form id="create-form" data-kind="'+kind+'"><p class="subtle">Demo only. Identifiers and email addresses are generated automatically. Do not enter real employee or device information.</p><div class="form-grid">'+
 (isAsset?'<label>Device name<input name="name" required maxlength="100" placeholder="Demo laptop"></label><label>Category<select name="category">'+M.categories.map(c=>opt(c,c,"Laptop")).join("")+'</select></label>':'<label>Fictional name<input name="name" required maxlength="80" placeholder="Demo Person"></label><label>Role<input name="role" required maxlength="80" placeholder="Designer"></label>')+
 '<label>Site<select name="site">'+siteOptions(current)+'</select></label>'+
 (isAsset?'<label>Assigned user<select name="staffId">'+opt("","Unassigned","")+state.staff.map(s=>opt(s.id,s.name+" · "+s.site,"")).join("")+'</select></label><label>Status<select name="status">'+M.statuses.map(s=>opt(s,s,"Available")).join("")+'</select></label>':'')+
 '</div>'+(isAsset?'<p class="subtle">Select the actual device site. Assigning a person does not move the device.</p><div data-evidence></div>':"")+'<p id="create-error" class="error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button class="btn primary" type="submit">'+(isAsset?"Register asset":"Create staff profile")+'</button></div></form>';
 if(isAsset)refreshEvidence($("#create-form"));
 dlg.showModal();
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
 else if(changed==="staffId"&&!person.value&&status.value==="Checked Out")status.value="Available";
 else if(changed==="status"&&(status.value==="Available"||status.value==="Retired"))person.value="";
 // Never infer physical site from staff selection; mismatched sites remain invalid.
}
function readEvidence(form){
 const input=Object.fromEntries(new FormData(form));
 for(const k of Object.keys(checkLabels))input[k]=input[k]==="on";
 return input;
}
function render(){
 $("#banner").textContent=state.assets.length?"Synthetic demo data • no production records":"Empty demo workspace • load fictional sample data";
 document.querySelectorAll("[data-view]").forEach(b=>{const active=b.dataset.view===view;b.setAttribute("aria-current",active?"page":"false");});
 $("#workspace").innerHTML=({assets:assetsView,staff:staffView,reconcile:reconcileView,queue:queueView,activity:activityView,fleet:fleetView,report:reportView}[view])();
 $("#notice").textContent=error;
 $("#search").value=query;$("#search").disabled=["report","fleet"].includes(view);$("#search").placeholder=$("#search").disabled?"Site-wide view":"Asset, person, status…";$("#site").value=site;
 renderDetail();
}
function assetsView(){
 const all=state.assets.filter(inSite),shown=all.filter(a=>matches(a.tag,a.name,a.category,a.site,a.status,staffName(a.staffId)));
 return '<div class="section-head"><div><h1>Asset Master</h1><p>Working inventory, linked staff and device history in one place.</p></div>'+'<div class="actions head-actions">'+button("Register asset","create-asset","","primary")+button("Export site inventory","export","","secondary")+'</div>'+'</div>'+
 '<div class="metrics">'+card("Total assets",all.length,"Current site selection")+card("Checked out",all.filter(a=>a.status==="Checked Out").length,"Assigned devices")+card("Available",all.filter(a=>a.status==="Available").length,"Ready for allocation")+card("In repair",all.filter(a=>a.status==="In Repair").length,"Requires attention")+'</div>'+
 '<section class="panel"><div class="panel-head"><h2>Asset inventory</h2><span class="subtle">'+shown.length+' / '+all.length+' devices</span></div>'+
 (shown.length?table(["Asset tag","Device","Category","Assigned user","Site","Status",""],shown.map(a=>row(['<span class="mono">'+h(a.tag)+'</span>','<strong>'+h(a.name)+'</strong>',h(a.category),h(staffName(a.staffId)),h(a.site),pill(a.status),button("Details","detail",a.id,"secondary")]))):empty("No assets in this view. Register a fictional device, load sample data or change filters."))+'</section>';
}
function staffView(){
 const shown=state.staff.filter(s=>inSite(s)&&matches(s.name,s.email,s.role,s.site));
 return '<div class="section-head"><div><h1>Staff Directory</h1><p>Find a person and inspect their linked devices without changing tabs.</p></div>'+button("Add staff","create-staff","","primary")+'</div><section class="panel">'+(shown.length?table(["Staff member","Role","Site","Assigned assets"],shown.map(s=>row(['<strong>'+h(s.name)+'</strong><small>'+h(s.email)+'</small>',h(s.role),h(s.site),state.assets.filter(a=>a.staffId===s.id).map(a=>button(a.tag+" · "+a.name,"detail",a.id,"secondary")).join(" ")||"None"]))):empty("No staff profiles in this view."))+'</section>';
}
function comparisonVisible(d){
 const records=[d.local,d.reference].filter(Boolean);
 return records.some(inSite)&&records.some(r=>matches(r.tag,r.name,r.site,staffName(r.staffId),d.kind,d.decision?.choice||""));
}
function reviewHistory(records){
 return records.length?'<details class="review-history"><summary>Decision history ('+records.length+')</summary>'+records.map(d=>'<div class="review-line"><strong>'+h(d.tag+" · "+d.choice)+'</strong><small>'+h(time(d.at))+'</small><p>'+h(d.reason)+'</p></div>').join("")+'</details>':"";
}
function reconcileView(){
 const ds=M.differences(state).filter(comparisonVisible);
 const history=state.decisions.filter(d=>comparisonVisible({local:d.local,reference:d.reference,kind:d.kind,decision:d}));
 const count=k=>ds.filter(d=>d.kind===k).length;
 const pendingOfficial=ds.filter(d=>d.decision?.choice==="Await Official Update").length;
 return '<div class="section-head"><div><h1>Reality vs. AssetTiger</h1><p>Compare, verify and record a decision. Neither source automatically overwrites the other.</p></div></div>'+
 '<div class="callout">'+(state.referenceAt?'Fictional reference snapshot: '+h(time(state.referenceAt))+' · No live connection or write-back.':'No reference snapshot loaded. Absence of a snapshot is not evidence of a missing device.')+'</div>'+
 '<div class="metrics">'+card("Different",count("Different"),"Matched identities with field differences")+card("Reality only",count("Reality only"),"Missing from reference")+card("Reference only",count("Reference only"),"Requires investigation")+card("Awaiting official update",pendingOfficial,"Still different; not resolved")+'</div>'+
 '<section class="panel"><div class="panel-head"><h2>Current comparison</h2><span>'+ds.length+' records</span></div>'+
 (ds.length?ds.map(d=>{const r=d.local||d.reference;
 const decision=d.decision?'<div class="review-note">'+pill(d.decision.choice)+'<p>'+h(d.decision.reason)+'</p><small>'+h(time(d.decision.at))+'</small></div>':"";
 const actions=d.pending?'<div class="callout">'+(d.stale?"Stale pending item — discard in Tiger Update.":"Pending review in Tiger Update.")+'</div>':'<div class="actions">'+button("Investigate","review-investigate",d.assetId,"secondary")+(d.local?button("Keep reality","review-keep",d.assetId,"secondary")+button("Await official update","review-await",d.assetId,"secondary"):"")+(d.kind==="Different"&&!d.authorityConflict?button("Stage reference","stage",d.assetId,"primary"):"")+'</div>';
 return '<article class="record"><div class="record-top"><div><strong>'+h(r.tag+" · "+r.name)+'</strong><small>'+h([d.local?.site,d.reference?.site].filter(Boolean).filter((v,i,x)=>x.indexOf(v)===i).join(" / "))+'</small></div>'+pill(d.kind)+'</div>'+
 (d.kind==="Different"?'<div class="diff-label"><span>Field</span><span>Reality</span><span></span><span>Reference</span></div>'+changes(d.changes):'<p class="note-text">'+h(d.kind==="Reality only"?"No matching reference record. Keep the local device; verify the official register.":"No matching local record. Verify identity and physical existence before registering anything.")+'</p>')+(d.authorityConflict?'<div class="callout">Staff Directory owns this assignment. Reference correction is blocked; investigate or retain reality.</div>':"")+decision+actions+'</article>';
 }).join(""):empty(state.referenceAt?"No differences in this view.":"Load the fictional sample scenario to compare a reference."))+'</section>'+reviewHistory(history);
}
function queueView(){
 const list=state.queue.filter(q=>(queueFilter==="All"||q.status===queueFilter)&&comparisonVisible({local:asset(q.assetId)||q.baseline,reference:q.reference,kind:q.status}));
 return '<div class="section-head"><div><h1>Tiger Update</h1><p>Apply verified reference corrections to the working inventory only. This is not an external approval or write-back.</p></div></div><div class="tabs">'+["All","Pending","Completed","Discarded"].map(s=>'<button class="btn '+(s===queueFilter?"active":"secondary")+'" data-action="queue-filter" data-id="'+s+'">'+s+'</button>').join("")+'</div><section class="panel">'+(list.length?list.map(q=>{
 const r=asset(q.assetId)||q.baseline,d=M.differences(state).find(x=>x.assetId===q.assetId),stale=q.status==="Pending"&&(!d||d.signature!==q.signature);
 return '<article class="record"><div class="record-top"><div><strong>'+h(r.tag+" · "+r.name)+'</strong><small>'+h(time(q.at))+'</small></div>'+pill(q.status)+'</div>'+changes(q.changes)+'<p class="note-text">Staging reason: '+h(q.reason)+'</p>'+(q.resolutionReason?'<p class="note-text">Decision: '+h(q.resolutionReason)+'</p><small>'+h(time(q.resolvedAt))+'</small>':"")+(stale?'<div class="callout">Stale comparison. Discard and review again.</div>':"")+(q.status==="Pending"?'<div class="actions">'+button("Discard","discard",q.id,"secondary")+(!stale?button("Verify & apply","apply",q.id,"primary"):"")+'</div>':"")+'</article>';
 }).join(""):empty("No review items. Stage a matched difference from Reconciliation."))+'</section>';
}
function openReview(action,id){
 const labels={stage:"Stage reference correction",apply:"Verify and apply reference correction",discard:"Discard staged correction","review-keep":"Keep operational reality","review-await":"Await official update","review-investigate":"Investigate difference"};
 $("#create-title").textContent=labels[action];
 const queued=action==="apply"?state.queue.find(q=>q.id===id):null;
 const current=queued?asset(queued.assetId):null;
 const proof=current?evidenceFields(current,{...current,...Object.fromEntries(queued.changes.map(c=>[c.field,c.after]))},false,false):"";
 $("#create-content").innerHTML='<form id="review-form" data-action="'+h(action)+'" data-id="'+h(id)+'"><p class="subtle">Record why this decision is appropriate. This demo does not contact managers or update AssetTiger.</p><label class="review-reason">Reason / evidence<textarea name="reason" required minlength="5" maxlength="500" rows="4" placeholder="Fictional verification or follow-up reason"></textarea></label>'+(action==="apply"?'<label class="verify-check"><input type="checkbox" name="verified" required> I verified these fictional values against the actual device and assignment.</label>'+proof:"")+'<p id="review-error" class="error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button type="submit" class="btn primary">Record decision</button></div></form>';
 $("#create-dialog").showModal();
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
 return '<article class="event"><div class="record-top"><span class="pill '+(["Note","Correction"].includes(e.type)?"blue":e.type==="Review"?"amber":"green")+'">'+h(e.type)+'</span><small>'+h(time(e.at))+'</small></div>'+
 (includeAsset?(current?button(title,"detail",current.id,"secondary"):'<strong>'+h(title)+'</strong>'):"")+
 (e.scope?'<span class="journal-scope">'+h(e.scope==="Assignment"?"Assignment note":"Device note")+'</span>':"")+
 (e.session?'<strong class="session">'+h(e.session)+'</strong>':"")+
 (contextLine?'<small>At time of record: '+h(contextLine)+'</small>':"")+
 '<p class="note-text">'+h(e.detail)+'</p>'+
 (original?'<small>Correction to '+h(time(original.at))+' · original retained</small>':"")+
 '<small>'+h(e.source+" · "+e.actor)+'</small>'+
 (e.operation?'<small>'+h(e.operation)+'</small>':"")+
 (e.confirmed?.length?'<small>Confirmed: '+h(e.confirmed.map(k=>checkLabels[k]||k).join("; "))+'</small>':"")+changes(e.changes)+
 (!includeAsset&&current&&["Note","Correction"].includes(e.type)?'<div class="actions">'+button("Add correction","correct-note",e.id,"secondary")+'</div>':"")+'</article>';
}
function activityView(){
 const es=state.events.filter(e=>eventVisible(e)&&(activityFilter==="All"||eventKind(e)===activityFilter));
 return '<div class="section-head"><div><h1>Activity Log</h1><p>Recorded operations, journal entries and review decisions. Filter using the site at the time of the event.</p></div>'+button("Export audit","export-audit","","secondary")+'</div>'+
 '<div class="tabs">'+["All","Note","Change","Created","Review","Staff"].map(k=>button(k==="Note"?"Notes":k==="Change"?"Changes":k,"activity-filter",k,k===activityFilter?"active":"secondary")).join("")+'</div><section class="panel">'+(es.length?es.map(e=>eventCard(e,true)).join(""):empty("No recorded activity in this view."))+'</section>';
}
function openCorrection(id){
 const prior=state.events.find(e=>e.id===id&&e.assetId===selected&&["Note","Correction"].includes(e.type));
 if(!prior)throw Error("Note not found for this device.");
 $("#create-title").textContent="Add journal correction";
 $("#create-content").innerHTML='<form id="correction-form" data-id="'+h(id)+'"><p class="subtle">Original note is retained. The correction inherits its original scope and assignment context.</p><div class="review-note"><strong>'+h(prior.session)+'</strong><small>'+h(time(prior.at))+'</small><p>'+h(prior.detail)+'</p></div><label class="review-reason">Correction<textarea name="detail" rows="4" required maxlength="1000"></textarea></label><p id="correction-error" class="error" role="alert"></p><div class="actions">'+button("Cancel","close-create","","secondary")+'<button class="btn primary" type="submit">Add correction</button></div></form>';
 $("#create-dialog").showModal();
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
 return '<div class="section-head"><div><h1>Operational Reporting</h1><p>Current inventory, outstanding discrepancies and recorded changes.</p></div>'+button("Export report","export-report","","primary")+'</div>'+scope+
 '<div class="metrics">'+card("Total inventory",c.total,"Actual device site")+card("Ready for allocation",c.available,"Available only")+card("Assigned devices",c.assigned,"Includes assigned repair devices")+card("In repair",c.inRepair,c.repairWithAssignee+" still assigned")+'</div>'+
 '<section class="panel"><div class="panel-head"><h2>Inventory by operational status</h2></div>'+table(["Status","Devices"],summaryRows.map(([label,n])=>row([pill(label),h(n)])))+'</section>'+
 '<section class="panel report-panel"><div class="panel-head"><h2>Reference alignment</h2></div>'+comparison+issues+'</section>'+
 '<section class="panel"><div class="panel-head"><h2>Pending Tiger Update</h2><span>'+report.queue.pending+' pending · '+report.queue.stale+' stale</span></div>'+(report.queue.items.length?table(["Asset tag","Staged at","State","Reason"],report.queue.items.map(q=>row([h(q.tag),h(time(q.at)),pill(q.stale?"Stale":"Pending"),h(q.reason)]))):empty("No pending items in this site scope."))+'</section>'+
 '<section class="panel"><div class="panel-head"><h2>Recent recorded activity</h2><span>'+report.activity.shown+' of '+report.activity.total+' events</span></div>'+(report.activity.recent.length?report.activity.recent.map(e=>eventCard(e,true)).join(""):empty("No recorded activity."))+'</section>'+
 '<div class="callout">Physical health and confirmed service-life plans: not assessed by this demo. No replacement or upgrade forecasts are inferred from inventory status.</div>';
}
function exportReport(){
 if(!reportSnapshot||view!=="report")return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(reportSnapshot,null,2)],{type:"application/json"}));
 const link=document.createElement("a");link.href=url;link.download="synthetic-operational-report.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function fleetView(){const all=state.assets.filter(inSite);return '<div class="section-head"><div><h1>Fleet Intelligence</h1><p>Demo inventory distribution. No physical health measurements or confirmed service-life plans are supplied.</p></div></div><div class="metrics">'+card("Computers",all.filter(a=>["Laptop","Mac Computer","PC"].includes(a.category)).length,"Laptop, Mac and PC")+card("Monitors",all.filter(a=>a.category==="Monitor").length,"Display equipment")+card("Audio",all.filter(a=>a.category==="Audio Equipment").length,"Audio equipment")+card("Health","Unknown","No measurement evidence")+'</div><section class="panel"><div class="panel-head"><h2>Category distribution</h2></div>'+M.categories.map(c=>{const n=all.filter(a=>a.category===c).length;return '<div class="bar-row"><span>'+h(c)+'</span><div class="bar"><i style="width:'+(all.length?n/all.length*100:0)+'%"></i></div><strong>'+n+'</strong></div>';}).join("")+'<div class="callout">Lifecycle and health scoring are not simulated. The full internal system has additional evaluation and planning logic.</div></section>'}
function renderDetail(){
 const dlg=$("#detail");if(!selected){if(dlg.open)dlg.close();return;}
 const a=asset(selected);if(!a){selected=null;if(dlg.open)dlg.close();return;}
 const s=state.staff.find(s=>s.id===a.staffId);
 const events=state.events.filter(e=>e.assetId===a.id&&(journalFilter==="All"||eventKind(e)===journalFilter));
 $("#detail-content").innerHTML='<div class="detail-title"><div><span class="mono">'+h(a.tag)+'</span><h2 id="detail-title">'+h(a.name)+'</h2>'+pill(a.status)+'</div>'+button("Close","close","","secondary")+'</div>'+
 '<section class="detail-box"><h3>Assignment & Workload</h3><p class="subtle">'+(a.directoryOwned?"Staff Directory-owned assignment · external reference cannot replace the linked staff or site.":"Local demo assignment · staff identity remains validated.")+'</p><div class="kv"><span>Assigned user</span><strong>'+h(staffName(a.staffId))+'</strong><span>Staff email</span><strong>'+h(s?.email||"—")+'</strong><span>Directory role</span><strong>'+h(s?.role||"Not assigned")+'</strong><span>Site</span><strong>'+h(a.site)+'</strong></div></section>'+
 '<section class="detail-box"><h3>Device information</h3><form id="edit-form"><div class="form-grid"><label>Device name<input name="name" required maxlength="100" value="'+h(a.name)+'"></label><label>Category<select name="category">'+M.categories.map(c=>opt(c,c,a.category)).join("")+'</select></label><label>Site<select name="site">'+["Demo Office A","Demo Office B"].map(c=>opt(c,c,a.site)).join("")+'</select></label><label>Assigned user<select name="staffId">'+opt("","Unassigned",a.staffId)+state.staff.map(s=>opt(s.id,s.name+" · "+s.site,a.staffId)).join("")+'</select></label><label>Status<select name="status">'+M.statuses.map(s=>opt(s,s,a.status)).join("")+'</select></label></div><p class="subtle">Confirm the physical site and custody before changing assignment or status.</p><div data-evidence></div><p id="edit-error" class="error" role="alert"></p><div class="actions"><button type="submit" class="btn primary">Save changes</button></div></form><small>Changes are automatically recorded in the Device Journal and Activity Log.</small></section>'+
 '<section class="detail-box"><h3>Device Health & Planning</h3><div class="kv"><span>RAM</span><strong>'+h(a.ram||"Not recorded")+'</strong><span>Storage</span><strong>'+h(a.storage||"Not recorded")+'</strong><span>Physical condition</span><strong>Unknown</strong><span>Service-life plan</span><strong>Not confirmed</strong></div></section>'+
 '<section class="detail-box"><h3>Device Journal</h3><p class="subtle">Notes record observations. Changes are logged automatically; assignment notes keep the original staff context.</p><form id="note-form"><label>Scope<select name="scope"><option>Device</option>'+(s?'<option>Assignment</option>':"")+'</select></label><label>Session<input name="session" placeholder="e.g. Monthly inspection" required maxlength="80"></label><label>Note<textarea name="detail" rows="3" required maxlength="1000" placeholder="Use fictional information only"></textarea></label><div class="actions"><button type="submit" class="btn primary">Add timestamped note</button></div></form><div class="tabs">'+["All","Note","Change","Created","Review"].map(s=>button(s==="Note"?"Notes":s==="Change"?"Changes":s,"journal-filter",s,s===journalFilter?"active":"secondary")).join("")+'</div>'+(events.length?events.map(e=>eventCard(e)).join(""):empty("No journal entries."))+'</section><p id="detail-error" role="alert" class="error">'+h(error)+'</p>';
 refreshEvidence($("#edit-form"));
 if(!dlg.open)dlg.showModal();
}
function reset(sample){state=M.create(sample);view="assets";selected=null;site="All sites";query="";queueFilter="All";journalFilter="All";activityFilter="All";render()}
function exportSummary(){const report={demo:true,generatedAt:new Date().toISOString(),site,scope:"All inventory at selected actual site, independent of search",assets:state.assets.filter(inSite).map(a=>({tag:a.tag,device:a.name,category:a.category,status:a.status,site:a.site,assignedUser:staffName(a.staffId)}))};const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="synthetic-asset-summary.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 const a=b.dataset.action,id=b.dataset.id;
 if(!a&&!b.dataset.view)return;error="";
 try{
 if(b.dataset.view){view=b.dataset.view;query="";render();return;}
 switch(a){
 case "detail":selected=id;journalFilter="All";break;
 case "create-asset":openCreate("asset");return;
 case "create-staff":openCreate("staff");return;
 case "close-create":$("#create-dialog").close();return;
 case "close":selected=null;break;
 case "stage":case "apply":case "discard":case "review-keep":case "review-await":case "review-investigate":openReview(a,id);return;
 case "queue-filter":queueFilter=id;break;
 case "journal-filter":journalFilter=id;break;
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
 if(!["edit-form","note-form","create-form","review-form","correction-form"].includes(e.target.id))return;e.preventDefault();error="";
 if(e.target.id==="correction-form"){
   try{const data=Object.fromEntries(new FormData(e.target));M.correctNote(state,selected,e.target.dataset.id,data.detail);$("#create-dialog").close();journalFilter="Note";render();}
   catch(err){$("#correction-error").textContent=err.message;}
   return;
 }
 if(e.target.id==="review-form"){
   try{
     const input=readEvidence(e.target),action=e.target.dataset.action,id=e.target.dataset.id;
     if(action==="stage")M.stage(state,id,input.reason);
     else if(action==="apply"||action==="discard")M.decide(state,id,action==="apply",input.reason,input.verified==="on",input);
     else M.review(state,id,{"review-keep":"Keep Reality","review-await":"Await Official Update","review-investigate":"Investigate"}[action],input.reason);
     $("#create-dialog").close();render();
   }catch(err){$("#review-error").textContent=err.message;}
   return;
 }
 if(e.target.id==="create-form"){
   try{
     const input=readEvidence(e.target);
     const isAsset=e.target.dataset.kind==="asset";
     if(isAsset)M.addAsset(state,input);else M.addStaff(state,input);
     $("#create-dialog").close();query="";site=input.site;render();
   }catch(err){$("#create-error").textContent=err.message;}
   return;
 }
 try{const data=Object.fromEntries(new FormData(e.target));if(e.target.id==="edit-form")M.edit(state,selected,data,"Local edit",readEvidence(e.target));else {M.note(state,selected,data.session,data.detail,data.scope);journalFilter="Note";}render();}
 catch(err){error=err.message;$(e.target.id==="edit-form"?"#edit-error":"#detail-error").textContent=error;}
});
document.addEventListener("change",e=>{
 const form=e.target.closest("form");
 if(form&&["edit-form","create-form"].includes(form.id)&&["staffId","status","site","category"].includes(e.target.name)){syncAssignment(form,e.target.name);refreshEvidence(form);}
});
$("#search").addEventListener("input",e=>{query=e.target.value;$("#workspace").innerHTML=({assets:assetsView,staff:staffView,reconcile:reconcileView,queue:queueView,activity:activityView,fleet:fleetView,report:reportView}[view])()});
$("#site").addEventListener("change",e=>{site=e.target.value;render()});
$("#detail").addEventListener("close",()=>{selected=null;error="";});
render();
})();