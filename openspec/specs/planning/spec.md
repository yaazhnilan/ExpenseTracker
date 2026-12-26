# planning Specification

## Purpose
Turning entries into guidance: what is safe to spend, how much is being saved, and what is coming up.

## Requirements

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

### Requirement: Savings rate
The savings rate SHALL be income minus expenses, as a share of income. A month without income has no rate.

#### Scenario: Month with savings entries
- **WHEN** income is ₹50,000, expenses are ₹30,000 and ₹10,000 went to a SIP
- **THEN** the savings rate is 40%

### Requirement: Plan shows goals, repeating entries and yearly expenses
Plan SHALL show savings goals, repeating entries and yearly expenses, and nothing else. It MUST NOT show net worth, assets or loans.

#### Scenario: Open Plan
- **WHEN** the person opens Plan
- **THEN** it shows Savings goals, Repeating and Yearly expenses, and no net worth or loans
