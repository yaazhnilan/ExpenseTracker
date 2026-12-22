## ADDED Requirements

### Requirement: Old tax-saving settings are ignored
The app SHALL open data and backups that hold 80C tax-saving settings from an earlier version, keep every entry, and never show 80C tracking.

#### Scenario: Data from a version that tracked 80C
- **WHEN** saved data has 80C tracking on and a ₹5,000 PPF / EPF saving on 10 December 2026
- **THEN** the saving is still there, and no screen mentions 80C

#### Scenario: Old backup with 80C tracking on
- **WHEN** the person restores a backup that has 80C tracking on and a ₹5,000 budget
- **THEN** the budget is ₹5,000 and 80C tracking does not come back
