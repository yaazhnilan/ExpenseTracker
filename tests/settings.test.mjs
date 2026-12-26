// Categories, look, PIN, backup files, bank SMS review, and nothing leaving the phone.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, app, ready, saved, addEntry, entry, tab, openSetting, toastSays, reopen, away, downloaded, restoreFile } from './helpers.mjs';
before(start); after(stop);

// Answers the app's prompts in order.
const answer = (page, ...texts) => page.on('dialog', d => d.accept(texts.shift()));
const names = page => page.evaluate(() => settings.categories.map(c => c.name));

app('categories: renaming moves old entries and repeats along', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40, { category: 'Food' })],
  settings: { recurring: [{ id: 'r', type: 'expense', amount: 5, category: 'Food', freq: 'monthly', day: 1, lastMonth: '2026-12' }] } } }, async page => {
  await openSetting(page, 'categories'); answer(page, 'Dining', '🍜');
  await page.click('#catList [data-edit="0"]'); await toastSays(page, /Renamed\. 1 entry updated/); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [settings.categories[0].name, settings.categories[0].icon, entries[0].category, settings.recurring[0].category]), ['Dining', '🍜', 'Dining', 'Dining']);
});

app('categories: added once, and removing one keeps its entries', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40, { category: 'Food' })] } }, async page => {
  await openSetting(page, 'categories');
  await page.fill('#newCatName', 'Pets'); await page.click('#addCatBtn'); await page.fill('#newCatName', 'pets'); await page.click('#addCatBtn'); await toastSays(page, /already exists/);
  await page.click('#catList [data-i="0"]'); await reopen(page);
  assert.deepEqual(await names(page), ['Transport', 'Bills', 'Shopping', 'Other', 'Pets']);
  assert.equal(await page.evaluate(() => entries[0].category), 'Food');
});

app('categories: the last one cannot be removed', { seed: { settings: { categories: [{ name: 'Food', icon: '🍔' }] } } }, async page => {
  await openSetting(page, 'categories'); await page.click('#catList [data-i="0"]'); await toastSays(page, /at least one/);
  assert.deepEqual(await names(page), ['Food']);
});

const bad = '<img src=x onerror="window.hacked=1">';
app('safety: names and emojis from a file are shown as text, never run as HTML', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40, { category: 'Zed ' + bad })], settings: {
  categories: [{ name: 'Zed ' + bad, icon: bad, budget: 10 }], goals: [{ id: 'g', name: bad, icon: bad, target: 10 }], annual: [{ id: 'y', name: bad, icon: bad, amount: 10, month: 3 }] } } }, async page => {
  await page.click('#addBtn'); await page.click('#dialog [data-close]');
  for (const t of ['activity', 'insights', 'plan']) await tab(page, t);
  await openSetting(page, 'categories');
  assert.equal(await page.locator('img[src="x"]').count(), 0);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
});

app('look: theme, colour and paise are kept', {}, async page => {
  await openSetting(page, 'theme'); await page.click('#themeSeg [data-theme="dark"]'); await page.click('[data-accent="teal"]'); await page.check('#paiseOn'); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.theme, document.querySelector('meta[name="theme-color"]').content, document.getElementById('monthTotal').textContent]), ['dark', '#0f766e', '₹0.00']);
});

app('settings: the phone’s back button closes a settings page', {}, async page => {
  await openSetting(page, 'budget'); await page.goBack();
  await page.waitForSelector('#settingsHome', { state: 'visible' });
  assert.ok(!await page.isVisible('#budgetInput'));
});

app('lock: a PIN set in Settings is stored only as a hash, and can be turned off', {}, async page => {
  await openSetting(page, 'pin'); await page.fill('#pinNew', '12'); await page.click('#pinSet'); await toastSays(page, /must be 4 digits/);
  await page.fill('#pinNew', '2580'); await page.click('#pinSet'); await toastSays(page, /PIN set/); await saved(page);
  const s = await page.evaluate(() => DB.get('settings'));
  assert.match(s.pinHash, /^[0-9a-f]{64}$/); assert.ok(s.pinSalt); assert.ok(!Object.values(s).includes('2580'));
  await page.click('#pinOff'); await reopen(page);
  assert.ok(!await page.isVisible('#lock'));
});

