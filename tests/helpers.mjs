// Opens the real app in a phone-sized Chromium, in India time, with a clock the test controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { serve } from '../scripts/serve.mjs';

let server, browser;
export async function start() { server = await serve(); browser = await chromium.launch(); }
export async function stop() { await browser?.close(); await server?.close(); }

// now: local India time. seed: { entries, settings } written to the database before the app is used.
export async function openApp({ now = '2026-12-15T10:00:00', seed, hash = '', dark = false, scale = 1 } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true,
    timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: dark ? 'dark' : 'light', acceptDownloads: true });
  await context.route(/^https?:\/\/(?!localhost)/, r => r.abort()); // the app must work without the internet
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: new Date(now + '+05:30') });
  await page.goto(server.url);
  await ready(page);
  if (seed) {
    await page.evaluate(async s => {
      await DB.replaceEntries(s.entries || []);
      await DB.set('settings', s.settings || {});
    }, seed);
  }
  if (hash) { await page.goto('about:blank'); await page.goto(server.url + hash); } // a cold start from the link
  else await page.reload();
  await ready(page);
  return { page, context, errors, url: server.url, close: () => context.close() };
}
export const ready = page => page.waitForFunction(() => document.getElementById('storageInfo').textContent !== '');
// Wait until everything the app queued has reached the database.
export const saved = page => page.evaluate(() => writeChain);

export async function addEntry(page, { type = 'expense', amount, category, method, date, note, repeat }) {
  await page.click('#addBtn');
  // The form moves to the amount a moment after opening. Typing before that can end up in the wrong box.
  await page.waitForFunction(() => document.activeElement.id === 'amount');
  if (type !== 'expense') await page.click(`#typeSeg [data-type="${type}"]`);
  await page.fill('#amount', String(amount));
  if (category) await page.click(`#catPicker [data-cat="${category}"]`);
  if (method) await page.click(`#methodPicker [data-method="${method}"]`);
  if (date) await page.fill('#date', date);
  if (note) await page.fill('#note', note);
  if (repeat) await page.click(`#repeatSeg [data-freq="${repeat}"]`);
  await page.click('#saveBtn');
  await page.waitForFunction(() => !document.getElementById('dialog').open);
  await saved(page);
}
export const entry = (id, date, type, amount, more = {}) => ({ id, date, type, amount, category: 'Other', method: 'UPI', note: '', created: 1, ...more });

// One test in a fresh app. It also fails if the page threw an error on the way.
export const app = (name, opts, fn) => test(name, async () => {
  const a = await openApp(opts);
  try { await fn(a.page, a); assert.deepEqual(a.errors, [], 'errors in the page'); } finally { await a.close(); }
});
export const tab = (page, name) => page.click(`#tabbar [data-tab="${name}"]`);
export async function openSetting(page, name) { await page.evaluate(() => setTab('settings')); await page.locator(`#settingsHome [data-sub="${name}"]`).first().click(); }
export const toastSays = (page, re) => page.waitForFunction(([s, f]) => !document.getElementById('toast').hidden && new RegExp(s, f).test(document.getElementById('toastMsg').textContent), [re.source, re.flags]);
export const list = page => page.locator('#list .item .cat').allTextContents();
export const reopen = async page => { await saved(page); await page.reload(); await ready(page); };
// Send the app to the background for a while, then bring it back.
export async function away(page, ms) {
  const show = hidden => page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await show(true); await page.clock.fastForward(ms); await show(false);
}
export async function downloaded(page, selector) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return readFile(await dl.path(), 'utf8');
}
export const restoreFile = (page, name, text) => page.setInputFiles('#importFile', { name, mimeType: 'text/plain', buffer: Buffer.from(text) });
