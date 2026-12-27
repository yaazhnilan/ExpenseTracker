// Ways to lose data or get past the lock: two windows, failed saves, old versions, files someone changed.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, app, ready, saved, addEntry, entry, openSetting, toastSays, reopen, away, downloaded, restoreFile } from './helpers.mjs';
before(start); after(stop);

const second = async ({ context, url }) => { const p = await context.newPage(); p.setDefaultTimeout(5000); await p.goto(url); await ready(p); return p; };
const inDb = page => page.evaluate(async () => (await DB.allEntries()).map(e => e.amount).sort((a, b) => a - b));
const amounts = (page, want) => page.waitForFunction(w => JSON.stringify(entries.map(e => e.amount).sort((a, b) => a - b)) === w, JSON.stringify(want));
// As on a phone that paused the window: it hears nothing from the other one.
const deaf = page => page.evaluate(() => windows.close());

app('two windows: entries added in each are kept and shown in both', {}, async (page, a) => {
  const other = await second(a);
  await addEntry(page, { amount: 10 }); await amounts(other, [10]);
  await addEntry(other, { amount: 20 }); await amounts(page, [10, 20]);
  assert.deepEqual(await inDb(page), [10, 20]);
  for (const p of [page, other]) assert.equal(await p.textContent('#monthTotal'), '₹30');
});

app('two windows: a paused window loses nothing and catches up when it comes back', { seed: { entries: [entry('x', '2026-12-10', 'expense', 1), entry('y', '2026-12-10', 'expense', 2)] } }, async (page, a) => {
  const other = await second(a); await deaf(page); await deaf(other);
  await addEntry(page, { amount: 10 });
  await page.evaluate(() => { entries = entries.filter(e => e.id !== 'x'); return saveEntries(); });
  await addEntry(other, { amount: 20 });
  assert.deepEqual(await inDb(page), [2, 10, 20]);
  await away(page, 1000); await away(other, 1000);
  await amounts(page, [2, 10, 20]); await amounts(other, [2, 10, 20]);
});

app('two windows: different settings are both kept', {}, async (page, a) => {
  const other = await second(a); await deaf(page); await deaf(other);
  await openSetting(page, 'budget'); await page.fill('#budgetInput', '5000'); await saved(page);
  await openSetting(other, 'theme'); await other.click('#themeSeg [data-theme="dark"]'); await reopen(other);
  assert.deepEqual(await other.evaluate(() => [settings.budget, settings.theme]), [5000, 'dark']);
});

app('two windows: a repeat that comes due is added once', { seed: { settings: { recurring: [{ id: 'w', type: 'expense', amount: 10, category: 'Food', freq: 'weekly', day: 15, lastDate: '2026-12-15' }] } } }, async (page, a) => {
  const other = await second(a); await deaf(page); await deaf(other);
  for (const p of [page, other]) { await p.clock.setSystemTime(new Date('2026-12-22T09:00:00+05:30')); await away(p, 1000); await amounts(p, [10]); await saved(p); }
  assert.deepEqual(await inDb(page), [10]);
});

app('two windows: many saves at once all arrive', {}, async (page, a) => {
  const other = await second(a);
  const burst = from => { for (let i = 0; i < 20; i++) { entries.push({ id: 'n' + (from + i), date: '2026-12-10', type: 'expense', amount: from + i, category: 'Food', method: '', note: '', created: i }); saveEntries(); } return writeChain; };
  await Promise.all([page.evaluate(burst, 1), other.evaluate(burst, 21)]);
  const all = Array.from({ length: 40 }, (_, i) => i + 1);
  await amounts(page, all); await amounts(other, all); assert.deepEqual(await inDb(page), all);
});

app('two windows: saving an entry that the other window deleted says so', { seed: { entries: [entry('x', '2026-12-10', 'expense', 1)] } }, async (page, a) => {
  const other = await second(a);
  await page.click('#recent .item');
  await other.click('#recent .item'); await other.click('#deleteBtn'); await amounts(page, []);
  await page.fill('#amount', '5'); await page.click('#saveBtn'); await toastSays(page, /deleted in another window/); await saved(page);
  assert.deepEqual(await inDb(page), []);
});

app('saving: a failed save says so, and the entry is stored with the next one', {}, async page => {
  await page.evaluate(() => { window.real = DB.changeEntries; DB.changeEntries = async () => { throw new Error('disk full'); }; });
  await addEntry(page, { amount: 10 }); await toastSays(page, /Could not save/);
  await away(page, 1000); await page.evaluate(() => reading); await amounts(page, [10]);
  await page.evaluate(() => { DB.changeEntries = real; }); await addEntry(page, { amount: 20 });
  assert.deepEqual(await inDb(page), [10, 20]);
});

