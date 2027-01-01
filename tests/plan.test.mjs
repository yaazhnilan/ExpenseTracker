// Budget, goals, yearly expenses and repeating entries.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, app, saved, addEntry, entry, tab, openSetting, toastSays, reopen } from './helpers.mjs';
before(start); after(stop);

app('budget: Home shows what is left, then how far over', {}, async page => {
  await openSetting(page, 'budget'); await page.fill('#budgetInput', '1000'); await reopen(page);
  const hero = async () => [await page.textContent('#heroLabel'), await page.textContent('#monthTotal'), await page.textContent('#ringText')];
  await addEntry(page, { amount: 300 }); assert.deepEqual(await hero(), ['Left to spend', '₹700', '30%']);
  await addEntry(page, { amount: 550 }); await toastSays(page, /85% of budget used/);
  await addEntry(page, { amount: 250 }); await toastSays(page, /Over budget by ₹100/);
  assert.deepEqual(await hero(), ['Over budget by', '₹100', '110%']);
});

app('budget: going over a category limit gives a warning', {}, async page => {
  await openSetting(page, 'categories'); await page.fill('#catList [data-bi="0"]', '200');
  await addEntry(page, { amount: 250, category: 'Food' }); await toastSays(page, /Food is over its limit by ₹50/);
  await tab(page, 'insights'); assert.match(await page.textContent('#summary .cat-row.over'), /Food over by ₹50/);
});

app('planning: savings rate leaves savings entries out of spending', { seed: { entries: [entry('i', '2026-12-01', 'income', 50000),
  entry('e', '2026-12-02', 'expense', 30000), entry('s', '2026-12-03', 'saving', 10000, { category: 'SIP / Mutual fund' })] } }, async page => {
  assert.equal(await page.evaluate(() => savingsRate('2026-12')), 40);
  assert.equal(await page.evaluate(() => savingsRate('2026-11')), null);
  assert.match(await page.textContent('#heroTiles'), /Saved40%/);
});

const rep = (id, amount, more) => ({ id, type: 'expense', amount, category: 'Bills', method: '', note: id, freq: 'monthly', day: 28, lastMonth: '2026-11', ...more });
const safeTile = page => page.textContent('#heroTiles .htile:first-child b');
app('planning: repeating expenses still to come are taken off safe per day', { seed: { entries: [entry('f', '2026-12-03', 'expense', 8000)],
  settings: { budget: 30000, recurring: [rep('Rent', 12000), rep('SIP', 5000, { type: 'saving' }), rep('Old gym', 900, { paused: true })] } } }, async page => {
  assert.equal(await safeTile(page), '₹588');
  assert.match(await page.textContent('#monthSub'), /₹12,000 still to come/);
  await page.click('#prevMonth'); assert.doesNotMatch(await page.textContent('#monthSub'), /to come/); await page.click('#nextMonth');
  await page.clock.setSystemTime(new Date('2026-12-28T09:00:00+05:30')); await reopen(page); // now paid: spent, not still to come
  assert.equal(await safeTile(page), '₹2,500'); assert.equal(await page.textContent('#monthSub'), 'Spent ₹20,000 of ₹30,000');
});

app('planning: every day of a daily repeat is taken off, and it never goes below zero', { seed: { settings: { budget: 17000, recurring: [rep('Milk', 100, { freq: 'daily', lastDate: '2026-12-15' })] } } }, async page => {
  assert.equal(await page.evaluate(() => billsToCome()), 1600); assert.equal(await safeTile(page), '₹905');
  await tab(page, 'activity'); assert.equal(await page.locator('#upcoming .up-row').count(), 3); // the list stays short
  await page.evaluate(() => { settings.recurring[0].amount = 5000; render(); }); assert.equal(await safeTile(page), '₹0');
});

app('goals: savings fill a goal until it is reached', {}, async page => {
  await tab(page, 'plan'); await page.click('#newGoalBtn');
  await page.fill('#goalName', 'Trip'); await page.fill('#goalTarget', '10000'); await page.fill('#goalStart', '1000'); await page.fill('#goalDeadline', '2027-02');
  await page.click('#goalForm [type="submit"]');
  assert.match(await page.textContent('#goals .goal'), /₹1,000 \/ ₹10,000.*10% · ₹9,000 to go · save ₹3,000\/month to reach it by Feb 2027/s);
  await addEntry(page, { type: 'saving', amount: 9000, category: 'Trip' }); await toastSays(page, /Goal reached: Trip/);
  await reopen(page); await tab(page, 'plan'); assert.match(await page.textContent('#goals .goal'), /100% · 🎉 Reached!/);
});

