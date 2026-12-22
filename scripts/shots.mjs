// Phone-sized screenshots of every tab with made-up data, light and dark. Saved to .shots/ (not committed).
//   npm run shots                 all tabs
//   npm run shots -- home plan    only these
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { start, stop, openApp, entry } from '../tests/helpers.mjs';

const out = fileURLToPath(new URL('../.shots/', import.meta.url));
const tabs = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'activity', 'insights', 'plan', 'settings', 'add'];
const cats = [['Food', 240], ['Transport', 90], ['Bills', 850], ['Shopping', 1299], ['Food', 60]];
const entries = [];
for (const m of ['10', '11', '12']) {
  entries.push(entry('s' + m, `2026-${m}-01`, 'income', 60000, { category: 'Salary' }), entry('i' + m, `2026-${m}-05`, 'saving', 8000, { category: 'SIP / Mutual fund' }));
  for (let d = 1; d <= (m === '12' ? 15 : 28); d++) {
    const [category, amount] = cats[d % cats.length];
    entries.push(entry(`e${m}${d}`, `2026-${m}-${String(d).padStart(2, '0')}`, 'expense', amount + d, { category, method: ['UPI', 'Card', 'Cash'][d % 3], note: 'Sample' }));
  }
}
const settings = { budget: 25000, bank: { amount: 40000, asOf: '2026-12-01', setAt: 0, card: 'credit' }, goals: [{ id: 'g', name: 'Emergency fund', icon: '🛟', target: 100000, start: 20000 }] };

await mkdir(out, { recursive: true });
await start();
try {
  for (const dark of [false, true]) {
    const { page, errors, close } = await openApp({ seed: { entries, settings }, dark, scale: 2 });
    for (const t of tabs) {
      if (t === 'add') await page.click('#addBtn'); else await page.evaluate(t => setTab(t), t);
      await page.clock.runFor(600);
      const file = `${out}${t}-${dark ? 'dark' : 'light'}.png`;
      await page.screenshot({ path: file, fullPage: t !== 'add' });
      console.log(file);
      if (t === 'add') await page.keyboard.press('Escape');
    }
    if (errors.length) { console.error('Errors in the page:', errors); process.exitCode = 1; }
    await close();
  }
} finally { await stop(); }