app('updates: data from the first version is moved over, with a copy kept', {}, async page => {
  await page.evaluate(async () => {
    const tx = (await DB.open()).transaction(['entries', 'kv'], 'readwrite'); tx.objectStore('entries').clear(); tx.objectStore('kv').clear();
    await new Promise(r => { tx.oncomplete = r; });
    localStorage.setItem('expenses.v1', JSON.stringify([{ id: 'o', amount: 9, category: 'Food', date: '2026-12-01', note: 'Old' }]));
    localStorage.setItem('expenses.settings.v1', '{"budget":500}');
  });
  await page.reload(); await ready(page); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [entries.map(e => [e.id, e.type, e.amount, e.note]), settings.budget]), [[['o', 'expense', 9, 'Old']], 500]);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem('expenses.v1'), JSON.parse(localStorage.getItem('expenses.v1.migrated')).length]), [null, 1]);
});

const setPin = page => page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); await saveSettings(); });
const typePin = async (page, pin) => { await page.evaluate(async p => { for (const k of p) await pressKey(k); }, pin); await page.clock.runFor(400); };

app('lock: "Change" without a new PIN keeps the old one', {}, async page => {
  await setPin(page); await openSetting(page, 'pin'); await page.click('#pinChange'); assert.match(await page.textContent('#pinBox'), /old PIN works until/);
  await reopen(page); assert.ok(await page.isVisible('#lock'));
  await typePin(page, '1234'); await openSetting(page, 'pin'); await page.click('#pinChange'); await page.fill('#pinNew', '9876'); await page.click('#pinSet'); await toastSays(page, /PIN set/);
  await reopen(page); await typePin(page, '1234'); assert.ok(await page.isVisible('#lock'));
  await typePin(page, '9876'); assert.ok(!await page.isVisible('#lock'));
});

app('lock: closing the app does not shorten the wait or give new tries', {}, async page => {
  await setPin(page); await reopen(page);
  for (let i = 0; i < 4; i++) await typePin(page, '0000');
  await reopen(page); await typePin(page, '0000'); assert.match(await page.textContent('#lockMsg'), /Wait 30 seconds/);
  await page.clock.fastForward(10000); await reopen(page); assert.match(await page.textContent('#lockMsg'), /Wait \d+ seconds/);
  await typePin(page, '1234'); assert.ok(await page.isVisible('#lock'));
  await page.clock.fastForward(20000); await typePin(page, '1234'); assert.ok(!await page.isVisible('#lock'));
});

app('lock: moving the clock back does not lock the person out', {}, async page => {
  await setPin(page); await page.evaluate(() => localStorage.setItem('expenses.pinTries', JSON.stringify({ until: Date.now() + 86400000 }))); await reopen(page);
  await typePin(page, '1234'); assert.ok(!await page.isVisible('#lock'));
});

app('backup: CSV keeps the month a salary counts for', { seed: { entries: [entry('n', '2026-11-30', 'income', 50000, { category: 'Salary', forMonth: '2026-12' }), entry('t', '2026-10-30', 'income', 40000, { category: 'Salary', forMonth: '2026-10' })] } }, async page => {
  await openSetting(page, 'backup'); const csv = await downloaded(page, '#exportBtn');
  await page.evaluate(() => { entries = []; return saveEntries(); });
  await restoreFile(page, 'e.csv', '\ufeff' + csv.replace(/\n/g, '\r\n')); await toastSays(page, /^Imported 2$/); await reopen(page); // as saved by Excel
  assert.deepEqual(await page.evaluate(() => entries.map(e => [e.date, monthOf(e)]).sort()), [['2026-10-30', '2026-10'], ['2026-11-30', '2026-12']]);
});

app('backup: CSV rows with impossible dates are skipped', {}, async page => {
  await restoreFile(page, 'e.csv', 'date,amount\n2026-02-31,5\n2026-13-45,6\n2026-12-12,7'); await toastSays(page, /Imported 1, skipped 2/);
  assert.deepEqual(await page.evaluate(() => entries.map(e => e.date)), ['2026-12-12']);
});

app('safety: nothing in a changed backup file runs', {}, async page => {
  const bad = '"><img src=x onerror="window.hacked=1">';
  await restoreFile(page, 'b.json', JSON.stringify({ app: 'expense-tracker', version: 2,
    entries: [{ id: bad, date: '2026-12-10', amount: 5, type: bad, category: bad, method: bad, note: '', forMonth: bad }, { id: bad + 2, date: '2026-12-10', amount: 5, type: 'income', category: 'Salary', forMonth: bad }],
    settings: { accent: bad, categories: [{ name: bad, icon: bad, kind: bad, budget: bad }], goals: [{ id: bad, name: bad, icon: bad, target: 5, deadline: bad }], annual: [{ id: bad, name: bad, icon: bad, amount: 5, month: 3 }],
      recurring: [{ id: bad, type: bad, amount: 5, category: bad, method: bad, note: bad, freq: 'monthly', day: 5, lastMonth: '2026-12' }] } }));
  await toastSays(page, /^Restored 2 entries/); await reopen(page);
  for (const t of ['home', 'activity', 'insights', 'plan', 'settings']) await page.evaluate(t => setTab(t), t);
  await page.evaluate(() => { openSalary(); salaryDialog.close(); openForm(entries[0]); dialog.close(); openRec(settings.recurring[0]); });
  assert.equal(await page.locator('img[src="x"]').count(), 0);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.equal(await page.evaluate(() => entries.length), 2);
});
