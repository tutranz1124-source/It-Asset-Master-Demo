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
  function event(state, assetId, type, detail, changes = [], session = "") {
    state.events.unshift({id:id("event"),assetId,type,detail,changes,session,at:stamp()});
  }
  function create(sample = true) {
    const state = {assets:[],staff:[],reference:[],events:[],queue:[]};
    if (!sample) return state;
    state.staff = [
      {id:"DEMO-EMP-001",name:"Alex Example",email:"alex@example.invalid",role:"Designer",site:"Demo Office A"},
      {id:"DEMO-EMP-002",name:"Morgan Example",email:"morgan@example.invalid",role:"3D Designer",site:"Demo Office A"},
      {id:"DEMO-EMP-003",name:"Riley Example",email:"riley@example.invalid",role:"QA / Traffic",site:"Demo Office B"},
      {id:"DEMO-EMP-004",name:"Casey Example",email:"casey@example.invalid",role:"Admin",site:"Demo Office B"}
    ];
    const rows = [
      ["001","Studio laptop","Laptop","Demo Office A","DEMO-EMP-001","Checked Out","16 GB","512 GB"],
      ["002","Creative workstation","PC","Demo Office A","DEMO-EMP-002","Checked Out","32 GB","1 TB"],
      ["003","External display","Monitor","Demo Office A","DEMO-EMP-001","Checked Out","",""],
      ["004","Spare laptop","Laptop","Demo Office A","","Available","16 GB","256 GB"],
      ["005","Studio Mac","Mac Computer","Demo Office B","DEMO-EMP-003","Checked Out","16 GB","512 GB"],
      ["006","USB headset","Audio Equipment","Demo Office B","DEMO-EMP-004","Checked Out","",""],
      ["007","Repair laptop","Laptop","Demo Office B","","In Repair","8 GB","256 GB"],
      ["008","Spare display","Monitor","Demo Office B","","Available","",""]
    ];
    state.assets = rows.map(([n,name,category,site,staffId,status,ram,storage])=>({id:"DEMO-ASSET-"+n,tag:"DEMO-"+n,name,category,site,staffId,status,ram,storage}));
    state.reference=copy(state.assets);
    // Simulated confirmed external values, intentionally different from working inventory.
    Object.assign(state.reference[3],{staffId:"DEMO-EMP-004",status:"Checked Out",site:"Demo Office B"});
    state.reference[6].status="Available";
    event(state,state.assets[0].id,"Note","Example: checked display and keyboard; no issues observed.",[],"Inspection");
    event(state,state.assets[6].id,"Note","Example: waiting for a replacement part.",[],"Repair follow-up");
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
    return s;
  }
  function addAsset(state,input) {
    const n=nextDemoNumber(state.assets,"DEMO-ASSET-","id");
    const initial={id:"DEMO-ASSET-"+n,tag:"DEMO-"+n,name:"",category:"Laptop",site:"Demo Office A",staffId:"",status:"Available",ram:"",storage:""};
    const a=normalize(state,initial,input);
    state.assets.push(a);
    event(state,a.id,"Created","New demo asset registered",fields.map(field=>({field,before:"",after:a[field]})));
    return a;
  }
  function edit(state,assetId,patch,source="Local edit") {
    const a=get(state,assetId),n=normalize(state,a,patch);
    const changes=fields.filter(k=>a[k]!==n[k]).map(k=>({field:k,before:a[k],after:n[k]}));
    if(!changes.length)return false;
    Object.assign(a,n);event(state,a.id,"Change",source,changes);
    return true;
  }
  function note(state,assetId,session,detail) {
    get(state,assetId);session=String(session).trim();detail=String(detail).trim();
    if(!session||session.length>80||!detail||detail.length>1000)throw new Error("Enter a session title and note (up to 80 / 1,000 characters).");
    event(state,assetId,"Note",detail,[],session);
  }
  function differences(state) {
    return state.reference.flatMap(ref=>{
      const a=state.assets.find(x=>x.id===ref.id);
      if(!a)return [];
      const changes=fields.filter(k=>a[k]!==ref[k]).map(k=>({field:k,before:a[k],after:ref[k]}));
      return changes.length?[{assetId:a.id,changes}]:[];
    });
  }
  function stage(state,assetId) {
    if(state.queue.some(x=>x.assetId===assetId&&x.status==="Pending"))throw new Error("This asset already has a pending item.");
    const diff=differences(state).find(x=>x.assetId===assetId);
    if(!diff)throw new Error("No current differences to stage.");
    state.queue.unshift({id:id("queue"),assetId,status:"Pending",changes:copy(diff.changes),baseline:Object.fromEntries(fields.map(k=>[k,get(state,assetId)[k]])),at:stamp()});
  }
  function decide(state,queueId,apply) {
    const q=state.queue.find(x=>x.id===queueId);
    if(!q||q.status!=="Pending")throw new Error("Only pending items can be reviewed.");
    if(!apply){q.status="Discarded";return;}
    const a=get(state,q.assetId);
    if(fields.some(k=>a[k]!==q.baseline[k]))throw new Error("Working data changed since staging. Discard and compare again.");
    edit(state,q.assetId,Object.fromEntries(q.changes.map(c=>[c.field,c.after])),"Confirmed reference update");
    q.status="Completed";
  }
  return {create,addStaff,addAsset,edit,note,differences,stage,decide,statuses,categories,fields};
})();