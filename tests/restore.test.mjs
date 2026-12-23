// Restoring a full backup brings the settings back, not only the entries.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { start, stop, openApp, ready, saved, entry } from './helpers.mjs';
before(start); after(stop);

const oldPhone = {
  entries: [entry('a', '2026-12-10', 'expense', 500)],
  settings: { accent: 'plum', theme: 'dark', showPaise: true, hiddenTips: { tip: 'forever' }, salaryAsked: true },
};
async function makeBackup() {
  const a = await openApp({ seed: oldPhone });
  try {
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.evaluate(() => fullBackup())]);
    return await readFile(await dl.path());
  } finally { await a.close(); }
}
async function restoreOn(seed, buffer) {
  const a = await openApp({ seed });
  try {
    await a.page.setInputFiles('#importFile', { name: 'backup.json', mimeType: 'application/json', buffer });
    await a.page.waitForFunction(() => /^Restored/.test(document.getElementById('toast').textContent));
    await saved(a.page); await a.page.reload(); await ready(a.page);
    const got = await a.page.evaluate(() => ({ count: entries.length, settings, colour: document.querySelector('meta[name="theme-color"]').content }));
    assert.deepEqual(a.errors, []);
    return got;
  } finally { await a.close(); }
}

test('restore: a new phone gets the colour and other settings back', async () => {
  const { count, settings, colour } = await restoreOn({}, await makeBackup());
  assert.equal(count, 1);
  for (const k of Object.keys(oldPhone.settings)) assert.deepEqual(settings[k], oldPhone.settings[k], k);
  assert.equal(colour, '#7e22ce');
});

test('restore: an old backup without a colour, or with a bank balance or 80C tracking, still works', async () => {
  const old = Buffer.from(JSON.stringify({ app: 'expense-tracker', version: 2, entries: oldPhone.entries,
    settings: { budget: 5000, bank: { amount: 10000, asOf: '2026-12-01', setAt: 0, card: 'credit' }, tax: { on: true, other: { 2026: 20000 } } } }));
  const { count, settings } = await restoreOn({ settings: { accent: 'teal' } }, old);
  assert.deepEqual([count, settings.accent, settings.budget, settings.bank, settings.tax], [1, 'teal', 5000, undefined, undefined]);
});

test('restore: loans and assets from an old backup are kept on a new phone', async () => {
  const loans = [{ id: 'l', name: 'Car loan', balance: 100000, rate: 12, emi: 5000, asOf: '2026-12' }];
  const assets = [{ id: 'f', name: 'My FD', kind: 'FD / RD', value: 50000, updated: 0 }];
  const old = Buffer.from(JSON.stringify({ app: 'expense-tracker', version: 2, entries: [entry('e', '2026-12-05', 'expense', 5000)], settings: { loans, assets, nwHistory: { '2026-11': -45000 } } }));
  const { count, settings } = await restoreOn({}, old);
  assert.deepEqual([count, settings.loans, settings.assets, settings.nwHistory], [1, loans, assets, { '2026-11': -45000 }]);
});
