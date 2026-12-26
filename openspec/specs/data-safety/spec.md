# data-safety Specification

## Purpose
Keeping the person's money data on their phone, safe across updates, and portable through backups.

## Requirements

### Requirement: Data stays on the phone
Entries, settings, SMS text and receipt photos SHALL be stored only on the device. The app MUST NOT send them over the network, and has no analytics.

#### Scenario: Using the app
- **WHEN** the person adds entries, photos and SMS messages
- **THEN** none of it leaves the phone unless they export or share it themselves

### Requirement: Updates keep old data working
A new version SHALL open data and backups from earlier versions without losing entries.

#### Scenario: New setting added
- **WHEN** a version adds a setting that saved data does not have
- **THEN** the app uses the default and leaves everything else as it was

### Requirement: Backups leave out the PIN
A full backup SHALL contain entries, settings and receipt photos. It MUST NOT contain the PIN or anything derived from it.

#### Scenario: Backup with a PIN set
- **WHEN** the person makes a full backup while the PIN is on
- **THEN** the file has no PIN hash or salt

### Requirement: Restore adds, never overwrites
Restoring SHALL add entries that are missing and skip ones already there. The current PIN is kept.

#### Scenario: Restore the same file twice
- **WHEN** the person restores the same backup twice
- **THEN** each entry exists once

### Requirement: Works offline
After the first visit the app SHALL open and work without a connection.

#### Scenario: No connection
- **WHEN** the phone is offline and the person opens the app
- **THEN** the app opens with all entries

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

### Requirement: Old tax-saving settings are ignored
The app SHALL open data and backups that hold 80C tax-saving settings from an earlier version, keep every entry, and never show 80C tracking.

#### Scenario: Data from a version that tracked 80C
- **WHEN** saved data has 80C tracking on and a ₹5,000 PPF / EPF saving on 10 December 2026
- **THEN** the saving is still there, and no screen mentions 80C

#### Scenario: Old backup with 80C tracking on
- **WHEN** the person restores a backup that has 80C tracking on and a ₹5,000 budget
- **THEN** the budget is ₹5,000 and 80C tracking does not come back

### Requirement: Old loans and assets are kept but not shown
The app SHALL open data and backups that hold loans, assets or net worth history from an earlier version, keep every entry, and never show them. It MUST keep them in storage and put them in new backups.

#### Scenario: Data from a version that tracked loans
- **WHEN** saved data has a ₹1,00,000 car loan, a ₹50,000 FD and a ₹5,000 EMI expense on 5 December 2026
- **THEN** the expense is still there, no screen shows the loan or the FD, and a new full backup has both

#### Scenario: Old backup with loans
- **WHEN** the person restores a backup with the same loan, FD and expense on a new phone
- **THEN** the expense is added, and the loan and the FD are stored but not shown

### Requirement: A backup can go straight to another app
Where the phone can share files, "Back up now" SHALL open the phone's share menu with the full backup file. Where it can't, or sharing fails, the app SHALL save the file on the phone. The person SHALL also be able to save the file on the phone without sharing.

#### Scenario: Send to another app
- **WHEN** the person has a ₹40 expense on 10 December 2026, taps "Back up now" on 15 December 2026 and picks an app
- **THEN** that app gets one file named expense-backup-2026-12-15.txt, and restoring it on a new phone brings the ₹40 expense back

#### Scenario: Sharing is not possible
- **WHEN** the phone can't share files, or sharing fails, and the person taps "Back up now"
- **THEN** the backup file is saved on the phone

#### Scenario: Getting the file ready took too long
- **WHEN** the phone refuses to open the share menu because too much time passed since the tap
- **THEN** the app offers a "Send" button that opens it with the same file

### Requirement: Only a finished backup counts
The app MUST NOT count a backup as done when the person closes the share menu without picking an app.

#### Scenario: Share menu closed
- **WHEN** the person has 5 entries and no backup, taps "Back up" on Home and closes the share menu
- **THEN** the reminder stays on Home and Settings still says there is no backup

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
