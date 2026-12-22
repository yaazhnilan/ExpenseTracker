# bank-balance Specification

## Purpose
Keeping a running bank balance that matches the person's real account, starting from a figure they enter.

## Requirements

### Requirement: Entries move the balance as they move the real account
Starting from the entered balance, the app SHALL add income and subtract expenses, savings and transfers. Cash income, cash expenses, cash savings and transfers between the person's own accounts MUST NOT change it.

#### Scenario: Mixed entries
- **WHEN** the balance is ₹10,000 and the person adds a ₹100 UPI expense, a ₹50 cash expense and ₹5,000 UPI income
- **THEN** the balance is ₹14,900

### Requirement: Credit card spending leaves the bank when the bill is paid
With "Credit card" selected, card expenses MUST NOT change the balance; the bill, added as a transfer, does. With "Debit card" selected, card expenses SHALL reduce it at once.

#### Scenario: Credit card purchase and bill
- **WHEN** the person spends ₹700 by credit card and later adds a ₹700 credit card bill transfer
- **THEN** the balance drops by ₹700 once

### Requirement: The starting point decides what counts
With today's balance, only entries added after it was saved SHALL count. With an earlier date, every entry dated on or after that date SHALL count.

#### Scenario: Balance entered today
- **WHEN** a ₹500 expense already exists for today and the person enters a balance of ₹2,000
- **THEN** the balance is ₹2,000, and only later entries change it
