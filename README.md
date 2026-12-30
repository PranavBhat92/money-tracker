# Money Tracker

A single web page for tracking money with tenants: electricity bills you pay for them, what they pay you, and a fixed monthly amount (rent). It reads and writes your **Money Tracker** Google Sheet directly after you sign in with Google. There's no server and no bot.

**Open it:** <https://pranavbhat92.github.io/money-tracker/>

## What it does

- **Who owes you.** For each person (from the People tab) it shows how much they owe right now, broken down as what was left after their last payment plus each charge since then. Nothing is ever sent automatically.
- **WhatsApp.** Prepares a message for one person. Tick the amounts to include (the next fixed amount is ticked when it's due within 14 days) and pick who each one should be sent to: *Me*, or *Someone else…* with a name you type. The message groups the amounts by who gets them, and you can edit it. **Open WhatsApp** opens that person's chat with the message filled in, and you press send there. **Copy message** copies the same text. Preparing a message never changes a balance: when someone has paid, whoever it went to, add it as *They paid me*.
- **Phone numbers.** Type a person's number once under **WhatsApp**. It's saved in your sheet's People tab, never in this repo. Without a number, WhatsApp asks you to pick the chat.
- **Add.** Pick who it's for, then *Electricity I paid*, *They paid me* or *Other charge*. Enter the amount (`350`, `1,200` and `1.2k` all work), the date (today by default) and an optional note.
- **Month view.** For one person and one month: the balance carried in, the fixed amount, every electricity entry, payments received, and the balance at month end. Use the arrows to move between months.
- **Fixed monthly amount.** Shows each person's rent. *Change a fixed amount* sets an End date on the old Recurring row and adds a new one.
- **Undo** reverses the last 20 things you did on this page, on this browser.

## Install as an app

It's a PWA, so it can be installed. On Android Chrome, use ⋮ → **Add to Home screen** / **Install app**. On iPhone Safari, use Share → **Add to Home Screen**. On Windows Chrome or Edge, click the install icon in the address bar. It opens in its own window, and the page loads even when you're offline, though you need internet to sign in and see your sheet. `sw.js` caches only the page and its icons, never any sheet data. When you change files that are listed in `sw.js`'s `PRECACHE`, bump `CACHE`.

## The sheet

The page uses the sheet as it already is, and finds it by name: a spreadsheet called `Money Tracker` in the `M Block House` folder (or anywhere in your Drive if it isn't there).

| Tab | How the page uses it |
|---|---|
| People | Names, from column A. Phone numbers in a `Phone` column, which the page adds after the last used column the first time you save a number |
| Entries | New rows: Logged at, Date, Person, Type, Category, Amount, Note, Source `Web`, and an id in the last column that Undo uses |
| Recurring | The fixed monthly amount (Category `Rent`) |
| Ledger | Read only. All balances come from this formula tab, so the page and the sheet always agree |

The page only writes cell values (plus date and ₹ formats on the cells it writes). It never changes formulas, dropdowns or other columns, and it re-reads the sheet before every change. Don't rename or move the headers on Entries or Recurring.

Types follow the sheet's sign rule: electricity and other charges are `They owe me` (+), payments are `They paid me` (−).

## Sign-in

It uses the client ID of the "Hatha Tools" Google Cloud project, which allows any page on `https://pranavbhat92.github.io`. So it's the same Google sign-in as HY Tracker and Form Maker, with no extra setup. The scope is Drive (which also covers the Sheets API). Only the test users on that Cloud project can sign in.

## Editing

Everything is in `index.html`, with no build step. `manifest.webmanifest`, `sw.js` and `icons/` make it installable. GitHub Pages serves the `main` branch.

## Tests

`npm install`, then `npm test`. This runs the page in a headless browser against a fake sheet held in memory, with made-up people, and checks the balances, adding, undo, month view, fixed-amount changes and WhatsApp messages.
