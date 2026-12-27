## Context
Repeats add entries by themselves. The bank SMS for the same payment comes separately, sometimes a few days earlier or later, and the app only compares SMS texts with each other.

## Goals / Non-Goals
**Goals:** totals the person can trust, with no extra steps on a normal day.
**Non-Goals:** merging or deleting entries automatically, warning on entries typed by hand, matching payments with different amounts, taking yearly expenses off "Safe per day" (the app can't tell whether one was already paid).

## Decisions
- Warn, never block. Two ₹20 teas on one day are normal.
- Same amount and same direction (money in or out) is a match. The type is not compared, because a SIP repeat is a saving while its SMS often reads as an expense.
- An entry matches on the same day. One made by a monthly repeat matches up to 3 days either way, because banks debit late around weekends. A monthly repeat due within 3 days also matches.
- Only repeating expenses are taken off "Safe per day". Savings and transfers are not spending.
- The search total replaces the month's line while searching, because search looks in every month.

## Risks / Trade-offs
- [Two different payments of the same amount on one day give a warning] → It is one line, and Save works as before.
- [A bill whose amount changes each month is not matched] → Accepted. Guessing would warn too often.
