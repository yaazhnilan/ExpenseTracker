// Smaller features: Save more tips, fingerprint, PDF report, coming up, new version notice, pasted SMS.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, app, saved, entry, tab, list, openSetting, toastSays, reopen } from './helpers.mjs';
before(start); after(stop);

const buy = (id, date, amount, note, category = 'Shopping') => entry(id, date, 'expense', amount, { note, category });
const tips = page => page.evaluate(() => coachTips().map(t => t.id.split(':')[0]));

app('tips: a payment made twice on one day is pointed out, and can be hidden', { seed: { entries: [buy('a', '2026-12-10', 640, 'Zedmart'), buy('b', '2026-12-10', 640, 'Zedmart')] } }, async page => {
  assert.match(await page.textContent('#coach'), /Charged twice\? Zedmart · ₹640/);
  await page.click('#coach [data-tipq]'); assert.deepEqual(await list(page), ['Zedmart', 'Zedmart']);
  await tab(page, 'home'); await page.click('#coach [data-tiphide]'); assert.ok(!(await tips(page)).includes('dup'));
  await page.click('#toastAction'); assert.ok((await tips(page)).includes('dup'));
  await page.click('#coach [data-tiphide]'); await reopen(page); assert.ok(!(await tips(page)).includes('dup'));
});

app('tips: the same amount on two days, or in two shops, is not a double charge', { seed: { entries: [buy('a', '2026-12-10', 640, 'Zedmart'), buy('b', '2026-12-11', 640, 'Zedmart'), buy('c', '2026-12-11', 640, 'Otherstore')] } }, async page => {
  assert.ok(!(await tips(page)).includes('dup'));
});

app('tips: subscriptions, delivery and fees add up; rent is left alone', { seed: { entries: [
  ...['2026-10-05', '2026-11-05', '2026-12-05'].flatMap((d, i) => [buy('n' + i, d, 199, 'Netflix'), buy('r' + i, d, 9000, 'Rent')]),
  ...[1, 2, 3, 4].map(i => buy('z' + i, `2026-12-0${i}`, 300 + i, 'Zomato', 'Food')), buy('f', '2026-12-02', 300, 'Late fee', 'Bills')] } }, async page => {
  const all = await page.evaluate(() => coachTips().map(t => [t.id, t.save]));
  assert.deepEqual(all.filter(([id]) => id.startsWith('sub:')), [['sub:netflix', 199]]);
  assert.deepEqual(all.filter(([id]) => ['delivery', 'fees'].includes(id)).sort(), [['delivery', 363], ['fees', 100]]);
});

app('tips: money left from last month is suggested for a goal', { seed: { settings: { goals: [{ id: 'g', name: 'Trip', target: 9000 }] }, entries: [entry('i', '2026-11-02', 'income', 10000), entry('e', '2026-11-03', 'expense', 4000)] } }, async page => {
  assert.match(await page.textContent('#coach'), /₹6,000 left over from November.*Trip/s);
});

app('tips: not shown for an older month', { seed: { entries: [buy('a', '2026-12-10', 640, 'Zedmart'), buy('b', '2026-12-10', 640, 'Zedmart')] } }, async page => {
  await page.click('#prevMonth'); assert.ok(!await page.isVisible('#coach'));
});

app('lock: fingerprint unlocks, and the PIN still works when it fails', {}, async (page, { context }) => {
  const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); await saveSettings(); });
  await reopen(page); for (const k of '1234') await page.click(`#pinPad [data-k="${k}"]`); await page.clock.runFor(400);
  await openSetting(page, 'pin'); await page.check('#bioOn'); await toastSays(page, /Fingerprint unlock on/);
  await reopen(page); assert.ok(await page.isVisible('#lock')); await page.clock.runFor(300);
  await page.waitForFunction(() => document.getElementById('lock').classList.contains('leaving')); await page.clock.runFor(300); assert.ok(!await page.isVisible('#lock'));
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await reopen(page); await page.clock.runFor(1000); assert.ok(await page.isVisible('#lock'));
  for (const k of '1234') await page.click(`#pinPad [data-k="${k}"]`);
  await page.waitForFunction(() => document.getElementById('lock').classList.contains('leaving'));
});

