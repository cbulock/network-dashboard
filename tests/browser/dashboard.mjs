// Run npm run build, then npm run test:browser with Edge installed.
// Set BROWSER_CHANNEL=chrome for Chrome instead.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { deviceFixture, lookups } from '../fixtures/device-ux.js';

const devices = Array.from({ length: 50 }, (_, index) => ({
  ...deviceFixture(), id: 999999 + index, displayName: `Device ${index + 1}`,
  name: `Device ${index + 1}`, deviceType: 'Switch', vlans: lookups.vlans,
  reservedRanges: [{ id: 1, ips: ['10.0.0.32'] }],
}));

test('dashboard interactions with isolated inventory data', async t => {
  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, DATABASE_URL: '', NITRO_HOST: '127.0.0.1', NITRO_PORT: '45872' },
  });
  t.after(() => server.kill());
  const [message] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(15000) });
  const base = 'http://127.0.0.1:45872';
  assert.ok(message.toString().includes(base), message.toString());
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
  t.after(() => browser.close());
  const context = await browser.newContext({ colorScheme: 'light' });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const writes = [];
  let holdSave;
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') {
      writes.push({ path, body: request.postDataJSON() });
      if (holdSave) await holdSave.promise;
    }
    const json = path.endsWith('/lookups') ? lookups
      : path.endsWith('/devices') && request.method() === 'GET' ? { devices }
      : path.endsWith('/merge') ? { sources: [], tags: 1, addresses: 1, conflicts: [], blockers: [] }
      : { device: devices[0] };
    await route.fulfill({ json });
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const focused = locator => locator.evaluate(node => node.matches(':focus'));
  const checkWidths = async () => {
    for (const width of [320, 390, 768, 1024, 1360]) {
      await page.setViewportSize({ width, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, page.url());
    }
  };

  // SSR has no database. Use the actual retry flow to load browser fixtures.
  await page.goto(base, { timeout: 30000 });
  await page.waitForFunction(() => customElements.get('cindor-select') !== undefined);
  await button('Refresh').click();
  await page.locator('.device-row').first().waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  const theme = page.locator('.theme-control select');
  for (const preference of ['dark', 'light', 'system']) {
    await theme.selectOption(preference);
    await page.waitForFunction(value =>
      document.querySelector('meta[name="color-scheme"]').content === (value === 'system' ? 'light dark' : value)
      && document.documentElement.dataset.theme === (value === 'dark' ? 'dark' : 'light'), preference);
    if (preference === 'dark') {
      // Verify the saved override even before Vue takes over.
      const initial = await context.newPage();
      await initial.route('**/_nuxt/*.js', route => route.abort());
      await initial.goto(base);
      assert.equal(await initial.locator('meta[name="color-scheme"]').getAttribute('content'), 'dark');
      assert.equal(await initial.locator('html').getAttribute('data-theme'), 'dark');
      await initial.close();
    }
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.locator('html[data-theme=dark]').waitFor();
  await button('Expand Device 1').click();
  await checkWidths();
  await button('Collapse Device 1').click();
  await page.setViewportSize({ width: 390, height: 800 });
  const table = page.getByRole('table', { name: /Device inventory/ });
  assert.equal(await table.getByRole('columnheader').count(), 5);
  assert.equal(await table.getByRole('rowheader').count(), 25);
  const row = table.locator('.device-row').first();
  const nameBounds = await row.locator('.device-name').boundingBox();
  const addressBounds = await row.locator('.address-cell .mono').boundingBox();
  assert.equal(addressBounds.x, nameBounds.x);
  assert.equal(await table.locator('[aria-sort=ascending]').innerText(), 'Device');
  await page.locator('.sort-controls button').click();
  assert.equal(await table.locator('[aria-sort=descending]').innerText(), 'Device');
  await page.locator('.sort-controls button').click();
  await button('Filters').click();
  const summaries = page.locator('.inventory-filter summary');
  await summaries.first().press('Enter');
  await page.locator('.inventory-filter[open] input').last().press('Tab');
  assert.ok(await focused(summaries.nth(1)));
  assert.equal(await page.locator('.inventory-filter[open]').count(), 0);
  await summaries.nth(1).press('Enter');
  await page.locator('.inventory-filter[open] label').first().click();
  await page.locator('.filter-chip').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await focused(summaries.nth(1)));
  await page.locator('.filter-chip').click();
  await button('Filters').click();
  for (const [direction, number] of [['Next', 26], ['Previous', 1]]) {
    await button(direction + ' page').press('Enter');
    const first = button('Expand Device ' + number);
    assert.ok(await focused(first));
    const { y } = await first.boundingBox();
    assert.ok(y >= 0 && y < 200);
  }
  await page.locator('.pagination select').selectOption('50');
  assert.equal(await table.getByRole('rowheader').count(), 50);
  assert.ok(await focused(button('Expand Device 1')));
  await page.getByRole('link', { name: 'Device cleanup' }).click();
  await page.getByRole('columnheader', { name: 'Outside reserved ranges' }).waitFor({ state: 'attached' });
  await checkWidths();
  await page.getByRole('link', { name: 'Back to device inventory' }).click();
  await page.getByRole('link', { name: 'New device' }).click();
  const label = page.getByRole('textbox', { name: 'Inventory label' });
  await label.waitFor();
  await checkWidths();
  assert.equal(await page.locator('[name=hostname], .hostname-options').count(), 0);
  await button('Create device').click();
  assert.ok(await focused(label));
  await label.fill('   ');
  await button('Create device').click();
  assert.ok(await focused(label));
  assert.equal(writes.length, 0);
  await label.fill('  Device 1  ');
  await button('Create device').click();
  await page.locator('.detail-section').first().waitFor();
  assert.deepEqual(writes[0], {
    path: '/api/inventory/devices', body: { displayName: 'Device 1', mac: null, notes: '', tags: [] },
  });
  await checkWidths();
  await button('Edit organization').click();
  assert.ok(await focused(page.getByRole('combobox', { name: 'Device type' })));
  await page.locator('[data-editor=organization] button[type=button]').last().click();
  await page.locator('.advanced-actions summary').click();
  const merge = button('Merge duplicate…');
  await merge.click();
  const search = page.locator('.merge-search input');
  await search.fill('Device');
  await search.press('Enter');
  await page.locator('.merge-candidates button').first().click();
  await page.locator('.merge-preview').waitFor();
  await page.keyboard.press('Escape');
  await merge.click();
  await search.waitFor();
  assert.ok(await focused(search));
  await page.keyboard.press('Escape');
  assert.ok(await focused(merge));

  await page.locator('.main-nav a[href="/reserved-ranges"]').click();
  await page.locator('.device-label').first().waitFor();
  await checkWidths();
  await page.locator('.main-nav a[href="/network"]').click();
  await page.locator('#vlan-editor').waitFor();
  await checkWidths();
  for (const [action, fields] of [
    ['Save VLAN', { vlanId: '12', vlanName: 'Lab', subnet: '10.0.12.0/24' }],
    ['Save reserved range', { rangeName: 'Lab', rangeStartIp: '10.0.12.1', rangeEndIp: '10.0.12.5' }],
  ]) {
    const input = name => page.locator(`cindor-input[name="${name}"] input`);
    for (const [name, value] of Object.entries(fields)) await input(name).fill(value);
    holdSave = Promise.withResolvers();
    await button(action).click();
    try {
      await button('Saving…').waitFor();
      for (const name of Object.keys(fields)) assert.ok(await input(name).isDisabled(), name);
    } finally {
      holdSave.resolve();
      holdSave = null;
    }
    await button(action).waitFor();
    assert.equal(await input(Object.keys(fields)[0]).inputValue(), '');
  }
  assert.deepEqual(errors, []);
});
