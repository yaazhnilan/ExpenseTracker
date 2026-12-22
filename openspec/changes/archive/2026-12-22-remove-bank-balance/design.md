## Context
The bank balance touches the Home header, a Home card, Settings, a dialog, first open and restore. Stored settings on the owner's phone may hold a balance.

## Goals / Non-Goals
**Goals:** remove every trace from the screens, and keep all data safe.
**Non-Goals:** removing bank SMS, Net worth or anything else.

## Decisions
- Leave the old saved balance in storage instead of deleting it. Nothing reads it, no migration can go wrong, and it is still there if the owner changes their mind.
- Restore skips the balance, so new phones start clean.
- Put nothing in its place. The Home header already has a layout for "no balance", so that becomes the only one.

## Risks / Trade-offs
- [Someone who used the balance loses that figure] → The owner asked for this. Net worth can hold a bank amount.
