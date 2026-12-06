'use strict';

const STORE_KEY = 'expenses.v1';
const SETTINGS_KEY = 'expenses.settings.v1';
const DEFAULT_CATEGORIES = [
  { name: 'Food', icon: '🍽️' },
  { name: 'Transport', icon: '🚌' },
  { name: 'Bills', icon: '🧾' },
  { name: 'Shopping', icon: '🛍️' },
  { name: 'Other', icon: '📦' },
];
const INCOME_CATEGORIES = [
  { name: 'Salary', icon: '💼' },
  { name: 'Business', icon: '🏪' },
  { name: 'Gift', icon: '🎁' },
  { name: 'Other income', icon: '💰' },
];
const SAVING_CATEGORIES = [
  { name: 'SIP / Mutual fund', icon: '📈' },
  { name: 'FD / RD', icon: '🏦' },
  { name: 'PPF / EPF', icon: '🏛️' },
  { name: 'ELSS (tax saver)', icon: '🧾' },
  { name: 'Tax-saver FD', icon: '🏦' },
  { name: 'Sukanya Samriddhi', icon: '👧' },
  { name: 'Gold', icon: '🪙' },
  { name: 'Other savings', icon: '🐷' },
];
const TRANSFER_CATEGORIES = [
  { name: 'Credit card bill', icon: '💳' },
  { name: 'Between my accounts', icon: '🔁' },
  { name: 'Cash withdrawal', icon: '🏧' },
  { name: 'Other transfer', icon: '↔️' },
];
const NEED_DEFAULTS = ['Food', 'Transport', 'Bills', 'Health', 'Rent', 'Groceries', 'Medical', 'Education', 'EMI', 'EMI / Loan', 'Insurance'];
const kindOf = name => { const c = settings.categories.find(c => c.name === name); return (c && c.kind) || (NEED_DEFAULTS.includes(name) ? 'need' : 'want'); };
const METHODS = ['Cash', 'UPI', 'Card'];

const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const fmt = n => money.format(n);
const round2 = n => Math.round(n * 100) / 100;

// ---------- storage ----------
function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
// Data lives in IndexedDB (see db.js). We keep an in-memory copy for fast rendering
// and write changes through to the database in order.
const DEFAULT_SETTINGS = { budget: 0, categories: DEFAULT_CATEGORIES, theme: 'auto', recurring: [], pinHash: '', pinSalt: '', goals: [], annual: [], loans: [], assets: [], nwHistory: {}, tax: { on: false, other: {} } };
let entries = [];
let settings = { ...DEFAULT_SETTINGS };
let writeChain = Promise.resolve();
function queueWrite(fn) {
  writeChain = writeChain.then(fn).catch(err => { console.error(err); toast('⚠️ Could not save to the database'); });
  return writeChain;
}
const saveEntries = () => { const snap = entries.map(e => ({ ...e })); return queueWrite(() => DB.replaceEntries(snap)); };
const saveSettings = () => { const snap = JSON.parse(JSON.stringify(settings)); return queueWrite(() => DB.set('settings', snap)); };
let persisted = false;

async function loadData() {
  let list = await DB.allEntries();
  let saved = await DB.get('settings');
  // One-time move from the old localStorage format.
  const oldEntries = loadJSON(STORE_KEY, null);
  const oldSettings = loadJSON(SETTINGS_KEY, null);
  if (!list.length && !saved && (oldEntries || oldSettings)) {
    list = (oldEntries || []).map(e => ({ type: 'expense', method: '', ...e }));
    saved = oldSettings || {};
    await DB.replaceEntries(list);
    await DB.set('settings', saved);
    // Keep a copy under a new key for safety, and remove the live keys.
    try {
      if (oldEntries) localStorage.setItem(STORE_KEY + '.migrated', JSON.stringify(oldEntries));
      if (oldSettings) localStorage.setItem(SETTINGS_KEY + '.migrated', JSON.stringify(oldSettings));
      localStorage.removeItem(STORE_KEY); localStorage.removeItem(SETTINGS_KEY);
    } catch {}
  }
  entries = list.map(e => ({ type: 'expense', method: '', ...e }));
  settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  try {
    drafts = (await DB.get('smsDrafts')) || [];
    smsSeen = (await DB.get('smsSeen')) || [];
    merchantCats = (await DB.get('merchantCats')) || {};
  } catch {}
  if (navigator.storage && navigator.storage.persist) {
    try { persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch {}
  }
}

function goalCats() { return settings.goals.map(g => ({ name: g.name, icon: g.icon || '🎯' })); }
function iconFor(name, type) {
  if (type === 'transfer') { const c = TRANSFER_CATEGORIES.find(c => c.name === name); return c ? c.icon : '↔️'; }
  if (type === 'saving') { const c = [...goalCats(), ...SAVING_CATEGORIES].find(c => c.name === name); return c ? c.icon : '🐷'; }
  const list = type === 'income' ? INCOME_CATEGORIES : settings.categories;
  const c = list.find(c => c.name === name) || INCOME_CATEGORIES.find(c => c.name === name) || DEFAULT_CATEGORIES.find(c => c.name === name);
  return c ? c.icon : (type === 'income' ? '💰' : '📦');
}

// ---------- theme ----------
function applyTheme() {
  if (settings.theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', settings.theme);
}

// ---------- date helpers (local time, YYYY-MM-DD) ----------
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoOf(new Date());
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();
const isCurrentMonth = () => viewYear === new Date().getFullYear() && viewMonth === new Date().getMonth();

// ---------- recurring ----------
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
function applyRecurring() {
  const now = new Date();
  const curKey = monthKey(now.getFullYear(), now.getMonth());
  let added = 0;
  const todayIso = today();
  const make = (rule, date) => {
    entries.push({ id: newId(), created: Date.now() + added, type: rule.type, amount: rule.amount, category: rule.category,
      method: rule.method, note: rule.note, date, recurringId: rule.id });
    added++;
  };
  settings.recurring.forEach(rule => {
    const freq = rule.freq || 'monthly';
    if (freq === 'daily' || freq === 'weekly') {
      // lastDate = date of the latest entry made by this rule
      const step = freq === 'daily' ? 1 : 7;
      let [y, m, d] = rule.lastDate.split('-').map(Number);
      for (let guard = 0; guard < 400; guard++) { // cap catch-up after a very long gap
        const next = isoOf(new Date(y, m - 1, d + step));
        if (next > todayIso) break;
        make(rule, next);
        rule.lastDate = next;
        [y, m, d] = next.split('-').map(Number);
      }
      return;
    }
    let [y, m] = rule.lastMonth.split('-').map(Number); m -= 1;
    for (;;) {
      const next = new Date(y, m + 1, 1);
      y = next.getFullYear(); m = next.getMonth();
      const key = monthKey(y, m);
      if (key > curKey) break;
      const day = Math.min(rule.day, daysIn(y, m));
      if (key === curKey && now.getDate() < day) break;
      make(rule, `${key}-${pad(day)}`);
      rule.lastMonth = key;
    }
  });
  if (added) { saveEntries(); saveSettings(); }
  return added;
}

// ---------- render ----------
let period = 'month'; // or 'year'
const isYear = () => period === 'year';
const periodKey = () => isYear() ? String(viewYear) : monthKey(viewYear, viewMonth);
function render() {
  const key = periodKey();
  const monthItems = entries.filter(e => e.date.startsWith(key));
  const expenses = monthItems.filter(e => e.type === 'expense');
  const incomes = monthItems.filter(e => e.type === 'income');
  const spent = round2(expenses.reduce((s, e) => s + e.amount, 0));
  const earned = round2(incomes.reduce((s, e) => s + e.amount, 0));
  const invested = round2(monthItems.filter(e => e.type === 'saving').reduce((s, e) => s + e.amount, 0));

  $('monthLabel').textContent = (isYear() ? String(viewYear)
    : new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })) + ' · spent';
  $('periodBtn').textContent = isYear() ? 'Year ▾' : 'Month ▾';
  $('prevMonth').setAttribute('aria-label', isYear() ? 'Previous year' : 'Previous month');
  $('nextMonth').setAttribute('aria-label', isYear() ? 'Next year' : 'Next month');
  $('monthTotal').textContent = fmt(spent);
  const saved = round2(earned - spent);
  $('monthSub').textContent = earned
    ? `Income ${fmt(earned)} · Saved ${fmt(saved)} (${Math.round(saved / earned * 100)}%)`
    : (invested ? `Put into savings ${fmt(invested)}` : '');

  renderBudget(spent);
  const safe = safeToSpend(spent, earned);
  $('safeLine').hidden = !safe;
  if (safe) $('safeLine').innerHTML = safe.over ? `⚠️ Over your limit · ${safe.daysLeft} ${safe.daysLeft === 1 ? 'day' : 'days'} left`
    : `<b>${fmt(Math.floor(safe.perDay))}/day</b> safe to spend · ${safe.daysLeft} ${safe.daysLeft === 1 ? 'day' : 'days'} left`;
  renderRecent(monthItems);
  renderCoach();
  renderSummary(expenses, spent, { earned, invested, any: monthItems.length > 0 });
  renderGoals();
  renderAnnual();
  renderTax();
  renderLoans();
  renderNetWorth();
  renderList(monthItems);
  renderStorageInfo();
  renderBackupNag();
  renderSettingsRows();
  renderDrafts();
  $('homeEmpty').hidden = monthItems.length > 0;
}

function renderBudget(spent) {
  const box = $('budgetBox');
  const budget = isYear() ? settings.budget * 12 : settings.budget;
  box.hidden = !(budget > 0);
  if (!(budget > 0)) return;
  const pct = spent / budget;
  box.classList.toggle('warn', pct >= 0.8 && pct <= 1);
  box.classList.toggle('over', pct > 1);
  $('budgetFill').style.width = Math.min(100, pct * 100) + '%';
  $('budgetText').textContent = pct > 1
    ? `⚠️ Over budget by ${fmt(round2(spent - budget))} (budget ${fmt(budget)})`
    : `${Math.round(pct * 100)}% of ${fmt(budget)} budget · ${fmt(round2(budget - spent))} left`;
}

function renderSummary(expenses, spent, money) {
  const summary = $('summary');
  summary.hidden = !money.any;
  if (!money.any) { summary.innerHTML = ''; return; }

  // stats
  const now = new Date();
  const days = isYear() ? (new Date(viewYear, 1, 29).getMonth() === 1 ? 366 : 365) : new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysSoFar = isYear()
    ? (viewYear === now.getFullYear() ? Math.floor((now - new Date(viewYear, 0, 1)) / 86400000) + 1 : days)
    : (isCurrentMonth() ? now.getDate() : days);
  const perDay = spent / daysSoFar;
  const byMethod = {};
  expenses.forEach(e => { const m = e.method || 'Not set'; byMethod[m] = (byMethod[m] || 0) + e.amount; });

  let html = `<h2>${isYear() ? 'This year' : 'This month'}</h2><div class="stats">
    <div class="stat"><div class="k">Daily average</div><div class="v">${fmt(round2(perDay))}</div></div>
    <div class="stat"><div class="k">Transactions</div><div class="v">${expenses.length}</div></div>
  </div>`;

  if (!isYear()) html += insights(expenses, spent, days, daysSoFar);
  html += moneyPlan(expenses, spent, money);
  if (!isYear()) html += savingsTrend();

  if (isYear()) html += yearChart(expenses);
  else { html += dailyChart(expenses, days); html += trendChart(); }

  // by category
  const byCat = {};
  expenses.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
  html += '<h2 style="margin-top:14px">By category <small style="text-transform:none;letter-spacing:0;font-weight:400">· tap to filter</small></h2>' + categoryRows(byCat, spent);

  // by payment method
  if (Object.keys(byMethod).some(m => m !== 'Not set')) {
    html += '<h2 style="margin-top:14px">By payment method</h2>' + barRows(byMethod, spent, m => esc(m));
  }
  html += `<button type="button" class="secondary report-btn" id="reportBtn">🖨️ Print or save ${isYear() ? 'year' : 'month'} report as PDF</button>`;
  summary.innerHTML = html;
}

function catBudget(name) {
  if (isYear()) return 0;
  const c = settings.categories.find(c => c.name === name);
  return c && c.budget > 0 ? c.budget : 0;
}
function categoryRows(byCat, total) {
  // include categories that have a limit even if nothing is spent yet
  settings.categories.forEach(c => { if (c.budget > 0 && !(c.name in byCat)) byCat[c.name] = 0; });
  return Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, amt]) => {
    const lim = catBudget(c);
    const pct = lim ? Math.min(100, Math.round(amt / lim * 100)) : (total ? Math.round(amt / total * 100) : 0);
    const state = lim && amt > lim ? ' over' : lim && amt >= lim * 0.8 ? ' near' : '';
    const sub = lim
      ? `<small class="lim">${amt > lim ? 'over by ' + fmt(round2(amt - lim)) : 'of ' + fmt(lim)}</small>`
      : `<small style="color:var(--muted)">${pct}%</small>`;
    return `<div class="cat-row tap${state}" data-filter="${esc(c)}"><span>${iconFor(c, 'expense')} ${esc(c)} ${sub}</span>
      <strong>${fmt(round2(amt))}</strong><div class="bar"><span style="width:${pct}%"></span></div></div>`;
  }).join('');
}

function barRows(map, total, label) {
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([k, amt]) => {
    const pct = total ? Math.round(amt / total * 100) : 0;
    return `<div class="cat-row"><span>${label(k)} <small style="color:var(--muted)">${pct}%</small></span>
      <strong>${fmt(round2(amt))}</strong><div class="bar"><span style="width:${pct}%"></span></div></div>`;
  }).join('');
}

