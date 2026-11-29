'use strict';

const STORE_KEY = 'expenses.v1';
const CATEGORIES = [
  { name: 'Food', icon: '🍽️' },
  { name: 'Transport', icon: '🚌' },
  { name: 'Bills', icon: '🧾' },
  { name: 'Shopping', icon: '🛍️' },
  { name: 'Other', icon: '📦' },
];
const iconFor = name => (CATEGORIES.find(c => c.name === name) || CATEGORIES.at(-1)).icon;

const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const fmt = n => money.format(n);

// ---------- storage ----------
function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { return []; }
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(expenses));
}
let expenses = load();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- date helpers (local time, YYYY-MM-DD) ----------
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();

// ---------- render ----------
function render() {
  const key = monthKey(viewYear, viewMonth);
  const items = expenses.filter(e => e.date.startsWith(key))
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const total = items.reduce((s, e) => s + e.amount, 0);

  $('monthLabel').textContent = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  $('monthTotal').textContent = fmt(total);

  // summary by category
  const byCat = {};
  items.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const summary = $('summary');
  summary.hidden = cats.length === 0;
  summary.innerHTML = '<h2>By category</h2>' + cats.map(([c, amt]) => {
    const pct = total ? Math.round(amt / total * 100) : 0;
    return `<div class="cat-row"><span>${iconFor(c)} ${esc(c)} <small style="color:var(--muted)">${pct}%</small></span>
      <strong>${fmt(amt)}</strong><div class="bar"><span style="width:${pct}%"></span></div></div>`;
  }).join('');

  // list grouped by day
  const list = $('list');
  list.innerHTML = '';
  let lastDay = null;
  items.forEach(e => {
    if (e.date !== lastDay) {
      lastDay = e.date;
      const dayTotal = items.filter(x => x.date === e.date).reduce((s, x) => s + x.amount, 0);
      const li = document.createElement('li');
      li.className = 'day';
      li.textContent = `${dayLabel(e.date)} · ${fmt(dayTotal)}`;
      list.appendChild(li);
    }
    const li = document.createElement('li');
    li.innerHTML = `<button class="item" data-id="${e.id}">
      <span class="icon">${iconFor(e.category)}</span>
      <span class="info"><div class="cat">${esc(e.category)}</div>${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}</span>
      <span class="amt">${fmt(e.amount)}</span></button>`;
    list.appendChild(li);
  });
  $('empty').hidden = items.length > 0;
}

function dayLabel(iso) {
  if (iso === today()) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  if (dt.toDateString() === yest.toDateString()) return 'Yesterday';
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- add / edit dialog ----------
let editingId = null;
let selectedCat = CATEGORIES[0].name;

function renderChips() {
  $('catPicker').innerHTML = CATEGORIES.map(c =>
    `<button type="button" class="chip" data-cat="${c.name}" aria-pressed="${c.name === selectedCat}">${c.icon} ${c.name}</button>`).join('');
}
$('catPicker').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (!b) return;
  selectedCat = b.dataset.cat;
  renderChips();
});

function openForm(exp) {
  editingId = exp ? exp.id : null;
  $('formTitle').textContent = exp ? 'Edit expense' : 'Add expense';
  $('amount').value = exp ? exp.amount : '';
  $('date').value = exp ? exp.date : (isCurrentMonth() ? today() : `${monthKey(viewYear, viewMonth)}-01`);
  $('note').value = exp ? exp.note : '';
  selectedCat = exp ? exp.category : CATEGORIES[0].name;
  $('deleteBtn').hidden = !exp;
  renderChips();
  $('dialog').showModal();
  if (!exp) setTimeout(() => $('amount').focus(), 50);
}
const isCurrentMonth = () => viewYear === new Date().getFullYear() && viewMonth === new Date().getMonth();

$('addBtn').addEventListener('click', () => openForm(null));
$('cancelBtn').addEventListener('click', () => $('dialog').close());
$('list').addEventListener('click', e => {
  const b = e.target.closest('.item');
  if (b) openForm(expenses.find(x => x.id === b.dataset.id));
});

$('form').addEventListener('submit', e => {
  e.preventDefault();
  const amount = Math.round(parseFloat($('amount').value) * 100) / 100;
  if (!(amount > 0)) return;
  const data = { amount, category: selectedCat, date: $('date').value, note: $('note').value.trim() };
  if (editingId) {
    Object.assign(expenses.find(x => x.id === editingId), data);
  } else {
    expenses.push({ id: newId(), created: Date.now(), ...data });
  }
  save();
  const [y, m] = data.date.split('-').map(Number);
  viewYear = y; viewMonth = m - 1;
  $('dialog').close();
  render();
  toast(editingId ? 'Expense updated' : 'Expense added');
});

$('deleteBtn').addEventListener('click', () => {
  if (!editingId || !confirm('Delete this expense?')) return;
  expenses = expenses.filter(x => x.id !== editingId);
  save();
  $('dialog').close();
  render();
  toast('Expense deleted');
});

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------- month navigation ----------
function shiftMonth(delta) {
  const d = new Date(viewYear, viewMonth + delta, 1);
  viewYear = d.getFullYear(); viewMonth = d.getMonth();
  render();
}
$('prevMonth').addEventListener('click', () => shiftMonth(-1));
$('nextMonth').addEventListener('click', () => shiftMonth(1));

// ---------- CSV backup ----------
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);

$('exportBtn').addEventListener('click', () => {
  const rows = [['date', 'amount', 'category', 'note', 'id']];
  [...expenses].sort((a, b) => a.date.localeCompare(b.date))
    .forEach(e => rows.push([e.date, e.amount, e.category, e.note, e.id]));
  const blob = new Blob([rows.map(r => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `expenses-${today()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Exported ${expenses.length} expenses`);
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
  const rows = parseCSV(await file.text());
  const head = (rows.shift() || []).map(h => h.trim().toLowerCase());
  const col = n => head.indexOf(n);
  if (col('date') < 0 || col('amount') < 0) { toast('CSV needs date and amount columns'); return; }
  const known = new Set(expenses.map(x => x.id));
  let added = 0, skipped = 0;
  rows.forEach(r => {
    const date = (r[col('date')] || '').trim();
    const amount = Math.round(parseFloat(r[col('amount')]) * 100) / 100;
    const id = col('id') >= 0 && r[col('id')] ? r[col('id')].trim() : newId();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0) || known.has(id)) { skipped++; return; }
    let category = col('category') >= 0 ? (r[col('category')] || '').trim() : '';
    if (!CATEGORIES.some(c => c.name === category)) category = 'Other';
    expenses.push({ id, created: Date.now() + added, date, amount, category, note: col('note') >= 0 ? (r[col('note')] || '').trim() : '' });
    known.add(id); added++;
  });
  save();
  render();
  toast(`Imported ${added}${skipped ? `, skipped ${skipped} (duplicates or invalid)` : ''}`);
});

// ---------- toast ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2500);
}

// ---------- offline ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

render();
