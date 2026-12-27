## ADDED Requirements

### Requirement: Two open windows keep each other's data
When the app is open in more than one window, saving in one MUST NOT remove or undo what was saved in another. Each window SHALL show the other's changes.

#### Scenario: An entry added in each window
- **WHEN** the app is open in two windows, the person adds ₹10 in the first and then ₹20 in the second
- **THEN** both entries are stored and both windows show ₹30 spent

#### Scenario: Different settings changed
- **WHEN** the person sets a ₹5,000 budget in one window and the dark theme in the other
- **THEN** the budget and the theme are both kept

#### Scenario: A repeat comes due with two windows open
- **WHEN** a weekly repeat comes due on 22 December 2026 and the person opens one window and then the other
- **THEN** one entry is added for 22 December

### Requirement: CSV files keep the month and refuse impossible dates
A CSV export SHALL include the month an income counts for, and importing it SHALL bring that month back. Rows with a date that does not exist MUST be skipped. Files without the month SHALL still import.

#### Scenario: Salary at the end of a month
- **WHEN** a ₹50,000 salary dated 30 November 2026 counts for December, and the person exports a CSV and imports it on a new phone
- **THEN** the salary is dated 30 November and counts for December

#### Scenario: Impossible date
- **WHEN** a CSV has ₹5 on 2026-02-31 and ₹7 on 2026-12-12
- **THEN** only the ₹7 entry is added, and the app says one was skipped
