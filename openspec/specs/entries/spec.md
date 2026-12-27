# entries Specification

## Purpose
Recording money that moves: the four kinds of entry, what counts as spending, and how entries are changed or removed.

## Requirements

### Requirement: Four kinds of entry
Every entry SHALL be an expense, income, saving or transfer, with an amount above zero rounded to paise, a category and a date. Payment method, note and receipt photo are optional.

#### Scenario: Entry is kept
- **WHEN** the person saves an expense and closes the app
- **THEN** the same expense is there when the app opens again

### Requirement: Only expenses are spending
Totals for "spent" SHALL count expenses only. Savings and transfers MUST NOT count as spending or income.

#### Scenario: Saving and transfer in the same month
- **WHEN** a month has a ₹100 expense, a ₹5,000 saving and a ₹2,000 transfer
- **THEN** the month shows ₹100 spent

#### Scenario: Card bill entered as an expense
- **WHEN** the person adds an expense whose note or category looks like a credit card bill
- **THEN** the app offers to change it to a transfer, so card purchases are not counted twice

### Requirement: Delete can be undone
Deleting an entry SHALL offer Undo, and Undo SHALL bring back the same entry.

#### Scenario: Undo a delete
- **WHEN** the person deletes an entry and taps Undo
- **THEN** the entry is back in the list and in the database

### Requirement: Typed and imported text is shown as text
Notes, category names, merchant names, SMS text and everything else read from a backup or CSV file MUST be escaped wherever they are shown.

#### Scenario: Note containing HTML
- **WHEN** a note contains an HTML tag with a script
- **THEN** the note is displayed literally and nothing runs

#### Scenario: Backup file with hidden HTML
- **WHEN** the person restores a backup where someone put HTML with a script in an entry's id or type
- **THEN** the entry is added as data and nothing runs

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
