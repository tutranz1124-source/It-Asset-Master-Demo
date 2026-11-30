/* Browser-only demo model. Synthetic fixtures; no server, network or persistent storage. */
const DemoModel = (() => {
  "use strict";
  const statuses = ["Available","Checked Out","In Repair","Retired"];
  const categories = ["Laptop","Mac Computer","PC","Monitor","Audio Equipment"];
  const fields = ["name","category","site","staffId","status"];
  let seq = 0;
  const id = prefix => prefix + "-" + (++seq);
  const copy = x => JSON.parse(JSON.stringify(x));
  const stamp = () => new Date().toISOString();
  // Store historical values, not pointers to mutable inventory or staff profiles.
  const freezeDeep=v=>{
    if(v&&typeof v==="object"&&!Object.isFrozen(v)){Object.values(v).forEach(freezeDeep);Object.freeze(v);}
    return v;
  };
  function context(state,a){
    if(!a)return null;
    const p=state.staff.find(s=>s.id===a.staffId);
    return {id:a.id,tag:a.tag,name:a.name,site:a.site,category:a.category,status:a.status,staffId:a.staffId||"",staffName:p?.name||"Unassigned",staffEmail:p?.email||"",staffRole:p?.role||""};
  }
  function event(state, assetId, type, detail, changes = [], session = "", meta = {}) {
    const current=state.assets.find(a=>a.id===assetId);
    const record=copy({id:id("event"),assetId,type,detail,changes:changes.map(c=>c.field==="staffId"?{...c,beforeLabel:state.staff.find(p=>p.id===c.before)?.name||"Unassigned",afterLabel:state.staff.find(p=>p.id===c.after)?.name||"Unassigned"}:c),session,at:stamp(),actor:"Demo operator",source:"Local demo",context:context(state,current),...meta});
    state.events.unshift(freezeDeep(record));
    return record;
  }
  function create(sample = true) {
    const state = {assets:[],staff:[],reference:[],events:[],queue:[],decisions:[],referenceAt:null};
    if (!sample) return state;
    state.staff = [
      {
        "id": "DEMO-EMP-001",
        "name": "Alex Example",
        "email": "demo-001@example.invalid",
        "role": "Designer",
        "site": "Demo Office A"
      },
      {
        "id": "DEMO-EMP-002",
        "name": "Morgan Example",
        "email": "demo-002@example.invalid",
        "role": "3D Designer",
        "site": "Demo Office A"
      },
      {
        "id": "DEMO-EMP-003",
        "name": "Riley Example",
        "email": "demo-003@example.invalid",
        "role": "QA / Traffic",
        "site": "Demo Office B"
      },
      {
        "id": "DEMO-EMP-004",
        "name": "Casey Example",
        "email": "demo-004@example.invalid",
        "role": "Admin",
        "site": "Demo Office B"
      },
      {
        "id": "DEMO-EMP-005",
        "name": "Jordan Example",
        "email": "demo-005@example.invalid",
        "role": "Art Director",
        "site": "Demo Office A"
      },
      {
        "id": "DEMO-EMP-006",
        "name": "Taylor Example",
        "email": "demo-006@example.invalid",
        "role": "Retoucher",
        "site": "Demo Office A"
      },
      {
        "id": "DEMO-EMP-007",
        "name": "Avery Example",
        "email": "demo-007@example.invalid",
        "role": "Designer",
        "site": "Demo Office A"
      },
      {
        "id": "DEMO-EMP-008",
        "name": "Jamie Example",
        "email": "demo-008@example.invalid",
        "role": "UGC",
        "site": "Demo Office B"
      },
      {
        "id": "DEMO-EMP-009",
        "name": "Drew Example",
        "email": "demo-009@example.invalid",
        "role": "QA / Traffic",
        "site": "Demo Office B"
      },
      {
        "id": "DEMO-EMP-010",
        "name": "Quinn Example",
        "email": "demo-010@example.invalid",
        "role": "3D Designer",
        "site": "Demo Office B"
      },
      {
        "id": "DEMO-EMP-011",
        "name": "Cameron Example",
        "email": "demo-011@example.invalid",
        "role": "Admin",
        "site": "Demo Office B"
      },
      {
        "id": "DEMO-EMP-012",
        "name": "Robin Example",
        "email": "demo-012@example.invalid",
        "role": "Intern",
        "site": "Demo Office A"
      }
    ];
    state.assets = [
      {
        "id": "DEMO-ASSET-001",
        "tag": "DEMO-001",
        "name": "Studio laptop",
        "category": "Laptop",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-001",
        "status": "Checked Out",
        "ram": "16 GB",
        "storage": "512 GB"
      },
      {
        "id": "DEMO-ASSET-002",
        "tag": "DEMO-002",
        "name": "Creative workstation",
        "category": "PC",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-002",
        "status": "Checked Out",
        "ram": "32 GB",
        "storage": "1 TB"
      },
      {
        "id": "DEMO-ASSET-003",
        "tag": "DEMO-003",
        "name": "External display",
        "category": "Monitor",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-001",
        "status": "Checked Out",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-004",
        "tag": "DEMO-004",
        "name": "Spare laptop",
        "category": "Laptop",
        "site": "Demo Office A",
        "staffId": "",
        "status": "Available",
        "ram": "16 GB",
        "storage": "256 GB"
      },
      {
        "id": "DEMO-ASSET-005",
        "tag": "DEMO-005",
        "name": "Studio Mac",
        "category": "Mac Computer",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-003",
        "status": "Checked Out",
        "ram": "16 GB",
        "storage": "512 GB"
      },
      {
        "id": "DEMO-ASSET-006",
        "tag": "DEMO-006",
        "name": "USB headset",
        "category": "Audio Equipment",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-004",
        "status": "Checked Out",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-007",
        "tag": "DEMO-007",
        "name": "Repair laptop",
        "category": "Laptop",
        "site": "Demo Office B",
        "staffId": "",
        "status": "In Repair",
        "ram": "8 GB",
        "storage": "256 GB"
      },
      {
        "id": "DEMO-ASSET-008",
        "tag": "DEMO-008",
        "name": "Spare display",
        "category": "Monitor",
        "site": "Demo Office B",
        "staffId": "",
        "status": "Available",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-009",
        "tag": "DEMO-009",
        "name": "Art direction workstation",
        "category": "PC",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-005",
        "status": "Checked Out",
        "ram": "64 GB",
        "storage": "2 TB"
      },
      {
        "id": "DEMO-ASSET-010",
        "tag": "DEMO-010",
        "name": "Retouching laptop",
        "category": "Laptop",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-006",
        "status": "Checked Out",
        "ram": "32 GB",
        "storage": "1 TB"
      },
      {
        "id": "DEMO-ASSET-011",
        "tag": "DEMO-011",
        "name": "Colour reference display",
        "category": "Monitor",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-006",
        "status": "Checked Out",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-012",
        "tag": "DEMO-012",
        "name": "Design laptop",
        "category": "Laptop",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-007",
        "status": "Checked Out",
        "ram": "16 GB",
        "storage": "512 GB"
      },
      {
        "id": "DEMO-ASSET-013",
        "tag": "DEMO-013",
        "name": "Media notebook",
        "category": "Laptop",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-008",
        "status": "Checked Out",
        "ram": "16 GB",
        "storage": "512 GB"
      },
      {
        "id": "DEMO-ASSET-014",
        "tag": "DEMO-014",
        "name": "Traffic laptop",
        "category": "Laptop",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-009",
        "status": "Checked Out",
        "ram": "8 GB",
        "storage": "256 GB"
      },
      {
        "id": "DEMO-ASSET-015",
        "tag": "DEMO-015",
        "name": "3D rendering PC",
        "category": "PC",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-010",
        "status": "Checked Out",
        "ram": "64 GB",
        "storage": "2 TB"
      },
      {
        "id": "DEMO-ASSET-016",
        "tag": "DEMO-016",
        "name": "Admin laptop",
        "category": "Laptop",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-011",
        "status": "Checked Out",
        "ram": "16 GB",
        "storage": "512 GB"
      },
      {
        "id": "DEMO-ASSET-017",
        "tag": "DEMO-017",
        "name": "Training notebook",
        "category": "Laptop",
        "site": "Demo Office A",
        "staffId": "DEMO-EMP-012",
        "status": "Checked Out",
        "ram": "8 GB",
        "storage": "256 GB"
      },
      {
        "id": "DEMO-ASSET-018",
        "tag": "DEMO-018",
        "name": "Studio display",
        "category": "Monitor",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-010",
        "status": "Checked Out",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-019",
        "tag": "DEMO-019",
        "name": "Spare headset",
        "category": "Audio Equipment",
        "site": "Demo Office A",
        "staffId": "",
        "status": "Available",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-020",
        "tag": "DEMO-020",
        "name": "Spare Mac",
        "category": "Mac Computer",
        "site": "Demo Office A",
        "staffId": "",
        "status": "Available",
        "ram": "16 GB",
        "storage": "512 GB"
      },
      {
        "id": "DEMO-ASSET-021",
        "tag": "DEMO-021",
        "name": "Retired notebook",
        "category": "Laptop",
        "site": "Demo Office B",
        "staffId": "",
        "status": "Retired",
        "ram": "8 GB",
        "storage": "128 GB"
      },
      {
        "id": "DEMO-ASSET-022",
        "tag": "DEMO-022",
        "name": "Repair display",
        "category": "Monitor",
        "site": "Demo Office A",
        "staffId": "",
        "status": "In Repair",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-023",
        "tag": "DEMO-023",
        "name": "Editing headset",
        "category": "Audio Equipment",
        "site": "Demo Office B",
        "staffId": "DEMO-EMP-008",
        "status": "Checked Out",
        "ram": "",
        "storage": ""
      },
      {
        "id": "DEMO-ASSET-024",
        "tag": "DEMO-024",
        "name": "Spare workstation",
        "category": "PC",
        "site": "Demo Office B",
        "staffId": "",
        "status": "Available",
        "ram": "32 GB",
        "storage": "1 TB"
      }
    ];
    // Revision is local metadata; the directory authority marker represents a confirmed link.
    state.assets.forEach(a=>{a.revision=1;a.directoryOwned=false;});
    state.assets.find(a=>a.tag==="DEMO-012").directoryOwned=true;
    state.referenceAt=stamp();
    state.reference=copy(state.assets);
    // Fictional verified reference differences; never overwrite local records automatically.
    Object.assign(state.reference[3],{staffId:"DEMO-EMP-004",status:"Checked Out",site:"Demo Office B"});
    state.reference[6].status="Available";
    state.reference[11].name="Design laptop — verified model";
    state.reference[11].staffId="DEMO-EMP-001"; // Intentional conflict with directory-owned assignment.
    state.reference[21].status="Available";
    state.reference[23].name="Spare workstation — verified model";
    note(state,state.assets[0].id,"Inspection","Example: checked display and keyboard; no issues observed.");
    note(state,state.assets[0].id,"Follow-up","Example: user requested a follow-up on storage capacity.","Assignment");
    note(state,state.assets[6].id,"Repair follow-up","Example: waiting for a replacement part.");
    note(state,state.assets[9].id,"Workload review","Example: review memory requirements before next workload change.","Assignment");
    note(state,state.assets[20].id,"Retirement","Example: retired device awaiting fictional disposal review.");
    event(state,state.assets[14].id,"Change","Example: workstation allocation confirmed",[{field:"staffId",before:"",after:"DEMO-EMP-010"},{field:"status",before:"Available",after:"Checked Out"}]);
    event(state,state.assets[10].id,"Change","Example: display assignment confirmed",[{field:"staffId",before:"",after:"DEMO-EMP-006"},{field:"status",before:"Available",after:"Checked Out"}]);
    // Deliberate one-sided records, after matched sample differences are configured.
    state.reference=state.reference.filter(a=>a.tag!=="DEMO-019");
    state.reference.push({id:"DEMO-REF-001",tag:"DEMO-REF-001",name:"Reference-only display",category:"Monitor",site:"Demo Office B",staffId:"",status:"Available",ram:"",storage:""});
    stage(state,state.assets[6].id,"Example: reference correction awaiting physical verification.");
    return state;
  }
  function get(state, assetId) {
    const a=state.assets.find(x=>x.id===assetId);
    if(!a)throw new Error("Asset no longer exists.");
    return a;
  }
  function normalize(state,a,patch) {
    const n={...a};
    for(const k of fields)if(Object.hasOwn(patch,k))n[k]=String(patch[k]).trim();
    if(!n.name||n.name.length>100)throw new Error("Enter a device name (1–100 characters).");
    if(!categories.includes(n.category)||!statuses.includes(n.status))throw new Error("Invalid category or status.");
    if(!["Demo Office A","Demo Office B"].includes(n.site))throw new Error("Choose a demo site.");
    const staff=state.staff.find(s=>s.id===n.staffId);
    if(n.staffId&&!staff)throw new Error("Choose a known demo staff profile.");
    if(n.staffId&&staff.site!==n.site)throw new Error("Asset and staff must belong to the same demo site.");
    if(n.status==="Checked Out"&&!n.staffId)throw new Error("Checked Out requires an assigned staff member.");
    if(n.status==="Available"&&n.staffId)throw new Error("Available devices must be unassigned.");
    if(n.status==="Retired"&&n.staffId)throw new Error("Retired devices must be unassigned.");
    return n;
  }
  function nextDemoNumber(items,prefix,key) {
    const max=items.reduce((n,item)=>{
      const v=String(item[key]);
      return v.startsWith(prefix)&&/^\d+$/.test(v.slice(prefix.length))?Math.max(n,Number(v.slice(prefix.length))):n;
    },0);
    return String(max+1).padStart(3,"0");
  }
  function addStaff(state,input) {
    const name=String(input.name??"").trim(),role=String(input.role??"").trim(),site=String(input.site??"");
    if(!name||name.length>80||!role||role.length>80)throw new Error("Enter a fictional name and role (1–80 characters).");
    if(!["Demo Office A","Demo Office B"].includes(site))throw new Error("Choose a demo site.");
    const n=nextDemoNumber(state.staff,"DEMO-EMP-","id");
    const s={id:"DEMO-EMP-"+n,name,email:"demo-"+n+"@example.invalid",role,site};
    state.staff.push(s);
    event(state,null,"Staff","New fictional staff profile registered",[],"",{context:{id:s.id,name:s.name,site:s.site,staffEmail:s.email,staffRole:s.role},source:"Staff Directory"});
    return s;
  }
  function addAsset(state,input) {
    const n=nextDemoNumber(state.assets,"DEMO-ASSET-","id");
    const initial={id:"DEMO-ASSET-"+n,tag:"DEMO-"+n,name:"",category:"Laptop",site:"Demo Office A",staffId:"",status:"Available",ram:"",storage:"",revision:1,directoryOwned:false};
    const a=normalize(state,initial,input);
    const evidence=operationEvidence(initial,a,input,true);
    state.assets.push(a);
    event(state,a.id,"Created",evidence.reason||"New demo asset registered",fields.map(field=>({field,before:"",after:a[field]})),"",{source:"Asset Master",operation:evidence.operation,confirmed:evidence.confirmed,beforeContext:null,afterContext:context(state,a)});
    return a;
  }
  // A status label alone is not evidence of receipt, readiness or handover.
  // Both manual edits and accepted reference corrections use these rules.
  function requiredChecks(before,after,creating=false){
    const checks=[];
    const assigned=Boolean(after.staffId),wasAssigned=Boolean(before.staffId);
    const changedPerson=before.staffId!==after.staffId;
    if(!creating&&wasAssigned&&changedPerson)checks.push("recovered");
    if(assigned&&(creating||changedPerson||before.status==="In Repair"&&after.status==="Checked Out"))checks.push("handover");
    if(after.status==="Available"&&(creating||before.status!=="Available"))checks.push("ready");
    if(!creating&&before.site!==after.site)checks.push("transfer");
    if(after.status==="Retired"&&(creating||before.status!=="Retired"))checks.push("retirement");
    if(!creating&&before.status==="Retired"&&after.status!=="Retired")checks.push("reactivation");
    if(after.status==="In Repair"&&(creating||before.status!=="In Repair"))checks.push("repair");
    return checks;
  }
  function operationEvidence(before,after,input,creating=false){
    const checks=requiredChecks(before,after,creating);
    const changed=fields.filter(k=>before[k]!==after[k]);
    const sensitive=checks.length>0||!creating&&changed.some(k=>["staffId","status","site","category"].includes(k));
    const reason=sensitive?rationale(input.reason):String(input.reason??"").trim().slice(0,500);
    const confirmed=checks.filter(k=>input[k]===true);
    if(confirmed.length!==checks.length)throw new Error("Confirm the required operational checks: "+checks.filter(k=>!confirmed.includes(k)).join(", ")+".");
    return {reason,confirmed,operation:creating?"Registration":checks.length?checks.join(" / "):"Record correction"};
  }
  function edit(state,assetId,patch,source="Local edit",evidence={}){
    const a=get(state,assetId),n=normalize(state,a,patch);
    const changes=fields.filter(k=>a[k]!==n[k]).map(k=>({field:k,before:a[k],after:n[k]}));
    if(!changes.length)return false;
    const proof=operationEvidence(a,n,evidence);
    const beforeContext=context(state,a);
    Object.assign(a,n,{revision:(a.revision||1)+1});
    event(state,a.id,"Change",proof.reason||"Record correction",changes,"",{source,operation:proof.operation,confirmed:proof.confirmed,beforeContext,afterContext:context(state,a)});
    return true;
  }
  function note(state,assetId,session,detail,scope="Device"){
    const a=get(state,assetId);
    session=String(session??"").trim();detail=String(detail??"").trim();
    if(!session||session.length>80||!detail||detail.length>1000)throw new Error("Enter a session title and note (up to 80 / 1,000 characters).");
    if(!["Device","Assignment"].includes(scope))throw new Error("Invalid note scope.");
    if(scope==="Assignment"&&!a.staffId)throw new Error("Assignment notes require an assigned staff member.");
    return event(state,assetId,"Note",detail,[],session,{scope,source:"Device Journal"});
  }
  function correctNote(state,assetId,noteId,detail){
    get(state,assetId);
    const prior=state.events.find(e=>e.id===noteId&&e.assetId===assetId&&["Note","Correction"].includes(e.type));
    if(!prior)throw new Error("Original note not found for this device.");
    detail=String(detail??"").trim();
    if(!detail||detail.length>1000)throw new Error("Enter a correction (1–1,000 characters).");
    return event(state,assetId,"Correction",detail,[],prior.session,{scope:prior.scope||"Device",source:"Device Journal",corrects:prior.id,rootNoteId:prior.rootNoteId||prior.id,context:prior.context,recordedContext:context(state,get(state,assetId))});
  }
  const snapshot=a=>a?{id:a.id,tag:a.tag,revision:a.revision??null,directoryOwned:Boolean(a.directoryOwned),...Object.fromEntries(fields.map(k=>[k,a[k]]))}:null;
  const signature=(state,a,r)=>JSON.stringify([state.referenceAt,snapshot(a),snapshot(r)]);
  function rationale(v){
    const s=String(v??"").trim();
    if(s.length<5||s.length>500)throw new Error("Enter a meaningful reason (5–500 characters).");
    return s;
  }
  function authorityConflict(local,reference){
    return Boolean(local?.directoryOwned&&reference&&(local.staffId!==reference.staffId||local.site!==reference.site));
  }
  function differences(state) {
    if(!state.referenceAt)return [];
    const ids=new Set([...state.assets.map(a=>a.id),...state.reference.map(a=>a.id)]);
    return [...ids].flatMap(assetId=>{
      const local=state.assets.find(a=>a.id===assetId)||null;
      const reference=state.reference.find(a=>a.id===assetId)||null;
      const kind=!local?"Reference only":!reference?"Reality only":"Different";
      const changes=local&&reference?fields.filter(k=>local[k]!==reference[k]).map(k=>({field:k,before:local[k],after:reference[k]})):[];
      if(kind==="Different"&&!changes.length)return [];
      const sig=signature(state,local,reference);
      const decision=state.decisions.find(d=>d.assetId===assetId&&d.signature===sig)||null;
      const pending=state.queue.find(q=>q.assetId===assetId&&q.status==="Pending")||null;
      return [{assetId,local,reference,kind,changes,signature:sig,decision,pending,authorityConflict:authorityConflict(local,reference),stale:Boolean(pending&&pending.signature!==sig)}];
    });
  }
  function findDifference(state,assetId){
    const d=differences(state).find(x=>x.assetId===assetId);
    if(!d)throw new Error("No current comparison difference.");
    return d;
  }
  function recordDecision(state,d,choice,reason){
    const record={id:id("review"),assetId:d.assetId,tag:(d.local||d.reference).tag,kind:d.kind,choice,reason,signature:d.signature,at:stamp(),local:snapshot(d.local),reference:snapshot(d.reference)};
    state.decisions.unshift(freezeDeep(record));
    const ref=d.local||d.reference;
    event(state,d.assetId,"Review",reason,[],"",{source:"Reconciliation",operation:choice,decisionId:record.id,context:context(state,ref),comparison:{kind:d.kind,local:snapshot(d.local),reference:snapshot(d.reference)}});
    return record;
  }
  function review(state,assetId,choice,reason){
    const d=findDifference(state,assetId);
    if(!["Keep Reality","Await Official Update","Investigate"].includes(choice))throw new Error("Choose a valid review decision.");
    if(choice!=="Investigate"&&!d.local)throw new Error("Reference-only records require investigation.");
    if(d.pending)throw new Error("Discard the pending Tiger Update before recording another decision.");
    return recordDecision(state,d,choice,rationale(reason));
  }
  function stage(state,assetId,reason) {
    const d=findDifference(state,assetId);
    if(d.pending)throw new Error("This asset already has a pending item.");
    if(d.kind!=="Different")throw new Error("Unmatched records require investigation, not automatic creation or deletion.");
    if(d.authorityConflict)throw new Error("Staff Directory owns this assignment. Reference values cannot overwrite the linked staff or site.");
    normalize(state,d.local,Object.fromEntries(d.changes.map(c=>[c.field,c.after])));
    reason=rationale(reason);
    const q={id:id("queue"),assetId,status:"Pending",changes:copy(d.changes),signature:d.signature,baseline:snapshot(d.local),reference:snapshot(d.reference),reason,at:stamp()};
    state.queue.unshift(q);
    recordDecision(state,d,"Stage Reference",reason);
    return q;
  }
  function decide(state,queueId,apply,reason,verified=false,evidence={}) {
    const q=state.queue.find(x=>x.id===queueId);
    if(!q||q.status!=="Pending")throw new Error("Only pending items can be reviewed.");
    reason=rationale(reason);
    const d=differences(state).find(x=>x.assetId===q.assetId);
    if(!apply){
      q.status="Discarded";q.resolutionReason=reason;q.resolvedAt=stamp();
      recordDecision(state,{assetId:q.assetId,kind:"Different",signature:q.signature,local:q.baseline,reference:q.reference},"Discarded",reason);
      return;
    }
    if(!verified)throw new Error("Confirm that the fictional reference values were checked against reality.");
    if(!d||d.signature!==q.signature)throw new Error("Comparison changed since staging. Discard and review again.");
    if(d.authorityConflict)throw new Error("Staff Directory owns this assignment. Reference correction blocked.");
    edit(state,q.assetId,Object.fromEntries(q.changes.map(c=>[c.field,c.after])),"Verified reference update",{...evidence,reason});
    q.status="Completed";q.resolutionReason=reason;q.resolvedAt=stamp();
    recordDecision(state,{...d,local:q.baseline,reference:q.reference},"Accepted Reference",reason);
  }
  // A report is a detached current-state snapshot, never a mutation or historical reconstruction.
  function operationalReport(state,site="All sites"){
    if(!["All sites","Demo Office A","Demo Office B"].includes(site))throw new Error("Invalid report site.");
    const inSite=a=>Boolean(a)&&(site==="All sites"||a.site===site);
    const assets=state.assets.filter(inSite);
    const allDiffs=differences(state);
    const ds=allDiffs.filter(d=>inSite(d.local)||inSite(d.reference));
    const pending=state.queue.filter(q=>q.status==="Pending"&&(inSite(q.baseline)||inSite(q.reference)||inSite(state.assets.find(a=>a.id===q.assetId))));
    const queue=pending.map(q=>{
      const d=allDiffs.find(d=>d.assetId===q.assetId);
      return {id:q.id,tag:q.baseline.tag,at:q.at,reason:q.reason,stale:!d||d.signature!==q.signature};
    });
    const countStatus=status=>assets.filter(a=>a.status===status).length;
    const records=ds.map(d=>({assetId:d.assetId,tag:(d.local||d.reference).tag,name:(d.local||d.reference).name,kind:d.kind,localSite:d.local?.site??null,referenceSite:d.reference?.site??null,decision:d.decision?.choice??null,reason:d.decision?.reason??null,decisionAt:d.decision?.at??null,changes:d.changes,pending:Boolean(d.pending),authorityConflict:d.authorityConflict,stale:d.stale}));
    const events=state.events.filter(e=>[e.context,e.beforeContext,e.afterContext,e.recordedContext,e.comparison?.local,e.comparison?.reference].some(inSite));
    const counts={total:assets.length,available:countStatus("Available"),checkedOut:countStatus("Checked Out"),inRepair:countStatus("In Repair"),retired:countStatus("Retired"),assigned:assets.filter(a=>a.staffId).length,repairWithAssignee:assets.filter(a=>a.status==="In Repair"&&a.staffId).length};
    const comparison=state.referenceAt?{referenceAt:state.referenceAt,discrepancies:ds.length,different:ds.filter(d=>d.kind==="Different").length,realityOnly:ds.filter(d=>d.kind==="Reality only").length,referenceOnly:ds.filter(d=>d.kind==="Reference only").length,awaitingOfficial:ds.filter(d=>d.decision?.choice==="Await Official Update").length,investigate:ds.filter(d=>d.decision?.choice==="Investigate").length,keepReality:ds.filter(d=>d.decision?.choice==="Keep Reality").length,unreviewed:ds.filter(d=>!d.decision&&!d.pending).length,authorityConflicts:ds.filter(d=>d.authorityConflict).length,records}:null;
    return freezeDeep(copy({demo:true,generatedAt:stamp(),site,scope:"Current inventory by actual site; comparisons and historical activity include either involved site. No historical reconstruction.",counts,comparison,queue:{pending:queue.length,stale:queue.filter(q=>q.stale).length,items:queue},health:{measured:null,confirmedServicePlans:null,reason:"Health and approved service-life evidence are not implemented in this web demo."},categories:categories.map(category=>({category,count:assets.filter(a=>a.category===category).length})),assets:assets.map(a=>context(state,a)),activity:{total:events.length,shown:Math.min(events.length,10),recent:events.slice(0,10)}}));
  }
  return {create,addStaff,addAsset,edit,note,correctNote,differences,operationalReport,review,stage,decide,requiredChecks,statuses,categories,fields};
})();