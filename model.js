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
    state.reference=copy(state.assets);
    // Fictional verified reference differences; never overwrite local records automatically.
    Object.assign(state.reference[3],{staffId:"DEMO-EMP-004",status:"Checked Out",site:"Demo Office B"});
    state.reference[6].status="Available";
    state.reference[11].name="Design laptop — verified model";
    state.reference[21].status="Available";
    state.reference[23].name="Spare workstation — verified model";
    event(state,state.assets[0].id,"Note","Example: checked display and keyboard; no issues observed.",[],"Inspection");
    event(state,state.assets[0].id,"Note","Example: user requested a follow-up on storage capacity.",[],"Follow-up");
    event(state,state.assets[6].id,"Note","Example: waiting for a replacement part.",[],"Repair follow-up");
    event(state,state.assets[9].id,"Note","Example: review memory requirements before next workload change.",[],"Workload review");
    event(state,state.assets[20].id,"Note","Example: retired device awaiting fictional disposal review.",[],"Retirement");
    event(state,state.assets[14].id,"Change","Example: workstation allocation confirmed",[{field:"staffId",before:"",after:"DEMO-EMP-010"},{field:"status",before:"Available",after:"Checked Out"}]);
    event(state,state.assets[10].id,"Change","Example: display assignment confirmed",[{field:"staffId",before:"",after:"DEMO-EMP-006"},{field:"status",before:"Available",after:"Checked Out"}]);
    // One pending item illustrates the review queue without mutating working inventory.
    stage(state,state.assets[6].id);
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