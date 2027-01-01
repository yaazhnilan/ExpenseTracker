## 1. Pause and resume
- [ ] 1.1 Move the resume rule into one function used by the edit form too; verify with tests for rent resumed after its date and on its date, and the existing gap test
- [ ] 1.2 Add Pause and Resume to each row in Settings → Recurring, with Undo; test pausing, reopening later, and Undo
- [ ] 1.3 Add Pause and Resume to an entry that repeats, with text that says it is paused; test pausing from an entry and an entry that does not repeat
- [ ] 1.4 Keep a paused repeat paused when its frequency is changed from an entry; test weekly to daily adds nothing
- [ ] 1.5 Update the recurring line in `README.md`; verify it matches the app

## 2. Check
- [ ] 2.1 Look at the Recurring page and the entry form at phone size, in light and dark, with a long name and ₹12,34,567
- [ ] 2.2 Raise the version in `sw.js` and run `npm run verify`; all of it passes