function yearChart(expenses) {
  const totals = new Array(12).fill(0);
  expenses.forEach(e => { totals[Number(e.date.slice(5, 7)) - 1] += e.amount; });
  const max = Math.max(...totals, 1);
  const curM = viewYear === new Date().getFullYear() ? new Date().getMonth() : -1;
  const short = n => n >= 100000 ? (n / 100000).toFixed(1) + 'L' : n >= 1000 ? (n / 1000).toFixed(0) + 'k' : String(Math.round(n));
  return `<h2 style="margin-top:4px">Month by month <small style="text-transform:none;letter-spacing:0;font-weight:400">· tap a month to open it</small></h2>
    <div class="trend">${totals.map((t, i) =>
    `<div class="col${i === curM ? ' cur' : ''}" data-month="${i}" style="cursor:pointer"><span class="val">${t ? short(t) : ''}</span>
      <div class="colbar" style="height:${(t / max * 75).toFixed(1)}%"></div>
      <span class="lbl">${new Date(viewYear, i, 1).toLocaleDateString('en-IN', { month: 'narrow' })}</span></div>`).join('')}</div>`;
}

function trendChart() {
  const cols = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(viewYear, viewMonth - i, 1);
    const key = monthKey(d.getFullYear(), d.getMonth());
    const total = entries.filter(e => e.type === 'expense' && e.date.startsWith(key)).reduce((s, e) => s + e.amount, 0);
    cols.push({ label: d.toLocaleDateString('en-IN', { month: 'short' }), total, cur: i === 0 });
  }
  const max = Math.max(...cols.map(c => c.total), 1);
  const short = n => n >= 100000 ? (n / 100000).toFixed(1) + 'L' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));
  return `<h2 style="margin-top:14px">Last 6 months</h2><div class="trend">${cols.map(c =>
    `<div class="col${c.cur ? ' cur' : ''}"><span class="val">${c.total ? '₹' + short(c.total) : ''}</span>
      <div class="colbar" style="height:${(c.total / max * 75).toFixed(1)}%"></div><span class="lbl">${c.label}</span></div>`).join('')}</div>`;
}

function dailyChart(expenses, days) {
  const perDay = new Array(days).fill(0);
  expenses.forEach(e => { perDay[Number(e.date.slice(8, 10)) - 1] += e.amount; });
  const max = Math.max(...perDay, 1);
  const W = 320, H = 110, top = 6, bottom = 16, chartH = H - top - bottom;
  const bw = W / days;
  const todayIdx = isCurrentMonth() ? new Date().getDate() - 1 : -1;
  let bars = '';
  perDay.forEach((v, i) => {
    if (!v) return;
    const h = Math.max(2, v / max * chartH);
    bars += `<rect class="bar-d${i === todayIdx ? ' today' : ''}" x="${(i * bw + bw * 0.15).toFixed(1)}" y="${(top + chartH - h).toFixed(1)}"
      width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"><title>${i + 1}: ${fmt(round2(v))}</title></rect>`;
  });
  const labels = [1, 8, 15, 22, days].map(d =>
    `<text x="${((d - 0.5) * bw).toFixed(1)}" y="${H - 3}" text-anchor="middle">${d}</text>`).join('');
  return `<div class="hint small" style="margin:0">Daily spending · highest ${fmt(round2(max))}</div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Daily spending chart">
    <line x1="0" x2="${W}" y1="${top + chartH}" y2="${top + chartH}"/>${bars}${labels}</svg>`;
}

let catFilter = '';
$('summary').addEventListener('click', e => {
  if (e.target.closest('#reportBtn')) { printReport(); return; }
  const col = e.target.closest('[data-month]');
  if (col) { period = 'month'; viewMonth = Number(col.dataset.month); catFilter = ''; render(); window.scrollTo(0, 0); return; }
  const row = e.target.closest('[data-filter]');
  if (!row) return;
  catFilter = catFilter === row.dataset.filter ? '' : row.dataset.filter;
  render();
  if (catFilter) setTab('activity');
});
$('clearFilter').addEventListener('click', () => { catFilter = ''; render(); });

function renderList(monthItems) {
  const q = $('search').value.trim().toLowerCase();
  let items;
  if (q) {
    items = entries.filter(e => [e.category, e.note, e.method, String(e.amount), e.date, e.type]
      .some(f => (f || '').toLowerCase().includes(q)));
  } else {
    items = monthItems;
  }
  if (catFilter) items = items.filter(e => e.category === catFilter);
  if (typeFilter) items = items.filter(e => e.type === typeFilter);
  $('filterBar').hidden = !catFilter;
  if (catFilter) {
    const sum = items.filter(e => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
    $('filterText').textContent = `${iconFor(catFilter, 'expense')} ${catFilter} · ${fmt(round2(sum))}`;
  }
  items = [...items].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);

  const list = $('list');
  list.innerHTML = '';
  let lastDay = null;
  items.forEach(e => {
    if (e.date !== lastDay) {
      lastDay = e.date;
      const dayExp = items.filter(x => x.date === e.date && x.type === 'expense').reduce((s, x) => s + x.amount, 0);
      const li = document.createElement('li');
      li.className = 'day';
      li.textContent = `${dayLabel(e.date, !!q)}${dayExp ? ' · ' + fmt(round2(dayExp)) : ''}`;
      list.appendChild(li);
    }
    const li = document.createElement('li');
    li.innerHTML = itemHTML(e);
    list.appendChild(li);
  });
  const empty = $('empty');
  empty.hidden = items.length > 0;
  const tname = { expense: 'expenses', income: 'income', saving: 'savings', transfer: 'transfers' }[typeFilter];
  empty.textContent = q ? 'No matches.' : tname ? `No ${tname} ${isYear() ? 'this year' : 'this month'}.` : 'Nothing this month. Tap + to add an expense.';
}

function itemHTML(e, withDay) {
  const inc = e.type === 'income', sav = e.type === 'saving', tr = e.type === 'transfer';
  const meta = [withDay ? dayLabel(e.date) : '', e.method, inc ? 'Income' : '', sav ? 'Savings' : '', tr ? 'Transfer · not counted' : '', e.hasReceipt ? '📎 Receipt' : ''].filter(Boolean).join(' · ');
  return `<button class="item" data-id="${e.id}">
      <span class="icon">${iconFor(e.category, e.type)}</span>
      <span class="info"><div class="cat">${esc(e.category)}</div>
        ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
        ${meta ? `<div class="meta">${esc(meta)}</div>` : ''}</span>
      <span class="amt${inc ? ' income' : sav ? ' saving' : tr ? ' transfer' : ''}">${inc ? '+' : sav ? '→ ' : tr ? '↔ ' : ''}${fmt(e.amount)}</span></button>`;
}

function renderRecent(monthItems) {
  const items = [...monthItems].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created).slice(0, 4);
  $('recent').hidden = !items.length;
  $('recent').innerHTML = `<div class="goals-head"><h2 style="margin:0">Recent</h2><button type="button" id="seeAllBtn">See all ›</button></div>
    <ul class="list recent-list">${items.map(e => `<li>${itemHTML(e, true)}</li>`).join('')}</ul>`;
}
$('recent').addEventListener('click', e => {
  if (e.target.closest('#seeAllBtn')) { setTab('activity'); return; }
  const b = e.target.closest('.item');
  if (b) openForm(entries.find(x => x.id === b.dataset.id));
});

let typeFilter = '';
$('typeChips').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  typeFilter = b.dataset.tf;
  [...$('typeChips').children].forEach(x => x.setAttribute('aria-pressed', x === b));
  render();
});

function dayLabel(iso, withYear) {
  if (iso === today()) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  if (dt.toDateString() === yest.toDateString()) return 'Yesterday';
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- add / edit dialog ----------
let editingId = null;
let form = { type: 'expense', category: '', method: '' };

function catsFor(type) {
  return type === 'income' ? INCOME_CATEGORIES : type === 'saving' ? [...goalCats(), ...SAVING_CATEGORIES]
    : type === 'transfer' ? TRANSFER_CATEGORIES : settings.categories;
}

function renderFormPickers() {
  [...$('typeSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.type === form.type));
  const cats = catsFor(form.type);
  // keep a category that was removed from settings visible when editing an old entry
  const shown = cats.some(c => c.name === form.category) || !form.category ? cats : [...cats, { name: form.category, icon: iconFor(form.category, form.type) }];
  $('catPicker').innerHTML = shown.map(c =>
    `<button type="button" class="chip" data-cat="${esc(c.name)}" aria-pressed="${c.name === form.category}">${c.icon} ${esc(c.name)}</button>`).join('');
  $('methodPicker').innerHTML = METHODS.map(m =>
    `<button type="button" class="chip" data-method="${m}" aria-pressed="${m === form.method}">${m}</button>`).join('');
  $('methodPicker').previousElementSibling.textContent = form.type === 'income' ? 'Received via' : form.type === 'saving' || form.type === 'transfer' ? 'Paid from' : 'Paid with';
  $('catPicker').previousElementSibling.textContent = form.type === 'saving' ? 'Goal or investment' : form.type === 'transfer' ? 'Transfer type' : 'Category';
}
$('typeSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.dataset.type === form.type) return;
  form.type = b.dataset.type;
  form.category = catsFor(form.type)[0].name;
  renderFormPickers();
  renderQuick();
});
$('catPicker').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (b) { form.category = b.dataset.cat; renderFormPickers(); }
});
$('methodPicker').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (b) { form.method = form.method === b.dataset.method ? '' : b.dataset.method; renderFormPickers(); }
});

