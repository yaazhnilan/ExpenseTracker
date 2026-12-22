## 1. Remove
- [x] 1.1 Remove the balance from the Home header, Home card, Settings, dialog, first open and restore
- [x] 1.2 Remove its styles, and keep the ones the salary card and amount field share

## 2. Test
- [x] 2.1 Old data with a balance: Home shows the spending and no balance
- [x] 2.2 First open asks for nothing
- [x] 2.3 Restore: colour and settings come back, a balance in an old backup is ignored
- [x] 2.4 Raise the version in `sw.js` and run `npm run verify`
