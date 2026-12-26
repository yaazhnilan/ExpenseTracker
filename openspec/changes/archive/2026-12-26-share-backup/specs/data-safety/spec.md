## ADDED Requirements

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
