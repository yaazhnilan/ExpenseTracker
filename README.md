# Expense Tracker

A simple, offline expense tracker for your phone. It's a small web app (PWA) that you add to your home screen. It works without internet, and all data stays on your phone.

## Features
- Add from bank SMS (Android): share an SMS to the app, paste it, or auto-open a draft after every payment with MacroDroid (Settings → Add from bank SMS)
- Four tabs: Home (month summary), Activity (search and history), Plan (net worth, goals, yearly costs, loans), Settings (budget, categories, backup & export, PIN, theme)
- Add, edit and delete expenses and income (amount, category, payment method, date, note)
- Monthly total spent, income, and what's left
- Monthly budget with a progress bar, an 80% heads-up, and an over-budget warning
- Daily spending chart, plus breakdowns by category and payment method (Cash, UPI, Card)
- Custom expense categories with your own emoji
- Search across all months
- Recurring entries: daily (milk), weekly (gym) or monthly (rent, salary), added automatically on the right day, including missed days
- 4-digit PIN lock, asked on open and after a minute in the background
- 6-month spending trend
- Duplicate an entry, and undo a delete
- Light, dark or automatic theme (Settings tab)
- Month and Year views (tap the pill top-left); in Year view tap a month to open it
- Move between months or years with ‹ and ›
- Rename categories and change their emoji (existing entries follow)
- Quick add: one-tap chips for expenses you log often
- Attach a receipt photo to any entry (compressed and stored on the phone)
- Print or save the month/year report as PDF
- "New version ready" notice with one-tap reload when the app is updated
- Works fully offline after the first visit
- Optional monthly limit per category, with warnings when you go over
- Tap a category in the summary to filter transactions
- Full backup to one .json file (entries plus budgets, categories, recurring and theme) and restore on any phone; CSV export for spreadsheets
- Reminder banner when your last backup is over a week old

## Savings & personal finance
- **Saving** entry type for SIPs, FD/RD, PPF, gold or a goal. It moves money aside and is not counted as spending
- **Savings rate** in the header (income minus spending, as % of income) and a 6-month savings-rate strip
- **Money plan (50/30/20)**: needs vs wants vs savings as a share of income, with a tip when you're off target. Mark each category Need or Want in Settings
- **Savings goals** with target, optional deadline and starting balance; shows progress and how much to save per month. One-tap emergency-fund target = 6 × your average monthly spending

- **Safe to spend per day**: what's left of your budget (or of 80% of income) divided by the days left in the month
- **Save more** (Home, current month): looks at your last 3 months and suggests ways to save, with an estimate per month and per year:
  - subscriptions and memberships you pay every month (Netflix, gym, …), so you can cancel what you don't use
  - possible double charges (same amount, same shop, same day)
  - food delivery, lots of small impulse buys, late fees and other avoidable charges
  - unusually large one-off purchases, weekend splurges, and your biggest "want" category
  - money left over last month that hasn't been moved to savings yet
  Tap **See entries** to open the matching transactions, or hide a tip you don't need
- **Insights**: categories above your 3-month usual, spending pace for the month, total of repeating expenses, biggest one-off expense, and over-budget alerts

- **Transfers** (credit card bill, between your accounts, cash withdrawal) are recorded but never counted as spending or income, so card purchases aren't counted twice. The app nudges you if an expense looks like a card bill
- **Yearly expenses** planner (insurance, school fees, festivals): total per year, how much to set aside each month, how much you should have saved by now, and a heads-up when one is due

- **Loans & EMIs**: outstanding balance (goes down automatically each month), payoff date, interest left, a prepayment calculator, and a warning if EMIs take more than 40% of income
- **Net worth**: what you own (bank, FDs, mutual funds, PPF/EPF, gold, property) minus loans, with month-on-month change and history

## Install on your phone
1. Open the app's GitHub Pages link in Chrome (Android) or Safari (iPhone).
2. Android: tap ⋮ → **Add to Home screen** / **Install app**.
   iPhone: tap Share → **Add to Home Screen**.
3. Open it from the home screen icon. It now works offline.

## Your data
Expenses and settings are stored in an on-device database (IndexedDB) on your phone, and the app asks the browser to protect it from automatic cleanup. Data from older versions is moved over automatically the first time you open the app. Clearing the browser's site data or uninstalling the app deletes them, so export a CSV backup now and then. Use **Full backup** to move everything to a new phone. The PIN is never written to the backup file, so set it again after restoring. Receipt photos are included in the full backup.

## Run locally
No build step. Serve the folder with any static server, for example:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## For developers
The app has no build step. The developer tools are optional: `npm ci`, then `npm run verify` runs the checks, the specs and the browser tests. `AGENTS.md` has the project rules for any coding agent (Codex, Cursor, Copilot, Claude Code and others), `openspec/specs/` describes how the app behaves, and `.agents/skills/` has the project's skills.
