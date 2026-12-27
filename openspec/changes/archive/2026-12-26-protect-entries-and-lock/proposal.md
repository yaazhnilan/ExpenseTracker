## Why
Checking the untested parts of the app turned up six bugs. The worst one loses entries: with the app open in two windows, saving in one wipes what was added in the other. The PIN lock also has two ways around it.

## What Changes
- Two open windows keep each other's entries and settings.
- Tapping "Change" on the PIN keeps the old PIN until a new one is set.
- The 30-second wait after five wrong PINs survives closing and reopening the app.
- A CSV export keeps the month a salary counts for.
- A CSV row with a date that doesn't exist, like 31 February, is skipped.
- Nothing inside a changed backup file can run as code.

Data already in the app: nothing changes. Old backups and old CSV files still open.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `data-safety`: two windows, and what a CSV file keeps and refuses.
- `app-lock`: changing the PIN, and the wait after wrong PINs.
- `entries`: imported text covers everything in a file, not only names and notes.

## Impact
`app.js`, `db.js`, `README.md`, the app version in `sw.js`, and the tests.
