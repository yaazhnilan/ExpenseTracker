## ADDED Requirements

### Requirement: The loan form only records a loan
The loan form SHALL ask for the name, icon, balance, interest rate and EMI, and nothing else. It MUST NOT offer a prepayment or payoff calculator. A saved loan SHALL still count as money owed in Net worth.

#### Scenario: Add a loan
- **WHEN** the person adds a ₹1,00,000 loan at 12% a year with a ₹5,000 EMI
- **THEN** Plan lists it with ₹1,00,000 left, Net worth shows ₹1,00,000 owed, and the form has no calculator