app('lock: asks again after a minute away, not sooner', {}, async page => {
  await page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); });
  await away(page, 50000); assert.ok(!await page.isVisible('#lock'));
  await page.click('#addBtn');
  await away(page, 61000); assert.ok(await page.isVisible('#lock')); assert.ok(!await page.isVisible('#dialog'));
});

app('lock: the chosen waiting time is used', {}, async page => {
  await page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); });
  await openSetting(page, 'pin'); await page.click('#lockAfterSeg [data-after="300000"]');
  await away(page, 240000); assert.ok(!await page.isVisible('#lock'));
  await away(page, 301000); assert.ok(await page.isVisible('#lock'));
});

app('backup: a CSV export brings every entry back', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40.5, { category: 'Pets', note: 'Food, "dry"' }), entry('b', '2026-12-11', 'saving', 500, { category: 'Gold' })] } }, async page => {
  const before = await page.evaluate(() => entries.map(({ created, ...e }) => e));
  await openSetting(page, 'backup'); const csv = await downloaded(page, '#exportBtn');
  await restoreFile(page, 'e.csv', csv); await toastSays(page, /Imported 0, skipped 2/);
  await page.evaluate(() => { entries = []; }); await restoreFile(page, 'e.csv', csv); await toastSays(page, /^Imported 2$/); await reopen(page);
  assert.deepEqual(await page.evaluate(() => entries.map(({ created, ...e }) => e).sort((a, b) => a.id.localeCompare(b.id))), before);
  assert.ok((await names(page)).includes('Pets'));
});

app('backup: wrong files are refused and bad rows are skipped', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async page => {
  await restoreFile(page, 'x.json', '{oops'); await toastSays(page, /not a valid backup/);
  await restoreFile(page, 'x.json', '{"app":"other","entries":[]}'); await toastSays(page, /not an Expense Tracker backup/);
  await restoreFile(page, 'x.csv', 'when,how much\n1,2'); await toastSays(page, /needs date and amount/);
  await restoreFile(page, 'x.csv', 'date,amount\n10/12/2026,5\n2026-12-11,abc\n2026-12-12,7'); await toastSays(page, /Imported 1, skipped 2/);
  assert.deepEqual(await page.evaluate(() => entries.map(e => e.amount)), [40, 7]);
});

app('backup: the reminder shows from 5 entries, and waits 3 days when closed', { seed: { entries: [1, 2, 3, 4, 5].map(i => entry('n' + i, `2026-12-0${i}`, 'expense', i)) } }, async page => {
  assert.ok(await page.isVisible('#backupNag')); await page.click('#nagClose'); assert.ok(!await page.isVisible('#backupNag'));
  await page.clock.setSystemTime(new Date('2026-12-19T10:00:00+05:30')); await reopen(page); assert.ok(await page.isVisible('#backupNag'));
  await downloaded(page, '#nagBackupBtn'); await page.waitForSelector('#backupNag', { state: 'hidden' });
});

// Stand-in for the phone's share menu. Each tap uses the next answer: 'ok' or an error name.
const shareMenu = (page, ...answers) => page.addInitScript(answers => {
  window.shared = [];
  navigator.canShare = d => d.files.every(f => /\.(txt|csv|pdf)$/.test(f.name));
  navigator.share = async d => {
    const a = answers.shift(); if (a !== 'ok') throw new DOMException('', a);
    for (const f of d.files) window.shared.push({ name: f.name, text: await f.text() });
  };
}, answers);
const five = [1, 2, 3, 4, 5].map(i => entry('n' + i, `2026-12-0${i}`, 'expense', i));

app('backup: the shared file restores on a new phone', { seed: { entries: [entry('a', '2026-12-10', 'expense', 40)] } }, async page => {
  await shareMenu(page, 'ok'); await reopen(page);
  await openSetting(page, 'backup'); await page.click('#backupBtn'); await toastSays(page, /handed over/);
  assert.match(await page.textContent('#backupStatus'), /Backed up today/);
  const [file, ...more] = await page.evaluate(() => shared); assert.deepEqual(more, []);
  assert.equal(file.name, 'expense-backup-2026-12-15.txt');
  await page.evaluate(() => { entries = []; saveEntries(); }); await reopen(page);
  await restoreFile(page, file.name, file.text); await toastSays(page, /^Restored 1 entry/); await reopen(page);
  assert.deepEqual(await page.evaluate(() => entries.map(e => [e.id, e.date, e.amount])), [['a', '2026-12-10', 40]]);
});

