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
const money0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Whole rupees unless the amount has paise (or "Always show paise" is on in Appearance).
const fmt = n => (settings.showPaise || Math.round(Math.abs(n) * 100) % 100 !== 0) ? money2.format(n) : money0.format(n);
const round2 = n => Math.round(n * 100) / 100;

// ---------- storage ----------
function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
// Data lives in IndexedDB (see db.js). We keep an in-memory copy for fast rendering
// and write changes through to the database in order.
const DEFAULT_SETTINGS = { budget: 0, categories: DEFAULT_CATEGORIES, theme: 'auto', recurring: [], pinHash: '', pinSalt: '', goals: [], annual: [], loans: [], assets: [], nwHistory: {}, tax: { on: false, other: {} }, accent: 'graphite', showPaise: false, bank: null };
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

// ---------- icons & category colours ----------
const SVG_PATHS = {
  food: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7"/>',
  transport: '<path d="M4 17V11l2-5h12l2 5v6zM4 17v2M20 17v2M4 11h16"/><path d="M7.5 14h.01M16.5 14h.01"/>',
  bills: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  shopping: '<path d="M6 7h12l1 14H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  other: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  fun: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 12h18"/>',
  health: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5a5.5 5.5 0 0 0-10 3.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  groceries: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6"/>',
  education: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  bank: '<path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-6 10 6z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
  fuel: '<path d="M3 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M3 22h12M3 10h12M15 13h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 2v3M10 2v3M14 2v3"/>',
  travel: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  salary: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/>',
  store: '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>',
  income: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  saving: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
  transfer: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
};
const ICON_WORDS = [
  [/^food|dining|restaurant|eating|meal|swiggy|zomato/i, 'food'], [/transport|travel local|metro|bus|cab|auto|taxi|commute/i, 'transport'],
  [/bill|utilit|electric|water|gas|recharge|internet|wifi/i, 'bills'], [/shop|cloth|fashion|amazon|flipkart/i, 'shopping'],
  [/fun|entertain|movie|cinema|ott|game|party/i, 'fun'], [/health|medic|doctor|pharma|hospital|fitness|gym/i, 'health'],
  [/rent|home|house|maintenance/i, 'home'], [/grocer|vegetable|fruit|kirana|supermarket/i, 'groceries'],
  [/educat|school|college|course|tuition|book/i, 'education'], [/emi|loan/i, 'bank'], [/insur/i, 'shield'], [/phone|mobile/i, 'phone'],
  [/fuel|petrol|diesel/i, 'fuel'], [/coffee|tea|cafe|snack/i, 'coffee'], [/trip|travel|holiday|flight|vacation/i, 'travel'],
  [/gift|donat|charity/i, 'gift'], [/salary|wage|payroll/i, 'salary'], [/business|shop income|freelanc/i, 'store'], [/^other$/i, 'other'],
];
const svgIcon = key => `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG_PATHS[key]}</svg>`;
function iconKey(name, type) {
  if (type === 'transfer') return 'transfer';
  if (type === 'saving') return 'saving';
  const hit = ICON_WORDS.find(([re]) => re.test(name || ''));
  if (hit) return hit[1];
  return type === 'income' ? 'income' : '';
}
function catColor(name, type) {
  if (type === 'income') return 'var(--income)';
  if (type === 'saving') return 'var(--saving)';
  if (type === 'transfer') return 'var(--muted)';
  if (/^other$/i.test(name || '')) return 'var(--cat-other)';
  let i = settings.categories.findIndex(c => c.name === name);
  if (i < 0) i = [...String(name)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return `var(--cat${i % 8})`;
}
// Coloured tile with a line icon (or the category's own emoji for custom categories).
function tile(name, type, cls = 'icon') {
  const k = iconKey(name, type);
  return `<span class="${cls}" style="--c:${catColor(name, type)}">${k ? svgIcon(k) : `<b>${iconFor(name, type)}</b>`}</span>`;
}

// ---------- theme & main colour ----------
const ACCENTS = [
  { id: 'graphite', name: 'Graphite', hex: '#1f2937', dark: '#e5e7eb' },
  { id: 'indigo', name: 'Indigo', hex: '#4338ca', dark: '#a5b4fc' },
  { id: 'teal', name: 'Teal', hex: '#0f766e', dark: '#5eead4' },
  { id: 'emerald', name: 'Emerald', hex: '#047857', dark: '#6ee7b7' },
  { id: 'ocean', name: 'Ocean', hex: '#0369a1', dark: '#7dd3fc' },
  { id: 'plum', name: 'Plum', hex: '#7e22ce', dark: '#d8b4fe' },
  { id: 'rose', name: 'Rose', hex: '#be123c', dark: '#fda4af' },
];
const isHex = v => /^#[0-9a-f]{6}$/i.test(v || '');
function luminance(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function currentAccent() {
  const preset = ACCENTS.find(a => a.id === settings.accent);
  if (preset) return preset;
  if (isHex(settings.accent)) return { id: 'custom', name: 'Custom', hex: settings.accent, dark: `color-mix(in oklab, ${settings.accent} 45%, white)` };
  return ACCENTS[0];
}
function applyTheme() {
  const root = document.documentElement;
  if (settings.theme === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', settings.theme);
  const a = currentAccent();
  const onLight = luminance(a.hex) > 0.45 ? '#111827' : '#ffffff';
  root.style.setProperty('--brand-l', a.hex);
  root.style.setProperty('--brand-d', a.dark);
  root.style.setProperty('--on-brand-l', onLight);
  root.style.setProperty('--header', a.hex);
  root.style.setProperty('--on-header', onLight);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', a.hex);
}

// ---------- date helpers (local time, YYYY-MM-DD) ----------
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoOf(new Date());
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();
const isCurrentMonth = () => viewYear === new Date().getFullYear() && viewMonth === new Date().getMonth();
// Income can count for a different month than the day it arrived (salary paid on the 30th is for next month).
const nextMonthOf = iso => { const [y, m] = iso.split('-').map(Number); const d = new Date(y, m, 1); return monthKey(d.getFullYear(), d.getMonth()); };
const monthOf = e => (e.type === 'income' && e.forMonth) || e.date.slice(0, 7);
const inKey = (e, key) => monthOf(e).startsWith(key);
const isMonthEnd = iso => { const [y, m, d] = iso.split('-').map(Number); return d > daysIn(y, m - 1) - 7; };
const autoNextMonth = (type, category, date) => type === 'income' && /salary|wage|payroll|stipend|pension/i.test(category || '') && isMonthEnd(date);

// ---------- recurring ----------
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
function applyRecurring() {
  const now = new Date();
  const curKey = monthKey(now.getFullYear(), now.getMonth());
  let added = 0;
  const todayIso = today();
  const make = (rule, date) => {
    const e = { id: newId(), created: Date.now() + added, type: rule.type, amount: rule.amount, category: rule.category,
      method: rule.method, note: rule.note, date, recurringId: rule.id };
    if (rule.type === 'income' && (rule.forNext ?? autoNextMonth(rule.type, rule.category, date))) e.forMonth = nextMonthOf(date);
    entries.push(e);
    added++;
  };
  settings.recurring.forEach(rule => {
    if (rule.paused) return;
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
  const monthItems = entries.filter(e => inKey(e, key));
  const expenses = monthItems.filter(e => e.type === 'expense');
  const incomes = monthItems.filter(e => e.type === 'income');
  const spent = round2(expenses.reduce((s, e) => s + e.amount, 0));
  const earned = round2(incomes.reduce((s, e) => s + e.amount, 0));
  const invested = round2(monthItems.filter(e => e.type === 'saving').reduce((s, e) => s + e.amount, 0));

  const label = periodLabel();
  $('monthLabel').textContent = label;
  document.querySelectorAll('.pn-label').forEach(x => { x.textContent = label; });
  document.querySelectorAll('[data-shift]').forEach(b => b.setAttribute('aria-label', (b.dataset.shift === '-1' ? 'Previous ' : 'Next ') + (isYear() ? 'year' : 'month')));
  $('periodBtn').textContent = isYear() ? 'Year' : 'Month';
  [...$('periodSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.period === period));
  $('prevMonth').setAttribute('aria-label', isYear() ? 'Previous year' : 'Previous month');
  $('nextMonth').setAttribute('aria-label', isYear() ? 'Next year' : 'Next month');
  renderHero(spent, earned, invested, monthItems.length);
  $('actSummary').textContent = `${fmt(spent)} spent · ${monthItems.length} ${monthItems.length === 1 ? 'entry' : 'entries'}`;

  renderBankPrompt();
  renderSalaryPrompt();
  renderQuickHome();
  renderWeek();
  renderWhere(expenses, spent);
  renderSavings();
  renderRecent(monthItems);
  renderCoach();
  renderSummary(expenses, spent, { earned, invested, any: monthItems.length > 0 });
  renderGoals();
  renderRecPlan();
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

const periodLabel = () => isYear() ? String(viewYear) : new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
// Home header: what's left of the budget leads; without a budget, what was spent.
function renderHero(spent, earned, invested, count) {
  const budget = isYear() ? settings.budget * 12 : settings.budget;
  const ring = $('ring');
  const top = $('top');
  top.classList.remove('warn', 'over');
  let headline;
  if (budget > 0) {
    const left = round2(budget - spent);
    const pct = spent / budget;
    $('heroLabel').textContent = left >= 0 ? 'Left to spend' : 'Over budget by';
    $('monthTotal').textContent = fmt(Math.abs(left));
    $('monthSub').textContent = `Spent ${fmt(spent)} of ${fmt(budget)}`;
    ring.hidden = false;
    const C = 2 * Math.PI * 36;
    $('ringFg').setAttribute('stroke-dasharray', `${(C * Math.min(1, pct)).toFixed(1)} ${C.toFixed(1)}`);
    $('ringText').textContent = Math.round(pct * 100) + '%';
    ring.setAttribute('aria-label', `${Math.round(pct * 100)}% of budget used`);
    top.classList.toggle('warn', pct >= 0.8 && pct <= 1);
    top.classList.toggle('over', pct > 1);
    headline = `${left >= 0 ? fmt(left) + ' left' : fmt(-left) + ' over budget'}`;
  } else {
    ring.hidden = true;
    $('heroLabel').textContent = 'Spent';
    $('monthTotal').textContent = fmt(spent);
    $('monthSub').textContent = settings.budget > 0 ? '' : 'Set a monthly budget in Settings to see what’s left';
    headline = fmt(spent) + ' spent';
  }
  const bank = bankBalance();
  $('top').classList.toggle('has-bank', bank !== null);
  if (bank !== null) {
    $('heroLabel').innerHTML = `Bank balance <span class="upd">Update</span>`;
    $('monthTotal').textContent = fmt(bank);
    $('monthSub').textContent = budget > 0
      ? (spent <= budget ? `${fmt(round2(budget - spent))} left of your ${fmt(budget)} budget` : `${fmt(round2(spent - budget))} over your ${fmt(budget)} budget`)
      : `Spent ${fmt(spent)} ${isYear() ? 'this year' : 'this month'}`;
    headline = `${fmt(bank)} in bank`;
  }
  const tiles = [];
  const safe = safeToSpend(spent, earned);
  if (safe) tiles.push(safe.over ? ['Safe per day', fmt(0)] : ['Safe per day', fmt(Math.floor(safe.perDay))]);
  if (earned) tiles.push(['Income', fmt(earned)], ['Saved', Math.round((earned - spent) / earned * 100) + '%']);
  else if (invested) tiles.push(['To savings', fmt(invested)]);
  if (safe && tiles.length < 3) tiles.push(['Days left', String(safe.daysLeft)]);
  if (tiles.length < 3 && (budget > 0 || bank !== null)) tiles.push(['Spent', fmt(spent)]);
  if (tiles.length < 3) tiles.push(['Entries', String(count)]);
  $('heroTiles').innerHTML = tiles.slice(0, 3).map(([k, v]) => `<div class="htile"><span>${k}</span><b>${v}</b></div>`).join('');
  $('miniText').textContent = `${periodLabel()} · ${headline}`;
}

// ---------- bank balance ----------
// The person enters what's in their bank once; after that every entry moves it the way it moves their real account.
function bankDelta(e) {
  const b = settings.bank, m = e.method;
  if (e.type === 'income') return m === 'Cash' ? 0 : e.amount;
  if (e.type === 'expense') return m === 'Cash' || (m === 'Card' && b.card !== 'debit') ? 0 : -e.amount;
  if (e.type === 'saving') return m === 'Cash' ? 0 : -e.amount;
  if (e.type === 'transfer') return /between my accounts/i.test(e.category) ? 0 : -e.amount;
  return 0;
}
const afterBankSet = e => e.date > settings.bank.asOf || (e.date === settings.bank.asOf && (e.created || 0) > settings.bank.setAt);
function bankBalance() {
  if (!settings.bank) return null;
  return round2(entries.reduce((s, e) => s + (afterBankSet(e) ? bankDelta(e) : 0), settings.bank.amount));
}
let bankCard = 'credit';
function openBank(welcome) {
  const bal = bankBalance();
  bankCard = settings.bank ? settings.bank.card || 'credit' : 'credit';
  $('bankTitle').textContent = welcome ? 'Welcome! What’s in your bank?' : settings.bank ? 'Update bank balance' : 'Bank balance';
  $('bankAmount').value = '';
  $('bankAsOf').value = today(); $('bankAsOf').max = today();
  $('bankAmount').placeholder = bal !== null ? String(bal) : '0';
  $('bankRemove').hidden = !settings.bank;
  $('bankSkip').hidden = !!settings.bank;
  $('bankIntro').textContent = settings.bank
    ? 'Check your bank app and enter the real balance. If it differs from the app, an entry may be missing; saving sets the app to match your bank.'
    : 'Open your bank app and enter what’s in your account right now. From then on the app adds your income and takes out what you spend, so this matches your bank.';
  renderBankForm();
  $('bankDialog').showModal();
  setTimeout(() => $('bankAmount').focus(), 50);
}
function renderBankForm() {
  [...$('bankCardSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.card === bankCard));
  const bal = bankBalance();
  const v = parseFloat($('bankAmount').value);
  renderBankMath(isFinite(v));
  if (bal === null) { $('bankDiff').innerHTML = ''; return; }
  if (!isFinite(v)) { $('bankDiff').innerHTML = `The app has <b>${fmt(bal)}</b> since you set it on ${esc(dayLabel(settings.bank.asOf, true))}. Leave the amount empty to keep it.`; return; }
  const d = round2(v - bal);
  $('bankDiff').innerHTML = d === 0 ? '<span class="good">Matches the app exactly.</span>'
    : `Your bank has <b>${fmt(Math.abs(d))} ${d > 0 ? 'more' : 'less'}</b> than the app expected. ${d < 0 ? 'Maybe a payment wasn’t added.' : 'Maybe some income or a refund wasn’t added.'} Saving sets the app to your bank’s figure.`;
}
function renderBankMath(typing) {
  const b = settings.bank;
  $('bankMath').hidden = !b || typing;
  if (!b || typing) return;
  let inc = 0, out = 0, sav = 0, tr = 0, cash = 0, cc = 0;
  entries.forEach(e => {
    if (!afterBankSet(e)) return;
    const d = bankDelta(e);
    if (d === 0) { if (e.type !== 'transfer') { if (e.method === 'Cash') cash += e.amount; else if (e.method === 'Card') cc += e.amount; } return; }
    if (e.type === 'income') inc += d; else if (e.type === 'expense') out -= d; else if (e.type === 'saving') sav -= d; else tr -= d;
  });
  const row = (l, v, sign = '') => `<div class="bm-row"><span>${l}</span><b>${sign}${fmt(v)}</b></div>`;
  const skipped = [cash && `${fmt(cash)} in cash`, cc && `${fmt(cc)} on credit card`].filter(Boolean);
  $('bankMath').innerHTML = row(`Balance at start of ${esc(dayLabel(b.asOf, true))}`, b.amount)
    + row('Income since then', inc, '+ ') + row('Spent since then', out, '− ')
    + (sav ? row('Saved or invested', sav, '− ') : '') + (tr ? row('Withdrawals and bills', tr, '− ') : '')
    + `<div class="bm-row bm-total"><span>In your bank now</span><b>${fmt(bankBalance())}</b></div>`
    + (skipped.length ? `<p class="hint">Not taken from the bank: ${skipped.join(' and ')}.${cc ? ' Card bills come out when you add them as a Transfer.' : ''}</p>` : '');
}
$('bankAmount').addEventListener('input', renderBankForm);
$('bankCardSeg').addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (b) { bankCard = b.dataset.card; renderBankForm(); } });
$('bankForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = parseFloat($('bankAmount').value);
  if (!isFinite(v)) {
    if (!settings.bank) { $('bankAmount').focus(); return; }
    settings.bank = { ...settings.bank, card: bankCard }; // only the card setting changed
  } else {
    const asOf = $('bankAsOf').value && $('bankAsOf').value < today() ? $('bankAsOf').value : today();
    // today: count entries added from now on. earlier day: count everything dated from that day on.
    settings.bank = { amount: round2(v), asOf, setAt: asOf === today() ? Date.now() : 0, card: bankCard };
    settings.bankHistory = [...(settings.bankHistory || []), { amount: round2(v), at: Date.now() }].slice(-24);
  }
  settings.bankAsked = true;
  saveSettings(); $('bankDialog').close(); render();
  toast('Bank balance saved');
});
$('bankRemove').addEventListener('click', () => {
  const before = settings.bank;
  settings.bank = null; saveSettings(); $('bankDialog').close(); render();
  toast('Stopped tracking bank balance', 'Undo', () => { settings.bank = before; saveSettings(); render(); });
});
$('bankSkip').addEventListener('click', () => { settings.bankAsked = true; saveSettings(); $('bankDialog').close(); render(); });
$('bankRow').addEventListener('click', () => openBank(false));
$('bankPromptBtn').addEventListener('click', () => openBank(false));
$('bankPromptX').addEventListener('click', () => { settings.bankAsked = true; saveSettings(); render(); toast('You can add it any time in Settings → Bank balance'); });
document.querySelector('.hero-text').addEventListener('click', () => { if (settings.bank) openBank(false); });
const isSalary = e => e.type === 'income' && /salary|wage|payroll|stipend|pension/i.test(e.category || '');
const lateInMonth = iso => +iso.slice(8, 10) >= 20;
const monthEndSalaries = () => entries.filter(e => isSalary(e) && e.forMonth === undefined && lateInMonth(e.date));
function renderSalaryPrompt() {
  const list = settings.salaryAsked ? [] : monthEndSalaries();
  $('salaryPrompt').hidden = !list.length;
  if (list.length) $('salaryPromptText').textContent = `${list.length === 1 ? '1 salary was' : `${list.length} salaries were`} paid late in a month. Count ${list.length === 1 ? 'it' : 'them'} for the next month?`;
}
let salPick = {};
const monName = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short' }); };
function openSalary() {
  const list = entries.filter(isSalary).sort((a, b) => b.date.localeCompare(a.date));
  salPick = {};
  list.forEach(e => { salPick[e.id] = e.forMonth !== undefined ? e.forMonth !== e.date.slice(0, 7) : lateInMonth(e.date); });
  renderSalaryList(list);
  $('salaryDialog').showModal();
}
function renderSalaryList(list = entries.filter(isSalary).sort((a, b) => b.date.localeCompare(a.date))) {
  $('salEmpty').hidden = !!list.length;
  $('salAllNext').parentElement.hidden = !list.length;
  $('salList').innerHTML = list.map(e => {
    const same = e.date.slice(0, 7), next = nextMonthOf(e.date);
    const d = new Date(e.date + 'T00:00');
    return `<div class="sal-row"><span class="sal-t"><b>${fmt(e.amount)}</b><small>Paid ${d.getDate()} ${d.toLocaleString('en-IN', { month: 'short' })} ${d.getFullYear()}</small></span>
      <div class="seg sal-seg" data-id="${e.id}"><button type="button" data-next="0" aria-pressed="${!salPick[e.id]}">${monName(same)}</button><button type="button" data-next="1" aria-pressed="${!!salPick[e.id]}">${monName(next)}</button></div></div>`;
  }).join('');
}
$('salList').addEventListener('click', ev => {
  const b = ev.target.closest('[data-next]'); if (!b) return;
  salPick[b.parentElement.dataset.id] = b.dataset.next === '1'; renderSalaryList();
});
$('salAllNext').addEventListener('click', () => { entries.filter(isSalary).forEach(e => { if (lateInMonth(e.date)) salPick[e.id] = true; }); renderSalaryList(); });
$('salaryForm').addEventListener('submit', () => {
  let moved = 0;
  entries.filter(isSalary).forEach(e => {
    if (!(e.id in salPick)) return;
    if (salPick[e.id]) { e.forMonth = nextMonthOf(e.date); moved++; } else e.forMonth = e.date.slice(0, 7);
  });
  settings.recurring.forEach(r => { if (isSalary(r) && r.forNext === undefined && autoNextMonth('income', r.category, `${r.lastMonth || r.lastDate.slice(0, 7)}-${pad(r.day || 28)}`)) r.forNext = true; });
  settings.salaryAsked = true; saveEntries(); saveSettings(); render();
  toast(moved ? `${moved} ${moved === 1 ? 'salary counts' : 'salaries count'} for the next month` : 'Saved');
});
$('salaryRow').addEventListener('click', openSalary);
$('salaryPromptBtn').addEventListener('click', openSalary);
$('salaryPromptX').addEventListener('click', () => { settings.salaryAsked = true; saveSettings(); render(); toast('Kept as is. Change it any time in Settings → Salary month.'); });
function renderBankPrompt() {
  $('bankPrompt').hidden = !!settings.bank || !!settings.bankAsked || !entries.length;
  const bal = bankBalance();
  $('sv-bank').textContent = bal === null ? 'Not set · keep the app in step with your bank' : `${fmt(bal)} · set ${dayLabel(settings.bank.asOf)}`;
}

// ---------- home cards ----------
function renderQuickHome() {
  const box = $('quickHome');
  const list = !isYear() && isCurrentMonth() ? frequentEntries().slice(0, 5) : [];
  box.hidden = !list.length;
  box.innerHTML = list.length ? `<div class="label-sm">Quick add</div><div class="qrow">${list.map((e, i) =>
    `<button type="button" class="qchip" data-qh="${i}">${tile(e.category, 'expense', 'qic')}<span>${esc(e.note || e.category)} ${fmt(e.amount)}</span></button>`).join('')}</div>` : '';
  box.onclick = ev => {
    const b = ev.target.closest('[data-qh]');
    if (!b) return;
    openForm(null);
    prefillQuick(list[Number(b.dataset.qh)]);
  };
}
const spentOn = iso => entries.reduce((s, e) => s + (e.type === 'expense' && e.date === iso ? e.amount : 0), 0);
function renderWeek() {
  const box = $('weekCard');
  const show = isYear() ? viewYear === new Date().getFullYear() : isCurrentMonth();
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
  const vals = days.map(d => spentOn(isoOf(d)));
  const total = vals.reduce((a, b) => a + b, 0);
  const prev = [...Array(7)].reduce((s, _, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return s + spentOn(isoOf(d)); }, 0);
  box.hidden = !show || (!total && !prev);
  if (box.hidden) { box.innerHTML = ''; return; }
  const max = Math.max(...vals, 1);
  const W = 320, H = 116, base = 92, bw = 26, step = W / 7;
  const bars = vals.map((v, i) => {
    const h = v ? Math.max(4, v / max * 80) : 0;
    const x = i * step + (step - bw) / 2;
    const name = days[i].toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    return `<g><rect class="hit" x="${(i * step).toFixed(1)}" y="0" width="${step.toFixed(1)}" height="${H}"><title>${name}: ${fmt(round2(v))}</title></rect>
      ${h ? `<rect class="${i === 6 ? 'b-now' : 'b-muted'}" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="4"/>` : ''}
      <text x="${(x + bw / 2).toFixed(1)}" y="${base + 18}" text-anchor="middle">${i === 6 ? 'Today' : days[i].toLocaleDateString('en-IN', { weekday: 'narrow' })}</text></g>`;
  }).join('');
  const diff = prev ? Math.round((total - prev) / prev * 100) : null;
  const cmp = diff === null ? '' : diff === 0 ? ' · same as the week before' : ` · ${Math.abs(diff)}% ${diff > 0 ? 'more' : 'less'} than the week before`;
  box.innerHTML = `<h3>Last 7 days</h3><p class="card-sub"><b>${fmt(round2(total))}</b>${cmp}</p>
    <svg class="vchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending per day over the last 7 days"><line x1="0" x2="${W}" y1="${base + .5}" y2="${base + .5}"/>${bars}</svg>`;
}
// ---------- monthly savings ----------
function savedIn(key) {
  let saved = 0, inc = 0, exp = 0; const by = {};
  entries.forEach(e => {
    if (!inKey(e, key)) return;
    if (e.type === 'saving') { saved += e.amount; by[e.category] = (by[e.category] || 0) + e.amount; }
    else if (e.type === 'income') inc += e.amount; else if (e.type === 'expense') exp += e.amount;
  });
  return { saved: round2(saved), inc, exp, left: round2(inc - exp - saved), by };
}
function savingsMonths() {
  const n = isYear() ? 12 : 6, out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = isYear() ? new Date(viewYear, 11 - i, 1) : new Date(viewYear, viewMonth - i, 1);
    const key = monthKey(d.getFullYear(), d.getMonth());
    out.push({ key, d, ...savedIn(key) });
  }
  return out;
}
function savingsChart(months) {
  const max = Math.max(...months.map(m => m.saved), 1);
  const W = 320, H = 124, base = 96, step = W / months.length, bw = Math.min(30, step * 0.6);
  const cur = isYear() ? null : monthKey(viewYear, viewMonth);
  const bars = months.map((m, i) => {
    const h = m.saved ? Math.max(4, m.saved / max * 76) : 0;
    const x = i * step + (step - bw) / 2;
    const lbl = m.d.toLocaleDateString('en-IN', { month: isYear() ? 'narrow' : 'short' });
    const name = m.d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return `<g><rect class="hit" x="${(i * step).toFixed(1)}" y="0" width="${step.toFixed(1)}" height="${H}"><title>${name}: saved ${fmt(m.saved)}${m.inc ? ` (${Math.round(m.saved / m.inc * 100)}% of income)` : ''}</title></rect>
      ${h ? `<rect class="${m.key === cur || (cur === null && i === months.length - 1) ? 'b-save' : 'b-save-muted'}" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4"/>` : ''}
      ${h && !isYear() ? `<text class="v" x="${(x + bw / 2).toFixed(1)}" y="${(base - h - 5).toFixed(1)}" text-anchor="middle">${shortAmt(m.saved)}</text>` : ''}
      <text x="${(x + bw / 2).toFixed(1)}" y="${base + 18}" text-anchor="middle">${lbl}</text></g>`;
  }).join('');
  return `<svg class="vchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Amount saved each month"><line x1="0" x2="${W}" y1="${base + .5}" y2="${base + .5}"/>${bars}</svg>`;
}
const shortAmt = v => v >= 1e7 ? (v / 1e7).toFixed(1).replace(/\.0$/, '') + 'Cr' : v >= 1e5 ? (v / 1e5).toFixed(1).replace(/\.0$/, '') + 'L' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : String(Math.round(v));
function savingsBody() {
  const months = savingsMonths();
  if (months.every(m => !m.saved)) return '';
  const now = isYear() ? months.reduce((a, m) => ({ saved: a.saved + m.saved, inc: a.inc + m.inc, left: a.left + m.left, by: Object.entries(m.by).reduce((o, [k, v]) => (o[k] = (o[k] || 0) + v, o), a.by) }), { saved: 0, inc: 0, left: 0, by: {} }) : months[months.length - 1];
  const avg = months.filter(m => m.saved).reduce((s, m) => s + m.saved, 0) / Math.max(1, months.filter(m => m.saved).length);
  const pct = now.inc ? Math.round(now.saved / now.inc * 100) : null;
  const cats = Object.entries(now.by).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const period = isYear() ? `in ${viewYear}` : 'this month';
  return `<h3>Savings</h3>
    <div class="sv-top"><div><span class="k">Saved ${period}</span><b>${fmt(round2(now.saved))}</b>${pct !== null ? `<small>${pct}% of income</small>` : ''}</div>
      <div><span class="k">Left over</span><b class="${now.left < 0 ? 'neg' : ''}">${fmt(round2(now.left))}</b><small>income − spent − saved</small></div></div>
    ${savingsChart(months)}
    <p class="card-sub">Average ${fmt(Math.round(avg))} a month${isYear() ? '' : ' over the months you saved'}</p>
    ${cats.length ? `<div class="sv-cats">${cats.map(([c, v]) => `<span class="sv-chip">${esc(c)} <b>${fmt(round2(v))}</b></span>`).join('')}</div>` : ''}`;
}
function renderSavings() {
  const box = $('savingsCard');
  const html = savingsBody();
  box.hidden = !html; box.innerHTML = html;
}
function catSplit(expenses, limit) {
  const by = {};
  expenses.forEach(e => { by[e.category] = (by[e.category] || 0) + e.amount; });
  let list = Object.entries(by).sort((a, b) => b[1] - a[1]);
  if (list.length > limit) {
    const rest = list.slice(limit - 1).reduce((s, [, v]) => s + v, 0);
    list = [...list.slice(0, limit - 1), ['__rest', rest]];
  }
  return list.map(([name, v]) => ({ name, v: round2(v), label: name === '__rest' ? 'Everything else' : name, color: name === '__rest' ? 'var(--cat-other)' : catColor(name, 'expense') }));
}
function renderWhere(expenses, spent) {
  const box = $('whereCard');
  box.hidden = !spent;
  if (!spent) { box.innerHTML = ''; return; }
  const parts = catSplit(expenses, 5);
  box.innerHTML = `<div class="goals-head"><h3>Where it went</h3><button type="button" data-go="insights">Insights</button></div>
    <div class="stack" role="img" aria-label="Spending by category">${parts.map(p => `<span style="flex:${p.v};background:${p.color}" title="${esc(p.label)} ${fmt(p.v)}"></span>`).join('')}</div>
    <div class="legend2">${parts.slice(0, 4).map(p => `<button type="button" class="lg" data-filter="${esc(p.name)}"${p.name === '__rest' ? ' disabled' : ''}><i style="background:${p.color}"></i><span>${esc(p.label)}</span><b>${fmt(Math.round(p.v))}</b></button>`).join('')}</div>`;
}
$('whereCard').addEventListener('click', e => {
  const b = e.target.closest('[data-filter]');
  if (!b || b.disabled) return;
  catFilter = b.dataset.filter; render(); setTab('activity');
});

// ---------- Insights tab: a dashboard of charts for the selected month or year ----------
const shortMoney = n => { const a = Math.abs(n); return (n < 0 ? '-' : '') + (a >= 100000 ? (a / 100000).toFixed(1).replace(/\.0$/, '') + 'L' : a >= 1000 ? (a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(Math.round(a))); };
function prevPeriodKey() {
  if (isYear()) return String(viewYear - 1);
  const d = new Date(viewYear, viewMonth - 1, 1);
  return monthKey(d.getFullYear(), d.getMonth());
}
function periodTotals(key) {
  let spent = 0, earned = 0;
  entries.forEach(e => { if (!inKey(e, key)) return; if (e.type === 'expense') spent += e.amount; else if (e.type === 'income') earned += e.amount; });
  return { spent, earned };
}
function kpiTile(label, value, delta, goodWhenUp) {
  let d = '';
  if (delta !== null && isFinite(delta)) {
    const up = delta > 0, good = delta === 0 || up === goodWhenUp;
    d = `<span class="delta ${good ? 'good' : 'bad'}">${delta === 0 ? '' : up ? '▲' : '▼'} ${Math.abs(delta)}${label === 'Saved' ? ' pts' : '%'} vs ${isYear() ? viewYear - 1 : new Date(viewYear, viewMonth - 1, 1).toLocaleDateString('en-IN', { month: 'short' })}</span>`;
  }
  return `<div class="kpi"><span class="k">${label}</span><b>${value}</b>${d}</div>`;
}
const pctChange = (a, b) => b ? Math.round((a - b) / b * 100) : null;
function renderSummary(expenses, spent, money) {
  const summary = $('summary');
  if (!money.any) {
    summary.innerHTML = `<div class="card empty-card"><b>Nothing to chart yet</b><p class="hint small">Add a few entries for ${esc(periodLabel())} and your charts show up here.</p></div>`;
    return;
  }
  const now = new Date();
  const days = isYear() ? (new Date(viewYear, 1, 29).getMonth() === 1 ? 366 : 365) : daysIn(viewYear, viewMonth);
  const daysSoFar = isYear()
    ? (viewYear === now.getFullYear() ? Math.floor((now - new Date(viewYear, 0, 1)) / 86400000) + 1 : days)
    : (isCurrentMonth() ? now.getDate() : days);
  const prev = periodTotals(prevPeriodKey());
  const earned = money.earned;
  const rate = earned ? Math.round((earned - spent) / earned * 100) : null;
  const prevRate = prev.earned ? Math.round((prev.earned - prev.spent) / prev.earned * 100) : null;
  const prevDays = isYear() ? 365 : daysIn(...(() => { const d = new Date(viewYear, viewMonth - 1, 1); return [d.getFullYear(), d.getMonth()]; })());
  let html = `<div class="kpis">
    ${kpiTile('Spent', fmt(Math.round(spent)), pctChange(spent, prev.spent), false)}
    ${kpiTile('Income', fmt(Math.round(earned)), pctChange(earned, prev.earned), true)}
    ${kpiTile('Saved', rate === null ? '–' : rate + '%', rate !== null && prevRate !== null ? rate - prevRate : null, true)}
    ${kpiTile('Avg per day', fmt(Math.round(spent / daysSoFar)), pctChange(spent / daysSoFar, prev.spent / prevDays), false)}
  </div>`;
  if (isYear()) html += card('Month by month', 'Tap a month to open it', yearChart(expenses));
  else html += paceCard(expenses, spent, days, daysSoFar);
  html += donutCard(expenses, spent);
  if (!isYear()) html += card('Last 6 months', settings.budget > 0 ? 'Spent each month against your budget' : 'Spent each month', trendChart());
  const plan = moneyPlan(expenses, spent, money);
  if (plan) html += `<section class="card">${plan}</section>`;
  html += weekdayCard();
  html += placesCard(expenses);
  if (!isYear()) { const ins = insights(expenses, spent, days, daysSoFar); if (ins) html += `<section class="card">${ins}</section>`; }
  if (!isYear() && settings.categories.some(c => c.budget > 0)) {
    const byCat = {};
    expenses.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
    html += card('Category limits', 'Tap a category to see its entries', categoryRows(byCat, spent));
  }
  const byMethod = {};
  expenses.forEach(e => { const m = e.method || 'Not set'; byMethod[m] = (byMethod[m] || 0) + e.amount; });
  if (Object.keys(byMethod).some(m => m !== 'Not set')) html += card('How you paid', '', barRows(byMethod, spent, m => esc(m)));
  { const sb = savingsBody(), st = isYear() ? '' : savingsTrend(); if (sb || st) html += `<section class="card">${sb}${st ? (sb ? '<div style="height:14px"></div>' : '') + st : ''}</section>`; }
  html += `<button type="button" class="secondary report-btn" id="reportBtn">Print or save ${isYear() ? 'year' : 'month'} report as PDF</button>`;
  summary.innerHTML = html;
}
const card = (title, sub, body) => `<section class="card"><h3>${title}</h3>${sub ? `<p class="card-sub">${sub}</p>` : ''}${body}</section>`;

// Cumulative spending this month against an even pace to the budget (or last month's line when there's no budget).
function paceCard(expenses, spent, days, daysSoFar) {
  const perDay = new Array(days).fill(0);
  expenses.forEach(e => { perDay[Number(e.date.slice(8, 10)) - 1] += e.amount; });
  const cum = []; perDay.reduce((s, v, i) => (cum[i] = s + v), 0);
  const actual = cum.slice(0, daysSoFar);
  let ref = null, refLabel = '', sub = '';
  if (settings.budget > 0) {
    ref = [...Array(days)].map((_, i) => settings.budget * (i + 1) / days);
    refLabel = 'Even pace';
    const diff = Math.round(actual[actual.length - 1] - ref[daysSoFar - 1]);
    sub = diff > 0 ? `${fmt(diff)} ahead of an even pace to your ${fmt(settings.budget)} budget` : `${fmt(-diff)} under an even pace to your ${fmt(settings.budget)} budget`;
  } else {
    const d = new Date(viewYear, viewMonth - 1, 1), pk = monthKey(d.getFullYear(), d.getMonth());
    const pd = new Array(31).fill(0);
    entries.forEach(e => { if (e.type === 'expense' && e.date.startsWith(pk)) pd[Number(e.date.slice(8, 10)) - 1] += e.amount; });
    if (pd.some(Boolean)) { ref = []; pd.slice(0, days).reduce((s, v, i) => (ref[i] = s + v), 0); refLabel = 'Last month'; }
    sub = ref ? `Compared with ${d.toLocaleDateString('en-IN', { month: 'long' })} at the same point` : 'Running total this month';
  }
  const W = 340, H = 180, L = 34, R = 8, T = 14, B = 150;
  const max = Math.max(...actual, ...(ref || [0]), 1) * 1.08;
  const x = d => L + (d - 1) / Math.max(1, days - 1) * (W - L - R);
  const y = v => B - v / max * (B - T);
  const ticks = [0, max / 2, max].map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${shortMoney(v)}</text>`).join('');
  const xt = [1, 10, 20, days].map(d => `<text x="${x(d).toFixed(1)}" y="${B + 18}" text-anchor="middle">${d}</text>`).join('');
  const path = arr => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const last = actual.length;
  const hits = actual.map((v, i) => `<rect class="hit" x="${(x(i + 1) - (W - L - R) / days / 2).toFixed(1)}" y="${T}" width="${((W - L - R) / days).toFixed(1)}" height="${B - T}"><title>${i + 1} ${new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'short' })}: ${fmt(Math.round(v))} so far${ref ? ` · ${refLabel.toLowerCase()} ${fmt(Math.round(ref[i]))}` : ''}</title></rect>`).join('');
  const svg = `<svg class="vchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Running total of spending this month${ref ? ' compared with ' + refLabel.toLowerCase() : ''}">${ticks}${xt}
    ${ref ? `<path class="l-ref" d="${path(ref)}"/><text class="lbl-ref" x="${W - R}" y="${(y(ref[days - 1]) + 16).toFixed(1)}" text-anchor="end">${refLabel}</text>` : ''}
    <path class="l-main" d="${path(actual)}"/>
    <circle class="dot-main" cx="${x(last).toFixed(1)}" cy="${y(actual[last - 1]).toFixed(1)}" r="5"/>
    <text class="lbl-main" x="${Math.min(x(last) + 8, W - 60).toFixed(1)}" y="${(y(actual[last - 1]) - 8).toFixed(1)}">You ${shortMoney(actual[last - 1])}</text>${hits}</svg>`;
  return card('Spending pace', sub, svg);
}

function donutCard(expenses, spent) {
  if (!spent) return '';
  const parts = catSplit(expenses, 7);
  const R = 62, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = parts.map(p => {
    const len = p.v / spent * C;
    const a = `<circle class="arc" cx="80" cy="80" r="${R}" stroke="${p.color}" stroke-dasharray="${Math.max(len - 2, 0.5).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 80 80)"><title>${esc(p.label)}: ${fmt(Math.round(p.v))} (${Math.round(p.v / spent * 100)}%)</title></circle>`;
    off += len; return a;
  }).join('');
  const svg = `<svg class="donut" viewBox="0 0 160 160" role="img" aria-label="Spending by category">${arcs}<text x="80" y="75" text-anchor="middle" class="d-k">Total</text><text x="80" y="96" text-anchor="middle" class="d-v">${shortMoney(spent)}</text></svg>`;
  const legend = parts.map(p => `<button type="button" class="lg" data-filter="${esc(p.name)}"${p.name === '__rest' ? ' disabled' : ''}><i style="background:${p.color}"></i><span>${esc(p.label)}</span><b>${Math.round(p.v / spent * 100)}%</b></button>`).join('');
  return card('Where it went', 'By category · tap one to see its entries', `<div class="donut-wrap">${svg}<div class="legend1">${legend}</div></div>`);
}

function weekdayCard() {
  const sums = new Array(7).fill(0);
  const from = daysAgo(83), to = today();
  let any = false;
  entries.forEach(e => { if (e.type === 'expense' && e.date >= from && e.date <= to) { const [y, m, d] = e.date.split('-').map(Number); sums[(new Date(y, m - 1, d).getDay() + 6) % 7] += e.amount; any = true; } });
  if (!any) return '';
  const avg = sums.map(v => v / 12);
  const max = Math.max(...avg, 1);
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const wkd = (avg[0] + avg[1] + avg[2] + avg[3] + avg[4]) / 5, wke = (avg[5] + avg[6]) / 2;
  const sub = wkd && wke > wkd * 1.3 ? `Average per day, last 12 weeks. Weekends cost about ${(wke / wkd).toFixed(1)}× more.` : 'Average per day, last 12 weeks';
  return card('By day of week', sub, `<div class="hbars">${avg.map((v, i) =>
    `<div class="hb" title="${names[i]}: ${fmt(Math.round(v))} on average"><span>${names[i]}</span><div><i class="${i >= 5 ? 'b-now' : 'b-muted'}" style="width:${(v / max * 100).toFixed(1)}%"></i></div><b>${fmt(Math.round(v))}</b></div>`).join('')}</div>`);
}

function placesCard(expenses) {
  const by = new Map();
  expenses.forEach(e => {
    const m = merchantOf(e);
    if (!m || m.length < 2) return;
    const x = by.get(m) || { n: 0, v: 0, cats: {} };
    x.n++; x.v += e.amount; x.cats[e.category] = (x.cats[e.category] || 0) + 1;
    by.set(m, x);
  });
  const top = [...by.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 5);
  if (top.length < 2) return '';
  return card('Top places', 'From your notes · tap to see entries', `<div class="places">${top.map(([m, x]) => {
    const cat = Object.entries(x.cats).sort((a, b) => b[1] - a[1])[0][0];
    return `<button type="button" class="place" data-q="${esc(m)}">${tile(cat, 'expense')}<span class="info"><span class="cat">${esc(titleCase(m))}</span><span class="meta">${x.n} ${x.n === 1 ? 'time' : 'times'} · ${esc(cat)}</span></span><b>${fmt(Math.round(x.v))}</b></button>`;
  }).join('')}</div>`);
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
  return `<div class="trend">${totals.map((t, i) =>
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
    cols.push({ label: d.toLocaleDateString('en-IN', { month: 'short' }), long: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), total, cur: i === 0 });
  }
  const budget = settings.budget > 0 ? settings.budget : 0;
  const W = 340, H = 170, L = 34, R = 8, T = 16, B = 140;
  const max = Math.max(...cols.map(c => c.total), budget, 1) * 1.1;
  const y = v => B - v / max * (B - T);
  const step = (W - L - R) / 6, bw = 30;
  const grid = [0, max / 2, max].map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${shortMoney(v)}</text>`).join('');
  const bars = cols.map((c, i) => {
    const x = L + i * step + (step - bw) / 2;
    const h = c.total ? Math.max(3, B - y(c.total)) : 0;
    return `<g><rect class="hit" x="${(L + i * step).toFixed(1)}" y="${T}" width="${step.toFixed(1)}" height="${B - T}"><title>${c.long}: ${fmt(Math.round(c.total))}</title></rect>
      ${h ? `<rect class="${c.cur ? 'b-now' : 'b-muted'}" x="${x.toFixed(1)}" y="${(B - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="4"/>` : ''}
      ${c.cur && c.total ? `<text class="val" x="${(x + bw / 2).toFixed(1)}" y="${(B - h - 6).toFixed(1)}" text-anchor="middle">${shortMoney(c.total)}</text>` : ''}
      <text x="${(x + bw / 2).toFixed(1)}" y="${B + 18}" text-anchor="middle">${c.label}</text></g>`;
  }).join('');
  const bl = budget ? `<line class="l-budget" x1="${L}" x2="${W - R}" y1="${y(budget).toFixed(1)}" y2="${y(budget).toFixed(1)}"/><text class="lbl-budget" x="${W - R}" y="${(y(budget) - 5).toFixed(1)}" text-anchor="end">Budget ${shortMoney(budget)}</text>` : '';
  return `<svg class="vchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending in each of the last 6 months">${grid}${bars}${bl}</svg>`;
}

let catFilter = '';
$('summary').addEventListener('click', e => {
  if (e.target.closest('#reportBtn')) { printReport(); return; }
  const pl = e.target.closest('[data-q]');
  if (pl) { catFilter = ''; $('search').value = pl.dataset.q; setTab('activity'); render(); return; }
  const lg = e.target.closest('.lg');
  if (lg && lg.disabled) return;
  const col = e.target.closest('[data-month]');
  if (col) { period = 'month'; viewMonth = Number(col.dataset.month); catFilter = ''; render(); window.scrollTo(0, 0); return; }
  const row = e.target.closest('[data-filter]');
  if (!row) return;
  catFilter = catFilter === row.dataset.filter ? '' : row.dataset.filter;
  render();
  if (catFilter) setTab('activity');
});
$('clearFilter').addEventListener('click', () => { catFilter = ''; render(); });
document.addEventListener('click', e => { const g = e.target.closest('[data-go-sub]'); if (g) { setTab('settings'); openSubpage(g.dataset.goSub); } });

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
      li.innerHTML = `<span>${esc(dayLabel(e.date, !!q))}</span>${dayExp ? `<span>${fmt(round2(dayExp))} spent</span>` : ''}`;
      list.appendChild(li);
    }
    const li = document.createElement('li');
    li.innerHTML = itemHTML(e);
    list.appendChild(li);
  });
  const up = !q && !catFilter && !isYear() && isCurrentMonth() ? upcomingThisMonth().filter(u => !typeFilter || u.r.type === typeFilter) : [];
  $('upcoming').hidden = !up.length;
  $('upcoming').innerHTML = up.length ? `<div class="goals-head"><h3>Coming up this month</h3><button type="button" data-go-sub="recurring">Manage</button></div>
    <p class="card-sub">Added automatically on these dates</p>${up.map(u => `<div class="up-row">${tile(u.r.category, u.r.type)}<span class="info"><span class="cat">${esc(u.r.note || u.r.category)}</span>
    <span class="meta">${esc(dayLabel(u.date))} · ${FREQ_LABEL[u.r.freq || 'monthly']}</span></span><span class="amt">${u.r.type === 'income' ? '+' : u.r.type === 'saving' ? '→ ' : ''}${fmt(u.r.amount)}</span></div>`).join('')}` : '';
  const empty = $('empty');
  empty.hidden = items.length > 0;
  const tname = { expense: 'expenses', income: 'income', saving: 'savings', transfer: 'transfers' }[typeFilter];
  empty.textContent = q ? 'No matches.' : tname ? `No ${tname} ${isYear() ? 'this year' : 'this month'}.` : 'Nothing this month. Tap + to add an expense.';
}

function itemHTML(e, withDay) {
  const inc = e.type === 'income', sav = e.type === 'saving', tr = e.type === 'transfer';
  // What you bought comes first; the category moves to the small line underneath.
  const title = e.note || e.category;
  const counts = inc && e.forMonth && e.forMonth !== e.date.slice(0, 7) ? 'for ' + new Date(e.forMonth + '-01T00:00').toLocaleDateString('en-IN', { month: 'long' }) : '';
  const meta = [e.note ? e.category : '', withDay ? dayLabel(e.date) : '', counts, e.method, inc && !e.note ? 'Income' : '', sav && !e.note ? 'Savings' : '',
    tr ? 'not counted' : '', FREQ_LABEL[(ruleOf(e) || {}).freq || (ruleOf(e) ? 'monthly' : '')] || '', e.hasReceipt ? 'Receipt' : ''].filter(Boolean).join(' · ');
  return `<button class="item" data-id="${e.id}">
      ${tile(e.category, e.type)}
      <span class="info"><span class="cat">${esc(title)}</span>
        ${meta ? `<span class="meta">${esc(meta)}</span>` : ''}</span>
      <span class="amt${inc ? ' income' : sav ? ' saving' : tr ? ' transfer' : ''}">${inc ? '+' : sav ? '→ ' : tr ? '↔ ' : ''}${fmt(e.amount)}</span></button>`;
}

function renderRecent(monthItems) {
  const items = [...monthItems].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created).slice(0, 3);
  $('recent').hidden = !items.length;
  $('recent').innerHTML = `<div class="goals-head"><h3>Recent</h3><button type="button" id="seeAllBtn">See all</button></div>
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
    `<button type="button" class="catbtn" data-cat="${esc(c.name)}" aria-pressed="${c.name === form.category}" style="--c:${catColor(c.name, form.type)}">${tile(c.name, form.type, 'cat-ic')}<span>${esc(c.name)}</span></button>`).join('');
  $('methodPicker').innerHTML = METHODS.map(m =>
    `<button type="button" data-method="${m}" aria-pressed="${m === form.method}">${m}</button>`).join('');
  $('methodPicker').previousElementSibling.textContent = form.type === 'income' ? 'Received via' : form.type === 'saving' || form.type === 'transfer' ? 'Paid from' : 'Paid with';
  $('catPicker').previousElementSibling.textContent = form.type === 'saving' ? 'Goal or investment' : form.type === 'transfer' ? 'Transfer type' : 'Category';
  $('saveBtn').textContent = editingId ? 'Save changes' : `Save ${form.type === 'saving' ? 'savings' : form.type}`;
  renderDateChips();
  sizeAmount($('amount'));
  renderForMonth();
}
// "Counts for" only shows for income; null means "decide from the date and category".
const forNextNow = () => form.forNext ?? autoNextMonth(form.type, form.category, $('date').value || today());
function renderForMonth() {
  const show = form.type === 'income';
  $('forMonthRow').hidden = !show;
  if (!show) return;
  const d = $('date').value || today();
  const name = key => new Date(key + '-01T00:00').toLocaleDateString('en-IN', { month: 'long' });
  const [th, nx] = $('forMonthSeg').children;
  th.textContent = name(d.slice(0, 7)); nx.textContent = name(nextMonthOf(d));
  const next = forNextNow();
  th.setAttribute('aria-pressed', !next); nx.setAttribute('aria-pressed', next);
}
$('forMonthSeg').addEventListener('click', e => { const b = e.target.closest('[data-fm]'); if (b) { form.forNext = b.dataset.fm === 'next'; renderForMonth(); } });
function renderDateChips() {
  const v = $('date').value;
  const yest = isoOf(new Date(Date.now() - 86400000));
  const which = v === today() ? '0' : v === yest ? '1' : 'pick';
  $('dateChips').querySelectorAll('[data-day]').forEach(b => b.setAttribute('aria-pressed', b.dataset.day === which));
  const pick = $('dateChips').querySelector('.date-pick');
  pick.classList.toggle('on', which === 'pick');
  $('datePickText').textContent = which === 'pick' && v ? dayLabel(v, v.slice(0, 4) !== today().slice(0, 4)) : 'Pick a date';
}
$('dateChips').addEventListener('click', e => {
  const b = e.target.closest('[data-day]');
  if (!b) return;
  $('date').value = isoOf(new Date(Date.now() - Number(b.dataset.day) * 86400000));
  $('date').dispatchEvent(new Event('change'));
});
$('typeSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.dataset.type === form.type) return;
  form.type = b.dataset.type;
  form.category = catsFor(form.type)[0].name;
  renderFormPickers();
  renderQuick();
});
$('catPicker').addEventListener('click', e => {
  const b = e.target.closest('.catbtn');
  if (b) { form.category = b.dataset.cat; renderFormPickers(); }
});
$('methodPicker').addEventListener('click', e => {
  const b = e.target.closest('[data-method]');
  if (b) { form.method = form.method === b.dataset.method ? '' : b.dataset.method; renderFormPickers(); }
});

// ---------- quick add: frequent expenses from the last 90 days ----------
let quickList = [];
function frequentEntries() {
  const since = isoOf(new Date(Date.now() - 90 * 86400000));
  const counts = new Map();
  entries.filter(e => e.type === 'expense' && e.date >= since).forEach(e => {
    const k = [e.category, (e.note || '').toLowerCase(), e.amount].join('|');
    const c = counts.get(k) || { n: 0, e };
    c.n++; if (e.date >= c.e.date) c.e = e;
    counts.set(k, c);
  });
  return [...counts.values()].filter(c => c.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map(c => c.e);
}
function prefillQuick(e) {
  $('amount').value = e.amount;
  $('note').value = e.note || '';
  form.category = e.category;
  form.method = e.method || form.method;
  renderFormPickers();
}
function renderQuick() {
  const box = $('quickBox');
  if (editingId || form.type !== 'expense') { box.hidden = true; return; }
  quickList = frequentEntries();
  box.hidden = quickList.length === 0;
  $('quickPicker').innerHTML = quickList.map((e, i) =>
    `<button type="button" class="chip" data-q="${i}">${esc(e.note || e.category)} <small>${fmt(e.amount)}</small></button>`).join('');
}
$('quickPicker').addEventListener('click', ev => {
  const b = ev.target.closest('[data-q]');
  if (!b) return;
  prefillQuick(quickList[Number(b.dataset.q)]);
});

// ---------- repeat picker ----------
let repeatFreq = '';
const WEEKDAY = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'long' }); };
function setRepeat(freq) {
  repeatFreq = freq;
  [...$('repeatSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.freq === freq));
  const date = $('date').value || today();
  const editingRule = editingId && ruleOf(entries.find(x => x.id === editingId));
  $('repeatHint').textContent = !freq ? (editingRule ? 'Stops repeating. Entries already added are kept.' : '')
    : (freq === 'daily' ? 'Added automatically every day from this date.'
    : freq === 'weekly' ? `Added automatically every ${WEEKDAY(date)}.`
    : `Added automatically on day ${Number(date.slice(8, 10))} of every month (or the last day in shorter months).`)
    + (editingRule ? ' Changes apply to future entries.' : '');
}
const ruleOf = e => e && e.recurringId ? settings.recurring.find(r => r.id === e.recurringId) : null;
const FREQ_LABEL = { daily: 'Repeats daily', weekly: 'Repeats weekly', monthly: 'Repeats monthly' };
function makeRule(data, freq, fromDate) {
  const rule = { id: newId(), type: data.type, amount: data.amount, category: data.category, method: data.method, note: data.note,
    freq, day: Number(data.date.slice(8, 10)) };
  if (data.type === 'income') rule.forNext = !!data.forMonth;
  if (freq === 'monthly') rule.lastMonth = fromDate.slice(0, 7); else rule.lastDate = fromDate;
  return rule;
}
// Next date each repeat will add an entry, for the rest of this month.
function upcomingThisMonth() {
  const now = new Date(), end = isoOf(new Date(now.getFullYear(), now.getMonth() + 1, 0)), t = today();
  const out = [];
  settings.recurring.forEach(r => {
    if (r.paused) return;
    let next;
    if ((r.freq || 'monthly') === 'monthly') {
      const [y, m] = r.lastMonth.split('-').map(Number);
      const nd = new Date(y, m, 1); // month after the last one added
      next = `${monthKey(nd.getFullYear(), nd.getMonth())}-${pad(Math.min(r.day, daysIn(nd.getFullYear(), nd.getMonth())))}`;
    } else {
      // every remaining week (or up to 3 days for daily repeats) this month
      const [y, m, d] = r.lastDate.split('-').map(Number), step = r.freq === 'daily' ? 1 : 7;
      for (let k = 1, shown = 0; shown < (step === 1 ? 3 : 5); k++) {
        const nx = isoOf(new Date(y, m - 1, d + k * step));
        if (nx > end) break;
        if (nx > t) { out.push({ r, date: nx }); shown++; }
      }
      return;
    }
    if (next > t && next <= end) out.push({ r, date: next });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
$('repeatSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setRepeat(b.dataset.freq); });
$('date').addEventListener('change', () => { setRepeat(repeatFreq); renderDateChips(); renderForMonth(); });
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
    ? { type: entry.type, category: entry.category, method: entry.method || '', forNext: asCopy ? null : (entry.type === 'income' ? !!entry.forMonth : null) }
    : { type: 'expense', category: settings.categories[0]?.name || 'Other', method: localStorage.getItem(LAST_METHOD_KEY) || '', forNext: null };
  $('deleteBtn').hidden = !editingId;
  $('dupBtn').hidden = !editingId;
  $('repeatRow').hidden = false;
  pendingReceipt = null;
  showReceipt(null);
  if (editingId && entry.hasReceipt) DB.getReceipt(editingId).then(b => { if (b && editingId === entry.id) showReceipt(b); }).catch(() => {});
  renderQuick();
  const rule = editingId ? ruleOf(entry) : null;
  setRepeat(rule ? (rule.freq || 'monthly') : '');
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
  const countsNext = form.type === 'income' && forNextNow();
  data.forMonth = countsNext ? nextMonthOf(data.date) : undefined;
  let savedId = editingId;
  if (wasEditing) {
    const entry = entries.find(x => x.id === editingId);
    const oldRule = ruleOf(entry);
    Object.assign(entry, data);
    if (oldRule && repeatFreq === (oldRule.freq || 'monthly')) {
      // same schedule: future entries use the new amount, category, note
      Object.assign(oldRule, { type: data.type, amount: data.amount, category: data.category, method: data.method, note: data.note });
      saveSettings();
    } else if (oldRule || repeatFreq) {
      let from = data.date;
      if (oldRule) {
        // continue after the latest entry the old repeat made, so nothing is added twice
        entries.forEach(x => { if (x.recurringId === oldRule.id && x.date > from) from = x.date; });
        settings.recurring = settings.recurring.filter(r => r.id !== oldRule.id);
      }
      if (repeatFreq) {
        const rule = makeRule(data, repeatFreq, from);
        settings.recurring = [...settings.recurring, rule];
        entry.recurringId = rule.id;
        const n = applyRecurring();
        if (n) setTimeout(() => toast(`Also added ${n} past ${n === 1 ? 'entry' : 'entries'} for this repeat`), 1200);
      } else delete entry.recurringId;
      saveSettings();
    }
  } else {
    const entry = { id: newId(), created: Date.now(), ...data };
    savedId = entry.id;
    if (repeatFreq) {
      const rule = { id: newId(), ...data, freq: repeatFreq, day: Number(data.date.slice(8, 10)) };
      if (data.type === 'income') rule.forNext = !!data.forMonth;
      delete rule.forMonth;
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
  const [y, m] = (data.forMonth || data.date).split('-').map(Number);
  viewYear = y; viewMonth = m - 1;
  entries.forEach(x => { if (x.forMonth === undefined) delete x.forMonth; });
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
  renderAccentPicker();
  $('paiseOn').checked = !!settings.showPaise;
  renderRecPage();
  renderPinBox();
  renderTaxPage();
}
// ---------- Recurring page: list, add, edit, pause, stop ----------
const DAY_NAMES = [...Array(7)].map((_, i) => new Date(2024, 0, 7 + i).toLocaleDateString('en-IN', { weekday: 'long' })); // Sunday first
const isoDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
function nextDate(r) {
  if ((r.freq || 'monthly') === 'monthly') {
    const [y, m] = r.lastMonth.split('-').map(Number);
    const nd = new Date(y, m, 1);
    return `${monthKey(nd.getFullYear(), nd.getMonth())}-${pad(Math.min(r.day, daysIn(nd.getFullYear(), nd.getMonth())))}`;
  }
  const d = isoDate(r.lastDate); d.setDate(d.getDate() + (r.freq === 'daily' ? 1 : 7));
  return isoOf(d);
}
const perMonth = r => r.amount * ({ daily: 30.4, weekly: 4.35 }[r.freq] || 1);
const freqText = r => {
  const f = r.freq || 'monthly';
  if (f === 'daily') return 'Every day';
  if (f === 'weekly') return 'Every ' + DAY_NAMES[isoDate(nextDate(r)).getDay()];
  return `Monthly on day ${r.day}`;
};
let recFilter = '';
function renderRecPage() {
  const active = settings.recurring.filter(r => !r.paused);
  const sum = t => active.filter(r => r.type === t).reduce((s, r) => s + perMonth(r), 0);
  const tiles = [['Expenses', sum('expense')], ['Savings', sum('saving')]];
  if (sum('income')) tiles.push(['Income', sum('income')]);
  $('recSummary').innerHTML = settings.recurring.length ? tiles.map(([k, v]) => `<div class="kpi"><span class="k">${k} a month</span><b>${fmt(Math.round(v))}</b></div>`).join('') : '';
  $('recFilter').hidden = settings.recurring.length < 2;
  [...$('recFilter').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.rf === recFilter));
  const list = settings.recurring.filter(r => !recFilter || r.type === recFilter)
    .sort((a, b) => (a.paused - b.paused) || nextDate(a).localeCompare(nextDate(b)));
  $('recList').innerHTML = list.map(r => {
    const sign = r.type === 'income' ? '+' : r.type === 'saving' ? '→ ' : r.type === 'transfer' ? '↔ ' : '';
    const meta = r.paused ? `${freqText(r)} · Paused` : `${freqText(r)} · next ${dayLabel(nextDate(r))}`;
    return `<button type="button" class="rec-row${r.paused ? ' paused' : ''}" data-rid="${r.id}">${tile(r.category, r.type)}
      <span class="info"><span class="cat">${esc(r.note || r.category)}</span><span class="meta">${esc(meta)}${r.method ? ' · ' + esc(r.method) : ''}</span></span>
      <span class="amt ${r.type}">${sign}${fmt(r.amount)}</span></button>`;
  }).join('');
  $('recEmpty').hidden = list.length > 0;
  $('recEmpty').textContent = settings.recurring.length ? 'None of this type.' : 'Nothing repeating yet. Add rent, SIPs, subscriptions or salary here, or pick Repeat when adding an entry.';
}
function renderRecPlan() {
  const all = settings.recurring, active = all.filter(r => !r.paused);
  let html = `<div class="goals-head"><h3>Repeating</h3><button type="button" data-go-sub="recurring">${all.length ? 'Manage' : '+ Add'}</button></div>`;
  if (!all.length) { $('recPlan').innerHTML = html + `<p class="hint small empty-line">Rent, SIPs, subscriptions and salary, added for you on their dates.</p>`; return; }
  const out = active.filter(r => r.type === 'expense').reduce((s, r) => s + perMonth(r), 0);
  const sav = active.filter(r => r.type === 'saving').reduce((s, r) => s + perMonth(r), 0);
  html += `<p class="card-sub">${fmt(Math.round(out))} expenses and ${fmt(Math.round(sav))} savings a month</p>`;
  html += [...active].sort((a, b) => nextDate(a).localeCompare(nextDate(b))).slice(0, 3).map(r =>
    `<button type="button" class="rec-row" data-rid="${r.id}">${tile(r.category, r.type)}<span class="info"><span class="cat">${esc(r.note || r.category)}</span><span class="meta">${esc(freqText(r))} · next ${esc(dayLabel(nextDate(r)))}</span></span><span class="amt ${r.type}">${r.type === 'saving' ? '→ ' : r.type === 'income' ? '+' : ''}${fmt(r.amount)}</span></button>`).join('');
  if (all.length > 3) html += `<button type="button" class="linkbtn" data-go-sub="recurring">See all ${all.length}</button>`;
  $('recPlan').innerHTML = html;
}
$('recPlan').addEventListener('click', e => { const b = e.target.closest('[data-rid]'); if (b) openRec(settings.recurring.find(r => r.id === b.dataset.rid)); });
$('recFilter').addEventListener('click', e => { const b = e.target.closest('[data-rf]'); if (b) { recFilter = b.dataset.rf; renderRecPage(); } });
$('recList').addEventListener('click', e => { const b = e.target.closest('[data-rid]'); if (b) openRec(settings.recurring.find(r => r.id === b.dataset.rid)); });
$('recAddBtn').addEventListener('click', () => openRec(null));
$('recWeekday').innerHTML = DAY_NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');

let editingRec = null, recForm = { type: 'expense', freq: 'monthly' };
function renderRecForm(keepCat) {
  [...$('recTypeSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.type === recForm.type));
  [...$('recFreqSeg').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.freq === recForm.freq));
  const cats = catsFor(recForm.type);
  const cur = keepCat || $('recCat').value;
  const names = cats.map(c => c.name);
  if (cur && !names.includes(cur)) names.push(cur);
  $('recCat').innerHTML = names.map(n => `<option>${esc(n)}</option>`).join('');
  $('recCat').value = names.includes(cur) ? cur : names[0];
  $('recDayWrap').hidden = recForm.freq !== 'monthly';
  $('recWeekdayWrap').hidden = recForm.freq !== 'weekly';
  $('recStartWrap').hidden = !!editingRec;
  updateRecNext();
}
function recPreview() {
  // the rule as it would be saved, used for the "next entry" line
  const r = buildRec();
  return r ? nextDateAfterApply(r) : '';
}
function nextDateAfterApply(r) {
  let n = nextDate(r);
  const t = today();
  // dates up to today are filled in when saved; show the first one after today too
  let guard = 0;
  while (n <= t && guard++ < 400) {
    if ((r.freq || 'monthly') === 'monthly') r = { ...r, lastMonth: n.slice(0, 7) }; else r = { ...r, lastDate: n };
    n = nextDate(r);
  }
  return n;
}
function updateRecNext() {
  const r = buildRec();
  if (!r) { $('recNext').innerHTML = ''; return; }
  if ($('recPaused').checked) { $('recNext').innerHTML = 'Paused. Nothing new is added. When you turn it back on, it continues from the next date without filling in the gap.'; return; }
  const first = nextDate(r);
  const missed = first <= today();
  $('recNext').innerHTML = `Next entry: <b>${esc(dayLabel(nextDateAfterApply(r), true))}</b>` +
    (missed && !editingRec ? `<br>Past dates from ${esc(dayLabel(first, true))} will be added when you save.` : '');
}
// Builds the schedule from the form. New repeats start on the chosen date; edited ones continue after their latest entry.
function buildRec() {
  const freq = recForm.freq;
  const day = Math.min(31, Math.max(1, parseInt($('recDay').value, 10) || 1));
  const wd = Number($('recWeekday').value);
  const base = editingRec ? { ...editingRec } : {};
  const r = { ...base, freq, day: freq === 'monthly' ? day : (base.day || day) };
  delete r.lastMonth; delete r.lastDate;
  if (!editingRec) {
    const start = $('recStart').value || today();
    const sd = isoDate(start);
    if (freq === 'monthly') {
      const firstMonth = sd.getDate() <= Math.min(day, daysIn(sd.getFullYear(), sd.getMonth())) ? new Date(sd.getFullYear(), sd.getMonth(), 1) : new Date(sd.getFullYear(), sd.getMonth() + 1, 1);
      const before = new Date(firstMonth.getFullYear(), firstMonth.getMonth() - 1, 1);
      r.lastMonth = monthKey(before.getFullYear(), before.getMonth());
    } else if (freq === 'weekly') {
      const f = new Date(sd); while (f.getDay() !== wd) f.setDate(f.getDate() + 1);
      f.setDate(f.getDate() - 7); r.lastDate = isoOf(f);
    } else { const f = new Date(sd); f.setDate(f.getDate() - 1); r.lastDate = isoOf(f); }
    return r;
  }
  // editing: anchor on the last date this repeat covered
  let last = (editingRec.freq || 'monthly') === 'monthly' ? `${editingRec.lastMonth}-${pad(Math.min(editingRec.day, daysIn(...editingRec.lastMonth.split('-').map((v, i) => i ? Number(v) - 1 : Number(v)))))}` : editingRec.lastDate;
  entries.forEach(e => { if (e.recurringId === editingRec.id && e.date > last) last = e.date; });
  const resuming = editingRec.paused && !$('recPaused').checked;
  const oldWd = (editingRec.freq || 'monthly') === 'weekly' ? isoDate(nextDate(editingRec)).getDay() : -1;
  const changed = freq !== (editingRec.freq || 'monthly') || (freq === 'monthly' && day !== editingRec.day) || (freq === 'weekly' && wd !== oldWd);
  const yest = isoOf(new Date(Date.now() - 86400000));
  // a new schedule (or resuming after a pause) starts from today; it never back-fills
  if ((resuming || changed) && last < yest) last = yest;
  const ld = isoDate(last);
  if (freq === 'monthly') {
    // the month of "last" counts as done if its day has passed
    const done = ld.getDate() >= Math.min(day, daysIn(ld.getFullYear(), ld.getMonth())) ? ld : new Date(ld.getFullYear(), ld.getMonth() - 1, 1);
    r.lastMonth = monthKey(done.getFullYear(), done.getMonth());
  } else if (freq === 'weekly') {
    const f = new Date(ld); while (f.getDay() !== wd) f.setDate(f.getDate() - 1);
    r.lastDate = isoOf(f);
  } else r.lastDate = last;
  return r;
}
function openRec(r) {
  editingRec = r || null;
  $('recTitle').textContent = r ? 'Edit repeat' : 'New repeat';
  recForm = { type: r ? r.type : 'expense', freq: r ? (r.freq || 'monthly') : 'monthly' };
  $('recNote').value = r ? (r.note || '') : '';
  $('recAmount').value = r ? r.amount : '';
  $('recMethod').value = r ? (r.method || '') : '';
  $('recDay').value = r ? r.day : new Date().getDate();
  $('recWeekday').value = String(r && r.freq === 'weekly' ? isoDate(nextDate(r)).getDay() : new Date().getDay());
  $('recStart').value = today();
  $('recPaused').checked = !!(r && r.paused);
  $('recDelete').hidden = !r;
  $('recSeeAll').hidden = !r || !entries.some(e => e.recurringId === r.id);
  $('recCat').innerHTML = '';
  renderRecForm(r ? r.category : catsFor('expense')[0].name);
  $('recDialog').showModal();
}
$('recTypeSeg').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b && b.dataset.type !== recForm.type) { recForm.type = b.dataset.type; $('recCat').innerHTML = ''; renderRecForm(catsFor(recForm.type)[0].name); } });
$('recFreqSeg').addEventListener('click', e => { const b = e.target.closest('[data-freq]'); if (b) { recForm.freq = b.dataset.freq; renderRecForm(); } });
['recDay', 'recWeekday', 'recStart', 'recPaused'].forEach(id => $(id).addEventListener('change', updateRecNext));
$('recDay').addEventListener('input', updateRecNext);
$('recForm').addEventListener('submit', e => {
  e.preventDefault();
  const amount = round2(parseFloat($('recAmount').value));
  if (!(amount > 0)) { $('recAmount').focus(); return; }
  const r = buildRec();
  Object.assign(r, { type: recForm.type, amount, category: $('recCat').value, method: $('recMethod').value, note: $('recNote').value.trim(), paused: $('recPaused').checked });
  if (editingRec) settings.recurring = settings.recurring.map(x => x.id === editingRec.id ? r : x);
  else { r.id = newId(); settings.recurring = [...settings.recurring, r]; }
  saveSettings();
  const n = applyRecurring();
  $('recDialog').close();
  render(); renderSettings();
  toast((editingRec ? 'Repeat updated' : 'Repeat added') + (n ? ` · added ${n} ${n === 1 ? 'entry' : 'entries'}` : ''));
});
$('recDelete').addEventListener('click', () => {
  const r = editingRec, before = [...settings.recurring];
  settings.recurring = settings.recurring.filter(x => x.id !== r.id);
  saveSettings(); $('recDialog').close(); render(); renderSettings();
  toast('Stopped. Entries already added are kept.', 'Undo', () => { settings.recurring = before; saveSettings(); render(); renderSettings(); });
});
$('recSeeAll').addEventListener('click', () => {
  const r = editingRec;
  $('recDialog').close();
  catFilter = ''; $('search').value = r.note || r.category;
  closeSubpage(true); setTab('activity'); render();
});

// ---------- PIN lock ----------
const canHash = !!(window.crypto && crypto.subtle);
async function hashPin(pin, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const LOCK_AFTER = [[0, 'Always'], [60000, '1 min'], [300000, '5 min'], [900000, '15 min']];
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
let bioAvailable = false;
if (window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
  PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(v => { bioAvailable = v; if ($('pinBox').isConnected) renderPinBox(); }).catch(() => {});
}
function renderPinBox() {
  const box = $('pinBox');
  if (!canHash) { box.innerHTML = '<p class="hint small">PIN lock needs the app opened over https (for example the GitHub Pages link).</p>'; return; }
  if (settings.pinHash) {
    const after = settings.lockAfter ?? 60000;
    box.innerHTML = `<div class="row"><span style="flex:1"><b>PIN is on</b></span><button type="button" id="pinChange" class="secondary">Change</button><button type="button" id="pinOff" class="danger">Turn off</button></div>
      ${bioAvailable || settings.bioId ? `<label class="check"><input id="bioOn" type="checkbox"${settings.bioId ? ' checked' : ''}> Unlock with fingerprint or face</label>` : ''}
      <div class="flabel-sm" style="margin:16px 0 8px">Ask for the PIN after the app has been in the background for</div>
      <div class="seg" id="lockAfterSeg">${LOCK_AFTER.map(([v, l]) => `<button type="button" data-after="${v}" aria-pressed="${v === after}">${l}</button>`).join('')}</div>`;
    $('pinOff').onclick = () => { settings.pinHash = ''; settings.pinSalt = ''; settings.bioId = ''; saveSettings(); renderPinBox(); toast('PIN turned off'); };
    $('pinChange').onclick = () => { settings.pinHash = ''; saveSettings(); renderPinBox(); setTimeout(() => $('pinNew') && $('pinNew').focus(), 50); };
    $('lockAfterSeg').onclick = e => { const b = e.target.closest('[data-after]'); if (!b) return; settings.lockAfter = Number(b.dataset.after); saveSettings(); renderPinBox(); };
    if ($('bioOn')) $('bioOn').onchange = async e => {
      if (!e.target.checked) { settings.bioId = ''; saveSettings(); toast('Fingerprint unlock off'); return; }
      try {
        const cred = await navigator.credentials.create({ publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Expense Tracker' },
          user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'expense-tracker', displayName: 'Expense Tracker' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
        settings.bioId = b64(cred.rawId); saveSettings(); toast('Fingerprint unlock on');
      } catch { e.target.checked = false; toast('Fingerprint unlock was not set up'); }
    };
  } else {
    box.innerHTML = `<div class="pin-row"><input id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="New 4-digit PIN" aria-label="New PIN">
      <button type="button" id="pinSet" class="primary">Set PIN</button></div>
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
async function bioUnlock() {
  if (!settings.bioId || !window.PublicKeyCredential) return false;
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: unb64(settings.bioId) }], userVerification: 'required', timeout: 60000 } });
    unlock(); return true;
  } catch { return false; }
}

let typed = '', wrongTries = 0, lockedUntil = 0;
function greeting() { const h = new Date().getHours(); return h < 5 ? 'Hello' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function showLock() {
  if (!settings.pinHash || !canHash) return;
  typed = '';
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('lockGreet').textContent = greeting();
  $('lockSub').textContent = settings.bioId ? 'Use your fingerprint or enter your PIN' : 'Enter your PIN';
  $('lockMsg').textContent = '';
  $('forgotText').hidden = true;
  $('lock').classList.remove('leaving');
  $('lock').hidden = false;
  drawPad(); drawDots();
  if (settings.bioId) setTimeout(bioUnlock, 250);
}
function unlock() {
  const l = $('lock');
  typed = ''; wrongTries = 0;
  l.classList.add('leaving');
  setTimeout(() => { l.hidden = true; l.classList.remove('leaving'); }, 220);
  if (afterUnlock) { const f = afterUnlock; afterUnlock = null; f(); }
}
function drawDots() {
  $('pinDots').innerHTML = [0, 1, 2, 3].map(i => `<span class="${i < typed.length ? 'on' : ''}"></span>`).join('');
}
const FP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2"/></svg>';
const DEL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="m18 9-6 6M12 9l6 6"/></svg>';
function drawPad() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', settings.bioId ? 'bio' : '', '0', 'del'];
  $('pinPad').innerHTML = keys.map(k => k === 'bio' ? `<button type="button" class="pk-fn" data-k="bio" aria-label="Use fingerprint">${FP_SVG}</button>`
    : k === 'del' ? `<button type="button" class="pk-fn" data-k="del" aria-label="Delete">${DEL_SVG}</button>`
    : k ? `<button type="button" data-k="${k}">${k}</button>` : '<span></span>').join('');
}
async function pressKey(k) {
  if (k === 'bio') { bioUnlock(); return; }
  if (Date.now() < lockedUntil) return;
  if (k === 'del') typed = typed.slice(0, -1);
  else if (typed.length < 4) typed += k;
  drawDots();
  if (typed.length < 4) return;
  const ok = (await hashPin(typed, settings.pinSalt)) === settings.pinHash;
  if (ok) { unlock(); return; }
  wrongTries++;
  if (navigator.vibrate) navigator.vibrate(120);
  const d = $('pinDots'); d.classList.remove('bad'); void d.offsetWidth; d.classList.add('bad');
  typed = ''; setTimeout(drawDots, 300);
  if (wrongTries >= 5) {
    lockedUntil = Date.now() + 30000; wrongTries = 0;
    $('lockMsg').textContent = 'Too many tries. Wait 30 seconds.';
    setTimeout(() => { $('lockMsg').textContent = ''; }, 30000);
  } else $('lockMsg').textContent = 'Wrong PIN. Try again.';
}
$('pinPad').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) pressKey(b.dataset.k); });
document.addEventListener('keydown', e => {
  if ($('lock').hidden) return;
  if (/^\d$/.test(e.key)) pressKey(e.key);
  else if (e.key === 'Backspace') pressKey('del');
});
$('forgotBtn').addEventListener('click', () => { $('forgotText').hidden = !$('forgotText').hidden; });
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (Date.now() - hiddenAt >= (settings.lockAfter ?? 60000)) showLock();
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
function renderAccentPicker() {
  const cur = currentAccent();
  $('accentPicker').innerHTML = ACCENTS.map(a => `<button type="button" class="swatch" data-accent="${a.id}" aria-pressed="${a.id === cur.id}" style="--sw:${a.hex}">
    <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>${a.name}</button>`).join('') +
    `<label class="swatch custom" aria-pressed="${cur.id === 'custom'}" style="--sw:${cur.id === 'custom' ? cur.hex : 'transparent'}"><span><svg viewBox="0 0 24 24" aria-hidden="true">${cur.id === 'custom' ? '<path d="M20 6 9 17l-5-5"/>' : '<path d="M12 5v14M5 12h14"/>'}</svg></span>Custom<input id="customColor" type="color" value="${cur.hex}"></label>`;
}
$('accentPicker').addEventListener('click', e => {
  const b = e.target.closest('[data-accent]');
  if (!b) return;
  settings.accent = b.dataset.accent;
  saveSettings(); applyTheme(); renderSettings(); render();
});
$('accentPicker').addEventListener('input', e => {
  if (e.target.id !== 'customColor') return;
  settings.accent = e.target.value;
  applyTheme();
});
$('accentPicker').addEventListener('change', e => {
  if (e.target.id !== 'customColor') return;
  settings.accent = e.target.value;
  saveSettings(); applyTheme(); renderSettings(); render();
});
$('paiseOn').addEventListener('change', () => { settings.showPaise = $('paiseOn').checked; saveSettings(); render(); });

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
  // Merge settings: budget, theme and colour from the backup, union of categories and recurring rules. PIN is kept as is.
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
    accent: s.accent || settings.accent,
    showPaise: s.showPaise ?? settings.showPaise,
    categories: cats,
    recurring: [...settings.recurring, ...(s.recurring || []).filter(r => !recIds.has(r.id))],
    goals: [...settings.goals, ...(s.goals || []).filter(g => !settings.goals.some(x => x.id === g.id))],
    annual: [...settings.annual, ...(s.annual || []).filter(a => !settings.annual.some(x => x.id === a.id))],
    loans: [...settings.loans, ...(s.loans || []).filter(a => !settings.loans.some(x => x.id === a.id))],
    assets: [...settings.assets, ...(s.assets || []).filter(a => !settings.assets.some(x => x.id === a.id))],
    nwHistory: { ...(s.nwHistory || {}), ...settings.nwHistory },
    tax: s.tax && s.tax.on && !(settings.tax || {}).on ? s.tax : settings.tax,
    hiddenTips: { ...(s.hiddenTips || {}), ...(settings.hiddenTips || {}) },
    bankAsked: settings.bankAsked || s.bankAsked,
    salaryAsked: settings.salaryAsked || s.salaryAsked,
  };
  // A balance already set on this phone wins; otherwise bring back the one in the backup.
  if (!settings.bank && s.bank && Number.isFinite(s.bank.amount) && /^\d{4}-\d{2}-\d{2}$/.test(s.bank.asOf)) {
    settings.bank = s.bank;
    settings.bankHistory = s.bankHistory || [];
  }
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
  let snooze = 0;
  try { snooze = Number(localStorage.getItem('expenses.nagSnooze')) || 0; } catch {}
  $('backupNag').hidden = !due || Date.now() < snooze;
  const ago = last ? Math.floor((Date.now() - last) / 86400000) : -1;
  $('backupStatus').textContent = ago < 0 ? "⏰ You haven't backed up yet. Back up weekly so a lost phone doesn't mean lost data."
    : ago === 0 ? '✅ Backed up today.' : `${due ? '⏰' : '✅'} Last backup was ${ago} ${ago === 1 ? 'day' : 'days'} ago.${due ? " Back up weekly so a lost phone doesn't mean lost data." : ''}`;
  $('backupStatus').classList.toggle('due', ago < 0 || due);
  if (due) {
    const days = last ? Math.floor((Date.now() - last) / 86400000) : 0;
    $('backupNagText').textContent = last ? `Last backup ${days} days ago` : `Not backed up yet`;
  }
}
$('nagClose').addEventListener('click', () => {
  try { localStorage.setItem('expenses.nagSnooze', String(Date.now() + 3 * 86400000)); } catch {}
  renderBackupNag();
  toast('I\u2019ll remind you again in 3 days');
});

// ---------- personal finance ----------
// 50/30/20: needs vs wants vs savings, as a share of income.
function moneyPlan(expenses, spent, { earned }) {
  let needs = 0, wants = 0;
  expenses.forEach(e => { if (kindOf(e.category) === 'need') needs += e.amount; else wants += e.amount; });
  const row = (label, cls, amt, pct, aim, ok) => `<div class="plan-row"><div class="ptop"><span>${label} <strong>${fmt(round2(amt))}</strong></span>
      <span class="aim ${ok ? 'good' : 'bad'}">${pct}% · aim ${aim}</span></div>
    <div class="plan-bar"><span class="${cls}" style="width:${Math.max(0, Math.min(100, pct))}%"></span></div></div>`;
  let html = '<h3>Needs, wants and savings</h3><p class="card-sub">The 50/30/20 rule, as a share of income</p>';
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
  entries.forEach(e => { if (!inKey(e, key)) return; if (e.type === 'income') inc += e.amount; else if (e.type === 'expense') exp += e.amount; });
  return inc ? Math.round((inc - exp) / inc * 100) : null;
}
function savingsTrend() {
  const cells = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(viewYear, viewMonth - i, 1);
    cells.push({ label: d.toLocaleDateString('en-IN', { month: 'short' }), rate: savingsRate(monthKey(d.getFullYear(), d.getMonth())) });
  }
  if (cells.every(c => c.rate === null)) return '';
  return `<h3>Savings rate, last 6 months</h3><div class="rate-strip">${cells.map(c =>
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
  return `<h3>Worth knowing</h3><ul class="insights">${out.map(t => `<li>${t}</li>`).join('')}</ul>`;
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
  const lItems = entries.filter(e => inKey(e, lk));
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
  const SHOWN = 1;
  box.innerHTML = `<h3>Save more</h3>
    ${monthly ? `<div class="coach-head"><div><div class="k">You could save about</div><div class="v">${fmtR(monthly)}<small>/month</small></div></div>
      <div class="coach-year">${fmtR(monthly * 12)}<small>a year</small></div></div>` : ''}
    ${refunds ? `<p class="hint small" style="margin:0 0 8px">Plus ${fmtR(refunds)} in possible double charges to check.</p>` : ''}
    <ul class="tips">${tips.map((t, i) => `${i === SHOWN ? `</ul><details class="more-tips"><summary>See all ${tips.length} tips</summary><ul class="tips">` : ''}<li class="tip">
      <span class="tip-ic">${t.icon}</span>
      <div class="tip-body"><div class="tip-kind">${t.kind}${t.save ? ` · save ${fmtR(t.save)}/mo` : ''}</div>
        <div class="tip-title">${t.title}</div><div class="tip-text">${t.text}</div>
        <div class="tip-actions">${t.q ? `<button type="button" data-tipq="${esc(t.q)}">See entries</button>` : ''}
          <button type="button" data-tiphide="${esc(t.id)}" data-keep="${t.keep ? 1 : ''}">${t.keep ? "It's fine" : 'Hide for a month'}</button></div>
      </div></li>`).join('')}</ul>${tips.length > SHOWN ? '</details>' : ''}`;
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
  let html = `<div class="goals-head"><h3>Yearly expenses</h3><button type="button" id="newAnnualBtn">+ Add</button></div>`;
  if (!list.length) {
    html += `<p class="hint small empty-line">Plan once-a-year costs like insurance or school fees.</p>`;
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
    const t = entries.filter(e => e.type === 'income' && inKey(e, key)).reduce((s, e) => s + e.amount, 0);
    if (t) totals.push(t);
  }
  return totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
}
function renderLoans() {
  const loans = settings.loans;
  let html = `<div class="goals-head"><h3>Loans & EMIs</h3><button type="button" id="newLoanBtn">+ Add</button></div>`;
  if (!loans.length) {
    html += `<p class="hint small empty-line">See payoff dates and what a prepayment saves.</p>`;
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
  let html = `<div class="goals-head"><h3>Net worth</h3><button type="button" id="newAssetBtn">+ Asset</button></div>`;
  if (!settings.assets.length && !settings.loans.length) {
    html += `<p class="hint small empty-line">Track what you own and owe, and watch it grow.</p>`;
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
  let html = `<div class="goals-head"><h3>Savings goals</h3><button type="button" id="newGoalBtn">+ New goal</button></div>`;
  if (!goals.length) {
    html += `<p class="hint small empty-line">Save towards an emergency fund, a trip or a gadget.</p>`;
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
  $('receiptPick').setAttribute('aria-label', blob ? 'Replace receipt photo' : 'Add receipt photo');
  $('receiptPick').classList.toggle('on', !!blob);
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
  if (!entries.length && !settings.bank && !settings.bankAsked) whenUnlocked(() => openBank(true));
  if (autoAdded) toast(`Added ${autoAdded} recurring ${autoAdded === 1 ? 'entry' : 'entries'}`);
  cleanupReceipts().catch(() => {});
})();

// ---------- tabs, settings pages, sheets ----------
function setTab(tab) {
  closeSubpage(true);
  document.body.dataset.tab = tab;
  [...$('tabbar').children].forEach(b => b.toggleAttribute('aria-current', !!b.dataset.tab && b.dataset.tab === tab));
  if (tab === 'settings') renderSettings();
  window.scrollTo(0, 0);
  updateMiniBar();
}
$('tabbar').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) setTab(g.dataset.go); });
document.addEventListener('click', e => { const b = e.target.closest('[data-shift]'); if (b) shiftMonth(Number(b.dataset.shift)); });
$('periodSeg').addEventListener('click', e => {
  const b = e.target.closest('[data-period]');
  if (!b || b.dataset.period === period) return;
  period = b.dataset.period; catFilter = ''; render();
});
// A slim bar slides in once the big Home header has scrolled away.
function updateMiniBar() {
  const show = document.body.dataset.tab === 'home' && window.scrollY > $('top').offsetHeight - 24;
  $('miniBar').classList.toggle('show', show);
}
window.addEventListener('scroll', updateMiniBar, { passive: true });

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
  const monthlyOut = settings.recurring.filter(r => !r.paused && r.type !== 'income').reduce((s, r) => s + perMonth(r), 0);
  $('sv-rec').textContent = n ? `${n} ${n === 1 ? 'repeat' : 'repeats'} · ${fmt(Math.round(monthlyOut))} a month` : 'None';
  $('sv-sms').textContent = drafts.length ? `● ${drafts.length} waiting for review` : 'Share, paste or auto-add after each payment';
  $('sv-sms').classList.toggle('due', drafts.length > 0);
  $('sv-pin').textContent = settings.pinHash ? 'On' : 'Off';
  const tx = taxStatus();
  $('sv-tax').textContent = tx ? `${fmt(tx.used)} of ₹1.5L used this year` : 'Off · for the old tax regime';
  $('sv-theme').textContent = `${currentAccent().name} · ${{ auto: 'Auto', light: 'Light', dark: 'Dark' }[settings.theme] || 'Auto'} theme`;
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
  let html = `<div class="goals-head"><h3>Tax saving · 80C</h3><button type="button" id="taxEditBtn">Edit</button></div>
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
  box.innerHTML = `<div class="goals-head"><h3>To review · ${drafts.length}</h3>${drafts.length > 1 ? '<button type="button" id="draftsClear">Dismiss all</button>' : ''}</div>` +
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

// Big amount fields grow with what's typed so the ₹ sits right next to the number.
function sizeAmount(inp) { const n = (inp.value || inp.placeholder || '0').length; inp.style.width = Math.min(11, Math.max(1.5, n * 0.6 + 0.25)) + 'em'; }
document.querySelectorAll('.amount-line input').forEach(inp => {
  inp.addEventListener('input', () => sizeAmount(inp));
  new MutationObserver(() => sizeAmount(inp)).observe(inp, { attributes: true, attributeFilter: ['placeholder'] });
  sizeAmount(inp);
});
['dialog', 'bankDialog'].forEach(id => $(id).addEventListener('focusin', () => $(id).querySelectorAll('.amount-line input').forEach(sizeAmount)));
