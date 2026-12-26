## Why
Two numbers in the app can be wrong. Rent that a repeat already added counts twice when the bank SMS for it is saved too. "Safe per day" ignores repeating bills that are still to come this month, so it promises too much. And a search shows the matching entries but not what they add up to.

## What Changes
- While reviewing a bank SMS, the app warns when the same payment seems to be there already, or a repeat is about to add it. "Skip this SMS" drops the message. Save still works, because two equal payments can both be real.
- "Safe per day" takes off the repeating expenses still to come this month. Home shows how much that is.
- While searching, the line at the top of Activity shows how many entries match, in all months, and their total.

No new page, card or setting.

Data already in the app: nothing changes. No entry is changed or removed.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bank-sms`: a warning before the same payment is added twice.
- `planning`: safe to spend takes off repeating expenses still to come.
- `entries`: search shows a total.

## Impact
`app.js`, `styles.css`, `README.md`, the app version in `sw.js`, and the tests.
