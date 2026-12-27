# app-lock Specification

## Purpose
An optional 4-digit PIN, with fingerprint or face unlock, that keeps casual snoopers out. It is not encryption.

## Requirements

### Requirement: Locked on open and after time away
With a PIN set, the app SHALL ask for it on opening and after being in the background for the chosen time (1 minute unless changed).

#### Scenario: App opened
- **WHEN** a PIN is set and the app opens
- **THEN** the lock screen covers the app until it is unlocked

### Requirement: Wrong PINs slow down guessing
After five wrong PINs in a row the app SHALL refuse further tries for 30 seconds. Closing and opening the app MUST NOT shorten the wait or start the count again.

#### Scenario: Five wrong tries
- **WHEN** five wrong PINs are entered and then the right one straight away
- **THEN** the app stays locked until 30 seconds have passed

#### Scenario: App reopened during the wait
- **WHEN** five wrong PINs are entered, the app is closed and opened, and the right PIN is entered
- **THEN** the app stays locked until 30 seconds have passed since the fifth try

### Requirement: The PIN is stored only as a salted hash
The PIN MUST NOT be stored or shown in readable form.

#### Scenario: PIN set
- **WHEN** the person sets a PIN
- **THEN** only its salted SHA-256 hash is stored

### Requirement: Changing the PIN never removes the lock
The current PIN SHALL keep working until a new one is set.

#### Scenario: Change started but not finished
- **WHEN** the person taps "Change" and leaves without setting a new PIN
- **THEN** the app still locks, with the old PIN
