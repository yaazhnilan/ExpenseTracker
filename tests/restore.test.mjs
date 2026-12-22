// Restoring a full backup brings the settings back, not only the entries.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { start, stop, openApp, ready, saved, entry } from './helpers.mjs';
before(start); after(stop);

const setAt = new Date('2026-12-10T12:00:00+05:30').getTime();
const oldPhone = {
  entries: [
    entry('before', '2026-12-10', 'expense', 500, { created: setAt - 1000 }), // already in the balance
    entry('after', '2026-12-11', 'expense', 300, { created: setAt + 86400000 }),
  ],
  settings: { accent: 'plum', theme: 'dark', showPaise: true, hiddenTips: { tip: 'forever' }, salaryAsked: true,
    bank: { amount: 10000, asOf: '2026-12-10', setAt, card: 'debit' }, bankHistory: [{ amount: 10000, at: setAt }] },
};
async function makeBackup() {
  const a = await openApp({ seed: oldPhone });
  try {
    assert.equal(await a.page.evaluate(() => bankBalance()), 9700);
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
    const got = await a.page.evaluate(() => ({ balance: bankBalance(), settings, colour: document.querySelector('meta[name="theme-color"]').content }));
    assert.deepEqual(a.errors, []);
    return got;
  } finally { await a.close(); }
}

test('restore: a new phone gets the bank balance, colour and other settings back', async () => {
  const { balance, settings, colour } = await restoreOn({}, await makeBackup());
  assert.equal(balance, 9700);
  for (const k of Object.keys(oldPhone.settings)) assert.deepEqual(settings[k], oldPhone.settings[k], k);
  assert.equal(colour, '#7e22ce');
});

test('restore: a bank balance already set on this phone is kept', async () => {
  const bank = { amount: 2000, asOf: '2026-12-14', setAt: new Date('2026-12-14T12:00:00+05:30').getTime(), card: 'credit' };
  const { balance, settings } = await restoreOn({ settings: { bank } }, await makeBackup());
  assert.equal(balance, 2000);
  assert.deepEqual(settings.bank, bank);
});

test('restore: an old backup without a balance or colour changes neither', async () => {
  const bank = { amount: 2000, asOf: '2026-12-14', setAt: 0, card: 'credit' };
  const old = Buffer.from(JSON.stringify({ app: 'expense-tracker', version: 1, entries: [], settings: { budget: 5000 } }));
  const { balance, settings } = await restoreOn({ settings: { bank, accent: 'teal' } }, old);
  assert.deepEqual([balance, settings.accent, settings.budget], [2000, 'teal', 5000]);
});
