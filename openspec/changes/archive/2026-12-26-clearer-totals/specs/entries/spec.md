## ADDED Requirements

### Requirement: Search shows a total
While searching, Activity SHALL show how many entries match in all months and what they add up to, with spending, income, savings and transfers kept apart. Without a search it shows the month or year as before.

#### Scenario: One shop over several months
- **WHEN** there are Swiggy expenses of ₹400 in October, ₹350 in November and ₹500 in December 2026, and the person searches for "swiggy"
- **THEN** Activity shows 3 entries and ₹1,250 spent

#### Scenario: Expense and income match
- **WHEN** the search matches a ₹100 expense and a ₹900 income
- **THEN** Activity shows ₹100 spent and ₹900 income, not ₹1,000

#### Scenario: Search cleared
- **WHEN** the person clears the search
- **THEN** Activity shows the month's total again
