/* DP-13: real Chromium smoke + screenshot suite. No production data or services. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const baseURL = process.env.DEMO_TEST_URL || "http://127.0.0.1:8080/";
const origin = new URL(baseURL).origin;
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseURL).hostname)) {
  throw new Error("Use a local static server, not a production or remote application.");
}
const out = path.resolve(process.env.DEMO_TEST_OUTPUT || "test-results/browser");
const sizes = [
  [360, 800], [390, 844], [768, 1024], [900, 850], [901, 850],
  [1024, 768], [1440, 900], [1920, 1080], [844, 390]
];
const views = ["overview","assets","staff","reconcile","queue","activity","fleet","report","inventory","capex","settings","recycle","alerts"];
const results = [];
const sel = (action, id) => '[data-action="' + action + '"]' + (id === undefined ? "" : '[data-id="' + id + '"]');
const visible = async (locator) => {
  await locator.waitFor({ state: "visible", timeout: 5000 });
};
const contains = async (locator, expected) => {
  await visible(locator);
  assert.ok((await locator.innerText()).includes(expected), "Expected visible text: " + expected);
};
// Verify the exact device, not another record with the same status or holder.
async function checkInventoryCustody(page, id, holder, status) {
  const panel = page.locator("#workspace .inventory-panel");
  await visible(panel.locator(".inventory-table"));
  assert.equal(await panel.locator(sel("inventory-layout","list")).getAttribute("aria-pressed"),"true");
  for (const layout of ["list","cards"]) {
    await panel.locator(sel("inventory-layout",layout)).click();
    assert.equal(await panel.locator(sel("inventory-layout",layout)).getAttribute("aria-pressed"),"true");
    const target = panel.locator(layout==="list"?".inventory-table tbody tr":".asset-card").filter({has:page.locator(sel("detail",id))});
    await visible(target);
    assert.equal(await target.count(),1,"Expected exactly one matching device");
    await contains(target,holder);
    assert.equal(await target.locator(".pill").innerText(),status);
    await checkGeometry(page);
  }
  await panel.locator(sel("inventory-layout","list")).click();
  await visible(panel.locator(".inventory-table"));
}
async function saveExportPair(page, kind, label, expected) {
  const dir=path.join(out,"exports");
  await fs.mkdir(dir,{recursive:true});
  for(const fmt of ["csv","xlsx"]){
    const pending=page.waitForEvent("download");
    await page.locator("#workspace "+sel("parity-export",kind+"-"+fmt)).click();
    const download=await pending;
    assert.equal(download.suggestedFilename(),"synthetic-"+kind+"."+fmt);
    await download.saveAs(path.join(dir,label+"."+fmt));
  }
  await fs.writeFile(path.join(dir,label+".json"),JSON.stringify(expected));
}
async function navigate(page, view) {
  const button = page.locator('#workspace-navigation [data-view="' + view + '"]');
  if (!(await button.isVisible())) await page.locator("#compact-nav-toggle").click();
  await button.click();
  await page.locator('#workspace[data-page="' + view + '"]').waitFor();
  assert.equal(await button.getAttribute("aria-current"), "page");
  await visible(page.locator("#workspace h1"));
  if (page.viewportSize().width <= 900) assert.equal(await page.locator("#compact-nav-toggle").getAttribute("aria-expanded"), "false");
}
async function geometry(page, modal = false) {
  return page.evaluate((modal) => {
    const root = document.documentElement;
    const box = modal ? document.querySelector("dialog[open]:last-of-type") || [...document.querySelectorAll("dialog[open]")].at(-1) : null;
    const rect = box?.getBoundingClientRect();
    const overflow = [];
    const scope = modal && box ? box : document.querySelector("main");
    for (const el of scope.querySelectorAll("button,input:not([type=checkbox]),select,textarea,.asset-card,.people-card,.event-card,.comparison-record,.request-hint,.request-brief,.workday-sequence,.workday-review")) {
      if (!el.getClientRects().length || el.closest("[hidden]") || el.closest(".table-wrap")) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.left < -2 || r.right > root.clientWidth + 2)) overflow.push({ tag: el.tagName, class: String(el.className).slice(0,100), left: Math.round(r.left), right: Math.round(r.right) });
    }
    return { width: root.clientWidth, scrollWidth: root.scrollWidth, viewportHeight: innerHeight,
      dialog: rect ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom } : null,
      overflow: overflow.slice(0, 15) };
  }, modal);
}
async function screenshot(page, name, { fullPage = true } = {}) {
  await page.screenshot({ path: path.join(out, name + ".png"), fullPage, animations: "disabled", timeout: 15000 });
}
async function checkGeometry(page, modal = false) {
  const g = await geometry(page, modal);
  assert.ok(g.scrollWidth <= g.width + 2, "Document overflow: " + JSON.stringify(g));
  assert.equal(g.overflow.length, 0, "Viewport overflow: " + JSON.stringify(g));
  if (modal) {
    assert.ok(g.dialog, "Expected open dialog");
    assert.ok(g.dialog.left >= -2 && g.dialog.right <= g.width + 2 && g.dialog.top >= -2 && g.dialog.bottom <= g.viewportHeight + 2, "Dialog bounds: " + JSON.stringify(g));
  }
}
async function runCase(name, page, fn) {
  try { await fn(); results.push({ name, status: "passed" }); console.log("PASS", name); }
  catch (err) {
    results.push({ name, status: "failed", error: String(err.stack || err) });
    console.error("FAIL", name, err.message);
    if (page) {
      await screenshot(page, name.replace(/[^a-z0-9_-]/gi,"-") + "-failure", {fullPage:false}).catch(()=>{});
    }
  }
}
async function openPage(browser, width, height, reducedMotion = "reduce") {
  const context = await browser.newContext({ viewport:{width,height}, reducedMotion, deviceScaleFactor:1, acceptDownloads:true, serviceWorkers:"block" });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  page.on("requestfailed", request => {
    if (["document","script","stylesheet"].includes(request.resourceType())) errors.push("Request failed: " + request.url());
  });
  page.on("response", response => {
    if (response.status() >= 400 && ["document","script","stylesheet"].includes(response.request().resourceType())) errors.push("HTTP " + response.status() + ": " + response.url());
  });
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (["http:","https:"].includes(url.protocol) && url.origin !== origin) {
      errors.push("Unexpected external request: " + url.href);
      await route.abort();
    } else await route.continue();
  });
  await page.goto(baseURL, {waitUntil:"load"});
  await visible(page.locator("#workspace h1"));
  assert.equal(await page.locator("#workspace").getAttribute("data-page"),"assets");
  assert.equal(await page.locator('#workspace-navigation [data-view]').first().getAttribute("data-view"),"assets");
  assert.equal(await page.locator('#workspace-navigation [data-view="assets"]').getAttribute("aria-current"),"page");
  return {context,page,errors};
}
async function closeDialog(page, id) {
  await page.keyboard.press("Escape");
  await page.locator(id).waitFor({state:"hidden"});
  assert.equal(await page.locator(id).evaluate(el => el.open), false);
}
async function device(page) {
  await navigate(page,"assets");
  await page.locator(sel("inventory-layout","cards")).click();
  const opener = page.locator('.asset-card ' + sel("detail","DEMO-ASSET-001"));
  await opener.click();
  await visible(page.locator("#detail[open]"));
  return opener;
}
async function main() {
  await fs.mkdir(out,{recursive:true});
  const browser = await chromium.launch({headless:true});
  try {
    for (const [w,h] of sizes) {
      const key = w + "x" + h;
      const {context,page,errors} = await openPage(browser,w,h);
      try {
        for (const view of views) {
          await runCase(key+"-"+view,page,async()=>{
            await navigate(page,view);
            if (view==="reconcile") await page.locator(".comparison-record summary").first().click();
            if (view==="activity") await page.locator(".event-meta summary").first().click();
            await screenshot(page,key+"-"+view);
            await checkGeometry(page);
          });
        }
        await runCase(key+"-inventory-list",page,async()=>{
          await navigate(page,"assets");
          await page.locator(sel("inventory-layout","list")).click();
          await visible(page.locator(".inventory-table"));
          await screenshot(page,key+"-inventory-list");
          await checkGeometry(page);
          await page.locator(sel("inventory-layout","cards")).click();
        });
        await runCase(key+"-device-modal",page,async()=>{
          const opener=await device(page);
          for(const tab of ["overview","edit","journal"]){
            await page.locator("#detail .detail-tabs "+sel("detail-tab",tab)).click();
            await visible(page.locator('[data-detail-panel="'+tab+'"]:not([hidden])'));
            await screenshot(page,key+"-device-"+tab,{fullPage:false});
            await checkGeometry(page,true);
          }
          await closeDialog(page,"#detail");
          await page.waitForFunction(() => document.activeElement?.matches('.asset-card [data-action="detail"][data-id="DEMO-ASSET-001"]'));
          assert.ok(await opener.evaluate(el=>document.activeElement===el),"Device opener focus not restored");
        });
        await runCase(key+"-create-modal",page,async()=>{
          await navigate(page,"assets");
          await page.locator("#workspace "+sel("create-asset")).click();
          await visible(page.locator("#create-dialog[open]"));
          await screenshot(page,key+"-create",{fullPage:false});
          await checkGeometry(page,true);
          await closeDialog(page,"#create-dialog");
        });
        await runCase(key+"-keyboard-and-motion",page,async()=>{
          assert.equal(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),true);
          await navigate(page,"assets");
          if(w<=900){
            const menu=page.locator("#compact-nav-toggle");
            await menu.click();
            const nav=page.locator('#workspace-navigation [data-view="assets"]');
            await nav.focus();
            await page.keyboard.press("Escape");
            assert.equal(await menu.getAttribute("aria-expanded"),"false");
            assert.ok(await menu.evaluate(el=>document.activeElement===el),"Menu focus not restored");
          }else{
            assert.equal(await page.locator("#compact-nav-toggle").isVisible(),false);
            await visible(page.locator("#workspace-navigation"));
            const desktop=page.locator("#desktop-nav-toggle");
            await visible(desktop);
            const before=await page.locator("main").evaluate(el=>el.getBoundingClientRect().width);
            await desktop.click();
            assert.equal(await desktop.getAttribute("aria-expanded"),"false");
            assert.equal(await page.locator("#workspace-navigation").isVisible(),false);
            assert.ok(Math.abs(await page.locator("main").evaluate(el=>el.getBoundingClientRect().width)-before)<2,"Top navigation must not change content width");
            await contains(page.locator("#workspace h1"),"Asset Master");
            await checkGeometry(page);
            await desktop.click();
            assert.equal(await desktop.getAttribute("aria-expanded"),"true");
            await visible(page.locator("#workspace-navigation"));
          }
          const portfolio=page.locator(".portfolio-link");
          await visible(portfolio);
          assert.equal(await portfolio.getAttribute("href"),"https://tutranz1124-source.github.io/Tran-Minh-Tu-port/");
          assert.equal(await portfolio.getAttribute("target"),"_blank");
          await checkGeometry(page);
        });
        await runCase(key+"-runtime",page,async()=>assert.deepEqual(errors,[]));
      } finally { await context.close(); }
    }
    for (const [w,h] of [[390,844],[1440,900]]) {
      const {context,page,errors}=await openPage(browser,w,h);
      const key="app-parity-"+w;
      const submit=async()=>{await page.locator('#parity-form button[type="submit"]').click();await page.locator("#create-dialog").waitFor({state:"hidden"});};
      const reason=async()=>page.locator('#parity-form [name="reason"]').fill("Synthetic verified demo operation");
      try {
        await runCase(key+"-inspection-plan",page,async()=>{
          await navigate(page,"assets");
          await page.locator(sel("inventory-layout","list")).click();
          await page.locator('.inventory-table '+sel("detail","DEMO-ASSET-001")).first().click();
          await page.locator('#detail '+sel("parity-inspection","DEMO-ASSET-001")).click();
          await page.locator('#parity-form [name="evidence"]').fill("Fictional inspection passed");
          await submit();
          await page.locator('#detail '+sel("parity-plan","DEMO-ASSET-001")).click();
          await page.locator('#parity-form [name="start"]').fill("2023-01-01");
          await page.locator('#parity-form [name="end"]').fill("2029-01-01");
          await reason();await page.locator('#parity-form [name="confirmed"]').check();await submit();
          await contains(page.locator('#detail [data-detail-panel="overview"]'),"2029-01-01");
          await page.locator('#detail .detail-tabs '+sel("detail-tab","journal")).click();
          await page.locator('#detail '+sel("parity-upgrade","DEMO-ASSET-001")).click();
          await page.locator('#parity-form [name="previous"]').fill("16 GB");
          await page.locator('#parity-form [name="next"]').fill("32 GB");
          await reason();await page.locator('#parity-form [name="confirmed"]').check();await submit();
          await contains(page.locator('#detail [data-detail-panel="journal"]'),"32 GB");
          await closeDialog(page,"#detail");
        });
        await runCase(key+"-capex-and-export",page,async()=>{
          await navigate(page,"capex");
          await page.locator('#workspace '+sel("parity-finance","DEMO-ASSET-001")).click();
          await page.locator('#parity-form [name="cost"]').fill("1000");
          await page.locator('#parity-form [name="recordedNBV"]').fill("50");
          await page.locator('#parity-form [name="purchased"]').fill("2010-01-01");await reason();await submit();
          await contains(page.locator("#workspace"),"USD 50");
          const ids=await page.locator('#workspace [data-action="parity-finance"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id.replace("DEMO-ASSET-","DEMO-")));
          await saveExportPair(page,"capex",key+"-capex",{kind:"capex",ids,site:"All sites",finance:{tag:"DEMO-001",cost:1000,recorded:50,effective:50}});
        });
        await runCase(key+"-scoped-exports",page,async()=>{
          await navigate(page,"assets");
          await page.locator("#site").selectOption("Demo Office A");
          await page.locator('[data-filter="asset-status"]').selectOption("Available");
          await page.locator('[data-filter="asset-category"]').selectOption("Laptop");
          await page.locator("#search").fill("DEMO-004");
          await visible(page.locator(".inventory-table tbody tr"));
          assert.equal(await page.locator(".inventory-table tbody tr").count(),1);
          await saveExportPair(page,"assets",key+"-assets",{kind:"assets",ids:["DEMO-004"],site:"Demo Office A"});
          await page.locator("#search").fill("__no_matching_export__");
          const downloads=[];
          const record=d=>downloads.push(d);
          page.on("download",record);
          try {
            await page.locator("#workspace "+sel("parity-export","assets-xlsx")).click();
            await contains(page.locator("#feedback"),"No matching records to export.");
            assert.equal(downloads.length,0);
          } finally {page.off("download",record);}
          await navigate(page,"staff");
          await page.locator("#search").fill("Alex Example");
          assert.equal(await page.locator(".people-card").count(),1);
          await saveExportPair(page,"staff",key+"-staff",{kind:"staff",ids:["DEMO-EMP-001"],site:"Demo Office A"});
          await navigate(page,"inventory");
          await page.locator("#site").selectOption("Demo Office B");
          const inventoryIds=await page.locator('#workspace [data-action="detail"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id.replace("DEMO-ASSET-","DEMO-")));
          assert.ok(inventoryIds.includes("DEMO-021"),"Retired inventory must remain visible");
          await saveExportPair(page,"inventory",key+"-inventory",{kind:"inventory",ids:inventoryIds,site:"Demo Office B"});
          await navigate(page,"capex");
          const capexIds=await page.locator('#workspace [data-action="parity-finance"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id.replace("DEMO-ASSET-","DEMO-")));
          assert.ok(!capexIds.includes("DEMO-021"),"Retired assets excluded from operational CapEx");
          await saveExportPair(page,"capex",key+"-capex-site",{kind:"capex",ids:capexIds,site:"Demo Office B"});
          await page.locator("#site").selectOption("All sites");
          await navigate(page,"assets");
          await page.locator("#workspace "+sel("clear-filters")).click();
        });
        await runCase(key+"-archive-restore",page,async()=>{
          await navigate(page,"assets");
          await page.locator(sel("inventory-layout","list")).click();
          await page.locator('.inventory-table '+sel("detail","DEMO-ASSET-024")).first().click();
          await page.locator('#detail .detail-tabs '+sel("detail-tab","edit")).click();
          await page.locator('#detail '+sel("parity-archive","DEMO-ASSET-024")).click();
          await reason();await page.locator('#parity-form [name="confirmed"]').check();await submit();
          await navigate(page,"recycle");await contains(page.locator("#workspace"),"DEMO-024");
          await page.locator('#workspace '+sel("parity-restore","DEMO-ASSET-024")).click();
          await reason();await page.locator('#parity-form [name="confirmed"]').check();await submit();
          await contains(page.locator("#workspace"),"Recycle bin is empty");
        });
        await runCase(key+"-runtime",page,async()=>assert.deepEqual(errors,[]));
      }finally{await context.close();}
    }
    // DP-14A: verify that the guide responds to actual model actions, not navigation alone.
    for (const [w,h] of [[390,844],[1440,900]]) {
      const key="business-guide-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try {
        await runCase(key,page,async()=>{
          await page.locator("#workspace "+sel("guide-inventory")).click();
          const guide=page.locator("#business-guide");
          await contains(guide.locator("h2"),"Retain verified inventory");
          assert.equal(await guide.locator(".is-done").count(),0);
          await navigate(page,"report");
          assert.equal(await guide.locator(".is-done").count(),0);
          await guide.locator(sel("guide-open")).click();
          await visible(page.locator('.comparison-record[data-asset-id="DEMO-ASSET-004"][open]'));
          await page.locator("#workspace "+sel("review-keep","DEMO-ASSET-004")).click();
          await page.locator('#review-form [name="reason"]').fill("Fictional physical verification: spare laptop remains in Office A, unassigned.");
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(guide.locator("h2"),"Verify a repair return");
          assert.equal(await guide.locator(".is-done").count(),1);
          await guide.locator(sel("guide-open")).click();
          await page.locator("#workspace "+sel("apply")).first().click();
          await page.locator('#review-form [name="reason"]').fill("Fictional return inspection confirms the repair laptop is available.");
          await page.locator('#review-form button[type="submit"]').click();
          assert.ok(await page.locator("#create-dialog").evaluate(el=>el.open));
          const boxes=page.locator('#review-form input[type="checkbox"][required]');
          for(let i=0;i<await boxes.count();i++)await boxes.nth(i).check();
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(guide.locator("h2"),"Review the management report");
          assert.equal(await guide.locator(".is-done").count(),2);
          await guide.locator(sel("guide-open")).click();
          await contains(guide.locator("h2"),"Your workday summary");
          assert.equal(await guide.locator(".is-done").count(),3);
          await screenshot(page,key+"-complete");
          await checkGeometry(page);
          await guide.locator(sel("guide-exit")).last().click();
          assert.equal(await guide.isVisible(),false);
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // DP-14B: employee onboarding uses the real identity, assignment and journal workflows.
    for(const [w,h] of [[390,844],[1440,900]]){
      const key="onboarding-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try{
        await runCase(key,page,async()=>{
          const guide=page.locator("#business-guide");
          await page.locator("#workspace "+sel("guide-onboarding")).click();
          await contains(guide.locator("h2"),"Register the new designer");
          await page.locator("#workspace "+sel("create-staff")).click();
          await page.locator('#create-form [name="name"]').fill("Sam Demo");
          await page.locator('#create-form [name="role"]').fill("Designer");
          await page.locator('#create-form [name="site"]').selectOption("Demo Office A");
          await page.locator('#create-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(guide.locator("h2"),"Allocate available equipment");
          await guide.locator(sel("guide-open")).click();
          await page.locator("#workspace "+sel("detail","DEMO-ASSET-020")).click();
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          const staffSelect=page.locator('#edit-form [name="staffId"]');
          const newId=await staffSelect.locator("option").filter({hasText:"Sam Demo"}).getAttribute("value");
          assert.ok(newId);
          await staffSelect.selectOption(newId);
          assert.equal(await page.locator('#edit-form [name="status"]').inputValue(),"Checked Out");
          await page.locator('#edit-form [name="reason"]').fill("Fictional equipment handover verified.");
          await page.locator('#edit-form button[type="submit"]').click();
          await contains(guide.locator("h2"),"Allocate available equipment");
          for(const box of await page.locator('#edit-form input[type="checkbox"][required]').all())await box.check();
          await page.locator('#edit-form button[type="submit"]').click();
          await contains(guide.locator("h2"),"Document the handover");
          await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
          if(!(await page.locator(".note-compose").evaluate(el=>el.open)))await page.locator(".note-compose summary").click();
          await page.locator('#note-form [name="scope"]').selectOption("Assignment");
          await page.locator('#note-form [name="session"]').fill("Equipment handover");
          await page.locator('#note-form [name="detail"]').fill("Fictional setup and handover recorded.");
          await page.locator('#note-form button[type="submit"]').click();
          await contains(guide.locator("h2"),"Review the employee profile");
          await closeDialog(page,"#detail");
          await guide.locator(sel("guide-open")).click();
          await contains(guide.locator("h2"),"Your workday summary");
          assert.equal(await guide.locator(".is-done").count(),4);
          await contains(page.locator(".people-grid"),"DEMO-020");
          await screenshot(page,key+"-complete");
          await checkGeometry(page);
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // DP-14C: maintenance must follow the recorded inspection/repair/return sequence.
    for(const [w,h] of [[390,844],[1440,900]]){
      const key="maintenance-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try{
        await runCase(key,page,async()=>{
          const guide=page.locator("#business-guide");
          await page.locator("#workspace "+sel("guide-maintenance")).click();
          await contains(guide.locator("h2"),"Record the reported fault");
          await page.locator("#workspace "+sel("detail","DEMO-ASSET-001")).click();
          async function addNote(title,body){
            await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
            const composer=page.locator(".note-compose");
            if(!(await composer.evaluate(el=>el.open)))await composer.locator("summary").click();
            await page.locator('#note-form [name="scope"]').selectOption("Device");
            await page.locator('#note-form [name="session"]').fill(title);
            await page.locator('#note-form [name="detail"]').fill(body);
            await page.locator('#note-form button[type="submit"]').click();
            await contains(page.locator(".journal-timeline"),body);
          }
          async function changeStatus(status,reason,heading){
            await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
            assert.equal(await page.locator('#edit-form [name="staffId"]').inputValue(),"DEMO-EMP-001");
            await page.locator('#edit-form [name="status"]').selectOption(status);
            await page.locator('#edit-form [name="reason"]').fill(reason);
            const boxes=page.locator('#edit-form input[type="checkbox"][required]');
            assert.ok(await boxes.count()>0,"Expected operational evidence");
            await page.locator('#edit-form button[type="submit"]').click();
            await contains(guide.locator("h2"),heading);
            for(const box of await boxes.all())await box.check();
            await page.locator('#edit-form button[type="submit"]').click();
          }
          await addNote("Fault inspection","Fictional keyboard fault inspection recorded.");
          await contains(guide.locator("h2"),"Confirm repair intake");
          await changeStatus("In Repair","Fictional repair intake confirmed.","Confirm repair intake");
          await contains(guide.locator("h2"),"Document the repair result");
          await addNote("Repair completion","Fictional keyboard repair and testing completed.");
          await contains(guide.locator("h2"),"Return equipment to service");
          await changeStatus("Checked Out","Fictional return handover to Alex confirmed.","Return equipment to service");
          await closeDialog(page,"#detail");
          await contains(guide.locator("h2"),"Your workday summary");
          assert.equal(await guide.locator(".is-done").count(),4);
          await checkInventoryCustody(page,"DEMO-ASSET-001","Alex Example","Checked Out");
          await screenshot(page,key+"-complete");
          await checkGeometry(page);
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // DP-14D: recover custody without deleting the device or former employee.
    for(const [w,h] of [[390,844],[1440,900]]){
      const key="equipment-return-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try{
        await runCase(key,page,async()=>{
          const guide=page.locator("#business-guide");
          await page.locator("#workspace "+sel("guide-return")).click();
          await contains(guide.locator("h2"),"Record equipment recovery");
          await page.locator("#workspace "+sel("detail","DEMO-ASSET-017")).click();
          async function addReturnNote(title,body,scope){
            await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
            const composer=page.locator(".note-compose");
            if(!(await composer.evaluate(el=>el.open)))await composer.locator("summary").click();
            await page.locator('#note-form [name="scope"]').selectOption(scope);
            await page.locator('#note-form [name="session"]').fill(title);
            await page.locator('#note-form [name="detail"]').fill(body);
            await page.locator('#note-form button[type="submit"]').click();
            await contains(page.locator(".journal-timeline"),body);
          }
          await addReturnNote("Equipment return","Fictional notebook and accessories recovered.","Assignment");
          await contains(guide.locator("h2"),"Inspect the returned device");
          await addReturnNote("Return inspection","Fictional inspection confirms readiness.","Device");
          await contains(guide.locator("h2"),"Verify and release equipment");
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          await page.locator('#edit-form [name="staffId"]').selectOption("");
          assert.equal(await page.locator('#edit-form [name="status"]').inputValue(),"Available");
          await page.locator('#edit-form [name="reason"]').fill("Fictional custody recovery and readiness confirmed.");
          const recovered=page.locator('#edit-form [name="recovered"]');
          const ready=page.locator('#edit-form [name="ready"]');
          await recovered.check();
          await page.locator('#edit-form button[type="submit"]').click();
          await contains(guide.locator("h2"),"Verify and release equipment");
          await ready.check();
          await page.locator('#edit-form button[type="submit"]').click();
          await contains(guide.locator("h2"),"Review released custody");
          await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
          await contains(page.locator(".journal-timeline"),"Fictional notebook and accessories recovered.");
          await contains(page.locator(".journal-timeline"),"Fictional inspection confirms readiness.");
          await closeDialog(page,"#detail");
          await checkInventoryCustody(page,"DEMO-ASSET-017","Unassigned","Available");
          await guide.locator(sel("guide-open")).click();
          await contains(guide.locator("h2"),"Your workday summary");
          assert.equal(await guide.locator(".is-done").count(),4);
          await contains(page.locator(".people-grid"),"Robin Example");
          assert.equal(await page.locator(".people-grid "+sel("detail","DEMO-ASSET-017")).count(),0);
          await screenshot(page,key+"-complete");
          await checkGeometry(page);
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // DP-14E: combined workday summary, export and session reset.
    for(const [w,h] of [[390,844],[1440,900]]){
      const key="management-review-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try{
        await runCase(key,page,async()=>{
          await page.locator("#workspace "+sel("guide-management")).click();
          const review=page.locator(".workday-review");
          await contains(review,"0 of 4");
          await contains(review,"0 new records");
          await navigate(page,"overview");
          await page.locator("#workspace "+sel("guide-inventory")).click();
          const guide=page.locator("#business-guide");
          await page.locator("#workspace "+sel("review-keep","DEMO-ASSET-004")).click();
          await page.locator('#review-form [name="reason"]').fill("Fictional custody verified.");
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await guide.locator(sel("guide-open")).click();
          await page.locator("#workspace "+sel("apply")).first().click();
          await page.locator('#review-form [name="reason"]').fill("Fictional repair return verified.");
          for(const box of await page.locator('#review-form input[type="checkbox"][required]').all())await box.check();
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await guide.locator(sel("guide-open")).click();
          await contains(review,"1 of 4");
          await guide.locator(sel("guide-exit")).last().click();
          await navigate(page,"overview");
          await contains(page.locator(".business-cases"),"1 of 4");
          await page.locator("#workspace "+sel("guide-management")).first().click();
          await contains(review,"Completed · current outcome matches");
          const downloadPromise=page.waitForEvent("download");
          await review.locator(sel("export-workday")).click();
          const download=await downloadPromise;
          assert.equal(download.suggestedFilename(),"synthetic-workday-summary.json");
          const file=await download.path();
          const data=JSON.parse(await fs.readFile(file,"utf8"));
          assert.equal(data.cases.filter(c=>c.completed).length,1);
          assert.equal(data.counts.find(x=>x.label==="Pending reviews").after,0);
          assert.ok(data.comparison.records.some(x=>x.assetId==="DEMO-ASSET-004"&&x.decision==="Keep Reality"));
          await screenshot(page,key+"-summary");
          await checkGeometry(page);
          await page.locator("#site").selectOption("Demo Office A");
          assert.equal(await review.count(),0);
          await page.locator("#site").selectOption("All sites");
          await contains(review,"1 of 4");
          if(!(await page.locator(".demo-tools summary").isVisible()))await page.locator("#compact-nav-toggle").click();
          const controls=page.locator(".demo-tools");
          if(!(await controls.evaluate(el=>el.open)))await controls.locator("summary").click();
          page.once("dialog",d=>d.accept());
          await page.locator(sel("sample")).click();
          await navigate(page,"report");
          await contains(review,"0 of 4");
          await contains(review,"0 new records");
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // DP-14F: continuous workday navigation, pause/resume and no automatic mutations.
    for(const [w,h] of [[390,844],[1440,900]]){
      const key="continuous-workday-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try{
        await runCase(key,page,async()=>{
          const guide=page.locator("#business-guide");
          await page.locator("#workspace "+sel("guide-workday")).click();
          await contains(guide.locator("h2"),"Retain verified inventory");
          await contains(guide.locator(".workday-sequence"),"0 OF 4 CASES COMPLETED");
          assert.equal(await guide.locator(sel("guide-next-case")).count(),0);
          await page.locator("#workspace "+sel("review-keep","DEMO-ASSET-004")).click();
          await page.locator('#review-form [name="reason"]').fill("Fictional physical custody verified.");
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await guide.locator(sel("guide-open")).click();
          await page.locator("#workspace "+sel("apply")).first().click();
          await page.locator('#review-form [name="reason"]').fill("Fictional repair return verified.");
          for(const box of await page.locator('#review-form input[type="checkbox"][required]').all())await box.check();
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await guide.locator(sel("guide-open")).click();
          await contains(guide.locator("h2"),"Your workday summary");
          await guide.locator(sel("guide-next-case")).click();
          await contains(guide.locator("h2"),"Register the new designer");
          await page.locator("#workspace "+sel("create-staff")).click();
          await page.locator('#create-form [name="name"]').fill("Sam Demo");
          await page.locator('#create-form [name="role"]').fill("Designer");
          await page.locator('#create-form [name="site"]').selectOption("Demo Office A");
          await page.locator('#create-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(guide.locator("h2"),"Allocate available equipment");
          await guide.locator(sel("guide-pause")).first().click();
          assert.equal(await guide.isVisible(),false);
          await navigate(page,"overview");
          await contains(page.locator(".business-cases"),"1 of 4");
          await page.locator("#workspace "+sel("guide-workday")).first().click();
          await contains(guide.locator("h2"),"Allocate available equipment");
          await page.locator("#workspace "+sel("detail","DEMO-ASSET-020")).click();
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          const staffSelect=page.locator('#edit-form [name="staffId"]');
          const newId=await staffSelect.locator("option").filter({hasText:"Sam Demo"}).getAttribute("value");
          assert.ok(newId);
          await staffSelect.selectOption(newId);
          await page.locator('#edit-form [name="reason"]').fill("Fictional equipment handover verified.");
          for(const box of await page.locator('#edit-form input[type="checkbox"][required]').all())await box.check();
          await page.locator('#edit-form button[type="submit"]').click();
          await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
          const composer=page.locator(".note-compose");
          if(!(await composer.evaluate(el=>el.open)))await composer.locator("summary").click();
          await page.locator('#note-form [name="scope"]').selectOption("Assignment");
          await page.locator('#note-form [name="session"]').fill("Equipment handover");
          await page.locator('#note-form [name="detail"]').fill("Fictional equipment setup recorded.");
          await page.locator('#note-form button[type="submit"]').click();
          await closeDialog(page,"#detail");
          await guide.locator(sel("guide-open")).click();
          await contains(guide.locator("h2"),"Your workday summary");
          await guide.locator(sel("guide-next-case")).click();
          await contains(guide.locator("h2"),"Record the reported fault");
          await contains(guide.locator(".workday-sequence"),"2 OF 4 CASES COMPLETED");
          await screenshot(page,key+"-resumed");
          await checkGeometry(page);
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // DP-14G: narrative and matching in-form guidance do not confirm actions.
    for(const [w,h] of [[390,844],[1440,900]]){
      const key="request-context-"+w;
      const {context,page,errors}=await openPage(browser,w,h);
      try{
        await runCase(key,page,async()=>{
          await contains(page.locator(".portfolio-context"),"Business rules behind the interface");
          await page.locator("#workspace "+sel("guide-onboarding")).click();
          const guide=page.locator("#business-guide");
          await contains(guide.locator(".request-brief"),"People operations");
          await page.locator("#workspace "+sel("create-staff")).click();
          await contains(page.locator("#create-form .request-hint"),"Sam Demo");
          assert.equal(await page.locator('#create-form [name="name"]').inputValue(),"");
          await page.locator('#create-form [name="name"]').fill("Sam Demo");
          await page.locator('#create-form [name="role"]').fill("Designer");
          await page.locator('#create-form [name="site"]').selectOption("Demo Office A");
          await page.locator('#create-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await guide.locator(sel("guide-open")).click();
          await page.locator("#workspace "+sel("detail","DEMO-ASSET-020")).click();
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          await contains(page.locator("#edit-form .request-hint"),"Checked Out");
          assert.equal(await page.locator('#edit-form [name="staffId"]').inputValue(),"");
          const staffSelect=page.locator('#edit-form [name="staffId"]');
          const newId=await staffSelect.locator("option").filter({hasText:"Sam Demo"}).getAttribute("value");
          await staffSelect.selectOption(newId);
          const checks=page.locator('#edit-form input[type="checkbox"][required]');
          assert.ok(await checks.count()>0);
          for(const box of await checks.all())assert.equal(await box.isChecked(),false);
          await screenshot(page,key+"-edit");
          await checkGeometry(page,true);
          await closeDialog(page,"#detail");
          await guide.locator(sel("guide-exit")).click();
          await page.locator("#workspace "+sel("detail","DEMO-ASSET-020")).click();
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          assert.equal(await page.locator("#edit-form .request-hint").count(),0);
          await closeDialog(page,"#detail");
          assert.deepEqual(errors,[]);
        });
      }finally{await context.close()}
    }
    // Real workflows are run separately with a fresh sample state and motion enabled.
    for (const [w,h] of [[390,844],[1440,900]]) {
      const key="interaction-"+w;
      const {context,page,errors}=await openPage(browser,w,h,"no-preference");
      try {
        await runCase(key+"-journal-draft",page,async()=>{
          await device(page);
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          await page.locator('#edit-form [name="name"]').fill("DP13 draft device");
          await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
          if(!(await page.locator(".note-compose").evaluate(el=>el.open)))await page.locator(".note-compose summary").click();
          await page.locator('#note-form [name="session"]').fill("DP13 fictional note");
          await page.locator('#note-form [name="detail"]').fill("Browser regression test note.");
          await page.locator('#note-form button[type="submit"]').click();
          await contains(page.locator("#detail-feedback"),"Note added");
          await contains(page.locator(".journal-timeline"),"Browser regression test note.");
          await page.locator("#detail .detail-tabs "+sel("detail-tab","edit")).click();
          assert.equal(await page.locator('#edit-form [name="name"]').inputValue(),"DP13 draft device");
          await page.locator('#edit-form button[type="submit"]').click();
          await contains(page.locator("#detail-title"),"DP13 draft device");
          await closeDialog(page,"#detail");
        });
        await runCase(key+"-correction",page,async()=>{
          await device(page);
          await page.locator("#detail .detail-tabs "+sel("detail-tab","journal")).click();
          const note=page.locator(".journal-timeline .event-card").filter({hasText:"Browser regression test note."});
          await note.locator(sel("correct-note")).click();
          await visible(page.locator("#create-dialog[open]"));
          await contains(page.locator(".modal-original"),"Browser regression test note.");
          await page.locator('#correction-form [name="detail"]').fill("DP13 follow-up correction.");
          await page.locator('#correction-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(page.locator(".journal-timeline"),"DP13 follow-up correction.");
          await contains(page.locator(".journal-timeline"),"Browser regression test note.");
          await closeDialog(page,"#detail");
        });
        await runCase(key+"-review",page,async()=>{
          await navigate(page,"queue");
          const apply=page.locator("#workspace "+sel("apply")).first();
          await apply.click();
          await visible(page.locator("#review-form"));
          await contains(page.locator(".modal-context"),"Staged previous value");
          await page.locator('#review-form [name="reason"]').fill("DP13 fictional physical verification.");
          await page.locator('#review-form button[type="submit"]').click();
          assert.ok(await page.locator("#create-dialog").evaluate(el=>el.open),"Unverified correction must not apply");
          const boxes=page.locator('#review-form input[type="checkbox"][required]');
          for(let i=0;i<await boxes.count();i++) await boxes.nth(i).check();
          await page.locator('#review-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(page.locator("#feedback"),"Verified correction applied");
          await contains(page.locator(".queue-list"),"Completed");
        });
        await runCase(key+"-site-filter",page,async()=>{
          await navigate(page,"assets");
          await page.locator("#site").selectOption("Demo Office A");
          for (const card of await page.locator(".asset-card").all()) await contains(card.locator(".asset-location"),"Demo Office A");
          await page.locator("#search").fill("__no_matching_record__");
          await contains(page.locator("#workspace"),"No matching assets");
          await page.locator("#search").fill("");
          await page.locator("#site").selectOption("All sites");
        });
        await runCase(key+"-empty-and-create",page,async()=>{
          if (!(await page.locator(".demo-tools summary").isVisible())) await page.locator("#compact-nav-toggle").click();
          await page.locator(".demo-tools summary").click();
          page.once("dialog",d=>d.accept());
          await page.locator(sel("empty")).click();
          await navigate(page,"assets");
          await contains(page.locator("#workspace"),"No matching assets");
          await page.locator("#workspace "+sel("create-asset")).click();
          await page.locator('#create-form [name="name"]').fill("DP13 fictional device");
          const required=page.locator('#create-form input[type="checkbox"][required]');
          for(let i=0;i<await required.count();i++) await required.nth(i).check();
          const reason=page.locator('#create-form [name="reason"]');
          if(await reason.count()) await reason.fill("DP13 fictional setup.");
          await page.locator('#create-form button[type="submit"]').click();
          await page.locator("#create-dialog").waitFor({state:"hidden"});
          await contains(page.locator("#workspace"),"DP13 fictional device");
          await screenshot(page,key+"-created-device");
        });
        await runCase(key+"-runtime",page,async()=>assert.deepEqual(errors,[]));
      }finally{await context.close()}
    }
  }finally{
    await browser.close();
    await fs.writeFile(path.join(out,"results.json"),JSON.stringify({baseURL,results},null,2));
    const failed=results.filter(x=>x.status==="failed");
    console.log("Browser checks:",results.length-failed.length,"passed,",failed.length,"failed");
    if(failed.length)process.exitCode=1;
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