// ---------- quick add: frequent expenses from the last 90 days ----------
let quickList = [];
function renderQuick() {
  const box = $('quickBox');
  if (editingId || form.type !== 'expense') { box.hidden = true; return; }
  const since = isoOf(new Date(Date.now() - 90 * 86400000));
  const counts = new Map();
  entries.filter(e => e.type === 'expense' && e.date >= since).forEach(e => {
    const k = [e.category, e.note.toLowerCase(), e.amount].join('|');
    const c = counts.get(k) || { n: 0, e };
    c.n++; if (e.date >= c.e.date) c.e = e;
    counts.set(k, c);
  });
  quickList = [...counts.values()].filter(c => c.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map(c => c.e);
  box.hidden = quickList.length === 0;
  $('quickPicker').innerHTML = quickList.map((e, i) =>
    `<button type="button" class="chip" data-q="${i}">${iconFor(e.category, 'expense')} ${esc(e.note || e.category)} <small>${fmt(e.amount)}</small></button>`).join('');
}
$('quickPicker').addEventListener('click', ev => {
  const b = ev.target.closest('[data-q]');
  if (!b) return;
  const e = quickList[Number(b.dataset.q)];
  $('amount').value = e.amount;
  $('note').value = e.note;
  form.category = e.category;
  form.method = e.method || form.method;
  renderFormPickers();
});

// ---------- repeat picker ----------
let repeatFreq = '';
const WEEKDAY = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'long' }); };
function setRepeat(freq) {
  repeatFreq = freq;
  [...$('repeatSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.freq === freq));
  const date = $('date').value || today();
  $('repeatHint').textContent = !freq ? ''
    : freq === 'daily' ? 'Added automatically every day from this date.'
    : freq === 'weekly' ? `Added automatically every ${WEEKDAY(date)}.`
    : `Added automatically on day ${Number(date.slice(8, 10))} of every month (or the last day in shorter months).`;
}
$('repeatSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setRepeat(b.dataset.freq); });
$('date').addEventListener('change', () => setRepeat(repeatFreq));
function describeRule(r) {
  const f = r.freq || 'monthly';
  if (f === 'daily') return 'every day';
  if (f === 'weekly') return 'every ' + WEEKDAY(r.lastDate);
  return `monthly, day ${r.day}`;
}

const LAST_METHOD_KEY = 'expenses.lastMethod';
function openForm(entry, asCopy) {
  editingId = entry && !asCopy ? entry.id : null;
  smsCtx = null;
  $('smsSource').hidden = true;
  $('pasteSms').hidden = !!editingId;
  $('formTitle').textContent = editingId ? 'Edit entry' : (asCopy ? 'Copy entry' : 'Add entry');
  $('amount').value = entry ? entry.amount : '';
  const inView = isYear() ? viewYear === new Date().getFullYear() : isCurrentMonth();
  $('date').value = entry && !asCopy ? entry.date
    : (inView || asCopy ? today() : (isYear() ? `${viewYear}-01-01` : `${monthKey(viewYear, viewMonth)}-01`));
  $('note').value = entry ? entry.note : '';
  form = entry
    ? { type: entry.type, category: entry.category, method: entry.method || '' }
    : { type: 'expense', category: settings.categories[0]?.name || 'Other', method: localStorage.getItem(LAST_METHOD_KEY) || '' };
  $('deleteBtn').hidden = !editingId;
  $('dupBtn').hidden = !editingId;
  $('repeatRow').hidden = !!editingId;
  pendingReceipt = null;
  showReceipt(null);
  if (editingId && entry.hasReceipt) DB.getReceipt(editingId).then(b => { if (b && editingId === entry.id) showReceipt(b); }).catch(() => {});
  renderQuick();
  setRepeat('');
  renderFormPickers();
  $('dialog').showModal();
  if (!editingId) setTimeout(() => $('amount').focus(), 50);
}

$('addBtn').addEventListener('click', () => openForm(null));
$('dupBtn').addEventListener('click', () => {
  const src = entries.find(x => x.id === editingId);
  $('dialog').close();
  openForm(src, true);
  toast('Copy with today\'s date. Change anything, then Save.');
});
$('cancelBtn').addEventListener('click', () => $('dialog').close());
$('list').addEventListener('click', e => {
  const b = e.target.closest('.item');
  if (b) openForm(entries.find(x => x.id === b.dataset.id));
});

$('form').addEventListener('submit', e => {
  e.preventDefault();
  const amount = round2(parseFloat($('amount').value));
  if (!(amount > 0)) return;
  const wasEditing = !!editingId;
  const data = { type: form.type, amount, category: form.category, method: form.method, date: $('date').value, note: $('note').value.trim() };
  let savedId = editingId;
  if (wasEditing) Object.assign(entries.find(x => x.id === editingId), data);
  else {
    const entry = { id: newId(), created: Date.now(), ...data };
    savedId = entry.id;
    if (repeatFreq) {
      const rule = { id: newId(), ...data, freq: repeatFreq, day: Number(data.date.slice(8, 10)) };
      if (repeatFreq === 'monthly') rule.lastMonth = data.date.slice(0, 7); else rule.lastDate = data.date;
      delete rule.date;
      settings.recurring = [...settings.recurring, rule];
      entry.recurringId = rule.id;
      saveSettings();
    }
    entries.push(entry);
    if (entry.recurringId) {
      const n = applyRecurring(); // fill in any dates between a back-dated start and today
      if (n) setTimeout(() => toast(`Also added ${n} past ${n === 1 ? 'entry' : 'entries'} for this repeat`), 1200);
    }
  }
  if (form.method) localStorage.setItem(LAST_METHOD_KEY, form.method);
  const saved = entries.find(x => x.id === savedId);
  if (pendingReceipt === 'remove') { saved.hasReceipt = false; queueWrite(() => DB.deleteReceipt(savedId)); }
  else if (pendingReceipt) { saved.hasReceipt = true; const blob = pendingReceipt; queueWrite(() => DB.putReceipt(savedId, blob)); }
  pendingReceipt = null;
  if (smsCtx && !wasEditing) finishSms(data);
  saveEntries();
  const [y, m] = data.date.split('-').map(Number);
  viewYear = y; viewMonth = m - 1;
  $('dialog').close();
  render();
  toast(wasEditing ? 'Saved' : ({ income: 'Income added', saving: 'Savings added', transfer: 'Transfer added (not counted as spending)' }[data.type] || 'Expense added'));
  if (!wasEditing && data.type === 'expense' && /credit\s*card|card\s*bill|cc\s*bill/i.test(`${data.note} ${data.category}`)) {
    const id = savedId;
    setTimeout(() => toast('Paying a card bill? Mark it as a Transfer so it isn\'t counted twice.', 'Make transfer', () => {
      const x = entries.find(y => y.id === id);
      if (!x) return;
      x.type = 'transfer'; x.category = 'Credit card bill';
      saveEntries(); render(); toast('Changed to a transfer');
    }), 300);
  }
  if (!wasEditing && data.type === 'saving') { const g = settings.goals.find(g => g.name === data.category); if (g && goalSaved(g) >= g.target) setTimeout(() => toast(`🎉 Goal reached: ${g.name}!`), 1500); }
  if (!wasEditing && data.type === 'expense') budgetAlert(data.category);
});

function budgetAlert(category) {
  const lim = catBudget(category);
  if (lim) {
    const catSpent = entries.filter(e => e.type === 'expense' && e.category === category && e.date.startsWith(monthKey(viewYear, viewMonth)))
      .reduce((s, e) => s + e.amount, 0);
    if (catSpent > lim) { toast(`⚠️ ${category} is over its limit by ${fmt(round2(catSpent - lim))}`); return; }
  }
  if (!(settings.budget > 0) || !isCurrentMonth()) return;
  const spent = entries.filter(e => e.type === 'expense' && e.date.startsWith(monthKey(viewYear, viewMonth))).reduce((s, e) => s + e.amount, 0);
  if (spent > settings.budget) toast(`⚠️ Over budget by ${fmt(round2(spent - settings.budget))}`);
  else if (spent >= settings.budget * 0.8) toast(`Heads up: ${Math.round(spent / settings.budget * 100)}% of budget used`);
}

$('deleteBtn').addEventListener('click', () => {
  if (!editingId) return;
  const removed = entries.find(x => x.id === editingId);
  entries = entries.filter(x => x.id !== editingId);
  saveEntries();
  $('dialog').close();
  render();
  toast('Deleted', 'Undo', () => { entries.push(removed); saveEntries(); render(); toast('Restored'); });
});

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------- month navigation & search ----------
function shiftMonth(delta) {
  if (isYear()) { viewYear += delta; render(); return; }
  const d = new Date(viewYear, viewMonth + delta, 1);
  viewYear = d.getFullYear(); viewMonth = d.getMonth();
  render();
}
$('prevMonth').addEventListener('click', () => shiftMonth(-1));
$('nextMonth').addEventListener('click', () => shiftMonth(1));
$('search').addEventListener('input', () => render());
$('periodBtn').addEventListener('click', () => { period = isYear() ? 'month' : 'year'; render(); });

// ---------- settings ----------
function renderSettings() {
  $('budgetInput').value = settings.budget > 0 ? settings.budget : '';
  $('catList').innerHTML = settings.categories.map((c, i) =>
    `<li><button type="button" class="catname" data-edit="${i}">${c.icon} ${esc(c.name)} ✎</button>
      <button type="button" class="kind ${kindOf(c.name)}" data-kind="${i}">${kindOf(c.name) === 'need' ? 'Need' : 'Want'}</button>
      <input class="catbudget" type="number" inputmode="decimal" min="0" step="1" placeholder="No limit" data-bi="${i}" value="${c.budget > 0 ? c.budget : ''}" aria-label="${esc(c.name)} monthly limit">
      <button type="button" data-i="${i}">Remove</button></li>`).join('');
  [...$('themeSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === settings.theme));
  $('recList').innerHTML = settings.recurring.map(r =>
    `<li>${iconFor(r.category, r.type)} <span>${esc(r.note || r.category)} · ${r.type === 'income' ? '+' : ''}${fmt(r.amount)}
      <small style="color:var(--muted)">${describeRule(r)}</small></span><button type="button" data-rid="${r.id}">Stop</button></li>`).join('');
  $('recEmpty').hidden = settings.recurring.length > 0;
  renderPinBox();
  renderTaxPage();
}
$('recList').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  settings.recurring = settings.recurring.filter(r => r.id !== b.dataset.rid);
  saveSettings(); renderSettings();
  toast('Stopped. Entries already added are kept.');
});

// ---------- PIN lock ----------
const canHash = !!(window.crypto && crypto.subtle);
async function hashPin(pin, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function renderPinBox() {
  const box = $('pinBox');
  if (!canHash) { box.innerHTML = '<p class="hint small">PIN lock needs the app opened over https (for example the GitHub Pages link).</p>'; return; }
  if (settings.pinHash) {
    box.innerHTML = `<div class="row"><span style="flex:1">🔒 PIN is on</span><button type="button" id="pinOff" class="danger">Turn off</button></div>`;
    $('pinOff').onclick = () => { settings.pinHash = ''; settings.pinSalt = ''; saveSettings(); renderPinBox(); toast('PIN turned off'); };
  } else {
    box.innerHTML = `<div class="pin-row"><input id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="4 digits" aria-label="New PIN">
      <button type="button" id="pinSet" class="secondary">Set PIN</button></div>
      <p class="hint small">Asked when you open the app. Keeps casual snoopers out, but isn't encryption.</p>`;
    $('pinSet').onclick = async () => {
      const pin = $('pinNew').value;
      if (!/^\d{4}$/.test(pin)) { toast('PIN must be 4 digits'); return; }
      settings.pinSalt = newId();
      settings.pinHash = await hashPin(pin, settings.pinSalt);
      saveSettings(); renderPinBox(); toast('PIN set');
    };
  }
}

let typed = '';
function showLock() {
  if (!settings.pinHash || !canHash) return;
  typed = '';
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('lock').hidden = false;
  drawDots();
}
function drawDots() {
  $('pinDots').innerHTML = [0, 1, 2, 3].map(i => `<span class="${i < typed.length ? 'on' : ''}"></span>`).join('');
}
$('pinPad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']
  .map(k => `<button type="button" class="${k ? '' : 'blank'}" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('');
$('pinPad').addEventListener('click', async e => {
  const k = e.target.closest('button')?.dataset.k;
  if (!k) return;
  if (k === '⌫') typed = typed.slice(0, -1);
  else if (typed.length < 4) typed += k;
  drawDots();
  if (typed.length === 4) {
    const ok = (await hashPin(typed, settings.pinSalt)) === settings.pinHash;
    if (ok) { $('lock').hidden = true; typed = ''; if (afterUnlock) { const f = afterUnlock; afterUnlock = null; f(); } }
    else {
      const d = $('pinDots'); d.classList.remove('bad'); void d.offsetWidth; d.classList.add('bad');
      typed = ''; setTimeout(drawDots, 300);
    }
  }
});
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (Date.now() - hiddenAt > 60000) showLock();
  if (applyRecurring()) render();
});
$('budgetInput').addEventListener('input', () => {
  const v = parseFloat($('budgetInput').value);
  settings.budget = v > 0 ? round2(v) : 0;
  saveSettings(); render();
});
$('catList').addEventListener('input', e => {
  const inp = e.target.closest('[data-bi]');
  if (!inp) return;
  const v = parseFloat(inp.value);
  settings.categories = settings.categories.map((c, i) => i === Number(inp.dataset.bi) ? { ...c, budget: v > 0 ? round2(v) : 0 } : c);
  saveSettings(); render();
});
$('catList').addEventListener('click', e => {
  const kb = e.target.closest('[data-kind]');
  if (kb) {
    const i = Number(kb.dataset.kind);
    const next = kindOf(settings.categories[i].name) === 'need' ? 'want' : 'need';
    settings.categories = settings.categories.map((c, j) => j === i ? { ...c, kind: next } : c);
    saveSettings(); renderSettings(); render();
    return;
  }
  const ed = e.target.closest('[data-edit]');
  if (ed) { renameCategory(Number(ed.dataset.edit)); return; }
  const b = e.target.closest('button');
  if (!b) return;
  if (settings.categories.length <= 1) { toast('Keep at least one category'); return; }
  settings.categories = settings.categories.filter((_, i) => i !== Number(b.dataset.i));
  saveSettings(); renderSettings();
  toast('Removed. Old entries keep their category.');
});
function renameCategory(i) {
  const cat = settings.categories[i];
  const name = (prompt('Category name', cat.name) ?? '').trim();
  if (!name) return;
  if (name !== cat.name && settings.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { toast('That category already exists'); return; }
  const icon = (prompt('Emoji for this category', cat.icon) ?? '').trim() || cat.icon;
  const old = cat.name;
  settings.categories = settings.categories.map((c, j) => j === i ? { ...c, name, icon } : c);
  let moved = 0;
  if (name !== old) {
    entries.forEach(e => { if (e.type === 'expense' && e.category === old) { e.category = name; moved++; } });
    settings.recurring = settings.recurring.map(r => r.type === 'expense' && r.category === old ? { ...r, category: name } : r);
    if (catFilter === old) catFilter = name;
    saveEntries();
  }
  saveSettings(); renderSettings(); render();
  toast(name !== old ? `Renamed. ${moved} ${moved === 1 ? 'entry' : 'entries'} updated.` : 'Updated');
}

$('addCatBtn').addEventListener('click', () => {
  const name = $('newCatName').value.trim();
  const icon = $('newCatIcon').value.trim() || '🏷️';
  if (!name) { $('newCatName').focus(); return; }
  if (settings.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { toast('That category already exists'); return; }
  settings.categories = [...settings.categories, { name, icon }];
  $('newCatName').value = ''; $('newCatIcon').value = '';
  saveSettings(); renderSettings();
});
$('newCatName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('addCatBtn').click(); } });
$('themeSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  settings.theme = b.dataset.theme;
  saveSettings(); applyTheme(); renderSettings();
});

// ---------- CSV backup ----------
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);

$('exportBtn').addEventListener('click', () => {
  const rows = [['date', 'type', 'amount', 'category', 'method', 'note', 'id']];
  [...entries].sort((a, b) => a.date.localeCompare(b.date))
    .forEach(e => rows.push([e.date, e.type, e.amount, e.category, e.method, e.note, e.id]));
  const blob = new Blob([rows.map(r => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `expenses-${today()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  markBackedUp();
  toast(`Exported ${entries.length} entries`);
});

function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

$('importFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const text = await file.text();
  if (/\.json$/i.test(file.name) || text.trim().startsWith('{')) { restoreJSON(text); return; }
  const rows = parseCSV(text.replace(/^﻿/, ''));
  const head = (rows.shift() || []).map(h => h.trim().toLowerCase());
  const col = n => head.indexOf(n);
  const get = (r, n) => (col(n) >= 0 ? (r[col(n)] || '') : '').trim();
  if (col('date') < 0 || col('amount') < 0) { toast('CSV needs date and amount columns'); return; }
  const known = new Set(entries.map(x => x.id));
  let added = 0, skipped = 0;
  rows.forEach(r => {
    const date = get(r, 'date');
    const amount = round2(parseFloat(get(r, 'amount')));
    const id = get(r, 'id') || newId();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0) || known.has(id)) { skipped++; return; }
    const type = ['income', 'saving', 'transfer'].includes(get(r, 'type')) ? get(r, 'type') : 'expense';
    const category = get(r, 'category') || (type === 'income' ? 'Other income' : type === 'saving' ? 'Other savings' : 'Other');
    if (type === 'expense' && !settings.categories.some(c => c.name === category)) {
      settings.categories = [...settings.categories, { name: category, icon: iconFor(category, 'expense') }];
    }
    const method = METHODS.find(m => m.toLowerCase() === get(r, 'method').toLowerCase()) || '';
    entries.push({ id, created: Date.now() + added, type, date, amount, category, method, note: get(r, 'note') });
    known.add(id); added++;
  });
  saveEntries(); saveSettings();
  render();
  toast(`Imported ${added}${skipped ? `, skipped ${skipped} (duplicates or invalid)` : ''}`);
});

// ---------- full backup (JSON) ----------
function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function markBackedUp() {
  try { localStorage.setItem('expenses.lastBackup', String(Date.now())); } catch {}
  renderBackupNag();
}
const blobToDataURL = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
const dataURLToBlob = async url => (await fetch(url)).blob();
async function fullBackup() {
  const { pinHash, pinSalt, ...safeSettings } = settings; // never put the PIN in a file
  const receipts = {};
  for (const e of entries.filter(e => e.hasReceipt)) {
    try { const b = await DB.getReceipt(e.id); if (b) receipts[e.id] = await blobToDataURL(b); } catch {}
  }
  const data = { app: 'expense-tracker', version: 2, exportedAt: new Date().toISOString(), settings: safeSettings, entries, receipts };
  download(`expense-backup-${today()}.json`, JSON.stringify(data), 'application/json');
  markBackedUp();
  const n = Object.keys(receipts).length;
  toast(`Backed up ${entries.length} entries${n ? `, ${n} receipt ${n === 1 ? 'photo' : 'photos'}` : ''} and settings`);
}
$('backupBtn').addEventListener('click', fullBackup);
$('nagBackupBtn').addEventListener('click', fullBackup);

async function restoreJSON(text) {
  let data;
  try { data = JSON.parse(text); } catch { toast('That file is not a valid backup'); return; }
  if (!data || data.app !== 'expense-tracker' || !Array.isArray(data.entries)) { toast('That file is not an Expense Tracker backup'); return; }
  const known = new Set(entries.map(x => x.id));
  let added = 0, skipped = 0;
  data.entries.forEach(e => {
    const ok = e && typeof e.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.amount > 0;
    if (!ok || known.has(e.id)) { skipped++; return; }
    entries.push({ type: ['income', 'saving', 'transfer'].includes(e.type) ? e.type : 'expense', method: '', note: '', category: 'Other', created: Date.now() + added, ...e,
      amount: round2(Number(e.amount)), hasReceipt: false }); // set below if the backup has the photo
    known.add(e.id); added++;
  });
  const s = data.settings || {};
  // Merge settings: budget/theme from the backup, union of categories and recurring rules. PIN is kept as is.
  const cats = [...settings.categories];
  (s.categories || []).forEach(c => {
    const i = cats.findIndex(x => x.name === c.name);
    if (i < 0) cats.push(c); else if (c.budget > 0 && !(cats[i].budget > 0)) cats[i] = { ...cats[i], budget: c.budget };
  });
  const recIds = new Set(settings.recurring.map(r => r.id));
  settings = {
    ...settings,
    budget: s.budget > 0 ? s.budget : settings.budget,
    theme: s.theme || settings.theme,
    categories: cats,
    recurring: [...settings.recurring, ...(s.recurring || []).filter(r => !recIds.has(r.id))],
    goals: [...settings.goals, ...(s.goals || []).filter(g => !settings.goals.some(x => x.id === g.id))],
    annual: [...settings.annual, ...(s.annual || []).filter(a => !settings.annual.some(x => x.id === a.id))],
    loans: [...settings.loans, ...(s.loans || []).filter(a => !settings.loans.some(x => x.id === a.id))],
    assets: [...settings.assets, ...(s.assets || []).filter(a => !settings.assets.some(x => x.id === a.id))],
    nwHistory: { ...(s.nwHistory || {}), ...settings.nwHistory },
    tax: s.tax && s.tax.on && !(settings.tax || {}).on ? s.tax : settings.tax,
  };
  // receipt photos (backups from version 2 on)
  let photos = 0;
  for (const [id, url] of Object.entries(data.receipts || {})) {
    const entry = entries.find(x => x.id === id);
    if (!entry || entry.hasReceipt || typeof url !== 'string' || !url.startsWith('data:image/')) continue;
    try { await DB.putReceipt(id, await dataURLToBlob(url)); entry.hasReceipt = true; photos++; } catch {}
  }
  saveEntries(); saveSettings(); applyTheme();
  applyRecurring();
  render();
  toast(`Restored ${added} ${added === 1 ? "entry" : "entries"}${photos ? ` and ${photos} receipt ${photos === 1 ? 'photo' : 'photos'}` : ''}${skipped ? `, skipped ${skipped} already here` : ''}, plus settings`);
}

const WEEK = 7 * 24 * 3600 * 1000;
function renderBackupNag() {
  let last = 0;
  try { last = Number(localStorage.getItem('expenses.lastBackup')) || 0; } catch {}
  const due = entries.length >= 5 && Date.now() - last > WEEK;
  $('backupNag').hidden = !due;
  const ago = last ? Math.floor((Date.now() - last) / 86400000) : -1;
  $('backupStatus').textContent = ago < 0 ? "⏰ You haven't backed up yet. Back up weekly so a lost phone doesn't mean lost data."
    : ago === 0 ? '✅ Backed up today.' : `${due ? '⏰' : '✅'} Last backup was ${ago} ${ago === 1 ? 'day' : 'days'} ago.${due ? " Back up weekly so a lost phone doesn't mean lost data." : ''}`;
  $('backupStatus').classList.toggle('due', ago < 0 || due);
  if (due) {
    const days = last ? Math.floor((Date.now() - last) / 86400000) : 0;
    $('backupNagText').textContent = last ? `Last backup was ${days} days ago.` : `You haven't backed up yet.`;
  }
}

// ---------- personal finance ----------
// 50/30/20: needs vs wants vs savings, as a share of income.
function moneyPlan(expenses, spent, { earned }) {
  let needs = 0, wants = 0;
  expenses.forEach(e => { if (kindOf(e.category) === 'need') needs += e.amount; else wants += e.amount; });
  const row = (label, cls, amt, pct, aim, ok) => `<div class="plan-row"><div class="ptop"><span>${label} <strong>${fmt(round2(amt))}</strong></span>
      <span class="aim ${ok ? 'good' : 'bad'}">${pct}% · aim ${aim}</span></div>
    <div class="plan-bar"><span class="${cls}" style="width:${Math.max(0, Math.min(100, pct))}%"></span></div></div>`;
  let html = '<h2 style="margin-top:14px">Money plan (50/30/20)</h2>';
  if (!earned) {
    const total = needs + wants;
    if (!total) return '';
    const np = Math.round(needs / total * 100);
    return html + `<p class="hint small" style="margin:0 0 6px">Add your income (+ → Income) to see your savings rate. Spending split:</p>
      ${row('Needs', 'k-need', needs, np, '—', true)}${row('Wants', 'k-want', wants, 100 - np, '—', true)}`;
  }
  const saved = earned - spent;
  const np = Math.round(needs / earned * 100), wp = Math.round(wants / earned * 100), sp = Math.round(saved / earned * 100);
  html += row('Needs', 'k-need', needs, np, '≤ 50%', np <= 50);
  html += row('Wants', 'k-want', wants, wp, '≤ 30%', wp <= 30);
  html += row('Savings', 'k-save', saved, sp, '≥ 20%', sp >= 20);
  const tips = [];
  if (sp < 20 && wp > 30) tips.push(`Cutting wants by ${fmt(round2(Math.min(wants - earned * 0.3, earned * 0.2 - saved)))} would get savings to 20%.`);
  else if (sp < 20) tips.push(`Saving ${fmt(round2(earned * 0.2 - saved))} more would reach 20%.`);
  else tips.push('Nice, you are saving at least 20% of your income.');
  return html + `<p class="hint small">${tips.join(' ')} Need/Want for each category can be changed in Settings → Categories.</p>`;
}

function savingsRate(key) {
  let inc = 0, exp = 0;
  entries.forEach(e => { if (!e.date.startsWith(key)) return; if (e.type === 'income') inc += e.amount; else if (e.type === 'expense') exp += e.amount; });
  return inc ? Math.round((inc - exp) / inc * 100) : null;
}
function savingsTrend() {
  const cells = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(viewYear, viewMonth - i, 1);
    cells.push({ label: d.toLocaleDateString('en-IN', { month: 'short' }), rate: savingsRate(monthKey(d.getFullYear(), d.getMonth())) });
  }
  if (cells.every(c => c.rate === null)) return '';
  return `<h2 style="margin-top:14px">Savings rate, last 6 months</h2><div class="rate-strip">${cells.map(c =>
    `<div class="${c.rate !== null && c.rate < 0 ? 'neg' : ''}"><b>${c.rate === null ? '–' : c.rate + '%'}</b>${c.label}</div>`).join('')}</div>`;
}

