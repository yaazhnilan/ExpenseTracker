## Context
The app has no server and must not send data itself. Chrome on Android can hand a file to another app through the share menu, but only right after a tap, and only for some file types.

## Goals / Non-Goals
**Goals:** get a backup off the phone in a few taps.
**Non-Goals:** automatic or cloud backups, encryption, changing what is in the file.

## Decisions
- Use the phone's share menu, not a Drive login. A login would need an outside service and an account.
- Share the same JSON content as a `.txt` file. MDN's list of shareable types has .txt but not .json. Restore already looks at the content, not only the name.
- Where files can't be shared, "Back up now" saves the file as before.
- If collecting photos takes so long that the tap no longer counts, offer a "Send" button that shares the file already made. Any other failure saves the file on the phone.

## Risks / Trade-offs
- [The app only knows the file was handed over, not that the upload finished] → The message says "handed over", not "saved in Drive".
- [The file is readable text] → As before. The person picks where it goes, and the PIN is never in it.
