## ADDED Requirements

### Requirement: Pause and resume with one tap
The list of repeats SHALL offer Pause on each active repeat and Resume on each paused one. An entry that belongs to a repeat SHALL offer the same. Pausing from the list SHALL offer Undo. Pausing MUST NOT change entries already added.

#### Scenario: Paused from the list
- **WHEN** a ₹649 Netflix repeat is paused from the list on 15 December and the app opens on 10 January
- **THEN** it is shown as paused, no entry is added for it, and its earlier entries stay

#### Scenario: Pause is undone
- **WHEN** the person pauses the Netflix repeat and taps Undo
- **THEN** it is active again with the same next date as before

#### Scenario: Paused from an entry
- **WHEN** the person opens a ₹649 Netflix entry that repeats and taps Pause
- **THEN** the repeat is paused, the entry itself is unchanged, and the form says the repeat is paused and offers Resume

#### Scenario: Entry that does not repeat
- **WHEN** the person opens an entry that belongs to no repeat
- **THEN** neither Pause nor Resume is offered

### Requirement: Resuming does not fill the gap
Resuming a repeat SHALL continue from its next date, today included, and MUST NOT add entries for dates that passed while it was paused.

#### Scenario: Resumed after the date has passed
- **WHEN** a ₹12,000 rent repeat on day 5, paused since October, is resumed on 15 December
- **THEN** nothing is added for November or December, and the next entry is on 5 January

#### Scenario: Resumed on the day it is due
- **WHEN** the same rent repeat is resumed on 5 December
- **THEN** one entry dated 5 December is added

### Requirement: A paused repeat stays paused when it is changed
Changing the amount, details or frequency of a paused repeat from one of its entries MUST leave it paused and MUST NOT add entries.

#### Scenario: Frequency of a paused repeat is changed
- **WHEN** a weekly repeat paused since 3 November is changed to daily from its entry on 15 December
- **THEN** it is a paused daily repeat and no entries are added
