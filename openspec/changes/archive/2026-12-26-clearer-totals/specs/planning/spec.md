## MODIFIED Requirements

### Requirement: Safe to spend per day
For the current month the app SHALL take what is left of the budget, subtract the repeating expenses still to come this month, divide by the days left, today included, and never go below zero. Without a budget it uses 80% of income. Without either, nothing is shown. Paused repeats, savings and transfers MUST NOT be subtracted. With a budget, Home SHALL show the amount still to come.

#### Scenario: Budget set
- **WHEN** the budget is ₹17,000, nothing is spent and it is 15 December
- **THEN** ₹1,000 a day is safe to spend

#### Scenario: Over budget
- **WHEN** spending is above the budget
- **THEN** ₹0 a day is safe to spend

#### Scenario: Rent still to come
- **WHEN** the budget is ₹30,000, ₹8,000 is spent, it is 15 December 2026, and repeats will add ₹12,000 rent and a ₹5,000 SIP on 28 December
- **THEN** ₹588 a day is safe to spend, and Home shows ₹12,000 still to come

#### Scenario: Daily repeat
- **WHEN** the budget is ₹17,000, nothing else is spent, it is 15 December 2026 and a ₹100 daily repeat last ran on 15 December
- **THEN** its ₹1,600 for 16 to 31 December is subtracted
