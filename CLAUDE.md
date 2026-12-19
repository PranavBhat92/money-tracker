# CLAUDE.md

Single-page tool (`index.html`, no build step) served by GitHub Pages from `main`. It signs in with Google Identity Services and reads and writes the owner's **Money Tracker** sheet through the Sheets API. `README.md` explains what it does.

## Rules

- **The sheet's design lives in the private repo `money-yoga-bot` (its CLAUDE.md).** The Ledger and Summary formula tabs work out every balance; this page reads Ledger and never writes formula tabs.
- **Writes are values only**, plus the number format of the cells written. Never send `setDataValidation`, `updateTable`, or anything that touches formulas, dropdowns or other columns. Re-read the sheet before every change.
- **Columns are checked by position** on Entries (A–I) and Recurring (A–F). Keep `need()` in sync if the sheet changes.
- **This repo is public.** No sheet IDs, real names, phone numbers, amounts or the owner's email. Tests use made-up people (Lokesh Nair, Druvesh). The Google client ID is public by design.
- **Never change `hatha-tools` or `hatha-teaching`.** The sign-in pattern is copied from hatha-tools' HY Tracker, not shared.
- Every behaviour change needs a check in `tests/page.test.js`, and `npm test` must pass before pushing.
- Ask the owner before writing to the live sheet, including test rows.