// ---------- safe to spend ----------
// Current month only. Uses the monthly budget if set, otherwise income minus a 20% savings target.
function safeToSpend(spent, earned) {
  if (isYear() || !isCurrentMonth()) return null;
  const now = new Date();
  const daysLeft = daysIn(viewYear, viewMonth) - now.getDate() + 1; // including today
  let limit, basis;
  if (settings.budget > 0) { limit = settings.budget; basis = 'from your budget'; }
  else if (earned > 0) { limit = earned * 0.8; basis = 'keeping 20% of income saved'; }
  else return null;
  return { perDay: Math.max(0, (limit - spent) / daysLeft), daysLeft, basis, over: spent > limit };
}
function safeTile(spent, earned) {
  const s = safeToSpend(spent, earned);
  if (!s) return '';
  return `<div class="stat" title="${s.basis}"><div class="k">Safe to spend/day</div>
    <div class="v" style="${s.over ? 'color:var(--danger)' : ''}">${fmt(Math.floor(s.perDay))}</div></div>`;
}

// ---------- insights ----------
function monthTotals(key) {
  const t = {};
  entries.forEach(e => { if (e.type === 'expense' && e.date.startsWith(key)) t[e.category] = (t[e.category] || 0) + e.amount; });
  return t;
}
function insights(expenses, spent, days, daysSoFar) {
  const out = [];
  const cur = isCurrentMonth();
  // usual = average of the 3 months before the viewed month that have spending
  const prev = [];
  for (let i = 1; i <= 3; i++) {
    const d = new Date(viewYear, viewMonth - i, 1);
    const t = monthTotals(monthKey(d.getFullYear(), d.getMonth()));
    if (Object.keys(t).length) prev.push(t);
  }
  const thisMonth = monthTotals(monthKey(viewYear, viewMonth));
  if (prev.length) {
    const avg = {};
    prev.forEach(t => Object.entries(t).forEach(([c, v]) => { avg[c] = (avg[c] || 0) + v / prev.length; }));
    const changes = Object.entries(thisMonth).map(([c, v]) => ({ c, v, a: avg[c] || 0 }))
      .filter(x => x.a >= 300 && x.v > x.a * 1.2)
      .sort((x, y) => (y.v - y.a) - (x.v - x.a)).slice(0, 2);
    changes.forEach(x => out.push(`📈 <b>${esc(x.c)}</b> is ${fmt(round2(x.v))}${cur ? ' so far' : ''}, ${Math.round((x.v / x.a - 1) * 100)}% above your usual ${fmt(Math.round(x.a))}.`));
    if (!cur) {
      const drops = Object.entries(avg).filter(([c, a]) => a >= 500 && (thisMonth[c] || 0) < a * 0.7)
        .sort((x, y) => (y[1] - (thisMonth[y[0]] || 0)) - (x[1] - (thisMonth[x[0]] || 0))).slice(0, 1);
      drops.forEach(([c, a]) => out.push(`📉 <b>${esc(c)}</b> was ${fmt(round2(thisMonth[c] || 0))}, well below your usual ${fmt(Math.round(a))}. Nice.`));
    }
    // pace vs usual total
    const usualTotal = prev.reduce((s, t) => s + Object.values(t).reduce((a, b) => a + b, 0), 0) / prev.length;
    if (cur && daysSoFar >= 5 && usualTotal > 0) {
      const projected = spent / daysSoFar * days;
      const diff = projected - usualTotal;
      if (Math.abs(diff) > usualTotal * 0.1) out.push(diff > 0
        ? `⏩ At this pace you'll spend about ${fmt(Math.round(projected))} this month, ${fmt(Math.round(diff))} more than usual.`
        : `✅ At this pace you'll spend about ${fmt(Math.round(projected))} this month, ${fmt(Math.round(-diff))} less than usual.`);
    }
  }
  // recurring commitments
  const rules = settings.recurring.filter(r => r.type === 'expense');
  if (rules.length) {
    const perMonth = rules.reduce((s, r) => s + r.amount * ({ daily: 30.4, weekly: 4.35 }[r.freq] || 1), 0);
    out.push(`🔁 Repeating expenses cost about <b>${fmt(Math.round(perMonth))}/month</b> (${rules.length} ${rules.length === 1 ? 'item' : 'items'}). Worth reviewing now and then.`);
  }
  // upcoming yearly expense
  if (cur && settings.annual.length) {
    const next = settings.annual.filter(a => monthsAway(a.month) <= 1).sort((a, b) => monthsAway(a.month) - monthsAway(b.month))[0];
    if (next) out.push(`📅 <b>${esc(next.name)}</b> (${fmt(next.amount)}) is due ${monthsAway(next.month) === 0 ? 'this month' : 'next month'}. Make sure the money is set aside.`);
  }
  // biggest expense
  const oneOff = expenses.filter(e => !e.recurringId && !/rent|emi/i.test(e.note || ''));
  if (oneOff.length >= 3) {
    const big = oneOff.reduce((m, e) => e.amount > m.amount ? e : m);
    if (big.amount >= spent * 0.25) out.push(`💸 Biggest expense: <b>${esc(big.note || big.category)}</b> at ${fmt(big.amount)} (${Math.round(big.amount / spent * 100)}% of the month).`);
  }
  // budget status
  const s = safeToSpend(spent, 0);
  if (s && s.over) out.push(`⚠️ You're over this month's budget. Try to keep spending to essentials for the rest of the month (${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'}).`);
  const tx = taxStatus();
  if (tx && cur && tx.left > 0 && tx.monthsLeft <= 3) out.push(`🧾 ${fmt(tx.left)} of your 80C limit is still unused. Invest by 31 March to save up to ${fmt(Math.round(tx.left * 0.312))} in tax (30% slab).`);
  if (!out.length) return '';
  return `<h2 style="margin-top:14px">Insights</h2><ul class="insights">${out.map(t => `<li>${t}</li>`).join('')}</ul>`;
}

