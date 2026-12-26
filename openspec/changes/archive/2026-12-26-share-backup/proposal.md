## Why
"Back up now" only saves a file on the same phone. If the phone is lost, the backup is lost with it. Today the person has to find the file and copy it somewhere else by hand.

## What Changes
- "Back up now", on Home and in Settings, opens the phone's share menu with the backup file, so it can go straight to Drive, email or another app the person picks.
- "Save on this phone" keeps the old way.
- If the person closes the share menu, the backup does not count as done and the reminder stays.
- Restore also lets the person pick the shared file, which ends in .txt.

The app itself still sends nothing. The person picks where the file goes each time.

Data already in the app: nothing changes. Old .json backups restore as before.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `data-safety`: backing up can hand the file to another app, and what counts as backed up.

## Impact
`app.js`, `index.html`, `README.md`, the app version in `sw.js`, and the tests.
