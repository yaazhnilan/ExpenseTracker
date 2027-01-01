## Why
A repeat can be paused today, but only with a checkbox at the bottom of its edit form in Settings → Recurring. It is easy to miss. An entry that repeats offers only Never, Daily, Weekly and Monthly, so stopping looks like the only choice.

There is also a bug: changing how often a paused repeat runs, from one of its entries, turns it back on and adds entries for the whole time it was paused.

## What Changes
- Settings → Recurring: every repeat gets a Pause button on its row, and a paused one gets Resume. One tap, with Undo after pausing.
- An entry that repeats: a Pause button under Repeat, and Resume when it is paused. The text there says when a repeat is paused.
- Resuming continues from the next date, today included. The time it was paused is never filled in, as now.
- Bug fix: a paused repeat stays paused when its frequency is changed from an entry.

It works for every repeat: expenses, savings, income and transfers. The checkbox in the edit form stays.

Data already in the app: nothing changes. Repeats paused today stay paused, and no entry is changed or removed.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `recurring`: pause and resume with one tap, from the list and from an entry; what resuming adds; a paused repeat stays paused when changed.

## Impact
`app.js`, `index.html`, `styles.css`, `README.md`, the app version in `sw.js`, and the tests.
