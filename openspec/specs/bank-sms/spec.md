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