// ---------- save more (savings coach) ----------
// Looks at the last ~3 months of expenses and suggests concrete ways to save:
// subscriptions, possible double charges, small impulse buys, food delivery, fees,
// unusual one-off spikes, weekend splurges, the biggest "want" category and unspent money.
const fmtR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format;
const SUB_WORDS = /netflix|spotify|prime video|amazon prime|hotstar|disney|jiocinema|youtube|zee5|sonyliv|apple|icloud|google one|audible|kindle|linkedin|chatgpt|openai|gym|cult\.?fit|swiggy one|zomato gold|subscription|membership|ott/i;
const DELIVERY_WORDS = /swiggy|zomato|domino|pizza hut|eatsure|faasos|box8|magicpin|uber ?eats|food delivery/i;
const FEE_WORDS = /late fee|late payment|penalty|fine\b|overdue|convenience fee|surcharge|interest charge|finance charge|bounce|annual fee|joining fee|markup|over ?limit|cheque return|min(imum)? balance/i;
const merchantOf = e => (e.note || '').split(' · ')[0].toLowerCase().replace(/[0-9#*:/\\._-]+/g, ' ').replace(/\s+/g, ' ').trim();
const titleCase = s => s.replace(/\b\w/g, c => c.toUpperCase());
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoOf(d); };

function coachTips() {
  const from90 = daysAgo(90), from30 = daysAgo(29), now = today();
  const recent = entries.filter(e => e.type === 'expense' && e.date >= from90 && e.date <= now);
  const last30 = recent.filter(e => e.date >= from30);
  const tips = [];

  // 1. Subscriptions and memberships: same merchant, similar amount, in 2+ different months,
  //    or a known subscription name. Rent/EMI and other "needs" are left alone.
  const byMerchant = {};
  entries.filter(e => e.type === 'expense' && e.date >= daysAgo(100) && e.date <= now && merchantOf(e))
    .forEach(e => (byMerchant[merchantOf(e)] ||= []).push(e));
  const subs = [];
  Object.entries(byMerchant).forEach(([m, list]) => {
    const known = SUB_WORDS.test(m);
    if (!known && list.every(e => kindOf(e.category) === 'need')) return;
    if (DELIVERY_WORDS.test(m) && !known) return;
    if (/rent|emi|loan|electricity|water|gas|maid|school|fees?\b/.test(m)) return;
    const months = new Set(list.map(e => e.date.slice(0, 7)));
    const med = median(list.map(e => e.amount));
    const steady = list.every(e => Math.abs(e.amount - med) <= med * 0.15);
    const perMonth = list.length / months.size;
    if ((known && months.size >= 1 && perMonth <= 2) || (months.size >= 2 && steady && perMonth <= 1.5)) {
      subs.push({ m, name: list[0].note.split(' · ')[0], amount: med, last: list.map(e => e.date).sort().pop() });
    }
  });
  subs.sort((a, b) => b.amount - a.amount).slice(0, 3).forEach(s => tips.push({
    id: 'sub:' + s.m, icon: '📺', kind: 'Unwanted?', save: s.amount, keep: true, q: s.name,
    title: `${esc(titleCase(s.name))} · ${fmtR(s.amount)} every month`,
    text: `That's ${fmtR(Math.round(s.amount * 12))} a year. Still using it? Cancel or switch to a cheaper plan.`,
  }));

  // 2. Possible double charges: same amount and merchant (or category if no note) within 1 day.
  const dupSeen = new Set();
  const cand = last30.filter(e => !e.recurringId && e.amount >= 100).sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
    const a = cand[i], b = cand[j];
    if (b.date !== a.date) break;
    const sameWho = merchantOf(a) ? merchantOf(a) === merchantOf(b) : (!merchantOf(b) && a.category === b.category);
    if (a.amount === b.amount && sameWho && !dupSeen.has(a.id)) {
      dupSeen.add(a.id); dupSeen.add(b.id);
      const who = a.note ? a.note.split(' · ')[0] : a.category;
      tips.push({ id: `dup:${a.id}:${b.id}`, icon: '👯', kind: 'Check', oneOff: b.amount, keep: true, q: who,
        title: `Charged twice? ${esc(who)} · ${fmtR(a.amount)}`,
        text: `Two identical payments on ${new Date(a.date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. If it's a mistake, ask for a refund. If you just logged it twice, delete one.` });
    }
  }

  // 3. Food delivery.
  const deliv = last30.filter(e => DELIVERY_WORDS.test(e.note || ''));
  const delivTotal = deliv.reduce((s, e) => s + e.amount, 0);
  if (deliv.length >= 4 && delivTotal >= 1000) tips.push({
    id: 'delivery', icon: '🛵', kind: 'Cut back', save: Math.round(delivTotal * 0.5 * 0.6), q: (deliv[0].note || '').split(' · ')[0],
    title: `Food delivery · ${fmtR(round2(delivTotal))} in 30 days`,
    text: `${deliv.length} orders. Cooking at home for half of them could save about ${fmtR(Math.round(delivTotal * 0.5 * 0.6))} a month (delivery fees and markups add up).` });

  // 4. Lots of small "want" buys.
  const small = last30.filter(e => e.amount < 300 && kindOf(e.category) === 'want' && !DELIVERY_WORDS.test(e.note || ''));
  const smallTotal = small.reduce((s, e) => s + e.amount, 0);
  if (small.length >= 10 && smallTotal >= 1000) {
    const top = {}; small.forEach(e => { top[e.category] = (top[e.category] || 0) + 1; });
    const cat = Object.entries(top).sort((a, b) => b[1] - a[1])[0][0];
    tips.push({ id: 'small', icon: '☕', kind: 'Cut back', save: Math.round(smallTotal / 2), q: cat,
      title: `${small.length} small buys added up to ${fmtR(round2(smallTotal))}`,
      text: `Under ${fmtR(300)} each, mostly <b>${esc(cat)}</b>, in the last 30 days. Skipping half of them saves about ${fmtR(Math.round(smallTotal / 2))} a month.` });
  }

  // 5. Avoidable fees and penalties.
  const fees = recent.filter(e => FEE_WORDS.test(e.note || ''));
  const feeTotal = fees.reduce((s, e) => s + e.amount, 0);
  if (fees.length) tips.push({
    id: 'fees', icon: '🚫', kind: 'Avoidable', save: Math.round(feeTotal / 3), q: (fees[0].note || '').split(' · ')[0],
    title: `Fees and penalties · ${fmtR(round2(feeTotal))} in 3 months`,
    text: `${fees.length} ${fees.length === 1 ? 'charge' : 'charges'} like late fees or convenience fees. Turn on autopay for card bills and pay by UPI to avoid them.` });

  // 6. Unusual spikes: a recent one-off much bigger than what you normally pay in that category.
  const spikes = [];
  last30.filter(e => !e.recurringId && e.amount >= 1000).forEach(e => {
    const past = entries.filter(x => x.type === 'expense' && x.category === e.category && x.id !== e.id && x.date < e.date && x.date >= daysAgo(120));
    if (past.length < 5) return;
    const typical = median(past.map(x => x.amount));
    if (typical > 0 && e.amount >= typical * 4) spikes.push({ e, typical });
  });
  spikes.sort((a, b) => b.e.amount / b.typical - a.e.amount / a.typical).slice(0, 1).forEach(({ e, typical }) => tips.push({
    id: 'spike:' + e.id, icon: '⚡', kind: 'Unusual', keep: true, q: e.note ? e.note.split(' · ')[0] : e.category,
    title: `${esc(e.note ? e.note.split(' · ')[0] : e.category)} · ${fmtR(e.amount)}`,
    text: `About ${Math.round(e.amount / typical)}× your typical <b>${esc(e.category)}</b> spend of ${fmtR(Math.round(typical))}. If it was an impulse buy, check if you can still return it.` }));

  // 7. Weekend splurges (last 8 weeks, "want" spending only).
  const wk = entries.filter(e => e.type === 'expense' && e.date >= daysAgo(55) && e.date <= now && kindOf(e.category) === 'want' && !e.recurringId);
  let wkend = 0, wkday = 0;
  wk.forEach(e => { const d = new Date(e.date + 'T00:00').getDay(); if (d === 0 || d === 6) wkend += e.amount; else wkday += e.amount; });
  const endPerDay = wkend / 16, dayPerDay = wkday / 40;
  if (wkend >= 3000 && endPerDay >= dayPerDay * 2) tips.push({
    id: 'weekend', icon: '🎉', kind: 'Pattern', save: Math.round(endPerDay * 2),
    title: `Weekends cost ${(endPerDay / Math.max(dayPerDay, 1)).toFixed(1)}× more than weekdays`,
    text: `You spend about ${fmtR(Math.round(endPerDay))} a day on weekends on wants. One no-spend weekend a month saves about ${fmtR(Math.round(endPerDay * 2))}.` });

  // 8. The biggest "want" category: trim it by 20%.
  const wantByCat = {};
  recent.filter(e => kindOf(e.category) === 'want' && !e.recurringId).forEach(e => { wantByCat[e.category] = (wantByCat[e.category] || 0) + e.amount / 3; });
  const topWant = Object.entries(wantByCat).sort((a, b) => b[1] - a[1])[0];
  if (topWant && topWant[1] >= 1500) tips.push({
    id: 'want:' + topWant[0], icon: '✂️', kind: 'Trim', save: Math.round(topWant[1] * 0.2), q: topWant[0],
    title: `${esc(topWant[0])} is your biggest "want" · ${fmtR(Math.round(topWant[1]))}/month`,
    text: `Cutting it by 20% saves ${fmtR(Math.round(topWant[1] * 0.2))} a month, ${fmtR(Math.round(topWant[1] * 0.2 * 12))} a year. Try a monthly limit for it in Settings → Categories.` });

  // 9. Money left over last month that hasn't been moved to savings.
  const lm = new Date(); lm.setMonth(lm.getMonth() - 1, 1);
  const lk = monthKey(lm.getFullYear(), lm.getMonth());
  const lItems = entries.filter(e => e.date.startsWith(lk));
  const sum = t => lItems.filter(e => e.type === t).reduce((s, e) => s + e.amount, 0);
  const left = Math.round(sum('income') - sum('expense') - sum('saving'));
  if (sum('income') > 0 && left >= 2000) {
    const goal = settings.goals.find(g => goalSaved(g) < g.target);
    tips.push({ id: 'leftover:' + lk, icon: '🐷', kind: 'Grow', keep: true,
      title: `${fmtR(left)} left over from ${lm.toLocaleDateString('en-IN', { month: 'long' })}`,
      text: goal ? `Move it to your <b>${esc(goal.name)}</b> goal before it gets spent. Add a Saving entry to record it.`
        : `Move it to an FD, RD or SIP before it gets spent, and add a Saving entry to record it.` });
  }

  const hidden = settings.hiddenTips || {};
  const rank = t => t.id.startsWith('dup:') ? 2e9 : t.id.startsWith('sub:') ? 1.5e9 + t.save : t.save ? 1e9 + t.save : t.keep ? 1 : 0;
  return tips.filter(t => !hidden[t.id] || (hidden[t.id] !== 'forever' && hidden[t.id] < now))
    .sort((a, b) => rank(b) - rank(a));
}

