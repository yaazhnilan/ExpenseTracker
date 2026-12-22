## Why
The owner wants the app to be as simple as possible. The 80C tax tracker and the loan calculator are extra tools, not part of tracking expenses.

## What Changes
- **BREAKING**: Tax saving (80C) is gone: the row and page in Settings, the card in Plan and the tip in Insights.
- **BREAKING**: The loan calculator is gone from the loan form: the "What if I prepay" box and the live payoff result.
- The list of loans in Plan stays, with what is left, the EMI and the payoff date, because Net worth subtracts those loans.
- The saving categories (PPF / EPF, ELSS and so on) stay, because entries use them.

Data already in the app: entries, loans and everything else are untouched. Saved 80C settings stay in storage, unused and unseen. Old backups still restore.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `planning`: the loan form only records a loan.
- `data-safety`: says what happens to old 80C settings.

## Impact
`app.js`, `index.html`, `README.md`, unused styles in `styles.css`, the app version in `sw.js`, and the tests.
