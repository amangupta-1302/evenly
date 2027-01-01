# Architecture

How the app is built, how its numbers are worked out, and the rules the code relies on. Commands are in [commands.md](commands.md).

## What it is

Evenly is a personal expense tracker for one person, with the monthly split with a roommate, card statements, and money lent to others.

- It is a Mac app that works fully offline. The website version and its login were removed on 31 Dec 2026.
- Expenses can also be added on the iPhone with a Shortcut, which sends them through iCloud Drive. Why it works this way: [add-from-iphone.md](add-from-iphone.md).
- Left out on purpose: a login for the roommate, budgets, reminders, and editing categories in the app.

## The parts

```
Evenly.app
  macapp/Evenly.swift       Touch ID, then the window (WKWebView)
        │ starts it, and stops it on quit
        ▼
  server/mac.ts             Node, on http://127.0.0.1:47815 only
        ├── /               the built screens (src/)
        └── /api            server/app.ts ─► validate.ts ─► repo.ts ─► Postgres, in the same process
                                                                          │
                          ~/Library/Application Support/Evenly/db  ◄──────┘
```

**Opening:** Touch ID → start the server → claim the port → copy the data to `backups/` (once a day, newest 14 kept) → start Postgres → run new migrations → print the address → the window loads it.

**From the iPhone:** once the screens have loaded, and again on Reload or when the window is shown, they send `POST /api/phone`. `server/phone.ts` adds each file in `iCloud Drive/Shortcuts/Evenly/new`, deletes it, and writes `lists.json` beside that folder for the phone to choose from. What can't be added stays in the folder and is listed above every screen.

**Quitting:** the window closes the server's input, and the server closes the database before it exits. This also works if the window crashes.

**Building:** `scripts/build_mac.sh` packs the screens, the server, the migrations and the Postgres engine into the app. The data is never inside it.

The `@netlify/*` packages are only the local database. Nothing is deployed.

## Where things are

| Path | What |
|---|---|
| `src/shared/calc.ts` | Every formula. The screens and the server's validation both use it |
| `src/shared/types.ts` | The shape of all the data |
| `src/shared/lists.ts` | Categories and their colours, and the colours cards take in turn |
| `src/App.tsx` | Loads the data, saves changes, and picks the screen |
| `src/screens/` | One file per screen, plus `forms.tsx` for the add and edit forms |
| `src/components/` | Shared pieces: table with filters, yellow entry cell, dialog, donut chart |
| `src/styles.css`, `src/theme.ts` | How it looks, and the light/dark switch |
| `server/app.ts` | The API's routes |
| `server/validate.ts`, `server/repo.ts` | Input checks; database queries |
| `server/phone.ts`, `src/screens/Phone.tsx` | Adds the iPhone's expenses; the list of those that need fixing |
| `scripts/make_shortcut.mjs` | Makes the iPhone's "Add to Evenly" Shortcut |
| `server/mac.ts` | Starts the server and makes the backups |
| `server/migrations/` | Database tables |
| `macapp/`, `scripts/build_mac.sh` | The window, Touch ID and the icon; how the app is built |

Screens: `#/` Monthly Split, `#/categories` Category Split, `#/mine` My Spending (`MyExpenses.tsx`), `#/expenses/2026-12` one month, `#/settings` Settings.

## Data

| Table | One row is | Worth knowing |
|---|---|---|
| `expenses` | A purchase or refund | `settle_month` is stored, not worked out. `card` points at `cards.name` |
| `months` | A month with something entered | Electricity bill, amount received, and `tab`: true = added by hand, false = removed, blank = the app decides |
| `settings` | The flat (only ever one row) | Rent, the roommate's shares, both names |
| `cards` | A card, UPI or cash | A blank `cycle_start` means no statement |
| `loans` | Money lent to someone | |

## Reading and writing

- **Reading:** `GET /api/data` returns everything as one `Data` object (`src/shared/types.ts`). The database holds raw rows only; every total and share is worked out in `src/shared/calc.ts`.
- **Writing:** every change goes through `save` / `saveField` in `src/App.tsx`, which runs it, reloads all data and shows the toast.
- **Refusing:** `server/validate.ts` returns null for bad input, which becomes a 400. Postgres constraint errors (codes starting `23`) become 400 too, such as a card name that is taken.

