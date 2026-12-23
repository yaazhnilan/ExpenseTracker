// The rules in openspec/specs, checked in the real app.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { start, stop, openApp, ready, saved, addEntry, entry } from './helpers.mjs';
before(start); after(stop);

const app = (name, opts, fn) => test(name, async () => {
  const a = await openApp(opts);
  try { await fn(a.page, a); assert.deepEqual(a.errors, [], 'errors in the page'); } finally { await a.close(); }
});

app('entries: an added expense is still there after a reload', {}, async page => {
  await addEntry(page, { amount: 120.5, category: 'Food', method: 'UPI', note: 'Lunch' });
  await page.reload(); await ready(page);
  const [e] = await page.evaluate(() => entries);
  assert.deepEqual([e.type, e.amount, e.category, e.method, e.date, e.note], ['expense', 120.5, 'Food', 'UPI', '2026-12-15', 'Lunch']);
});

app('entries: savings and transfers are not spending', {}, async page => {
  await addEntry(page, { amount: 100, method: 'UPI' });
  await addEntry(page, { type: 'saving', amount: 5000 });
  await addEntry(page, { type: 'transfer', amount: 2000 });
  assert.match(await page.textContent('#actSummary'), /^₹100 spent · 3 entries$/);
});

app('entries: delete can be undone', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async page => {
  await page.click('#tabbar [data-tab="activity"]');
  await page.click('#list .item'); await page.click('#deleteBtn');
  assert.equal(await page.evaluate(() => entries.length), 0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await saved(page);
  assert.equal((await page.evaluate(() => DB.allEntries())).length, 1);
});

app('entries: notes are shown as text, never run as HTML', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40, { note: '<img src=x onerror="window.hacked=1">' })] } }, async page => {
  await page.click('#tabbar [data-tab="activity"]');
  assert.match(await page.textContent('#list'), /<img src=x/);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
});

app('months: salary on the 30th counts for next month', {}, async page => {
  await addEntry(page, { type: 'income', amount: 50000, category: 'Salary', date: '2026-11-30' });
  const [e] = await page.evaluate(() => entries);
  assert.equal(e.date, '2026-11-30'); assert.equal(e.forMonth, '2026-12');
});

app('months: salary early in the month, and other income, count for their own month', {}, async page => {
  await addEntry(page, { type: 'income', amount: 50000, category: 'Salary', date: '2026-12-01' });
  await addEntry(page, { type: 'income', amount: 900, category: 'Other income', date: '2026-11-30' });
  assert.deepEqual(await page.evaluate(() => entries.map(monthOf)), ['2026-12', '2026-11']);
});

app('repeats: missed months are added once, on the last day of short months', { now: '2026-04-30T10:00:00', seed: { settings: {
  recurring: [{ id: 'r', type: 'expense', amount: 10, category: 'Rent', method: 'UPI', note: '', freq: 'monthly', day: 31, lastMonth: '2026-01' }] } } }, async page => {
  const dates = () => page.evaluate(() => entries.map(e => e.date).sort());
  assert.deepEqual(await dates(), ['2026-02-28', '2026-03-31', '2026-04-30']);
  await saved(page); await page.reload(); await ready(page);
  assert.equal((await dates()).length, 3);
});

app('repeats: weekly catches up, paused adds nothing', { seed: { settings: { recurring: [
  { id: 'w', type: 'expense', amount: 10, category: 'Food', freq: 'weekly', lastDate: '2026-12-01' },
  { id: 'p', type: 'expense', amount: 10, category: 'Food', freq: 'daily', lastDate: '2026-12-01', paused: true }] } } }, async page => {
  assert.deepEqual(await page.evaluate(() => entries.map(e => [e.recurringId, e.date])), [['w', '2026-12-08'], ['w', '2026-12-15']]);
});

app('home: old bank balance data is ignored, and Home shows what was spent', { seed: { settings: { bankAsked: false, bank: { amount: 10000, asOf: '2026-12-01', setAt: 0, card: 'credit' } },
  entries: [entry('a', '2026-12-10', 'expense', 500)] } }, async page => {
  assert.equal(await page.textContent('#heroLabel'), 'Spent');
  assert.equal(await page.textContent('#monthTotal'), '₹500');
  assert.ok(!/bank balance/i.test(await page.evaluate(() => document.body.textContent)));
});

