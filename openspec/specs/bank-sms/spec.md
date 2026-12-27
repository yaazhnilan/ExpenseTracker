# bank-sms Specification

## Purpose
Turning bank, card, UPI and wallet messages into draft entries on the phone, without sending them anywhere.

## Requirements

### Requirement: Payment messages become drafts
A message shared, linked or opened from an automation SHALL become a draft with its amount, type, date, merchant and method where the message has them. It MUST NOT become an entry until the person saves it.

#### Scenario: UPI payment link
- **WHEN** the app opens from a link carrying a ₹250 UPI payment message
- **THEN** a review form opens with ₹250 filled in and no entry exists yet

### Requirement: Messages that are not payments are ignored
One-time passwords, bill reminders, offers and ordinary messages MUST NOT become drafts.

#### Scenario: OTP mentioning an amount
- **WHEN** the message is an OTP for a ₹500 purchase
- **THEN** no draft is made

### Requirement: Cash withdrawals and card bills are transfers
ATM withdrawals and credit card bill payments SHALL be read as transfers.

#### Scenario: ATM withdrawal
- **WHEN** the message says ₹2,000 was withdrawn at an ATM
- **THEN** the draft is a transfer in "Cash withdrawal"

### Requirement: The same message is not added twice
A shared or linked message that was already saved or dismissed SHALL be refused. A pasted one SHALL show a warning.

#### Scenario: Same SMS shared again
- **WHEN** a message that was already saved is shared again
- **THEN** the app says it was already added and makes no draft

### Requirement: Categories are learned
The app SHALL reuse the category the person last chose for a merchant, and otherwise guess only from categories they have.

#### Scenario: Known merchant
- **WHEN** the person saved an SMS from a merchant under Food
- **THEN** the next SMS from that merchant starts with Food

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
