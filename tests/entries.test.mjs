// Adding, changing and finding entries, the way a person does it on the phone.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, app, saved, addEntry, entry, tab, toastSays, list, reopen, downloaded, restoreFile } from './helpers.mjs';
before(start); after(stop);

const one = { entries: [entry('a', '2026-12-10', 'expense', 40, { note: 'Tea', category: 'Food' })] };
const all = page => page.evaluate(() => entries.map(({ type, amount, category, date, note }) => ({ type, amount, category, date, note })));

app('entries: editing changes the same entry', { seed: one }, async page => {
  await tab(page, 'activity'); await page.click('#list .item');
  assert.equal(await page.textContent('#formTitle'), 'Edit entry');
  await page.fill('#amount', '55.25'); await page.fill('#note', 'Coffee'); await page.click('#saveBtn');
  await reopen(page);
  assert.deepEqual(await all(page), [{ type: 'expense', amount: 55.25, category: 'Food', date: '2026-12-10', note: 'Coffee' }]);
});

app('entries: closing the form saves nothing', { seed: one }, async page => {
  await tab(page, 'activity'); await page.click('#list .item');
  await page.fill('#amount', '999'); await page.click('#dialog [data-close]');
  await reopen(page);
  assert.equal((await all(page))[0].amount, 40);
});

app('entries: duplicate makes a second entry with today’s date', { seed: one }, async page => {
  await tab(page, 'activity'); await page.click('#list .item'); await page.click('#dupBtn');
  assert.equal(await page.textContent('#formTitle'), 'Copy entry');
  await page.click('#saveBtn'); await reopen(page);
  assert.deepEqual((await all(page)).map(e => [e.date, e.amount, e.note]).sort(), [['2026-12-10', 40, 'Tea'], ['2026-12-15', 40, 'Tea']]);
});

app('entries: an empty, zero or negative amount is not saved', {}, async page => {
  await page.click('#addBtn');
  for (const v of ['', '0', '-5']) {
    await page.fill('#amount', v); await page.click('#saveBtn');
    assert.ok(await page.isVisible('#dialog'), `"${v}" closed the form`);
  }
  assert.equal((await all(page)).length, 0);
});

app('entries: paise add up without rounding errors', {}, async page => {
  await addEntry(page, { amount: 0.1 }); await addEntry(page, { amount: 0.2 });
  assert.equal(await page.textContent('#monthTotal'), '₹0.30');
});

app('entries: Yesterday picks yesterday, also just after midnight', { now: '2026-12-01T00:10:00' }, async page => {
  await page.click('#addBtn'); await page.fill('#amount', '10');
  await page.click('#dateChips [data-day="1"]'); await page.click('#saveBtn'); await saved(page);
  assert.equal((await all(page))[0].date, '2026-11-30');
});

app('entries: the last payment method is picked next time', {}, async page => {
  await addEntry(page, { amount: 10, method: 'Card' });
  await page.click('#addBtn');
  assert.equal(await page.getAttribute('#methodPicker [data-method="Card"]', 'aria-pressed'), 'true');
});

app('entries: a card bill added as an expense can become a transfer', {}, async page => {
  await addEntry(page, { amount: 4000, note: 'Credit card bill' });
  await toastSays(page, /Paying a card bill/); await page.click('#toastAction'); await reopen(page);
  assert.deepEqual((await all(page)).map(e => [e.type, e.category]), [['transfer', 'Credit card bill']]);
  assert.equal(await page.textContent('#monthTotal'), '₹0');
});

app('entries: something bought twice is offered as quick add', { seed: { entries: ['2026-12-01', '2026-12-02'].map((d, i) => entry('q' + i, d, 'expense', 30, { note: 'Bus', category: 'Transport' })) } }, async page => {
  await page.click('#quickHome .qchip');
  assert.deepEqual([await page.inputValue('#amount'), await page.inputValue('#note')], ['30', 'Bus']);
  await page.click('#saveBtn'); await saved(page);
  assert.deepEqual((await all(page)).at(-1), { type: 'expense', amount: 30, category: 'Transport', date: '2026-12-15', note: 'Bus' });
});

