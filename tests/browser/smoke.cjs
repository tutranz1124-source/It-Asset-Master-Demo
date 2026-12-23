const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE_URL = process.env.DEMO_URL || 'http://127.0.0.1:8080/';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`);
  });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('#viewAssetMaster', { state: 'visible', timeout: 15000 });

    // Confirm Asset Master rendered populated demo data with no login gate
    await page.waitForFunction(
      () => document.body.innerText.includes('ACME-001'),
      { timeout: 15000 }
    );

    // Confirm Reset Demo Data button is present in the utility dock
    await page.waitForSelector('#itam-demo-reset', { state: 'visible', timeout: 10000 });

    // Verify Recycle Bin -> Asset Inventory restores #viewAssetMaster visibility
    await page.click('#tabBtnRecycleBin');
    await page.waitForSelector('#viewRecycleBin', { state: 'visible', timeout: 10000 });
    await page.click('#tabBtnAssets');
    await page.waitForSelector('#viewRecycleBin', { state: 'hidden', timeout: 10000 });
    await page.waitForSelector('#viewAssetMaster', { state: 'visible', timeout: 10000 });

    // Verify Fleet Intelligence defaults to "All Sites" and shows demo devices
    await page.click('#btnMainTabFleetIntelligence');
    await page.waitForSelector('#viewFleetIntelligence', { state: 'visible', timeout: 15000 });
    const selectedSite = await page.$eval('#fleetFilterSite', (el) => el.value);
    assert.equal(selectedSite, '', `Expected Fleet Intelligence default site to be "" (All Sites), got "${selectedSite}"`);
    await page.waitForFunction(
      () => {
        const text = document.getElementById('viewFleetIntelligence')?.innerText || '';
        return text.includes('ACME-001') || text.includes('matching');
      },
      { timeout: 15000 }
    );

    assert.equal(badResponses.length, 0, `HTTP >=400 responses:\n${badResponses.join('\n')}`);
    assert.equal(pageErrors.length, 0, `Page errors:\n${pageErrors.join('\n')}`);
    assert.equal(consoleErrors.length, 0, `Console errors:\n${consoleErrors.join('\n')}`);

    console.log('Static demo smoke check passed: Asset Master, Recycle Bin nav, Fleet Intelligence, Reset button, zero console/404 errors.');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
