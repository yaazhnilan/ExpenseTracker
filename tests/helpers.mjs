// Opens the real app in a phone-sized Chromium, in India time, with a clock the test controls.
import { chromium } from 'playwright';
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
      await DB.set('settings', { bankAsked: true, ...(s.settings || {}) });
    }, seed);
  } else await page.evaluate(() => DB.set('settings', { bankAsked: true })); // skip the welcome sheet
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
