## Why
The owner wants the app to be as simple as possible. Insights can show ten cards for one month, and Net worth is only right if every asset is updated by hand.

## What Changes
- **BREAKING**: Five cards leave Insights: "Needs, wants and savings" (50/30/20), "By day of week", "Top places", "How you paid" and "Worth knowing".
- Insights keeps the four totals, spending pace, where it went, the last 6 months (or month by month for a year), category limits, savings and the PDF report.
- **BREAKING**: Net worth and the list of loans leave Plan. Plan keeps goals, repeating entries and yearly expenses.
- Need or Want stays on each category, because the "Save more" tips on Home use it.

Data already in the app: every entry stays, including EMIs and repeating entries. Saved loans, assets and net worth history stay in storage and in backups, unseen, so nothing is lost if the owner wants them back. Old backups still restore.

## Capabilities

### New Capabilities
- `insights`: which cards Insights shows.

### Modified Capabilities
- `planning`: loans are no longer tracked; says what Plan shows.
- `data-safety`: says what happens to saved loans and assets.

## Impact
`app.js`, `index.html`, `README.md`, unused styles in `styles.css`, the app version in `sw.js`, and the tests.
