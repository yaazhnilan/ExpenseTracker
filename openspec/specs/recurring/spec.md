# recurring Specification

## Purpose
Entries that repeat daily, weekly or monthly and add themselves, including any missed while the app was closed.

## Requirements

### Requirement: Due entries add themselves once
When the app opens or returns to the foreground, it SHALL add every entry that has come due since the last one, and MUST NOT add the same date twice. After a very long gap, one daily or weekly repeat adds at most 400 entries at a time.

#### Scenario: App closed for months
- **WHEN** a monthly repeat last ran in January and the app opens on 30 April
- **THEN** February, March and April are added, and opening the app again adds nothing

#### Scenario: Weekly repeat
- **WHEN** a weekly repeat last ran on 1 December and the app opens on 15 December
- **THEN** entries for 8 and 15 December are added

### Requirement: Short months use the last day
A monthly repeat on a day the month does not have SHALL use the last day of that month.

#### Scenario: Day 31 in February
- **WHEN** a repeat on day 31 reaches February 2026
- **THEN** its entry is dated 28 February

### Requirement: Paused repeats add nothing
A paused repeat MUST NOT add entries.

#### Scenario: Paused daily repeat
- **WHEN** the app opens two weeks after a daily repeat was paused
- **THEN** no entries are added for it

### Requirement: Changing a repeat leaves history alone
Changing or stopping a repeat from an entry SHALL affect future entries only.

#### Scenario: Repeat is stopped
- **WHEN** the person sets an entry's repeat to Never
- **THEN** no more entries are added and the ones already there stay