app('backup: closing the share menu keeps the reminder', { seed: { entries: five } }, async page => {
  await shareMenu(page, 'AbortError'); await reopen(page);
  await page.click('#nagBackupBtn'); await toastSays(page, /not sent/);
  assert.ok(await page.isVisible('#backupNag')); assert.match(await page.textContent('#backupStatus'), /haven't backed up yet/);
});

app('backup: when the tap no longer counts, Send shares the same file', { seed: { entries: five } }, async page => {
  await shareMenu(page, 'NotAllowedError', 'ok'); await reopen(page);
  await page.click('#nagBackupBtn'); await toastSays(page, /is ready/); assert.ok(await page.isVisible('#backupNag'));
  await page.click('#toastAction'); await toastSays(page, /handed over/); assert.ok(!await page.isVisible('#backupNag'));
  assert.equal(await page.evaluate(() => JSON.parse(shared[0].text).entries.length), 5);
});

app('backup: saves on the phone when sharing fails or the person asks for it', { seed: { entries: five } }, async page => {
  await openSetting(page, 'backup'); assert.ok(!await page.isVisible('#backupSaveBtn')); // no sharing here, so one button is enough
  await shareMenu(page, 'DataError'); await reopen(page); await openSetting(page, 'backup');
  for (const b of ['#backupBtn', '#backupSaveBtn']) assert.equal(JSON.parse(await downloaded(page, b)).entries.length, 5);
  assert.deepEqual(await page.evaluate(() => shared), []);
});

const sms = (who, amount) => `Rs.${amount} debited from A/c XX1234 on 14-12-26 to VPA ${who}@okaxis UPI`;
const incoming = (page, text) => page.evaluate(t => handleIncomingSms(t), text);

app('sms: the category chosen for a shop is used next time', {}, async page => {
  await incoming(page, sms('zedmart', 100)); await page.click('#catPicker [data-cat="Shopping"]'); await page.click('#saveBtn'); await reopen(page);
  await incoming(page, sms('zedmart', 220));
  assert.equal(await page.getAttribute('#catPicker [data-cat="Shopping"]', 'aria-pressed'), 'true');
});

app('sms: a draft waits on Home, and once dismissed the same SMS is refused', {}, async page => {
  await incoming(page, sms('cafe', 90)); await page.click('#dialog [data-close]'); await reopen(page);
  assert.match(await page.textContent('#drafts'), /To review · 1.*₹90/s); assert.equal(await page.evaluate(() => entries.length), 0);
  await page.click('[data-dismiss]'); await page.click('#toastAction'); assert.ok(await page.isVisible('#drafts'));
  await page.click('[data-dismiss]'); await incoming(page, sms('cafe', 90)); await toastSays(page, /already added/);
  assert.ok(!await page.isVisible('#drafts'));
});

const rent = (lastMonth, more) => ({ id: 'r', type: 'expense', amount: 12000, category: 'Bills', method: 'UPI', note: 'Rent', freq: 'monthly', day: 5, lastMonth, ...more });
const rentSms = (day, word = 'debited from') => `Rs.12000 ${word} A/c XX1234 on ${day}-12-26 to VPA sampleowner@okaxis UPI`;
const spent = page => page.textContent('#monthSub');

app('sms: rent a repeat already added gives a warning, and can be skipped', { now: '2026-12-06T10:00:00', seed: { settings: { budget: 30000, recurring: [rent('2026-11')] } } }, async page => {
  await incoming(page, rentSms('06'));
  assert.match(await page.textContent('#smsDup'), /Already added\? Rent · ₹12,000 · Yesterday/);
  await page.fill('#amount', '11000'); assert.ok(!await page.isVisible('#smsDup')); // a different amount is a different payment
  await page.fill('#amount', '12000'); await page.click('#smsSkip'); await toastSays(page, /SMS skipped/); await reopen(page);
  assert.deepEqual(await page.evaluate(() => [entries.length, drafts.length]), [1, 0]); assert.match(await spent(page), /Spent ₹12,000/);
  await incoming(page, rentSms('06')); await toastSays(page, /already added/); assert.ok(!await page.isVisible('#dialog'));
});

app('sms: skipping can be undone, and the payment can be saved anyway', { now: '2026-12-06T10:00:00', seed: { settings: { budget: 30000, recurring: [rent('2026-11')] } } }, async page => {
  await incoming(page, rentSms('06')); await page.click('#smsSkip'); await page.click('#toastAction'); await reopen(page);
  await page.click('[data-draft]'); assert.ok(await page.isVisible('#smsDup')); await page.click('#saveBtn'); await reopen(page);
  assert.deepEqual(await page.evaluate(() => entries.map(e => e.amount)), [12000, 12000]);
});

app('sms: rent a repeat is about to add gives a warning, unless it is paused', { now: '2026-12-03T10:00:00', seed: { settings: { recurring: [rent('2026-11')] } } }, async page => {
  await incoming(page, rentSms('03'));
  assert.match(await page.textContent('#smsDup'), /About to be added by a repeat Rent · ₹12,000 · .*5 Dec/);
  await page.click('#dialog [data-close]'); await page.evaluate(() => { settings.recurring[0].paused = true; });
  await page.click('[data-draft]'); assert.ok(!await page.isVisible('#smsDup'));
});

app('sms: only the same amount, direction and day give a warning', { seed: { entries: [entry('a', '2026-12-10', 'expense', 250), entry('g', '2026-12-14', 'saving', 700, { note: 'SIP' })] } }, async page => {
  const warns = async (day, amount, word) => { await incoming(page, `Rs.${amount} ${word} A/c XX1234 on ${day}-12-26 UPI`); const v = await page.isVisible('#smsDup'); await page.click('#dialog [data-close]'); return v; };
  assert.equal(await warns('10', 250, 'debited from'), true);
  assert.equal(await warns('14', 250, 'debited from'), false);
  assert.equal(await warns('10', 250, 'credited to'), false);
  assert.equal(await warns('14', 700, 'debited from'), true); // a SIP is a saving here, but its SMS reads as an expense
  await page.click('#addBtn'); await page.fill('#amount', '250'); assert.equal(await page.locator('#smsDup').count(), 0); // typed by hand: no warning
});

app('sms: an OTP makes no draft', {}, async page => {
  await incoming(page, '123456 is your OTP for a purchase of Rs.500 at ZedMart. Do not share it.'); await toastSays(page, /No payment found/);
  assert.equal(await page.evaluate(() => drafts.length), 0);
});

app('sms: with a PIN on, the review form opens only after unlocking', { seed: {} }, async (page, { url }) => {
  await page.evaluate(async () => { settings.pinSalt = 's'; settings.pinHash = await hashPin('1234', 's'); saveSettings(); }); await saved(page);
  await page.goto('about:blank'); await page.goto(`${url}?text=${encodeURIComponent(sms('cafe', 90))}`); await ready(page);
  assert.ok(await page.isVisible('#lock')); assert.ok(!await page.isVisible('#dialog'));
  for (const k of '1234') await page.click(`#pinPad [data-k="${k}"]`);
  await page.waitForSelector('#dialog', { state: 'visible' });
  assert.equal(await page.inputValue('#amount'), '90'); assert.equal(new URL(page.url()).search, '');
});

app('safety: using the app sends nothing out', {}, async (page, { context }) => {
  const sent = [], font = 'https://fonts.googleapis.com/css2?family=Inter'; // the one outside file the page asks for; it carries no data
  context.on('request', r => { const u = new URL(r.url()); if (r.url().startsWith(font) && r.method() === 'GET') return; if (r.method() !== 'GET' || u.search || (u.protocol.startsWith('http') && u.hostname !== 'localhost')) sent.push(`${r.method()} ${r.url()}`); });
  await page.reload(); await ready(page);
  await addEntry(page, { amount: 77, note: 'Private' });
  await incoming(page, sms('cafe', 90)); await page.click('#saveBtn');
  for (const t of ['activity', 'insights', 'plan', 'home']) await tab(page, t);
  await openSetting(page, 'backup'); await downloaded(page, '#backupBtn'); await saved(page);
  assert.deepEqual(sent, []);
});
