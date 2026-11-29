# Expense Tracker

A simple, offline expense tracker for your phone. It's a small web app (PWA) that you add to your home screen. It works without internet, and all data stays on your phone.

## Features
- Add, edit and delete expenses and income (amount, category, payment method, date, note)
- Monthly total spent, income, and what's left
- Monthly budget with a progress bar, an 80% heads-up, and an over-budget warning
- Daily spending chart, plus breakdowns by category and payment method (Cash, UPI, Card)
- Custom expense categories with your own emoji
- Search across all months
- Recurring monthly entries (rent, subscriptions, salary), added automatically on the right day
- 4-digit PIN lock, asked on open and after a minute in the background
- 6-month spending trend
- Duplicate an entry, and undo a delete
- Light, dark or automatic theme (⚙︎ Settings)
- Move between months with ‹ and ›
- Works fully offline after the first visit
- Back up by exporting a CSV, and restore by importing it (duplicates are skipped)

## Install on your phone
1. Open the app's GitHub Pages link in Chrome (Android) or Safari (iPhone).
2. Android: tap ⋮ → **Add to Home screen** / **Install app**.
   iPhone: tap Share → **Add to Home Screen**.
3. Open it from the home screen icon. It now works offline.

## Your data
Expenses and settings are stored in an on-device database (IndexedDB) on your phone, and the app asks the browser to protect it from automatic cleanup. Data from older versions is moved over automatically the first time you open the app. Clearing the browser's site data or uninstalling the app deletes them, so export a CSV backup now and then. The CSV holds your entries; recurring rules, budget, categories and PIN are settings and need to be set again on a new phone.

## Run locally
No build step. Serve the folder with any static server, for example:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.
