## ADDED Requirements

### Requirement: Old loans and assets are kept but not shown
The app SHALL open data and backups that hold loans, assets or net worth history from an earlier version, keep every entry, and never show them. It MUST keep them in storage and put them in new backups.

#### Scenario: Data from a version that tracked loans
- **WHEN** saved data has a ₹1,00,000 car loan, a ₹50,000 FD and a ₹5,000 EMI expense on 5 December 2026
- **THEN** the expense is still there, no screen shows the loan or the FD, and a new full backup has both

#### Scenario: Old backup with loans
- **WHEN** the person restores a backup with the same loan, FD and expense on a new phone
- **THEN** the expense is added, and the loan and the FD are stored but not shown
