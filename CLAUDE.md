# CLAUDE.md

Single-page tool (`index.html`, no build step) served by GitHub Pages from `main`. It signs in with Google Identity Services and reads and writes the owner's **Money Tracker** sheet through the Sheets API. `README.md` explains what it does.

## Rules

- **The sheet's design is described below** (moved here from the retired Telegram bot repo `money-yoga-bot`, archived Dec 2026). The Ledger and Summary formula tabs work out every balance; this page reads Ledger and never writes formula tabs.
- **Writes are values only**, plus the number format of the cells written. Never send `setDataValidation`, `updateTable`, or anything that touches formulas, dropdowns or other columns. Re-read the sheet before every change.
- **Columns are checked by position** on Entries (A–I) and Recurring (A–F). Keep `need()` in sync if the sheet changes.
- **This repo is public.** No sheet IDs, real names, phone numbers, amounts or the owner's email. Tests use made-up people (Lokesh Nair, Druvesh). The Google client ID is public by design.
- **Never change `hatha-tools` or `hatha-teaching`.** The sign-in pattern is copied from hatha-tools' HY Tracker, not shared.
- Every behaviour change needs a check in `tests/page.test.js`, and `npm test` must pass before pushing.
- Ask the owner before writing to the live sheet, including test rows.

## Money Tracker sheet

Settings: locale en_GB, time zone Asia/Kolkata, currency format `₹#,##0;-₹#,##0;"-"`, dates as `d mmm yyyy`. Every tab is plain Sheets formulas: no Apps Script runs on this sheet since the Telegram bot was retired (Dec 2026).

- **Sign rule.** For each entry, `amount × sign`. A positive balance means they owe the owner.

| Type | Sign |
|---|---|
| They owe me | +1 |
| I paid them | +1 |
| They paid me | −1 |
| I owe them | −1 |

  Any other Type text counts as 0, so write these words exactly.
- **People:** Name, Aliases, Notes, Phone. Summary matches on Name, so entries must use it exactly.
  - The page finds Phone **by header name** and adds the header itself when the first number is saved. Numbers are text like `+91…`.
- **Recurring:** Person, Category, Amount (₹), First due date, End date (blank = ongoing), Notes.
  - Ledger posts each row monthly from the first due date using `EDATE`. No trigger is involved.
  - Electricity varies month to month, so it is not recurring: it's added as a charge.
  - To change an amount, set an End date on the old row and add a new row.
- **Entries:** Logged at, Date, Person, Type, Category, Amount (₹), Note, Source, Telegram id.
  - Ledger uses the date part of Logged at when Date is blank, so write Logged at as a real date and time.
  - Old rows have Source `Telegram` and a Telegram update id. This page writes Source `Web` and a `web-…` id in the Telegram id column, which its undo uses. Keep the column and its header.
  - Person and Type have dropdowns. Never rewrite them (see Lessons).
  - Payments are lump sums. They are never allocated to particular charges. A WhatsApp message names the amount left after a payment after a charge only when it equals that charge exactly.
  - Rent a tenant sends to someone else at the owner's request is still entered as "They paid me", which is what clears it.
- **Ledger** (protected, warning only): one array formula in **A1**. It stacks Entries and the expanded Recurring rows, keeps rows dated up to today, and sorts them by date.
  - Output columns: Date, Person, Category, Detail, Amount (₹) (signed), Source. For Entries rows, Source holds the Type.
  - The formula must stay wrapped in `ARRAYFORMULA`. Without it, the array maths returns only one row.
- **Summary** (protected, warning only): 7 columns, each a header formula `={"Header"; MAP(People…, LAMBDA(p, …))}` on Ledger, where the month starts on the 1st:
  - Person, Owes now, Carried in (before this month), Charged this month, Paid this month, Last paid on, Last paid ₹.
  - Last paid looks for Ledger rows whose Source is "They paid me".
  - Code reads Summary **by header name**. Renaming a header breaks it.
- **Statement:** B1 holds a person and B2 a "from" date (yellow input cells). An array formula in A4 builds Date, For, Detail, Charged, Paid, Balance, starting with a "Brought forward" row and a running total from `SCAN`. Used when a tenant disputes an amount.

## Lessons learned (don't repeat these)

- **Never rewrite data validation or table column properties through the Sheets API** (`setDataValidation`, `updateTable` `columnProperties`). The API has no multi-select field, so a rewrite silently turns multi-select off. If a dropdown list must change, give the owner the click steps: a cell's dropdown → pencil (Edit) → Advanced options.
- **The Sheets API rejects locale `en_IN`.** The sheet uses en_GB, and dates are day/month.
- **A `₹#,##0.##` format leaves a trailing dot** (₹1,500.). Use `₹#,##0`.
- **Use `IFERROR(…, none)` around array results** so empty sheets show blank instead of `#N/A`.
- **Keep it simple.** The owner removed an electricity meter-reading feature as overcomplicated: bills are just typed amounts. The Ledger protection note still mentions "Meters"; that tab is gone.
- **Tenants never see the tracker,** and nothing should be shared with them automatically.