app('report: prints the month or year on screen with its name', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async page => {
  await page.evaluate(() => { window.printed = []; window.print = () => printed.push(document.title); });
  await tab(page, 'insights'); await page.click('#reportBtn'); await page.clock.runFor(1100); await page.click('#periodSeg [data-period="year"]'); await page.click('#reportBtn'); await page.clock.runFor(1100);
  assert.deepEqual(await page.evaluate(() => [...printed, document.title]), ['Expense report - December 2026', 'Expense report - 2026', 'Expense Tracker']);
});

app('insights: tapping a month in the year chart opens it', { seed: { entries: [entry('a', '2026-10-10', 'expense', 40)] } }, async page => {
  await tab(page, 'insights'); await page.click('#periodSeg [data-period="year"]'); await page.click('#summary [data-month="9"]');
  assert.equal(await page.textContent('#monthLabel'), 'October 2026'); assert.equal(await page.textContent('#monthTotal'), '₹40');
});

app('activity: repeats still to come this month are listed, paused ones are not', { seed: { settings: { recurring: [
  { id: 'm', type: 'expense', amount: 500, category: 'Bills', note: 'Internet', freq: 'monthly', day: 28, lastMonth: '2026-11' },
  { id: 'w', type: 'expense', amount: 60, category: 'Food', note: 'Milk', freq: 'weekly', day: 15, lastDate: '2026-12-15' },
  { id: 'p', type: 'expense', amount: 70, category: 'Food', note: 'Gym', freq: 'monthly', day: 29, lastMonth: '2026-11', paused: true }] } } }, async page => {
  await tab(page, 'activity');
  assert.deepEqual(await page.locator('#upcoming .up-row').evaluateAll(rows => rows.map(r => r.querySelector('.cat').textContent + ' ' + r.querySelector('.meta').textContent)),
    ['Milk Tue, 22 Dec · Repeats weekly', 'Internet Mon, 28 Dec · Repeats monthly', 'Milk Tue, 29 Dec · Repeats weekly']);
  await page.click('#typeChips [data-tf="income"]'); assert.ok(!await page.isVisible('#upcoming'));
});

app('repeats: day 31 uses 29 February in a leap year', { now: '2028-03-05T10:00:00', seed: { settings: { recurring: [{ id: 'r', type: 'expense', amount: 1, category: 'Food', freq: 'monthly', day: 31, lastMonth: '2027-12' }] } } }, async page => {
  assert.deepEqual(await page.evaluate(() => entries.map(e => e.date)), ['2028-01-31', '2028-02-29']);
});

app('updates: a new version offers Reload and keeps the entries', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async page => {
  await page.evaluate(() => navigator.serviceWorker.ready); await reopen(page);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))); await toastSays(page, /new version is ready/);
  await Promise.all([page.waitForEvent('load'), page.click('#toastAction')]);
  await page.waitForFunction(() => entries.length === 1);
});

app('look: a colour of your own is kept', {}, async page => {
  await openSetting(page, 'theme'); await page.fill('#customColor', '#ffcc00'); await saved(page); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [settings.accent, document.querySelector('meta[name="theme-color"]').content]), ['#ffcc00', '#ffcc00']);
});

app('sms: pasted twice, the second time warns but can still be saved', {}, async page => {
  const text = 'Rs.90 debited from A/c XX1234 on 14-12-26 to VPA cafe@okaxis UPI'; page.on('dialog', d => d.accept(text));
  for (const n of [1, 2]) {
    await page.click('#addBtn'); await page.click('#pasteSms'); if (n === 2) await toastSays(page, /already added once/);
    await page.waitForFunction(() => document.getElementById('amount').value === '90'); await page.click('#saveBtn'); await saved(page);
    assert.equal(await page.evaluate(() => entries.length), n);
  }
});

app('sms: Dismiss all can be undone', {}, async page => {
  for (const n of [10, 20]) { await page.evaluate(n => handleIncomingSms(`Rs.${n} debited from A/c XX1234 on 14-12-26 to VPA cafe@okaxis UPI`), n); await page.click('#dialog [data-close]'); }
  await page.click('#draftsClear'); assert.ok(!await page.isVisible('#drafts')); await page.click('#toastAction'); await reopen(page);
  assert.match(await page.textContent('#drafts'), /To review · 2/);
});