const photo = { name: 'bill.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
app('receipts: a photo is kept, backed up, restored and can be removed', {}, async page => {
  await page.click('#addBtn'); await page.fill('#amount', '75');
  await page.setInputFiles('#receiptFile', photo); await page.waitForSelector('#receiptThumb', { state: 'visible' });
  await page.click('#saveBtn'); await reopen(page);
  const open = async () => { await tab(page, 'activity'); await page.click('#list .item'); };
  await open(); await page.click('#receiptView');
  assert.ok(await page.isVisible('#viewerImg')); await page.click('#viewer button'); await page.click('#dialog [data-close]');

  await page.evaluate(() => { setTab('settings'); openSubpage('backup'); });
  const backup = await downloaded(page, '#backupBtn');
  assert.equal(Object.values(JSON.parse(backup).receipts).length, 1);
  await page.evaluate(async () => { for (const id of await DB.receiptIds()) await DB.deleteReceipt(id); entries = []; await saveEntries(); });
  await restoreFile(page, 'backup.json', backup); await toastSays(page, /^Restored.*1 receipt photo/); await reopen(page);

  await open(); await page.click('#receiptRemove'); await page.click('#saveBtn'); await saved(page);
  assert.deepEqual(await page.evaluate(async () => [entries[0].hasReceipt, (await DB.receiptIds()).length]), [false, 0]);
});

const mixed = { entries: [entry('f', '2026-12-10', 'expense', 100, { category: 'Food', note: 'Dosa' }), entry('t', '2026-12-09', 'expense', 60, { category: 'Transport', note: 'Metro' }),
  entry('i', '2026-12-01', 'income', 900, { category: 'Gift', note: 'Uncle' }), entry('o', '2026-10-05', 'expense', 70, { category: 'Food', note: 'Old dosa' })] };

app('activity: search looks in every month, and says when nothing matches', { seed: mixed }, async page => {
  await tab(page, 'activity');
  assert.deepEqual(await list(page), ['Dosa', 'Metro', 'Uncle']);
  await page.fill('#search', 'DOSA'); assert.deepEqual(await list(page), ['Dosa', 'Old dosa']);
  await page.fill('#search', '900'); assert.deepEqual(await list(page), ['Uncle']);
  await page.fill('#search', 'zzz'); assert.equal(await page.textContent('#empty'), 'No matches.');
});

app('activity: search shows how many match and their total', { seed: { entries: [['2026-10-03', 400], ['2026-11-03', 350], ['2026-12-03', 500]].map(([d, n]) => entry(d, d, 'expense', n, { note: 'Swiggy' })) } }, async page => {
  await tab(page, 'activity'); await page.fill('#search', 'swiggy');
  assert.equal(await page.textContent('#actSummary'), '3 entries in all months · ₹1,250 spent');
  await page.fill('#search', ''); assert.equal(await page.textContent('#actSummary'), '₹500 spent · 1 entry');
});

app('activity: a search total keeps spending, income, savings and transfers apart', { seed: { entries: ['expense', 'income', 'saving', 'transfer'].map((t, i) => entry(t, '2026-12-01', t, [100, 900, 50.5, 20][i], { note: 'Ravi' })) } }, async page => {
  await tab(page, 'activity'); await page.fill('#search', 'ravi');
  assert.equal(await page.textContent('#actSummary'), '4 entries in all months · ₹100 spent · ₹900 income · ₹50.50 saved · ₹20 transferred');
  await page.click('#typeChips [data-tf="income"]'); assert.equal(await page.textContent('#actSummary'), '1 entry in all months · ₹900 income');
  await page.fill('#search', 'zzz'); assert.equal(await page.textContent('#actSummary'), '0 entries in all months');
});

app('activity: the type buttons and a category tapped on Home filter the list', { seed: mixed }, async page => {
  await page.click('#whereCard [data-filter="Food"]');
  assert.deepEqual(await list(page), ['Dosa']); assert.match(await page.textContent('#filterText'), /Food · ₹100/);
  await page.click('#clearFilter'); assert.equal((await list(page)).length, 3);
  await page.click('#typeChips [data-tf="income"]'); assert.deepEqual(await list(page), ['Uncle']);
  await page.click('#typeChips [data-tf="saving"]'); assert.equal(await page.textContent('#empty'), 'No savings this month.');
});

app('activity: older months and the whole year', { seed: mixed }, async page => {
  await page.click('#prevMonth'); await page.click('#prevMonth');
  assert.equal(await page.textContent('#monthLabel'), 'October 2026'); assert.equal(await page.textContent('#monthTotal'), '₹70');
  await page.click('#periodBtn');
  assert.equal(await page.textContent('#monthLabel'), '2026'); assert.equal(await page.textContent('#monthTotal'), '₹230');
  await page.click('#prevMonth'); assert.equal(await page.textContent('#monthTotal'), '₹0');
});

app('months: the month picked under "Counts for" is used', {}, async page => {
  await page.click('#addBtn'); await page.click('#typeSeg [data-type="income"]');
  await page.fill('#amount', '50000'); await page.click('#catPicker [data-cat="Salary"]'); await page.fill('#date', '2026-11-30');
  assert.equal(await page.getAttribute('#forMonthSeg [data-fm="next"]', 'aria-pressed'), 'true');
  await page.click('#forMonthSeg [data-fm="this"]'); await page.click('#saveBtn'); await reopen(page);
  assert.deepEqual(await page.evaluate(() => entries.map(monthOf)), ['2026-11']);
});

app('months: salaries saved before this feature can be moved to the next month', { seed: { entries: [entry('s', '2026-11-28', 'income', 50000, { category: 'Salary' })] } }, async page => {
  assert.ok(await page.isVisible('#salaryPrompt'));
  await page.click('#salaryPromptBtn'); await page.click('#salSave'); await reopen(page);
  assert.deepEqual(await page.evaluate(() => entries.map(e => [e.date, monthOf(e)])), [['2026-11-28', '2026-12']]);
  assert.ok(!await page.isVisible('#salaryPrompt'));
});
