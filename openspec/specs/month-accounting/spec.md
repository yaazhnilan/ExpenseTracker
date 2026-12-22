# month-accounting Specification

## Purpose
Deciding which month an entry belongs to, so a salary paid at the end of a month funds the month it is meant for.

## Requirements

### Requirement: Entries belong to the month of their date
An entry SHALL count for the calendar month of its date, unless it is income marked to count for the next month.

#### Scenario: Ordinary entry
- **WHEN** other income is dated 30 November
- **THEN** it counts for November

### Requirement: Month-end salary counts for next month
Salary-like income (salary, wage, payroll, stipend, pension) dated in the last 7 days of a month SHALL count for the next month by default. The entry keeps its real date.

#### Scenario: Salary on the 30th
- **WHEN** a salary is added with the date 30 November
- **THEN** its date stays 30 November and it counts for December

#### Scenario: Salary on the 1st
- **WHEN** a salary is added with the date 1 December
- **THEN** it counts for December

#### Scenario: Person chooses otherwise
- **WHEN** the person picks a month under "Counts for"
- **THEN** that choice is used instead of the default
