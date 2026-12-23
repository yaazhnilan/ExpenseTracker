## Context
Net worth subtracts the loans in the loan list, so the two go together. The Insights cards are each built by one function and share little.

## Goals / Non-Goals
**Goals:** fewer cards to scroll past, and all data safe.
**Non-Goals:** changing Home, "Save more", yearly expenses, goals or any category.

## Decisions
- Remove the cards instead of hiding them behind a setting. A setting is one more thing to understand.
- Keep loans, assets and net worth history in the defaults, in backups and in restore. Unlike the bank balance, these were typed in by hand over time, so a move to a new phone must not drop them.

## Risks / Trade-offs
- ["Worth knowing" also said when a yearly expense is due soon] → Plan still marks it as due this month or next month.
- ["Worth knowing" also warned about going over budget] → Home still shows "Over budget by".