| Request | For |
|---|---|
| `PUT /api/expenses/:id`, `/api/loans/:id` | Add or edit. The id is made in the browser, so a retry never adds a second row |
| `DELETE /api/expenses/:id`, `/api/loans/:id` | Delete. Already gone is fine |
| `POST /api/cards` | Add a card |
| `POST /api/phone` | Add what the iPhone saved. Gives back how many were added and what is waiting |
| `PATCH /api/:table/:key` | Change one field of `settings`, `cards`, `months` or `loans` |

**A new editable field touches all of:** a migration, `types.ts`, `getData` and `COLUMN` in `repo.ts`, `FIELDS` in `validate.ts`, and `LIMITS` in `src/format.ts` if the default message doesn't fit.

## How the numbers are worked out

| Number | Rule |
|---|---|
| Final amount | amount × (1 − discount %) − discount ₹, negative for a refund. If both discounts are blank, the card's default % is used |
| Roommate owes | All of a `Roommate` expense, the shared % of a `Shared` one, nothing of a `Me` one |
| My share | Final amount − what the roommate owes |
| Statement closes | The day before the card's cycle start day. A purchase on or after the start day goes to next month's statement |
| Settle month | The month of the day before the statement closes, so one closing on the 1st settles with the month before. Without a statement, the purchase's own month |
| Roommate's balance | Card part + rent share + electricity share − received |
| My month | My shares + my part of the rent and electricity. Category Split leaves rent and electricity out |
| Spent this cycle | Amounts before discounts, minus refunds |
| Month tabs | This month, the next, any with expenses and any added by hand, without the removed ones |

`settleMonth()` only suggests the month in the form; the one picked there is what counts.

## Rules the code relies on

- **Values:** dates are `'YYYY-MM-DD'` strings and months `'YYYY-MM'`, never `Date` objects in the data. Percentages and shares are fractions (0.1 = 10%). Blank is `null`.
- **Wording:** on screen an expense is an "entry"; the code and the database say `expense`.
- **Names:** `who` is always stored as `Me` / `Roommate` / `Shared`; show it with `whoName()`. Cards are keyed by name, and renaming one cascades to its expenses. Cards and months are marked removed, never deleted.
- **Migrations:** never edit or rename one in `server/migrations/`; add a file with a later date. They run on the real data the next time the app opens.
- **Database version:** don't upgrade `@netlify/database-dev` casually. It brings the Postgres engine (PGlite), and a different Postgres version can't open the existing data.
- **Server output:** the Swift app reads the first thing `mac.ts` prints as its address. Log with `console.error`, which goes to `~/Library/Logs/Evenly.log`.
- **Access:** the API has no login. Touch ID before the server starts, listening on 127.0.0.1 only, and the `Host` and `Origin` checks in `mac.ts` are the protection; keep all of them.
- **iPhone files:** save the expense, then delete its file, never the other way round. Its id comes from the file's contents, and an id already in the database is left alone, so a file that turns up again can't undo an edit. With `EVENLY_DIR` set, `folders()` in `mac.ts` keeps the phone folder inside it; otherwise a trial run would take the real files.
- **iPhone fields:** the Shortcut sends the words that were picked and `phone.ts` translates them, so a new field needs both it and `make_shortcut.mjs`.
- **Window limits:** `confirm()` and downloads work only because `Evenly.swift` handles them; `alert()`, `prompt()` and file pickers would need the same. `TYPES` in `mac.ts` lists only html, js and css, so a new kind of asset needs adding there.
- **Colours:** in `styles.css`, write them only in the `:root` list, as `light-dark()`. A test enforces this.

## Tests

- `repo.test.ts`, `phone.test.ts` and `mac.test.ts` run a real Postgres with the real migrations, not mocks.
- Screen tests render to static HTML (no jsdom), so clicks and effects aren't covered; check those in a browser.
- `calc.test.ts` checks the formulas against worked examples; change it together with `calc.ts`.