app('home: a new person is not asked anything when the app opens', { seed: {} }, async page => {
  await page.clock.runFor(1000);
  assert.equal(await page.evaluate(() => document.querySelectorAll('dialog[open]').length), 0);
});

app('planning: safe to spend uses the budget, else 80% of income', { seed: { settings: { budget: 17000 } } }, async page => {
  const safe = (s, e) => page.evaluate(([s, e]) => safeToSpend(s, e), [s, e]);
  assert.equal((await safe(0, 0)).perDay, 1000); // 17 days left, today included
  assert.equal((await safe(20000, 0)).perDay, 0);
  await page.evaluate(() => { settings.budget = 0; });
  assert.equal((await safe(0, 21250)).perDay, 1000);
  assert.equal(await safe(0, 0), null);
});

app('planning: Plan shows goals, repeats and yearly expenses only', {}, async page => {
  await page.click('#tabbar [data-tab="plan"]');
  assert.deepEqual(await page.locator('[data-view="plan"] h3').allTextContents(), ['Savings goals', 'Repeating', 'Yearly expenses']);
});

const oldMoney = {
  loans: [{ id: 'l', name: 'Car loan', icon: '🚗', original: 100000, balance: 100000, rate: 12, emi: 5000, asOf: '2026-12' }],
  assets: [{ id: 'f', name: 'My FD', kind: 'FD / RD', value: 50000, updated: 0 }], nwHistory: { '2026-11': -45000 },
};
app('backup: old loans and assets are kept and backed up, but never shown', { seed: { settings: oldMoney,
  entries: [entry('e', '2026-12-05', 'expense', 5000, { category: 'EMI', note: 'Car EMI' })] } }, async page => {
  for (const t of ['home', 'activity', 'insights', 'plan', 'settings']) {
    await page.evaluate(t => setTab(t), t);
    assert.ok(!/net worth|car loan|my fd|loans/i.test(await page.evaluate(() => document.body.innerText)), t);
  }
  await addEntry(page, { amount: 10, method: 'UPI' });
  await page.evaluate(() => saveSettings()); await saved(page); await page.reload(); await ready(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => fullBackup())]);
  const data = JSON.parse(await readFile(await dl.path(), 'utf8'));
  assert.ok(data.entries.some(e => e.id === 'e' && e.amount === 5000));
  for (const k of Object.keys(oldMoney)) assert.deepEqual(data.settings[k], oldMoney[k], k);
});

app('insights: the Savings card is there and not on Home', { seed: {
  entries: [entry('s', '2026-12-01', 'income', 60000, { category: 'Salary' }), entry('i', '2026-12-05', 'saving', 8000, { category: 'SIP / Mutual fund' })] } }, async page => {
  assert.ok(await page.isVisible('#recent'));
  assert.ok(!(await page.locator('[data-view="home"] h3').allTextContents()).includes('Savings'));
  await page.click('#tabbar [data-tab="insights"]');
  assert.match(await page.textContent('#summary'), /Saved this month\s*₹8,000/);
});

app('insights: only the main cards, for a month and a year', { seed: {
  settings: { categories: [{ name: 'Food', icon: '🍔', budget: 2000 }, { name: 'Shopping', icon: '🛍️' }] },
  entries: [entry('s', '2026-12-01', 'income', 60000, { category: 'Salary' }), entry('i', '2026-12-05', 'saving', 8000, { category: 'SIP / Mutual fund' }),
    entry('a', '2026-12-08', 'expense', 900, { category: 'Food', method: 'UPI', note: 'Cafe' }), entry('b', '2026-12-09', 'expense', 700, { category: 'Shopping', method: 'UPI', note: 'Store' })] } }, async page => {
  await page.click('#tabbar [data-tab="insights"]');
  const cards = () => page.locator('#summary h3').allTextContents();
  assert.deepEqual(await cards(), ['Spending pace', 'Where it went', 'Last 6 months', 'Category limits', 'Savings', 'Savings rate, last 6 months']);
  await page.click('#periodSeg [data-period="year"]');
  assert.deepEqual(await cards(), ['Month by month', 'Where it went', 'Savings']);
  assert.ok(await page.isVisible('#reportBtn'));
});

