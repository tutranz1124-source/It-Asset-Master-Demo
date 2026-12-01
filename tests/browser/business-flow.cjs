/* DP-14H: repeatable business-flow regression, without Chromium or external packages. */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const model=fs.readFileSync(path.join(root,"model.js"),"utf8");
const M=new Function(model+"\nreturn DemoModel;")();
const boundary=app.indexOf('document.addEventListener("click",');
assert.ok(boundary>0,"Expected app entry point");
const raw=app.slice(0,boundary).replace('(() => {','return (() => {');
assert.notEqual(raw,app.slice(0,boundary),"Expected app closure");
const nodes=new Map();
const doc={querySelector(q){if(!nodes.has(q))nodes.set(q,{hidden:false,innerHTML:"",textContent:"",focus(){},scrollIntoView(){},open:false});return nodes.get(q)}};
const h=new Function("DemoModel","document","confirm",raw+`
render=()=>{updateGuideMilestones();renderBusinessGuide()};
return {state(){return state},reset(sample=true){reset(sample)},startWorkday,pauseWorkday,endPausedWorkday,startBusinessGuide,advance:workdayAction,progress:guideProgress,snapshot:workdaySnapshot,overview:overviewView,guide(){return $("#business-guide").innerHTML},status(){return {kind:businessGuide?.kind,paused:pausedWorkdayGuide?.kind,continuous:continuousWorkday,view,site,error}},visit(v,s="All sites",q=""){view=v;site=s;query=q;selected=null;render()},refresh:render,hint:requestHint};
})();`)(M,doc,()=>true);
let checks=0;
function check(name,fn){fn();checks++;console.log("PASS",name)}
const edit=(id,patch,proof)=>M.edit(h.state(),id,patch,"Local edit",{reason:"Fictional verified operational change",...proof});
const note=(id,title,scope)=>M.note(h.state(),id,title,"Fictional workday evidence",scope);
h.reset();
check("initial baseline",()=>{assert.equal(h.snapshot().newActivity.length,0);assert.ok(h.snapshot().cases.every(c=>!c.completed));});
let before=JSON.stringify(h.state());
check("start and premature advance are read-only",()=>{h.startWorkday();h.advance();assert.equal(h.status().kind,"inventory");assert.equal(JSON.stringify(h.state()),before);});
check("inventory decision hint scoped to exact record and action",()=>{assert.ok(h.hint("review","DEMO-ASSET-004","review-keep"));assert.equal(h.hint("review","DEMO-ASSET-007","review-keep"),"");});
check("inventory requires verified correction and report",()=>{
 M.review(h.state(),"DEMO-ASSET-004","Keep Reality","Fictional custody verified");
 const q=h.state().queue.find(x=>x.assetId==="DEMO-ASSET-007");
 assert.throws(()=>M.decide(h.state(),q.id,true,"Fictional return",false,{}));
 M.decide(h.state(),q.id,true,"Fictional return",true,{ready:true});
 assert.equal(h.progress().complete,false);h.visit("report");assert.ok(h.progress().complete);
});
check("onboarding advance and pause",()=>{
 h.advance();assert.equal(h.status().kind,"onboarding");
 M.addStaff(h.state(),{name:"Sam Demo",role:"Designer",site:"Demo Office A"});h.refresh();
 before=JSON.stringify(h.state());h.pauseWorkday();assert.equal(h.status().paused,"onboarding");
 assert.equal(h.hint("edit","DEMO-ASSET-020"),"");h.startWorkday();assert.equal(h.progress().step,1);assert.equal(JSON.stringify(h.state()),before);
});
const p=h.state().staff.find(p=>p.name==="Sam Demo");
check("handover proof and correct note scope",()=>{
 assert.throws(()=>edit("DEMO-ASSET-020",{staffId:p.id,status:"Checked Out"},{}));
 edit("DEMO-ASSET-020",{staffId:p.id,status:"Checked Out"},{handover:true});
 note("DEMO-ASSET-020","Equipment handover","Device");assert.equal(h.progress().step,2);
 note("DEMO-ASSET-020","Equipment handover","Assignment");
 h.visit("staff","Demo Office B");assert.equal(h.progress().complete,false);
 h.visit("staff","Demo Office A","no-match");assert.equal(h.progress().complete,false);
 h.visit("staff","Demo Office A",p.email);assert.ok(h.progress().complete);
});
check("maintenance sequence",()=>{
 h.advance();assert.equal(h.status().kind,"maintenance");
 note("DEMO-ASSET-001","Fault inspection","Device");
 assert.throws(()=>edit("DEMO-ASSET-001",{status:"In Repair"},{}));
 edit("DEMO-ASSET-001",{status:"In Repair"},{repair:true});
 note("DEMO-ASSET-001","Repair completion","Device");
 assert.throws(()=>edit("DEMO-ASSET-001",{status:"Checked Out"},{}));
 edit("DEMO-ASSET-001",{status:"Checked Out"},{handover:true});h.refresh();assert.ok(h.progress().complete);
});
check("equipment return requires recovery and readiness",()=>{
 h.advance();assert.equal(h.status().kind,"return");
 note("DEMO-ASSET-017","Equipment return","Assignment");note("DEMO-ASSET-017","Return inspection","Device");
 assert.throws(()=>edit("DEMO-ASSET-017",{staffId:"",status:"Available"},{recovered:true}));
 edit("DEMO-ASSET-017",{staffId:"",status:"Available"},{recovered:true,ready:true});
 h.visit("staff","Demo Office A","demo-012@example.invalid");assert.ok(h.progress().complete);
});
check("combined review and actual totals",()=>{
 h.advance();assert.equal(h.status().view,"report");assert.ok(h.snapshot().cases.every(c=>c.completed&&c.currentMatches));
 const count=k=>h.snapshot().counts.find(x=>x.label===k).after;
 assert.equal(count("People"),13);assert.equal(count("Devices"),24);assert.equal(count("Assigned devices"),16);
 assert.equal(count("Available devices"),6);assert.equal(count("In repair"),1);assert.equal(count("Pending reviews"),0);assert.equal(count("Reference differences"),8);
 assert.equal(h.snapshot().newActivity.length,14); // Includes intentional wrong-scope note.
});
check("historical completion distinct from changed current outcome",()=>{
 edit("DEMO-ASSET-017",{staffId:"DEMO-EMP-001",status:"Checked Out"},{handover:true});
 const c=h.snapshot().cases.find(x=>x.kind==="return");assert.ok(c.completed);assert.equal(c.currentMatches,false);
});
check("empty data and reset",()=>{
 h.reset(false);before=JSON.stringify(h.state());h.startWorkday();assert.equal(JSON.stringify(h.state()),before);assert.equal(h.status().kind,undefined);
 assert.ok(h.snapshot().cases.every(c=>!c.completed));assert.equal(h.snapshot().newActivity.length,0);
});
console.log("Business flow checks:",checks,"passed");
