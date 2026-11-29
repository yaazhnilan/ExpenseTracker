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
const METHODS = ['Cash', 'UPI', 'Card'];

const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const fmt = n => money.format(n);
const round2 = n => Math.round(n * 100) / 100;

// ---------- storage ----------
function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
let entries = loadJSON(STORE_KEY, []).map(e => ({ type: 'expense', method: '', ...e }));
let settings = { budget: 0, categories: DEFAULT_CATEGORIES, theme: 'auto', ...loadJSON(SETTINGS_KEY, {}) };
const saveEntries = () => localStorage.setItem(STORE_KEY, JSON.stringify(entries));
const saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

function iconFor(name, type) {
  const list = type === 'income' ? INCOME_CATEGORIES : settings.categories;
  const c = list.find(c => c.name === name) || INCOME_CATEGORIES.find(c => c.name === name) || DEFAULT_CATEGORIES.find(c => c.name === name);
  return c ? c.icon : (type === 'income' ? '💰' : '📦');
}

// ---------- theme ----------
function applyTheme() {
  if (settings.theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', settings.theme);
}
applyTheme();

// ---------- date helpers (local time, YYYY-MM-DD) ----------
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoOf(new Date());
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();
const isCurrentMonth = () => viewYear === new Date().getFullYear() && viewMonth === new Date().getMonth();

// ---------- render ----------
function render() {
  const key = monthKey(viewYear, viewMonth);
  const monthItems = entries.filter(e => e.date.startsWith(key));
  const expenses = monthItems.filter(e => e.type === 'expense');
  const incomes = monthItems.filter(e => e.type === 'income');
  const spent = round2(expenses.reduce((s, e) => s + e.amount, 0));
  const earned = round2(incomes.reduce((s, e) => s + e.amount, 0));

  $('monthLabel').textContent = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) + ' · spent';
  $('monthTotal').textContent = fmt(spent);
  $('monthSub').textContent = earned ? `Income ${fmt(earned)} · Left ${fmt(round2(earned - spent))}` : '';

  renderBudget(spent);
  renderSummary(expenses, spent);
  renderList(monthItems);
}

function renderBudget(spent) {
  const box = $('budgetBox');
  const budget = settings.budget;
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

function renderSummary(expenses, spent) {
  const summary = $('summary');
  summary.hidden = expenses.length === 0;
  if (!expenses.length) { summary.innerHTML = ''; return; }

  // stats
  const days = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysSoFar = isCurrentMonth() ? new Date().getDate() : days;
  const perDay = spent / daysSoFar;
  const byMethod = {};
  expenses.forEach(e => { const m = e.method || 'Not set'; byMethod[m] = (byMethod[m] || 0) + e.amount; });

  let html = `<h2>This month</h2><div class="stats">
    <div class="stat"><div class="k">Daily average</div><div class="v">${fmt(round2(perDay))}</div></div>
    <div class="stat"><div class="k">Transactions</div><div class="v">${expenses.length}</div></div>
  </div>`;

  html += dailyChart(expenses, days);

  // by category
  const byCat = {};
  expenses.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
  html += '<h2 style="margin-top:14px">By category</h2>' + barRows(byCat, spent, c => iconFor(c, 'expense') + ' ' + esc(c));

  // by payment method
  if (Object.keys(byMethod).some(m => m !== 'Not set')) {
    html += '<h2 style="margin-top:14px">By payment method</h2>' + barRows(byMethod, spent, m => esc(m));
  }
  summary.innerHTML = html;
}

function barRows(map, total, label) {
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([k, amt]) => {
    const pct = total ? Math.round(amt / total * 100) : 0;
    return `<div class="cat-row"><span>${label(k)} <small style="color:var(--muted)">${pct}%</small></span>
      <strong>${fmt(round2(amt))}</strong><div class="bar"><span style="width:${pct}%"></span></div></div>`;
  }).join('');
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

function renderList(monthItems) {
  const q = $('search').value.trim().toLowerCase();
  let items;
  if (q) {
    items = entries.filter(e => [e.category, e.note, e.method, String(e.amount), e.date, e.type]
      .some(f => (f || '').toLowerCase().includes(q)));
  } else {
    items = monthItems;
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
    const inc = e.type === 'income';
    const meta = [e.method, inc ? 'Income' : ''].filter(Boolean).join(' · ');
    li.innerHTML = `<button class="item" data-id="${e.id}">
      <span class="icon">${iconFor(e.category, e.type)}</span>
      <span class="info"><div class="cat">${esc(e.category)}</div>
        ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
        ${meta ? `<div class="meta">${esc(meta)}</div>` : ''}</span>
      <span class="amt${inc ? ' income' : ''}">${inc ? '+' : ''}${fmt(e.amount)}</span></button>`;
    list.appendChild(li);
  });
  const empty = $('empty');
  empty.hidden = items.length > 0;
  empty.textContent = q ? 'No matches.' : 'Nothing this month. Tap + to add an expense.';
}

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

function catsFor(type) { return type === 'income' ? INCOME_CATEGORIES : settings.categories; }

