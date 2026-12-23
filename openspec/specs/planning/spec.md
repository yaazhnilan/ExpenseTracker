# planning Specification

## Purpose
Turning entries into guidance: what is safe to spend, how much is being saved, and what is coming up.

## Requirements

### Requirement: Safe to spend per day
For the current month the app SHALL divide what is left of the budget by the days left, today included, and never go below zero. Without a budget it uses 80% of income. Without either, nothing is shown.

#### Scenario: Budget set
- **WHEN** the budget is ₹17,000, nothing is spent and it is 15 December
- **THEN** ₹1,000 a day is safe to spend

#### Scenario: Over budget
- **WHEN** spending is above the budget
- **THEN** ₹0 a day is safe to spend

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
