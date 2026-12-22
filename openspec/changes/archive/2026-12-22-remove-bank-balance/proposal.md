## Why
The owner does not need the app to track a bank balance, or to ask for one, and wants the app to be as simple as possible.

## What Changes
- **BREAKING**: The bank balance is gone: the welcome question, the card on Home, the row in Settings and its form.
- Home always leads with what is left of the budget, or what was spent when there is no budget.
- Restoring a backup no longer brings a bank balance back. The app colour and other settings still come back.
- Adding entries from bank SMS and Net worth stay as they are.

Data already in the app: entries, budgets and everything else are untouched. A balance saved earlier stays in storage, unused and unseen. Old backups still restore.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bank-balance`: removed completely.
- `data-safety`: restoring brings settings back, and says what happens to an old bank balance.

## Impact
`app.js`, `index.html`, `styles.css`, the app version in `sw.js`, and the tests.
