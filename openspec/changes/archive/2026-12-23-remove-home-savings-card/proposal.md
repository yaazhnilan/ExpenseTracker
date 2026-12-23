## Why
Home and Insights show the same Savings card. The owner wants the app to be as simple as possible, so one is enough.

## What Changes
- The Savings card leaves Home. It stays in Insights, unchanged.
- The savings rate at the top of Home and the "Save more" tips stay.

Data already in the app: nothing changes. All savings entries stay.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `insights`: the Savings card is shown only there.

## Impact
`app.js`, `index.html`, the app version in `sw.js`, and the tests.
