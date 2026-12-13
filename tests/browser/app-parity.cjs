"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../..");
const M=new Function(fs.readFileSync(path.join(root,"model.js"),"utf8")+"\nreturn DemoModel;")();
const E=new Function(fs.readFileSync(path.join(root,"demo-export.js"),"utf8")+"\nreturn DemoExport;")();

function runParity(M,E,assert){
 let count=0;const check=(label,fn)=>{fn();count++;};const s=M.create(),id="DEMO-ASSET-001",a=s.assets.find(x=>x.id===id),reason="Fictional verification";
 check("initial condition",()=>assert.equal(M.condition(s,a).status,"Good"));
 check("conflicting same-day evidence",()=>{M.recordInspection(s,id,{condition:"Critical",date:M.today(),evidence:reason});assert.equal(M.condition(s,a).status,"Unknown");assert.equal(M.condition(s,a).conflict,true);});
 check("invalid date",()=>assert.throws(()=>M.recordInspection(s,id,{condition:"Good",date:"2025-02-30",evidence:reason})));
 check("confirmation required",()=>assert.throws(()=>M.savePlan(s,id,{start:"2022-01-01",end:"2028-01-01",reason})));
 check("confirmed plan",()=>{M.savePlan(s,id,{start:"2022-01-01",end:"2028-01-01",reason,confirmed:true});assert.equal(M.latest(s.plans,id).end,"2028-01-01");});
 check("upgrade independent from specs and plan",()=>{const old=a.ram;M.addUpgrade(s,id,{component:"RAM",date:M.today(),previous:old,next:"32 GB",reason,confirmed:true});assert.equal(a.ram,old);assert.equal(M.latest(s.plans,id).end,"2028-01-01");});
 check("spec confirmation",()=>{M.saveSpecs(s,id,{ram:32,storage:512,reason});assert.equal(a.ram,"32 GB");});
 check("peripheral workload",()=>assert.equal(M.workload(s,s.assets.find(x=>x.category==="Monitor")).status,"Not applicable"));
 check("policy validation and custom role",()=>{const p={role:"__proto__",seniority:"Senior",category:"Laptop",ram:32,storage:512,bookYears:3,lifeYears:5,reviewDays:90};assert.throws(()=>M.updatePolicy(s,p));M.updatePolicy(s,{...p,role:"Demo role"});assert.equal(s.policy.roles["Demo role"].Senior.ram,32);assert.equal(M.latest(s.plans,id).end,"2028-01-01");});
 check("unknown vs zero",()=>{M.saveFinance(s,id,{cost:"",recordedNBV:"",purchased:"",reason});assert.equal(M.financial(s,a).nbv,null);M.saveFinance(s,id,{cost:0,recordedNBV:0,purchased:"2023-01-01",reason});assert.equal(M.financial(s,a).nbv,0);});
 check("recorded NBV independent from age",()=>{M.saveFinance(s,id,{cost:1000,recordedNBV:50,purchased:"2010-01-01",reason});assert.equal(M.financial(s,a).estimatedNBV,0);assert.equal(M.financial(s,a).nbv,50);});
 check("offboarding protects custody",()=>assert.throws(()=>M.setStaff(s,a.staffId,{name:"Alex Example",role:"Designer",seniority:"Senior",active:false,reason})));
 check("offboard/reactivate",()=>{const p=M.addStaff(s,{name:"Fictional unassigned",role:"Designer",site:"Demo Office A"});M.setStaff(s,p.id,{...p,active:false,reason});assert.equal(p.active,false);assert.throws(()=>M.addAsset(s,{name:"Synthetic",category:"Laptop",site:p.site,status:"Checked Out",staffId:p.id,handover:true,reason}));M.setStaff(s,p.id,{...p,active:true,reason});assert.equal(p.active,true);});
 check("archive custody guard",()=>assert.throws(()=>M.archiveAsset(s,id,reason)));
 check("archive pending guard",()=>assert.throws(()=>M.archiveAsset(s,"DEMO-ASSET-007",reason)));
 check("archive restore identity",()=>{const d=s.assets.find(x=>x.tag==="DEMO-024"),rev=d.revision;M.archiveAsset(s,d.id,reason);assert.equal(s.assets.some(x=>x.id===d.id),false);const n=M.addAsset(s,{name:"Synthetic spare",category:"Laptop",site:"Demo Office B",staffId:"",status:"Available",ready:true,reason});assert.notEqual(n.id,d.id);const restored=M.restoreAsset(s,d.id,reason);assert.equal(restored.tag,d.tag);assert.equal(restored.revision,rev+1);});
 check("acknowledge not resolve",()=>{const item=M.alerts(s,a)[0];assert.ok(item);M.acknowledge(s,a.id,item.key,reason);assert.equal(M.alerts(s,a).find(x=>x.key===item.key).acknowledged,true);assert.equal(M.condition(s,a).status,"Unknown");assert.throws(()=>M.acknowledge(s,a.id,item.key,reason));});
 check("site and retired scope",()=>assert.ok(M.fleetRows(s,"Demo Office A").every(r=>r.asset.site==="Demo Office A"&&r.asset.status!=="Retired")));
 check("pure reads",()=>{const old=JSON.stringify(s);M.fleetRows(s);M.financial(s,a);assert.equal(JSON.stringify(s),old);});
 check("CSV formula safety",()=>{const v=E.csv([["=2+2","  @SUM(A1)","comma, text",null,0,-1]]);assert.ok(v.includes("\"'=2+2\""));assert.ok(v.includes("\"'  @SUM(A1)\""));assert.ok(v.includes('"0","-1"'));});
 check("XLSX local and central structure, escaped typed values",()=>{const b=E.xlsx([["a",0,null,"=1+1","Việt Nam & <x>"]]),d=new DataView(b.buffer);assert.equal(d.getUint32(0,true),0x04034b50);assert.equal(d.getUint32(b.length-22,true),0x06054b50);assert.equal(d.getUint16(b.length-12,true),5);let pos=0,found=false;while(d.getUint32(pos,true)===0x04034b50){const size=d.getUint32(pos+18,true),n=d.getUint16(pos+26,true),extra=d.getUint16(pos+28,true),name=new TextDecoder().decode(b.subarray(pos+30,pos+30+n)),start=pos+30+n+extra;if(name==="xl/worksheets/sheet1.xml"){const t=new TextDecoder().decode(b.subarray(start,start+size));assert.ok(t.includes('t="inlineStr"'));assert.ok(t.includes("Việt Nam &amp; &lt;x&gt;"));assert.ok(!t.includes("<f>"));found=true;}pos=start+size;}assert.ok(found);assert.equal(d.getUint32(pos,true),0x02014b50);});
 check("empty workspace",()=>{const e=M.create(false);assert.equal(M.fleetRows(e).length,0);assert.equal(e.recycle.length,0);});
 return count;
}

console.log("App parity checks passed:",runParity(M,E,assert));