app('goals: renaming keeps the money, deleting keeps the entries', { seed: { settings: { goals: [{ id: 'g', name: 'Trip', icon: '🎯', target: 5000 }] },
  entries: [entry('s', '2026-12-03', 'saving', 2000, { category: 'Trip' })] } }, async page => {
  await tab(page, 'plan');
  await page.click('[data-goal="g"]'); await page.fill('#goalName', 'Gold'); await page.click('#goalForm [type="submit"]'); await toastSays(page, /already used/);
  await page.fill('#goalName', 'Goa'); await page.click('#goalForm [type="submit"]');
  assert.match(await page.textContent('[data-goal="g"]'), /Goa₹2,000/);
  await page.click('[data-goal="g"]'); await page.click('#goalDelete'); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [settings.goals.length, entries[0].category, entries[0].amount]), [0, 'Goa', 2000]);
});

app('yearly: an expense is spread over 12 months, changed and deleted', {}, async page => {
  await tab(page, 'plan'); await page.click('#newAnnualBtn');
  await page.fill('#annualName', 'Insurance'); await page.fill('#annualAmount', '12000'); await page.selectOption('#annualMonth', '3'); await page.click('#annualForm [type="submit"]');
  assert.match(await page.textContent('.annual-item'), /Due in March \(3 months\) · ₹1,000\/month · aim to have ₹9,000 set aside now/);
  await page.click('.annual-item'); await page.selectOption('#annualMonth', '12'); await page.click('#annualForm [type="submit"]');
  assert.match(await page.textContent('.annual-item'), /Due this month/);
  await page.click('.annual-item'); await page.click('#annualDelete'); await reopen(page);
  assert.equal(await page.evaluate(() => settings.annual.length), 0);
});

const dates = page => page.evaluate(() => entries.map(e => e.date).sort());
app('repeats: a new repeat with an earlier start fills in the past dates', {}, async page => {
  await openSetting(page, 'recurring'); await page.click('#recAddBtn');
  await page.fill('#recNote', 'Rent'); await page.fill('#recAmount', '8000'); await page.fill('#recDay', '5'); await page.fill('#recStart', '2026-10-20');
  await page.click('#recForm [type="submit"]'); await toastSays(page, /Repeat added · added 2 entries/);
  assert.deepEqual(await dates(page), ['2026-11-05', '2026-12-05']);
  assert.match(await page.textContent('#recList'), /Rent.*Monthly on day 5 · next Tue, 5 Jan/s);
});

app('repeats: picked while adding an entry, it carries on from there', {}, async page => {
  await addEntry(page, { amount: 20, date: '2026-12-13', repeat: 'daily' });
  await toastSays(page, /Also added 2 past entries/);
  assert.deepEqual(await dates(page), ['2026-12-13', '2026-12-14', '2026-12-15']);
  await saved(page); await page.clock.setSystemTime(new Date('2026-12-17T09:00:00+05:30')); await reopen(page);
  assert.equal((await dates(page)).length, 5);
});

const weekly = { settings: { recurring: [{ id: 'w', type: 'expense', amount: 10, category: 'Food', method: '', note: 'Milk', freq: 'weekly', day: 8, lastDate: '2026-12-15' }] },
  entries: ['2026-12-08', '2026-12-15'].map((d, i) => entry('m' + i, d, 'expense', 10, { category: 'Food', note: 'Milk', recurringId: 'w' })) };

app('repeats: a new amount is for future entries only', { seed: weekly }, async page => {
  await openSetting(page, 'recurring'); await page.click('#recList [data-rid="w"]'); await page.fill('#recAmount', '12'); await page.click('#recForm [type="submit"]');
  await saved(page); await page.clock.setSystemTime(new Date('2026-12-22T09:00:00+05:30')); await reopen(page);
  assert.deepEqual(await page.evaluate(() => entries.map(e => [e.date, e.amount]).sort()), [['2026-12-08', 10], ['2026-12-15', 10], ['2026-12-22', 12]]);
});

app('repeats: Never stops new entries and keeps the old ones', { seed: weekly }, async page => {
  await tab(page, 'activity'); await page.click('#list .item'); await page.click('#repeatSeg [data-freq=""]'); await page.click('#saveBtn');
  await saved(page); await page.clock.setSystemTime(new Date('2027-01-10T09:00:00+05:30')); await reopen(page);
  assert.deepEqual(await dates(page), ['2026-12-08', '2026-12-15']);
});

app('repeats: turning a paused repeat back on does not fill the gap', { seed: { settings: { recurring: [{ ...weekly.settings.recurring[0], lastDate: '2026-11-03', paused: true }] } } }, async page => {
  await openSetting(page, 'recurring'); await page.click('#recList [data-rid="w"]'); await page.uncheck('#recPaused'); await page.click('#recForm [type="submit"]'); await saved(page);
  assert.ok((await dates(page)).every(d => d >= '2026-12-15'), `added ${await dates(page)}`);
  assert.equal(await page.evaluate(() => nextDate(settings.recurring[0]) > today()), true);
});