app('planning: old 80C data is ignored, and its entries stay', { now: '2027-02-15T10:00:00', seed: { settings: { tax: { on: true, other: { 2026: 20000 } } },
  entries: [entry('a', '2026-12-10', 'saving', 5000, { category: 'PPF / EPF' })] } }, async page => {
  for (const t of ['home', 'activity', 'insights', 'plan', 'settings']) {
    await page.evaluate(t => setTab(t), t);
    assert.ok(!/80C|tax saving/i.test(await page.evaluate(() => document.body.innerText)), t);
  }
  assert.deepEqual(await page.evaluate(() => entries.map(e => [e.category, e.amount])), [['PPF / EPF', 5000]]);
});

app('sms: a link opens a draft, and the same SMS is not added twice', { hash: '#sms=' + encodeURIComponent('Rs.250 debited from A/c XX1234 on 14-12-26 to VPA swiggy@okaxis UPI') }, async page => {
  assert.equal(await page.evaluate(() => entries.length), 0);
  assert.equal(await page.textContent('#formTitle'), 'Review from SMS');
  assert.equal(await page.inputValue('#amount'), '250');
  await page.click('#saveBtn'); await saved(page);
  assert.deepEqual(await page.evaluate(() => [entries.length, entries[0].category, drafts.length]), [1, 'Food', 0]);
  await page.evaluate(() => handleIncomingSms('Rs.250 debited from A/c XX1234 on 14-12-26 to VPA swiggy@okaxis UPI'));
  assert.deepEqual(await page.evaluate(() => [entries.length, drafts.length]), [1, 0]);
});

app('backup: no PIN in the file, and restoring twice adds nothing twice', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)], settings: { budget: 9000 } } }, async page => {
  await page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => fullBackup())]);
  const text = await readFile(await dl.path(), 'utf8'), data = JSON.parse(text);
  assert.ok(!text.includes('pinHash') && !text.includes('pinSalt'));
  assert.equal(data.entries.length, 1); assert.equal(data.settings.budget, 9000);
  await page.evaluate(async t => { entries = []; settings.budget = 0; await restoreJSON(t); await restoreJSON(t); }, text);
  assert.deepEqual(await page.evaluate(() => [entries.length, settings.budget, !!settings.pinHash]), [1, 9000, true]);
});

app('backup: CSV cells survive commas, quotes and line breaks', {}, async page => {
  const cell = 'Tea, "special"\nx';
  assert.deepEqual(await page.evaluate(c => parseCSV(['a', c].map(csvCell).join(',')), cell), [['a', cell]]);
});

app('lock: a wrong PIN stays locked, five in a row wait, the right one opens', {}, async page => {
  await page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); saveSettings(); });
  await saved(page); await page.reload(); await ready(page);
  const type = async pin => { for (const k of pin) await page.click(`#pinPad [data-k="${k}"]`); };
  assert.ok(await page.isVisible('#lock'));
  for (let i = 1; i <= 5; i++) { await type('0000'); await page.waitForFunction(() => typed === '' && document.getElementById('lockMsg').textContent); await page.clock.runFor(400); }
  assert.match(await page.textContent('#lockMsg'), /Wait 30 seconds/);
  await type('1234'); assert.ok(await page.isVisible('#lock'));
  await page.clock.runFor(31000);
  await type('1234'); await page.clock.runFor(400);
  await page.waitForSelector('#lock', { state: 'hidden' });
});

app('offline: opens without a connection after the first visit', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async (page, { context }) => {
  // Wait for the offline copy to be installed. Don't wait for it to control this page: a page that
  // was already loading when it activated is only taken over on the next open, which is the one tested here.
  await page.evaluate(() => navigator.serviceWorker.ready.then(r => r.active.state === 'activated' || new Promise(done => {
    r.active.addEventListener('statechange', () => done(true), { once: true });
  })));
  await context.setOffline(true);
  await page.reload(); await ready(page);
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'page did not come from the offline copy');
  assert.equal(await page.evaluate(() => entries.length), 1);
});
