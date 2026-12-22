---
name: add-sms-format
description: Teach the app to read a bank, card, UPI or wallet SMS it misses or gets wrong. Use when the owner pastes a bank SMS, or says a payment message was not recognised or had the wrong amount, type, date, merchant or category.
---

# Add a bank SMS format

1. Make the message anonymous before it goes into any file: change names, account digits, reference numbers, amounts and balances, and keep the wording, punctuation and spacing exactly. The repository is public.
2. Add it to `READS` in `tests/sms.test.mjs` with what it should give, or to the "ignores" list if it is not a payment. Run `node --test tests/sms.test.mjs` and see it fail.
3. Fix `sms.js`. It works in this order:
   - `NOT_TXN`: OTPs, reminders and offers to ignore
   - `parseAmount`: skips balances, limits and dues
   - `DEBIT` and `CREDIT`: whichever comes first in the text decides the direction
   - `parseSMS`: method, then special kinds such as ATM, card bill, salary and SIP
   - `merchantOf`: the name, ended by `STOP`
   - `CAT_HINTS`: category guesses
   Prefer the smallest change to an existing pattern over a rule for one bank.
4. Run the file again. Every older format must still pass.
5. Raise the version in `sw.js`, then run `npm run verify`.