const tapPause = (page, id) => openSetting(page, 'recurring').then(() => page.click(`#recList [data-pause="${id}"]`));
const later = async (page, day) => { await saved(page); await page.clock.setSystemTime(new Date(`${day}T09:00:00+05:30`)); await reopen(page); };
const first = page => page.evaluate(() => [!!settings.recurring[0].paused, nextDate(settings.recurring[0])]);

app('repeats: paused from the list with one tap, nothing is added later', { seed: weekly }, async page => {
  await tapPause(page, 'w'); await toastSays(page, /Milk paused/);
  assert.match(await page.textContent('#recList'), /Milk.*Paused.*Resume/s);
  await later(page, '2027-01-10');
  assert.deepEqual(await dates(page), ['2026-12-08', '2026-12-15']);
});

app('repeats: pausing can be undone and keeps the next date', { seed: weekly }, async page => {
  await tapPause(page, 'w'); assert.deepEqual(await first(page), [true, '2026-12-22']);
  await page.click('#toastAction'); await reopen(page);
  assert.deepEqual(await first(page), [false, '2026-12-22']);
});

app('repeats: paused ones are listed last', { seed: { settings: { recurring: [rep('Gym', 900, { day: 20 }), rep('Rent', 12000)] } } }, async page => {
  await tapPause(page, 'Gym');
  assert.deepEqual(await page.locator('#recList .cat').allTextContents(), ['Rent', 'Gym']);
});

const pausedRent = { settings: { recurring: [rep('Rent', 12000, { day: 5, lastMonth: '2026-10', paused: true })] } };
app('repeats: resumed after its date, rent waits for next month', { seed: pausedRent }, async page => {
  await tapPause(page, 'Rent'); await toastSays(page, /Rent resumed · next Tue, 5 Jan/); await reopen(page);
  assert.deepEqual(await dates(page), []); assert.deepEqual(await first(page), [false, '2027-01-05']);
});

app('repeats: resumed on its date, rent is added once', { now: '2026-12-05T10:00:00', seed: pausedRent }, async page => {
  await tapPause(page, 'Rent'); await toastSays(page, /added today's entry/); await reopen(page);
  assert.deepEqual(await dates(page), ['2026-12-05']);
});

app('repeats: a resumed weekly repeat keeps its weekday', { now: '2026-12-17T10:00:00', seed: { settings: { recurring: [{ ...weekly.settings.recurring[0], lastDate: '2026-11-03', paused: true }] } } }, async page => {
  await tapPause(page, 'w'); await reopen(page);
  assert.deepEqual(await dates(page), []); assert.deepEqual(await first(page), [false, '2026-12-22']);
});

app('repeats: paused and resumed from an entry, keeping what was typed', { seed: weekly }, async page => {
  await tab(page, 'activity'); await page.click('#list .item'); await page.fill('#note', 'Milk 1 litre');
  await page.click('#repeatPause'); assert.match(await page.textContent('#repeatHint'), /^Paused/);
  assert.equal(await page.textContent('#repeatPause'), 'Resume'); assert.equal(await page.inputValue('#note'), 'Milk 1 litre');
  await saved(page); assert.equal((await first(page))[0], true); assert.equal(await page.evaluate(() => entries.length), 2);
  await page.click('#repeatPause'); assert.equal(await page.textContent('#repeatPause'), 'Pause');
  assert.deepEqual(await first(page), [false, '2026-12-22']);
});

app('repeats: an entry that does not repeat has no Pause', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async page => {
  await tab(page, 'activity'); await page.click('#list .item'); assert.equal(await page.isVisible('#repeatPause'), false);
});

app('repeats: a paused repeat stays paused when its entry changes how often', { seed: { settings: { recurring: [{ ...weekly.settings.recurring[0], lastDate: '2026-11-03', paused: true }] },
  entries: [entry('m', '2026-11-03', 'expense', 10, { category: 'Food', note: 'Milk', recurringId: 'w' })] } }, async page => {
  await page.evaluate(() => openForm(entries[0])); await page.click('#repeatSeg [data-freq="daily"]'); await page.click('#saveBtn'); await later(page, '2026-12-20');
  assert.deepEqual(await page.evaluate(() => [entries.length, settings.recurring.map(r => [r.freq, r.paused])]), [1, [['daily', true]]]);
});

app('repeats: stopping from the Recurring page can be undone', { seed: weekly }, async page => {
  await openSetting(page, 'recurring'); await page.click('#recList [data-rid="w"]'); await page.click('#recDelete');
  assert.equal(await page.evaluate(() => settings.recurring.length), 0);
  await page.click('#toastAction'); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [settings.recurring.length, entries.length]), [1, 2]);
});
