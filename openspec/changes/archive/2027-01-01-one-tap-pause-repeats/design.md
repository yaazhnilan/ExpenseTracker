## Context
Each repeat already stores a `paused` flag, which adding entries, upcoming bills, "safe per day" and the SMS check respect. The no-gap rule lives only in `buildRec`, which reads the edit form. Changing the frequency from an entry goes through `makeRule`, which drops `paused` and then back-fills.

## Goals / Non-Goals
**Goals:** reach the existing flag in one tap; one shared rule for resuming.

**Non-Goals:** pausing until a chosen date, skipping a single month, any new stored field.

## Decisions
- **A button on the row, not a swipe or long press.** It can be seen. The row is itself a button and buttons cannot nest, so the row becomes a container with two buttons side by side: the details and Pause/Resume. The button names the repeat for screen readers.
- **Pause from an entry takes effect at once,** and the form stays open. Waiting for Save would mix it with unsaved edits. Unsaved edits in the form are kept. The Undo message would sit behind the open form, so there Resume in the same spot does that job.
- **One resume function without the form.** It moves the last covered date to yesterday when older, keeping the weekday or day of month, then adds what is due today. `buildRec` uses it too, so the two cannot drift apart.
- **Undo clears the flag only.** The dates are untouched by pausing, so the next date is the same.
- **`makeRule` callers carry `paused` over** from the old repeat.
- Saving goes through `saveSettings` and `saveEntries`, so a second open window is safe.

## Risks / Trade-offs
- [Less room for the name at 390 px] → a compact button of at least 44 px to tap; check long names and ₹12,34,567 in light and dark.
- [Resume tapped by mistake on a due date adds an entry] → the message says what was added, and the entry can be deleted.
