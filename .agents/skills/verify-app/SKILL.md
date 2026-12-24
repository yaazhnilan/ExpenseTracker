---
name: verify-app
description: Check a change in the running Expense Tracker at phone size, in light and dark. Use after changing index.html, styles.css or app.js, before saying a UI change is done, or when asked how the app looks.
---

# Verify the app

1. Run `npm run shots -- <tab>` for the tabs you touched: `home`, `activity`, `insights`, `plan`, `settings`, `add` (the add form). No names means all of them. The data is made up.
2. Open the images in `.shots/` and look at them. The tab bar shows up mid-page because these are full-page captures; that is not a bug. Check both light and dark for:
   - text that is cut off, overlaps or wraps badly at 390 px wide
   - long amounts such as ₹12,34,567
   - the + button or tab bar covering something
   - low contrast, and colours left over from an older theme
3. The script covers tabs only. For a dialog, a settings page or a flow, write a short script with `openApp` from `tests/helpers.mjs`, act as the person would, and take a screenshot. `now` sets the date, `seed` sets the data.
4. If the change has behaviour, not only looks, add a test to the matching file in `tests/`.
5. Fingerprint unlock, sharing from the SMS app, and installing to the home screen cannot be tested here. Ask the owner to try them on the phone.
