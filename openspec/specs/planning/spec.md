# planning Specification

## Purpose
Turning entries into guidance: what is safe to spend, how much is being saved, and where loans stand.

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

### Requirement: Loans go down by themselves
A loan's balance SHALL fall each month by the EMI minus that month's interest. If the EMI does not cover the interest, there is no payoff date.

#### Scenario: One EMI
- **WHEN** a ₹1,00,000 loan at 12% a year has a ₹5,000 EMI and one month passes
- **THEN** the balance is ₹96,000

#### Scenario: EMI too small
- **WHEN** the EMI is ₹900 on the same loan
- **THEN** the app reports that it cannot be paid off

### Requirement: The loan form only records a loan
The loan form SHALL ask for the name, icon, balance, interest rate and EMI, and nothing else. It MUST NOT offer a prepayment or payoff calculator. A saved loan SHALL still count as money owed in Net worth.

#### Scenario: Add a loan
- **WHEN** the person adds a ₹1,00,000 loan at 12% a year with a ₹5,000 EMI
- **THEN** Plan lists it with ₹1,00,000 left, Net worth shows ₹1,00,000 owed, and the form has no calculator
