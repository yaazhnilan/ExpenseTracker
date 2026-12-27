## Context
Each window keeps all entries in memory and used to save by replacing the whole store with its own copy, so an older window erased newer entries.

## Goals / Non-Goals
**Goals:** no entry lost with two windows open; no way around the PIN wait; files can't break or script the app.
**Non-Goals:** merging two edits of the same entry (the last save wins), encryption.

## Decisions
- Save only the entries and settings this window changed since it last read or saved them, in one database transaction. A failed save is tried again with the next one.
- After a save, tell other windows with a BroadcastChannel (stays on the phone). They read the data again. A window also reads again when it comes to the front, because phones pause hidden windows. Repeats are added only after that, so two windows don't both add them.
- Keep the wrong-PIN count and the wait in localStorage. A wait longer than 30 seconds means the clock was moved, and is ignored.
- Add a last CSV column, `counts for`. Files without it import as before.
- Escape ids and types where they are shown, and give an entry with an unknown type the type expense.

## Risks / Trade-offs
- [An entry open for editing is deleted in the other window] → Saving says so and changes nothing.
