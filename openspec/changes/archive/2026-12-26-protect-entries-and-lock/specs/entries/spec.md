## MODIFIED Requirements

### Requirement: Typed and imported text is shown as text
Notes, category names, merchant names, SMS text and everything else read from a backup or CSV file MUST be escaped wherever they are shown.

#### Scenario: Note containing HTML
- **WHEN** a note contains an HTML tag with a script
- **THEN** the note is displayed literally and nothing runs

#### Scenario: Backup file with hidden HTML
- **WHEN** the person restores a backup where someone put HTML with a script in an entry's id or type
- **THEN** the entry is added as data and nothing runs
