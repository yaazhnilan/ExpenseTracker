## ADDED Requirements

### Requirement: Plan shows goals, repeating entries and yearly expenses
Plan SHALL show savings goals, repeating entries and yearly expenses, and nothing else. It MUST NOT show net worth, assets or loans.

#### Scenario: Open Plan
- **WHEN** the person opens Plan
- **THEN** it shows Savings goals, Repeating and Yearly expenses, and no net worth or loans

## REMOVED Requirements

### Requirement: Loans go down by themselves
**Reason**: The loan list is gone, to keep the app simple.
**Migration**: Saved loans stay in storage and in backups. An EMI can be added as a monthly repeating expense.

### Requirement: The loan form only records a loan
**Reason**: The loan form is gone with the loan list and Net worth.
**Migration**: Saved loans stay in storage and in backups.
