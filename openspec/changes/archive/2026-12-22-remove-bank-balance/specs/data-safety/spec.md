## ADDED Requirements

### Requirement: Restore brings settings back
Restoring a full backup SHALL bring back the settings in it, including the app colour and theme. A setting the backup does not have MUST stay as it is on the phone.

#### Scenario: New phone
- **WHEN** the person restores a backup with the Plum colour and the dark theme on a new phone
- **THEN** the app is Plum and dark

#### Scenario: Old backup without a colour
- **WHEN** the phone uses Teal and the person restores a backup that has a ₹5,000 budget and no colour
- **THEN** the budget is ₹5,000 and the app stays Teal

### Requirement: An old bank balance is ignored
The app SHALL open data and backups that hold a bank balance from an earlier version, keep every entry, and never show or ask for the balance.

#### Scenario: Data from a version that tracked the bank
- **WHEN** saved data has a ₹10,000 bank balance and a ₹500 expense in December 2026
- **THEN** Home shows ₹500 spent, and no bank balance

#### Scenario: First open
- **WHEN** a new person opens the app
- **THEN** it opens on Home without asking for anything
