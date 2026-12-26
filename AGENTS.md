# Expense Tracker

Instructions for every coding agent. This is the only copy: other tools' files point here, so change the rules here.

A personal expense tracker (PWA) for one person in India. Plain HTML, CSS and JavaScript: no build step, no runtime dependencies. GitHub Pages serves this repository as it is, so whatever reaches the default branch, `claude/project-thread-guntfr`, is live on the owner's phone. `main` is old; ignore it.

## Files
- `index.html`: all markup and dialogs. `styles.css`: all styles, light and dark.
- `app.js`: the app, in sections marked `// ---------- name ----------`. Search for the section, don't read the whole file.
- `db.js`: IndexedDB wrapper. `sms.js`: bank SMS parser, a pure function. `sw.js`: offline cache and app version.
- `openspec/specs/`: how the app behaves today. Read the matching spec before changing behaviour.
- `tests/`: the specs checked in a real browser with Playwright: `app` (one per spec), `entries` (add, edit, search), `plan` (budget, goals, repeats), `settings` (categories, PIN, backup, SMS review), `safety` (two windows, failed saves, lock, changed files), `extras` (tips, fingerprint, report), `restore`, `sms` (parser). `helpers.mjs` opens the app. `package.json` is for developer tools only.

## Commands
- `npm ci` once. It installs the tools and turns on the git hooks: fast checks on commit, everything on push.
- `npm run verify`: checks, specs and tests, under a minute. Run it before every push. If Chromium is missing, run `npx playwright install chromium`.
- `npm run check`: one-second checks. Run it after editing app files.
- `npx openspec <command>`: the OpenSpec CLI. The skills write it as `openspec`.
- `npm test`, or one test: `node --test --test-name-pattern='backup' tests/app.test.mjs`
- `npm run shots`: phone screenshots of every tab into `.shots/`. `npm start`: http://localhost:8000

## How to work
- New feature or changed behaviour: plan it with OpenSpec first (`openspec-propose`), then build (`openspec-apply-change`), then archive (`openspec-archive-change`) so the specs stay true.
- Bug fix, wording or styling that leaves the specs true: just do it, with a test for the bug.
- The owner usually reads replies on a phone. Lead with the result, keep it short, and answer in the language they wrote in.

## Skills
Step-by-step instructions in `.agents/skills/<name>/SKILL.md`. If your tool doesn't load them by itself, open the file when the task matches.
- `openspec-propose`, `openspec-apply-change`, `openspec-archive-change`: plan, build and finish a change. `openspec` covers everything else about OpenSpec.
- `verify-app`: check how a change looks, at phone size, in light and dark.
- `add-sms-format`: read a bank SMS the app misses or gets wrong.
- `release-app`: put a finished change on the owner's phone.

## Rules that protect the owner's money data
- The app can be open in two windows. Save with `saveEntries` and `saveSettings`, which write only what changed; never replace the whole store.
- Never lose data. New settings go in `DEFAULT_SETTINGS` with a safe default. Changing a stored shape needs a migration in `loadData` and a test with old data.
- A new setting that should survive a new phone must also be merged in `restoreJSON`, or restoring a backup silently drops it.
- Only `type === 'expense'` is spending. Savings and transfers never are.
- Group by month with `monthOf(e)` or `inKey(e, key)`, not `e.date`, because salaries can count for the next month.
- Dates are local `YYYY-MM-DD` strings. Use `today()` and `isoOf()`. `toISOString()` gives yesterday before 5:30 in the morning in India.
- Round sums with `round2` and show money with `fmt`.
- Put user text into HTML only through `esc()`.
- Nothing leaves the phone: no analytics, no external APIs, no new CDN scripts.
- Never commit real SMS texts, account numbers, amounts or backups. The repository is public. Make up sample data.

## Every change to app files
Raise `CACHE` in `sw.js` by one (`expenses-v26` to `expenses-v27`), and add new files to `FILES` there. Without this the phone doesn't show "A new version is ready", and new files are missing offline.