function renderFormPickers() {
  [...$('typeSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.type === form.type));
  const cats = catsFor(form.type);
  // keep a category that was removed from settings visible when editing an old entry
  const shown = cats.some(c => c.name === form.category) || !form.category ? cats : [...cats, { name: form.category, icon: iconFor(form.category, form.type) }];
  $('catPicker').innerHTML = shown.map(c =>
    `<button type="button" class="chip" data-cat="${esc(c.name)}" aria-pressed="${c.name === form.category}">${c.icon} ${esc(c.name)}</button>`).join('');
  $('methodPicker').innerHTML = METHODS.map(m =>
    `<button type="button" class="chip" data-method="${m}" aria-pressed="${m === form.method}">${m}</button>`).join('');
  $('methodPicker').previousElementSibling.textContent = form.type === 'income' ? 'Received via' : 'Paid with';
}
$('typeSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.dataset.type === form.type) return;
  form.type = b.dataset.type;
  form.category = catsFor(form.type)[0].name;
  renderFormPickers();
});
$('catPicker').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (b) { form.category = b.dataset.cat; renderFormPickers(); }
});
$('methodPicker').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (b) { form.method = form.method === b.dataset.method ? '' : b.dataset.method; renderFormPickers(); }
});

const LAST_METHOD_KEY = 'expenses.lastMethod';
function openForm(entry) {
  editingId = entry ? entry.id : null;
  $('amount').value = entry ? entry.amount : '';
  $('date').value = entry ? entry.date : (isCurrentMonth() ? today() : `${monthKey(viewYear, viewMonth)}-01`);
  $('note').value = entry ? entry.note : '';
  form = entry
    ? { type: entry.type, category: entry.category, method: entry.method || '' }
    : { type: 'expense', category: settings.categories[0]?.name || 'Other', method: localStorage.getItem(LAST_METHOD_KEY) || '' };
  $('deleteBtn').hidden = !entry;
  renderFormPickers();
  $('dialog').showModal();
  if (!entry) setTimeout(() => $('amount').focus(), 50);
}

$('addBtn').addEventListener('click', () => openForm(null));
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
  if (wasEditing) Object.assign(entries.find(x => x.id === editingId), data);
  else entries.push({ id: newId(), created: Date.now(), ...data });
  if (form.method) localStorage.setItem(LAST_METHOD_KEY, form.method);
  saveEntries();
  const [y, m] = data.date.split('-').map(Number);
  viewYear = y; viewMonth = m - 1;
  $('dialog').close();
  render();
  toast(wasEditing ? 'Saved' : (data.type === 'income' ? 'Income added' : 'Expense added'));
  if (!wasEditing && data.type === 'expense') budgetAlert();
});

function budgetAlert() {
  if (!(settings.budget > 0) || !isCurrentMonth()) return;
  const spent = entries.filter(e => e.type === 'expense' && e.date.startsWith(monthKey(viewYear, viewMonth))).reduce((s, e) => s + e.amount, 0);
  if (spent > settings.budget) toast(`⚠️ Over budget by ${fmt(round2(spent - settings.budget))}`);
  else if (spent >= settings.budget * 0.8) toast(`Heads up: ${Math.round(spent / settings.budget * 100)}% of budget used`);
}

$('deleteBtn').addEventListener('click', () => {
  if (!editingId || !confirm('Delete this entry?')) return;
  entries = entries.filter(x => x.id !== editingId);
  saveEntries();
  $('dialog').close();
  render();
  toast('Deleted');
});

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------- month navigation & search ----------
function shiftMonth(delta) {
  const d = new Date(viewYear, viewMonth + delta, 1);
  viewYear = d.getFullYear(); viewMonth = d.getMonth();
  render();
}
$('prevMonth').addEventListener('click', () => shiftMonth(-1));
$('nextMonth').addEventListener('click', () => shiftMonth(1));
$('search').addEventListener('input', () => render());

// ---------- settings ----------
function renderSettings() {
  $('budgetInput').value = settings.budget > 0 ? settings.budget : '';
  $('catList').innerHTML = settings.categories.map((c, i) =>
    `<li>${c.icon} <span>${esc(c.name)}</span><button type="button" data-i="${i}">Remove</button></li>`).join('');
  [...$('themeSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === settings.theme));
}
$('settingsBtn').addEventListener('click', () => { renderSettings(); $('settings').showModal(); });
$('budgetInput').addEventListener('input', () => {
  const v = parseFloat($('budgetInput').value);
  settings.budget = v > 0 ? round2(v) : 0;
  saveSettings(); render();
});
$('catList').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (settings.categories.length <= 1) { toast('Keep at least one category'); return; }
  settings.categories = settings.categories.filter((_, i) => i !== Number(b.dataset.i));
  saveSettings(); renderSettings();
  toast('Removed. Old entries keep their category.');
});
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
$('settingsForm').addEventListener('submit', () => render());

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
  const rows = parseCSV((await file.text()).replace(/^﻿/, ''));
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
    const type = get(r, 'type') === 'income' ? 'income' : 'expense';
    const category = get(r, 'category') || (type === 'income' ? 'Other income' : 'Other');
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

// ---------- toast ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}

// ---------- offline ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

render();