function renderCoach() {
  const box = $('coach');
  const show = !isYear() && isCurrentMonth();
  const tips = show ? coachTips() : [];
  box.hidden = !tips.length;
  if (!tips.length) { box.innerHTML = ''; return; }
  const monthly = tips.reduce((s, t) => s + (t.save || 0), 0);
  const refunds = tips.reduce((s, t) => s + (t.oneOff || 0), 0);
  box.innerHTML = `<h2>Save more</h2>
    ${monthly ? `<div class="coach-head"><div><div class="k">You could save about</div><div class="v">${fmtR(monthly)}<small>/month</small></div></div>
      <div class="coach-year">${fmtR(monthly * 12)}<small>a year</small></div></div>` : ''}
    ${refunds ? `<p class="hint small" style="margin:0 0 8px">Plus ${fmtR(refunds)} in possible double charges to check.</p>` : ''}
    <ul class="tips">${tips.map((t, i) => `${i === 5 ? `</ul><details class="more-tips"><summary>Show ${tips.length - 5} more ${tips.length - 5 === 1 ? 'tip' : 'tips'}</summary><ul class="tips">` : ''}<li class="tip">
      <span class="tip-ic">${t.icon}</span>
      <div class="tip-body"><div class="tip-kind">${t.kind}${t.save ? ` · save ${fmtR(t.save)}/mo` : ''}</div>
        <div class="tip-title">${t.title}</div><div class="tip-text">${t.text}</div>
        <div class="tip-actions">${t.q ? `<button type="button" data-tipq="${esc(t.q)}">See entries</button>` : ''}
          <button type="button" data-tiphide="${esc(t.id)}" data-keep="${t.keep ? 1 : ''}">${t.keep ? "It's fine" : 'Hide for a month'}</button></div>
      </div></li>`).join('')}</ul>${tips.length > 5 ? '</details>' : ''}`;
}
$('coach').addEventListener('click', e => {
  const q = e.target.closest('[data-tipq]');
  if (q) { catFilter = ''; $('search').value = q.dataset.tipq; setTab('activity'); render(); return; }
  const h = e.target.closest('[data-tiphide]');
  if (!h) return;
  const id = h.dataset.tiphide;
  settings.hiddenTips = { ...(settings.hiddenTips || {}), [id]: h.dataset.keep ? 'forever' : daysAgo(-30) };
  saveSettings(); render();
  toast('Tip hidden', 'Undo', () => { delete settings.hiddenTips[id]; saveSettings(); render(); });
});

// ---------- yearly expenses (sinking funds) ----------
const MONTHS = [...Array(12)].map((_, i) => new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'long' }));
function monthsAway(dueMonth) { // 0 = due this month
  const now = new Date().getMonth() + 1;
  return (dueMonth - now + 12) % 12;
}
function annualMonthly() { return settings.annual.reduce((s, a) => s + a.amount, 0) / 12; }
function renderAnnual() {
  const list = [...settings.annual].sort((a, b) => monthsAway(a.month) - monthsAway(b.month));
  let html = `<div class="goals-head"><h2 style="margin:0">Yearly expenses</h2><button type="button" id="newAnnualBtn">+ Add</button></div>`;
  if (!list.length) {
    html += `<p class="hint small">Add big once-a-year costs (insurance, school fees, vehicle service, festivals). The app tells you how much to put aside each month so they don't hit one month's budget.</p>`;
    $('annual').innerHTML = html;
    return;
  }
  const total = list.reduce((s, a) => s + a.amount, 0);
  html += `<div class="annual-sum">
    <div class="stat"><div class="k">Total per year</div><div class="v">${fmt(total)}</div></div>
    <div class="stat"><div class="k">Set aside / month</div><div class="v">${fmt(Math.ceil(total / 12))}</div></div></div>`;
  list.forEach(a => {
    const away = monthsAway(a.month);
    const due = away === 0 ? 'Due this month' : away === 1 ? 'Due next month' : `Due in ${MONTHS[a.month - 1]} (${away} months)`;
    // how much should already be set aside: the months since it was last due
    const shouldHave = away === 0 ? a.amount : Math.round(a.amount * (12 - away) / 12);
    html += `<button type="button" class="annual-item${away <= 1 ? ' soon' : ''}" data-annual="${a.id}">
      <span style="font-size:20px">${a.icon || '📅'}</span>
      <span class="n">${esc(a.name)}<div class="d">${due} · ${fmt(Math.ceil(a.amount / 12))}/month · aim to have ${fmt(shouldHave)} set aside now</div></span>
      <strong>${fmt(a.amount)}</strong></button>`;
  });
  $('annual').innerHTML = html;
}
let editingAnnual = null;
$('annualMonth').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
function openAnnual(a) {
  editingAnnual = a ? a.id : null;
  $('annualTitle').textContent = a ? 'Edit yearly expense' : 'Yearly expense';
  $('annualName').value = a ? a.name : '';
  $('annualIcon').value = a ? (a.icon || '') : '';
  $('annualAmount').value = a ? a.amount : '';
  $('annualMonth').value = a ? a.month : ((new Date().getMonth() + 6) % 12) + 1;
  $('annualDelete').hidden = !a;
  $('annualDialog').showModal();
}
$('annual').addEventListener('click', e => {
  if (e.target.closest('#newAnnualBtn')) { openAnnual(null); return; }
  const b = e.target.closest('[data-annual]');
  if (b) openAnnual(settings.annual.find(a => a.id === b.dataset.annual));
});
$('annualCancel').addEventListener('click', () => $('annualDialog').close());
$('annualForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('annualName').value.trim();
  const amount = round2(parseFloat($('annualAmount').value));
  if (!name || !(amount > 0)) return;
  const data = { name, icon: $('annualIcon').value.trim() || '📅', amount, month: Number($('annualMonth').value) };
  settings.annual = editingAnnual
    ? settings.annual.map(a => a.id === editingAnnual ? { ...a, ...data } : a)
    : [...settings.annual, { id: newId(), ...data }];
  saveSettings();
  $('annualDialog').close();
  render();
  toast(editingAnnual ? 'Updated' : 'Added. Tip: make a monthly Saving repeat for the set-aside amount.');
});
$('annualDelete').addEventListener('click', () => {
  settings.annual = settings.annual.filter(a => a.id !== editingAnnual);
  saveSettings();
  $('annualDialog').close();
  render();
});

// ---------- loans & EMIs ----------
const thisMonthKey = () => monthKey(new Date().getFullYear(), new Date().getMonth());
function monthsBetween(fromYM, toYM) {
  const [a, b] = fromYM.split('-').map(Number), [c, d] = toYM.split('-').map(Number);
  return (c - a) * 12 + (d - b);
}
// Balance after k monthly EMIs (standard reducing-balance loan).
function balanceAfter(B, ratePct, emi, k) {
  const r = ratePct / 1200;
  if (k <= 0) return B;
  if (r === 0) return Math.max(0, B - emi * k);
  const g = Math.pow(1 + r, k);
  return Math.max(0, B * g - emi * (g - 1) / r);
}
// Months to pay off and total interest from here. null if the EMI doesn't cover interest.
function payoff(B, ratePct, emi) {
  if (B <= 0) return { months: 0, interest: 0 };
  const r = ratePct / 1200;
  if (r === 0) { const m = Math.ceil(B / emi); return { months: m, interest: 0 }; }
  if (emi <= B * r) return null;
  const m = Math.ceil(-Math.log(1 - r * B / emi) / Math.log(1 + r));
  // exact interest: simulate (bounded by m <= ~600)
  let bal = B, interest = 0;
  for (let i = 0; i < m && bal > 0; i++) { const int = bal * r; interest += int; bal = bal + int - emi; }
  return { months: m, interest: Math.max(0, interest) };
}
const loanBalance = l => round2(balanceAfter(l.balance, l.rate, l.emi, monthsBetween(l.asOf, thisMonthKey())));
const monthLabel = n => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); };
const yrsMos = m => { const y = Math.floor(m / 12), mo = m % 12; return [y ? `${y} yr${y > 1 ? 's' : ''}` : '', mo ? `${mo} mo` : ''].filter(Boolean).join(' ') || '0 mo'; };
function avgMonthlyIncome() {
  const now = new Date(), totals = [];
  for (let i = 0; i <= 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d.getFullYear(), d.getMonth());
    const t = entries.filter(e => e.type === 'income' && e.date.startsWith(key)).reduce((s, e) => s + e.amount, 0);
    if (t) totals.push(t);
  }
  return totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
}
function renderLoans() {
  const loans = settings.loans;
  let html = `<div class="goals-head"><h2 style="margin:0">Loans & EMIs</h2><button type="button" id="newLoanBtn">+ Add</button></div>`;
  if (!loans.length) {
    html += `<p class="hint small">Add home, car, education or personal loans to see when they'll be paid off, interest left, and how much a prepayment would save.</p>`;
    $('loans').innerHTML = html; return;
  }
  let totalEmi = 0, totalBal = 0;
  loans.forEach(l => {
    const bal = loanBalance(l);
    const p = payoff(bal, l.rate, l.emi);
    if (bal > 0) totalEmi += l.emi;
    totalBal += bal;
    const pct = l.original > 0 ? Math.min(100, Math.round((1 - bal / l.original) * 100)) : 0;
    const sub = bal <= 0 ? '🎉 Paid off'
      : !p ? '⚠️ EMI is less than the monthly interest; the loan will never close'
      : `${l.rate}% · EMI ${fmt(l.emi)} · done by ${monthLabel(p.months)} (${yrsMos(p.months)}) · interest left ~${fmt(Math.round(p.interest))}`;
    html += `<button type="button" class="goal loan${bal <= 0 ? ' done' : ''}" data-loan="${l.id}">
      <div class="g-top"><span>${l.icon || '🏦'} ${esc(l.name)}</span><span>${fmt(bal)} <small style="color:var(--muted);font-weight:400">left</small></span></div>
      <div class="bar"><span style="width:${pct}%"></span></div><div class="g-sub">${pct}% repaid · ${sub}</div></button>`;
  });
  const inc = avgMonthlyIncome();
  if (inc > 0 && totalEmi > 0) {
    const ratio = Math.round(totalEmi / inc * 100);
    html += ratio > 40
      ? `<div class="warnbox">EMIs take <b>${ratio}%</b> of your income (${fmt(totalEmi)} of ${fmt(Math.round(inc))}). Above 40% is risky; avoid new loans and consider prepaying the highest-interest one first.</div>`
      : `<div class="okbox">EMIs take <b>${ratio}%</b> of your income (${fmt(totalEmi)}/month). Under 40% is considered healthy.</div>`;
  }
  $('loans').innerHTML = html;
}
let editingLoan = null;
function loanCalc() {
  const B = parseFloat($('loanBalance').value), rate = parseFloat($('loanRate').value), emi = parseFloat($('loanEmi').value);
  if (!(B > 0) || !(rate >= 0) || !(emi > 0)) { $('loanCalc').innerHTML = ''; $('prepayOut').innerHTML = ''; return; }
  const p = payoff(B, rate, emi);
  $('loanCalc').innerHTML = !p ? `<span class="bad">This EMI doesn't cover the monthly interest (${fmt(Math.round(B * rate / 1200))}).</span>`
    : `Paid off by <b>${monthLabel(p.months)}</b> (${yrsMos(p.months)}) · total interest left about <b>${fmt(Math.round(p.interest))}</b>`;
  const X = parseFloat($('loanPrepay').value);
  if (p && X > 0 && X < B) {
    const q = payoff(B - X, rate, emi);
    $('prepayOut').innerHTML = `Prepaying ${fmt(X)} now (same EMI) closes the loan <span class="good">${yrsMos(p.months - q.months)} earlier</span> and saves about <span class="good">${fmt(Math.round(p.interest - q.interest))}</span> in interest.`;
  } else if (p && X >= B) $('prepayOut').innerHTML = `That would close the loan and save about <span class="good">${fmt(Math.round(p.interest))}</span> in interest.`;
  else $('prepayOut').innerHTML = '';
}
['loanBalance', 'loanRate', 'loanEmi', 'loanPrepay'].forEach(id => $(id).addEventListener('input', loanCalc));
function openLoan(l) {
  editingLoan = l ? l.id : null;
  $('loanTitle').textContent = l ? 'Edit loan' : 'Add loan';
  $('loanName').value = l ? l.name : '';
  $('loanIcon').value = l ? (l.icon || '') : '';
  $('loanBalance').value = l ? loanBalance(l) : '';
  $('loanRate').value = l ? l.rate : '';
  $('loanEmi').value = l ? l.emi : '';
  $('loanPrepay').value = '';
  $('loanDelete').hidden = !l;
  loanCalc();
  $('loanDialog').showModal();
}
$('loans').addEventListener('click', e => {
  if (e.target.closest('#newLoanBtn')) { openLoan(null); return; }
  const b = e.target.closest('[data-loan]');
  if (b) openLoan(settings.loans.find(l => l.id === b.dataset.loan));
});
$('loanCancel').addEventListener('click', () => $('loanDialog').close());
$('loanForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('loanName').value.trim();
  const balance = round2(parseFloat($('loanBalance').value)), rate = parseFloat($('loanRate').value), emi = round2(parseFloat($('loanEmi').value));
  if (!name || !(balance > 0) || !(rate >= 0) || !(emi > 0)) return;
  const data = { name, icon: $('loanIcon').value.trim() || '🏦', balance, rate, emi, asOf: thisMonthKey() };
  settings.loans = editingLoan
    ? settings.loans.map(l => l.id === editingLoan ? { ...l, ...data, original: Math.max(l.original || 0, balance) } : l)
    : [...settings.loans, { id: newId(), original: balance, ...data }];
  saveSettings();
  $('loanDialog').close();
  render();
  toast(editingLoan ? 'Loan updated' : 'Loan added. Tip: add the EMI as a monthly repeat under Bills.');
});
$('loanDelete').addEventListener('click', () => {
  settings.loans = settings.loans.filter(l => l.id !== editingLoan);
  saveSettings(); $('loanDialog').close(); render();
});

