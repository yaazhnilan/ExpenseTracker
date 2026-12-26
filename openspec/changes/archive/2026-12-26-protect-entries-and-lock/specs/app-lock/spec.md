## MODIFIED Requirements

### Requirement: Wrong PINs slow down guessing
After five wrong PINs in a row the app SHALL refuse further tries for 30 seconds. Closing and opening the app MUST NOT shorten the wait or start the count again.

#### Scenario: Five wrong tries
- **WHEN** five wrong PINs are entered and then the right one straight away
- **THEN** the app stays locked until 30 seconds have passed

#### Scenario: App reopened during the wait
- **WHEN** five wrong PINs are entered, the app is closed and opened, and the right PIN is entered
- **THEN** the app stays locked until 30 seconds have passed since the fifth try

## ADDED Requirements

### Requirement: Changing the PIN never removes the lock
The current PIN SHALL keep working until a new one is set.

#### Scenario: Change started but not finished
- **WHEN** the person taps "Change" and leaves without setting a new PIN
- **THEN** the app still locks, with the old PIN
