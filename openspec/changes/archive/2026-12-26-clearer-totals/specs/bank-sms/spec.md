## ADDED Requirements

### Requirement: A payment that is already there gives a warning
While reviewing an SMS, the app SHALL warn when an entry with the same amount, in the same direction (money in or out), has the same date, or was made by a monthly repeat within 3 days of it. It SHALL also warn when a monthly repeat with that amount is due within 3 days. The person SHALL be able to skip the SMS or save it anyway.

#### Scenario: Rent already added by a repeat
- **WHEN** a monthly repeat added ₹12,000 rent on 5 December 2026 and the person reviews an SMS for ₹12,000 debited on 6 December
- **THEN** the review form says the rent of 5 December is already there

#### Scenario: Rent about to be added by a repeat
- **WHEN** a ₹12,000 rent repeat is due on 5 December 2026 and the person reviews an SMS for ₹12,000 debited on 3 December
- **THEN** the review form says the repeat will add it on 5 December

#### Scenario: Skipped
- **WHEN** the person taps "Skip this SMS" on that warning
- **THEN** no entry is added, the draft is gone, and the same SMS is refused later

#### Scenario: Saved anyway
- **WHEN** the person taps Save despite the warning
- **THEN** the entry is added

#### Scenario: Different payment
- **WHEN** the only ₹250 entry is an expense on 10 December 2026 and the person reviews an SMS for ₹250 debited on 14 December, or for ₹250 credited on 10 December
- **THEN** there is no warning