// ---------- net worth ----------
const ASSET_KINDS = [
  { name: 'Bank / cash', icon: '🏦' }, { name: 'FD / RD', icon: '📄' }, { name: 'Mutual funds / stocks', icon: '📈' },
  { name: 'PPF / EPF / NPS', icon: '🏛️' }, { name: 'Gold', icon: '🪙' }, { name: 'Property', icon: '🏠' }, { name: 'Other', icon: '💼' },
];
$('assetKind').innerHTML = ASSET_KINDS.map(k => `<option>${k.name}</option>`).join('');
const assetIcon = kind => (ASSET_KINDS.find(k => k.name === kind) || ASSET_KINDS.at(-1)).icon;
function netWorthNow() {
  const assets = settings.assets.reduce((s, a) => s + a.value, 0);
  const debts = settings.loans.reduce((s, l) => s + loanBalance(l), 0);
  return { assets: round2(assets), debts: round2(debts), net: round2(assets - debts) };
}
function renderNetWorth() {
  const box = $('networth');
  const { assets, debts, net } = netWorthNow();
  let html = `<div class="goals-head"><h2 style="margin:0">Net worth</h2><button type="button" id="newAssetBtn">+ Asset</button></div>`;
  if (!settings.assets.length && !settings.loans.length) {
    html += `<p class="hint small">Add what you own (bank balance, FDs, mutual funds, PPF, gold). Loans above count as what you owe. Update once a month to see your net worth grow.</p>`;
    box.innerHTML = html; return;
  }
  // keep one snapshot per month (latest value wins)
  const key = thisMonthKey();
  if (settings.nwHistory[key] !== net) { settings.nwHistory = { ...settings.nwHistory, [key]: net }; saveSettings(); }
  const months = Object.keys(settings.nwHistory).sort();
  const prevKey = months.filter(m => m < key).pop();
  let change = '';
  if (prevKey) {
    const d = net - settings.nwHistory[prevKey];
    change = `<div class="nw-change ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(round2(d)))} since ${new Date(prevKey + '-01').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</div>`;
  }
  html += `<div class="nw-big${net < 0 ? ' neg' : ''}">${fmt(net)}</div>${change}
    <div class="stats" style="margin-top:10px"><div class="stat"><div class="k">You own</div><div class="v">${fmt(assets)}</div></div>
    <div class="stat"><div class="k">You owe</div><div class="v">${fmt(debts)}</div></div></div>`;
  const last6 = months.slice(-6);
  if (last6.length >= 2) {
    const vals = last6.map(m => settings.nwHistory[m]);
    const max = Math.max(...vals.map(Math.abs), 1);
    html += `<div class="trend" style="height:80px">${last6.map(m => {
      const v = settings.nwHistory[m];
      return `<div class="col${m === key ? ' cur' : ''}"><div class="colbar" style="height:${(Math.abs(v) / max * 75).toFixed(1)}%;${v < 0 ? 'background:var(--danger)' : ''}"></div>
        <span class="lbl">${new Date(m + '-01').toLocaleDateString('en-IN', { month: 'short' })}</span></div>`;
    }).join('')}</div>`;
  }
  if (settings.assets.length) {
    html += `<div class="nw-sub"><span>Assets</span><span>tap to update</span></div>`;
    [...settings.assets].sort((a, b) => b.value - a.value).forEach(a => {
      html += `<button type="button" class="annual-item" data-asset="${a.id}"><span style="font-size:20px">${assetIcon(a.kind)}</span>
        <span class="n">${esc(a.name)}<div class="d">${esc(a.kind)} · updated ${new Date(a.updated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div></span>
        <strong>${fmt(a.value)}</strong></button>`;
    });
  }
  box.innerHTML = html;
}
let editingAsset = null;
function openAsset(a) {
  editingAsset = a ? a.id : null;
  $('assetTitle').textContent = a ? 'Update asset' : 'Add asset';
  $('assetName').value = a ? a.name : '';
  $('assetKind').value = a ? a.kind : ASSET_KINDS[0].name;
  $('assetValue').value = a ? a.value : '';
  $('assetDelete').hidden = !a;
  $('assetDialog').showModal();
  if (a) setTimeout(() => $('assetValue').select(), 50);
}
$('networth').addEventListener('click', e => {
  if (e.target.closest('#newAssetBtn')) { openAsset(null); return; }
  const b = e.target.closest('[data-asset]');
  if (b) openAsset(settings.assets.find(a => a.id === b.dataset.asset));
});
$('assetCancel').addEventListener('click', () => $('assetDialog').close());
$('assetForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('assetName').value.trim(), value = round2(parseFloat($('assetValue').value));
  if (!name || !(value >= 0)) return;
  const data = { name, kind: $('assetKind').value, value, updated: Date.now() };
  settings.assets = editingAsset ? settings.assets.map(a => a.id === editingAsset ? { ...a, ...data } : a) : [...settings.assets, { id: newId(), ...data }];
  saveSettings(); $('assetDialog').close(); render();
});
$('assetDelete').addEventListener('click', () => {
  settings.assets = settings.assets.filter(a => a.id !== editingAsset);
  saveSettings(); $('assetDialog').close(); render();
});

// ---------- goals ----------
const goalSaved = g => round2((g.start || 0) + entries.filter(e => e.type === 'saving' && e.category === g.name).reduce((s, e) => s + e.amount, 0));
function monthsUntil(ym) {
  const [y, m] = ym.split('-').map(Number);
  const now = new Date();
  return (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()) + 1; // include the target month
}
function renderGoals() {
  const box = $('goals');
  const goals = settings.goals;
  let html = `<div class="goals-head"><h2 style="margin:0">Savings goals</h2><button type="button" id="newGoalBtn">+ New goal</button></div>`;
  if (!goals.length) {
    html += `<p class="hint small">Set a goal like an emergency fund (3–6 months of expenses), a trip or a gadget, and track how close you are.</p>`;
  }
  goals.forEach(g => {
    const saved = goalSaved(g);
    const pct = Math.min(100, Math.round(saved / g.target * 100));
    const left = round2(g.target - saved);
    let sub;
    if (left <= 0) sub = '🎉 Reached!';
    else if (g.deadline) {
      const months = monthsUntil(g.deadline);
      const when = new Date(g.deadline + '-01').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      sub = months > 0 ? `${fmt(left)} to go · save ${fmt(Math.ceil(left / months))}/month to reach it by ${when}` : `${fmt(left)} to go · target date (${when}) has passed`;
    } else sub = `${fmt(left)} to go`;
    html += `<button type="button" class="goal${left <= 0 ? ' done' : ''}" data-goal="${g.id}">
      <div class="g-top"><span>${g.icon || '🎯'} ${esc(g.name)}</span><span>${fmt(saved)} <small style="color:var(--muted);font-weight:400">/ ${fmt(g.target)}</small></span></div>
      <div class="bar"><span style="width:${pct}%"></span></div><div class="g-sub">${pct}% · ${sub}</div></button>`;
  });
  box.innerHTML = html;
}
let editingGoal = null;
function avgMonthlyExpenses() {
  // average of the last 3 complete months that have expenses, else this month so far
  const now = new Date(), totals = [];
  for (let i = 1; i <= 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d.getFullYear(), d.getMonth());
    const t = entries.filter(e => e.type === 'expense' && e.date.startsWith(key)).reduce((s, e) => s + e.amount, 0);
    if (t) totals.push(t);
  }
  if (!totals.length) return entries.filter(e => e.type === 'expense' && e.date.startsWith(monthKey(now.getFullYear(), now.getMonth()))).reduce((s, e) => s + e.amount, 0);
  return totals.reduce((a, b) => a + b, 0) / totals.length;
}
function openGoal(g) {
  editingGoal = g ? g.id : null;
  $('goalTitle').textContent = g ? 'Edit goal' : 'New goal';
  $('goalName').value = g ? g.name : '';
  $('goalIcon').value = g ? (g.icon || '') : '';
  $('goalTarget').value = g ? g.target : '';
  $('goalDeadline').value = g ? (g.deadline || '') : '';
  $('goalStart').value = g && g.start ? g.start : '';
  $('goalDelete').hidden = !g;
  const avg = avgMonthlyExpenses();
  $('goalSuggest').hidden = !(avg > 0);
  $('goalSuggest').textContent = `Emergency fund: 6 × your monthly spending = ${fmt(Math.round(avg * 6 / 1000) * 1000)}`;
  $('goalDialog').showModal();
}
$('goalSuggest').addEventListener('click', () => {
  $('goalTarget').value = Math.round(avgMonthlyExpenses() * 6 / 1000) * 1000;
  if (!$('goalName').value) { $('goalName').value = 'Emergency fund'; $('goalIcon').value = '🛟'; }
});
$('goals').addEventListener('click', e => {
  if (e.target.closest('#newGoalBtn')) { openGoal(null); return; }
  const b = e.target.closest('[data-goal]');
  if (b) openGoal(settings.goals.find(g => g.id === b.dataset.goal));
});
$('goalCancel').addEventListener('click', () => $('goalDialog').close());
$('goalForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('goalName').value.trim();
  const target = round2(parseFloat($('goalTarget').value));
  if (!name || !(target > 0)) return;
  const clash = settings.goals.some(g => g.id !== editingGoal && g.name.toLowerCase() === name.toLowerCase())
    || SAVING_CATEGORIES.some(c => c.name.toLowerCase() === name.toLowerCase());
  if (clash) { toast('That name is already used'); return; }
  const data = { name, icon: $('goalIcon').value.trim() || '🎯', target, deadline: $('goalDeadline').value || '', start: round2(parseFloat($('goalStart').value) || 0) };
  if (editingGoal) {
    const old = settings.goals.find(g => g.id === editingGoal);
    if (old.name !== name) {
      entries.forEach(x => { if (x.type === 'saving' && x.category === old.name) x.category = name; });
      settings.recurring = settings.recurring.map(r => r.type === 'saving' && r.category === old.name ? { ...r, category: name } : r);
      saveEntries();
    }
    settings.goals = settings.goals.map(g => g.id === editingGoal ? { ...g, ...data } : g);
  } else {
    settings.goals = [...settings.goals, { id: newId(), ...data }];
  }
  saveSettings();
  $('goalDialog').close();
  render();
  toast(editingGoal ? 'Goal updated' : 'Goal added. Add money with + → Saving.');
});
$('goalDelete').addEventListener('click', () => {
  settings.goals = settings.goals.filter(g => g.id !== editingGoal);
  saveSettings();
  $('goalDialog').close();
  render();
  toast('Goal deleted. Its savings entries are kept.');
});

// ---------- toast ----------
let toastTimer;
function toast(msg, actionLabel, action) {
  const t = $('toast'), btn = $('toastAction');
  $('toastMsg').textContent = msg;
  btn.hidden = !actionLabel;
  btn.textContent = actionLabel || '';
  btn.onclick = action ? () => { t.hidden = true; action(); } : null;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, actionLabel ? 5000 : 2800);
}

// ---------- receipts ----------
let pendingReceipt = null; // Blob to save, 'remove', or null (no change)
let receiptBlob = null, receiptUrl = '';
function showReceipt(blob) {
  receiptBlob = blob;
  if (receiptUrl) URL.revokeObjectURL(receiptUrl);
  receiptUrl = blob ? URL.createObjectURL(blob) : '';
  $('receiptThumb').hidden = !blob;
  if (blob) $('receiptThumb').src = receiptUrl; else $('receiptThumb').removeAttribute('src');
  $('receiptView').hidden = !blob;
  $('receiptRemove').hidden = !blob;
  $('receiptPick').firstChild.textContent = blob ? '📷 Replace' : '📷 Add photo';
}
// Shrink photos so the database stays small (max 1280px, JPEG).
async function compressImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(b => res(b || file), 'image/jpeg', 0.72));
  } finally { URL.revokeObjectURL(url); }
}
$('receiptFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const blob = await compressImage(file);
    pendingReceipt = blob;
    showReceipt(blob);
  } catch { toast('Could not read that photo'); }
});
$('receiptRemove').addEventListener('click', () => { pendingReceipt = 'remove'; showReceipt(null); });
const openViewer = () => { if (!receiptUrl) return; $('viewerImg').src = receiptUrl; $('viewer').showModal(); };
$('receiptView').addEventListener('click', openViewer);
$('receiptThumb').addEventListener('click', openViewer);
// Remove photos whose entry no longer exists (deleted entries are kept until the next start so Undo works).
async function cleanupReceipts() {
  const ids = new Set(entries.map(e => e.id));
  for (const id of await DB.receiptIds()) if (!ids.has(id)) await DB.deleteReceipt(id);
}

// ---------- printable report ----------
function printReport() {
  const prev = document.title;
  const label = isYear() ? String(viewYear) : new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  document.title = `Expense report - ${label}`;
  window.print();
  setTimeout(() => { document.title = prev; }, 1000);
}

// ---------- offline + update notice ----------
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) toast('A new version is ready', 'Reload', () => location.reload());
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      // check for a new version whenever the app comes back to the foreground
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  });
}

function renderStorageInfo() {
  $('storageInfo').textContent = `Saved in the on-device database (IndexedDB) · ${entries.length} ${entries.length === 1 ? "entry" : "entries"}` +
    (persisted ? ' · protected from automatic cleanup' : '');
}

(async () => {
  try {
    await loadData();
  } catch (err) {
    console.error(err);
    toast('⚠️ Could not open the database');
  }
  applyTheme();
  showLock();
  const autoAdded = applyRecurring();
  render();
  checkIncoming();
  if (autoAdded) toast(`Added ${autoAdded} recurring ${autoAdded === 1 ? 'entry' : 'entries'}`);
  cleanupReceipts().catch(() => {});
})();

