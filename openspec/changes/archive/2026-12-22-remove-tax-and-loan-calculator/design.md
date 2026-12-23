## Context
80C tracking touches Settings, Plan, Insights, the defaults and restore. The loan calculator lives inside the loan form. The loan list and Net worth share its balance and payoff maths.

## Goals / Non-Goals
**Goals:** remove both tools from the screens, and keep all data safe.
**Non-Goals:** removing the loan list, Net worth or any category.

## Decisions
- Keep the loan list. Without it, Net worth would leave out what is owed and jump up.
- Keep the payoff maths, because the loan list shows the payoff date and warns when an EMI is too small.
- Leave saved 80C settings in storage instead of deleting them, as was done for the bank balance. Restore skips them.

## Risks / Trade-offs
- [Someone who tracked 80C loses the total] → The entries behind it stay, and the saved settings are still there if the owner changes their mind.