// ---------- tabs, settings pages, sheets ----------
function setTab(tab) {
  closeSubpage(true);
  document.body.dataset.tab = tab;
  [...$('tabbar').children].forEach(b => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  if (tab === 'settings') renderSettings();
  window.scrollTo(0, 0);
}
$('tabbar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });

function openSubpage(name, focusId) {
  renderSettings();
  $('settingsHome').hidden = true;
  document.querySelectorAll('.subpage').forEach(p => { p.hidden = p.dataset.page !== name; });
  document.body.classList.add('in-sub');
  history.pushState({ sub: name }, '');
  window.scrollTo(0, 0);
  if (focusId) setTimeout(() => $(focusId).scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
}
function closeSubpage(silent) {
  if (!document.body.classList.contains('in-sub')) return;
  document.querySelectorAll('.subpage').forEach(p => { p.hidden = true; });
  $('settingsHome').hidden = false;
  document.body.classList.remove('in-sub');
  renderSettingsRows();
  if (!silent && history.state && history.state.sub) history.back();
  window.scrollTo(0, 0);
}
window.addEventListener('popstate', () => closeSubpage(true));
$('settingsHome').addEventListener('click', e => { const r = e.target.closest('[data-sub]'); if (r) openSubpage(r.dataset.sub, r.dataset.to); });
document.querySelectorAll('.subpage .back').forEach(b => b.addEventListener('click', () => closeSubpage()));
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) e.target.closest('dialog').close(); });
$('pdfBtn').addEventListener('click', printReport);

function renderSettingsRows() {
  $('sv-budget').textContent = settings.budget > 0 ? `${fmt(settings.budget)} a month · warns at 80%` : 'No budget set';
  const lim = settings.categories.filter(c => c.budget > 0).length;
  $('sv-cats').textContent = `${settings.categories.length} categories${lim ? ` · ${lim} with limits` : ''}`;
  const n = settings.recurring.length;
  $('sv-rec').textContent = n ? `${n} active ${n === 1 ? 'repeat' : 'repeats'}` : 'None';
  $('sv-sms').textContent = drafts.length ? `● ${drafts.length} waiting for review` : 'Share, paste or auto-add after each payment';
  $('sv-sms').classList.toggle('due', drafts.length > 0);
  $('sv-pin').textContent = settings.pinHash ? 'On' : 'Off';
  const tx = taxStatus();
  $('sv-tax').textContent = tx ? `${fmt(tx.used)} of ₹1.5L used this year` : 'Off · for the old tax regime';
  $('sv-theme').textContent = { auto: 'Auto', light: 'Light', dark: 'Dark' }[settings.theme] || 'Auto';
  let last = 0;
  try { last = Number(localStorage.getItem('expenses.lastBackup')) || 0; } catch {}
  const ago = last ? Math.floor((Date.now() - last) / 86400000) : -1;
  const sb = $('sv-backup');
  sb.textContent = ago < 0 ? '● Not backed up yet' : ago === 0 ? 'Last backup today' : `${ago > 7 ? '● ' : ''}Last backup ${ago} ${ago === 1 ? 'day' : 'days'} ago`;
  sb.classList.toggle('due', ago < 0 || ago > 7);
  $('sv-storage').textContent = `Data is stored only on this phone · ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;
}

// ---------- tax saving (80C, old regime) ----------
const LIMIT_80C = 150000;
const CATS_80C = ['PPF / EPF', 'ELSS (tax saver)', 'Tax-saver FD', 'Sukanya Samriddhi'];
function fyStart(d = new Date()) { return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; } // FY starts 1 April
function taxStatus() {
  const t = settings.tax || {};
  if (!t.on) return null;
  const fy = fyStart();
  const from = `${fy}-04-01`, to = `${fy + 1}-03-31`;
  const logged = entries.filter(e => e.type === 'saving' && CATS_80C.includes(e.category) && e.date >= from && e.date <= to)
    .reduce((s, e) => s + e.amount, 0);
  const other = Number((t.other || {})[fy]) || 0;
  const used = round2(logged + other);
  const now = new Date();
  const monthsLeft = (fy + 1 - now.getFullYear()) * 12 + 2 - now.getMonth() + 1; // months incl. this one until March
  return { fy, logged: round2(logged), other, used, left: Math.max(0, round2(LIMIT_80C - used)), monthsLeft: Math.max(1, monthsLeft) };
}
function renderTax() {
  const tx = taxStatus();
  $('tax').hidden = !tx;
  if (!tx) return;
  const pct = Math.min(100, tx.used / LIMIT_80C * 100);
  const label = `FY ${tx.fy}–${String(tx.fy + 1).slice(2)}`;
  let html = `<div class="goals-head"><h2 style="margin:0">Tax saving · 80C</h2><button type="button" id="taxEditBtn">Edit</button></div>
    <div class="g-top" style="display:flex;justify-content:space-between;margin-top:10px;font-weight:600"><span>${fmt(tx.used)} used</span><span>of ${fmt(LIMIT_80C)}</span></div>
    <div class="bar" style="height:8px;margin-top:6px"><span style="width:${pct}%;${tx.left ? '' : 'background:var(--income)'}"></span></div>
    <p class="hint small">${label} · logged ${fmt(tx.logged)}${tx.other ? ` + other ${fmt(tx.other)}` : ''}. `;
  html += tx.left
    ? `${fmt(tx.left)} left: about ${fmt(Math.ceil(tx.left / tx.monthsLeft))}/month until 31 March.</p>`
    : `🎉 Limit fully used for this year.</p>`;
  $('tax').innerHTML = html;
}
$('tax').addEventListener('click', e => { if (e.target.closest('#taxEditBtn')) { setTab('settings'); openSubpage('tax'); } });
function renderTaxPage() {
  const t = settings.tax || { on: false, other: {} };
  $('taxOn').checked = !!t.on;
  $('taxMore').hidden = !t.on;
  const v = (t.other || {})[fyStart()];
  $('taxOther').value = v > 0 ? v : '';
}
$('taxOn').addEventListener('change', () => {
  settings.tax = { other: {}, ...(settings.tax || {}), on: $('taxOn').checked };
  saveSettings(); renderTaxPage(); render();
});
$('taxOther').addEventListener('input', () => {
  const v = parseFloat($('taxOther').value);
  const t = { other: {}, ...(settings.tax || {}) };
  t.other = { ...t.other, [fyStart()]: v > 0 ? round2(v) : 0 };
  settings.tax = t; saveSettings(); render();
});

// ---------- add from bank SMS ----------
let drafts = [], smsSeen = [], merchantCats = {}, smsCtx = null, afterUnlock = null;
const saveSmsState = () => {
  const snap = JSON.parse(JSON.stringify({ drafts, smsSeen: smsSeen.slice(-300), merchantCats }));
  return queueWrite(async () => { await DB.set('smsDrafts', snap.drafts); await DB.set('smsSeen', snap.smsSeen); await DB.set('merchantCats', snap.merchantCats); });
};
function smsHash(t) {
  const n = String(t).replace(/\s+/g, ' ').trim().toLowerCase();
  let h = 5381; for (let i = 0; i < n.length; i++) h = ((h << 5) + h + n.charCodeAt(i)) | 0;
  return 'h' + (h >>> 0).toString(36) + n.length;
}
function whenUnlocked(fn) { if ($('lock').hidden) fn(); else afterUnlock = fn; }

function smsCategory(p, text) {
  const names = catsFor(p.type).map(c => c.name);
  if (p.category && names.includes(p.category)) return p.category;
  if (p.type === 'expense') {
    const learned = merchantCats[(p.merchant || '').toLowerCase()];
    if (learned && names.includes(learned)) return learned;
    const g = SMS.guessCategory({ ...p, raw: text }, names);
    if (g) return g;
  }
  return names.find(n => /^other/i.test(n)) || names[0];
}
function prefillFromSms(p, text) {
  form.type = p.type;
  form.category = smsCategory(p, text);
  form.method = p.method || '';
  $('amount').value = p.amount;
  $('date').value = p.date;
  const acct = p.account ? `${p.bank ? p.bank + ' ' : ''}··${p.account}` : p.bank;
  $('note').value = [p.merchant, acct].filter(Boolean).join(' · ').slice(0, 100);
  renderFormPickers();
  renderQuick();
  $('quickBox').hidden = true;
  $('pasteSms').hidden = true;
  const src = $('smsSource');
  src.hidden = false;
  src.innerHTML = `<b>From SMS</b> · check the details, pick a category, then Save.<div class="sms-text">${esc(text)}</div>`;
  smsCtx = { p, text, h: smsHash(text), draftId: smsCtx && smsCtx.draftId };
}
function finishSms(data) {
  const ctx = smsCtx; smsCtx = null;
  if (ctx.p.merchant && data.type === 'expense') merchantCats[ctx.p.merchant.toLowerCase()] = data.category;
  if (!smsSeen.includes(ctx.h)) smsSeen.push(ctx.h);
  drafts = drafts.filter(d => d.id !== ctx.draftId && d.h !== ctx.h);
  saveSmsState();
}
function openDraft(d) {
  openForm(null);
  $('formTitle').textContent = 'Review from SMS';
  smsCtx = { draftId: d.id };
  prefillFromSms(d.p, d.text);
}
function handleIncomingSms(text) {
  text = String(text || '').trim();
  if (!text) return;
  const p = SMS.parseSMS(text);
  if (!p) { toast('No payment found in that message'); return; }
  const h = smsHash(text);
  if (smsSeen.includes(h)) { toast('This SMS was already added'); return; }
  let d = drafts.find(x => x.h === h);
  if (!d) { d = { id: newId(), h, text, p, at: Date.now() }; drafts.unshift(d); saveSmsState(); }
  render();
  whenUnlocked(() => { if (document.body.dataset.tab === 'settings') setTab('home'); openDraft(d); });
}
function checkIncoming() {
  let text = '';
  const q = new URLSearchParams(location.search);
  if (q.has('text') || q.has('sms') || q.has('title')) text = [q.get('title'), q.get('text'), q.get('sms')].filter(Boolean).join(' ');
  if (location.hash.startsWith('#sms=')) {
    const raw = location.hash.slice(5);
    try { text = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch { text = raw; }
  }
  if (location.search || location.hash) history.replaceState(null, '', location.pathname);
  if (text) handleIncomingSms(text);
}
window.addEventListener('hashchange', checkIncoming);

$('pasteSms').addEventListener('click', async () => {
  let t = '';
  try { t = await navigator.clipboard.readText(); } catch {}
  if (!t || !SMS.parseSMS(t)) t = prompt('Paste the bank SMS here') || '';
  if (!t.trim()) return;
  const p = SMS.parseSMS(t);
  if (!p) { toast('No payment found in that message'); return; }
  if (smsSeen.includes(smsHash(t))) toast('Heads up: this SMS was already added once');
  prefillFromSms(p, t);
});

function renderDrafts() {
  const box = $('drafts');
  box.hidden = !drafts.length;
  if (!drafts.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="goals-head"><h2 style="margin:0">📩 To review · ${drafts.length}</h2>${drafts.length > 1 ? '<button type="button" id="draftsClear">Dismiss all</button>' : ''}</div>` +
    drafts.map(d => {
      const p = d.p;
      const sign = p.type === 'income' ? '+' : p.type === 'saving' ? '→ ' : p.type === 'transfer' ? '↔ ' : '';
      const what = p.merchant || { atm: 'Cash withdrawal', cardbill: 'Credit card bill', salary: 'Salary', refund: 'Refund' }[p.kind] || (p.type === 'income' ? 'Money received' : 'Payment');
      return `<div class="draft"><button type="button" class="draft-main" data-draft="${d.id}">
        <span class="d-amt ${p.type}">${sign}${fmt(p.amount)}</span><span class="d-what">${esc(what)}<small>${dayLabel(p.date)}${p.method ? ' · ' + p.method : ''}${p.account ? ' · ··' + esc(p.account) : ''}</small></span>
        <span class="d-go">Review ›</span></button><button type="button" class="d-x" data-dismiss="${d.id}" aria-label="Dismiss">✕</button></div>`;
    }).join('');
}
$('drafts').addEventListener('click', e => {
  const o = e.target.closest('[data-draft]');
  if (o) { openDraft(drafts.find(d => d.id === o.dataset.draft)); return; }
  const x = e.target.closest('[data-dismiss]');
  const dismiss = list => { list.forEach(d => { if (!smsSeen.includes(d.h)) smsSeen.push(d.h); }); drafts = drafts.filter(d => !list.includes(d)); saveSmsState(); render(); };
  if (x) { const d = drafts.find(d => d.id === x.dataset.dismiss); const before = [...drafts]; dismiss([d]); toast('Dismissed', 'Undo', () => { drafts = before; smsSeen = smsSeen.filter(h => h !== d.h); saveSmsState(); render(); }); return; }
  if (e.target.closest('#draftsClear')) { const before = [...drafts]; dismiss([...drafts]); toast('All dismissed', 'Undo', () => { drafts = before; smsSeen = smsSeen.filter(h => !before.some(d => d.h === h)); saveSmsState(); render(); }); }
});

const smsLink = () => location.origin + location.pathname.replace(/index\.html$/, '') + '#sms=';
$('smsLink').textContent = smsLink();
$('copySmsLink').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(smsLink()); toast('Link copied. Now add the SMS message magic text at the end.'); }
  catch { prompt('Copy this link', smsLink()); }
});
$('smsTryBtn').addEventListener('click', () => {
  const t = $('smsTry').value.trim();
  if (!t) { $('smsTry').focus(); return; }
  const p = SMS.parseSMS(t);
  if (!p) { toast('No payment found in that message'); return; }
  $('smsTry').value = '';
  closeSubpage(); setTab('home');
  openForm(null); $('formTitle').textContent = 'Review from SMS'; prefillFromSms(p, t);
});
