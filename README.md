# Expenses

Web app version of the "personal" Claude Sheet. What it does and why: `~/Dev-work/Project-Plans/Expense-tracker/`.

## The Mac app

Open **Expenses** from Applications. No password, no internet. Closing the window quits it.

- **Your data:** `~/Library/Application Support/Expenses/db`. Each day's first opening copies it to `backups/` beside it; the newest 14 are kept.
- **Bring back a backup:** quit the app, rename `db` to `db-old`, then copy the day you want from `backups/` and name it `db`.
- **After changing the code:** quit the app, then `npm run mac` builds it again. Your data stays.
- **It needs** Node from Homebrew (`brew install node`), plus Xcode to build.
- **If it won't start:** the reason is in `~/Library/Logs/Expenses.log`.

## Run the web version on this Mac

For the phone version, if it ever goes online. It has its own data in `.netlify/db`, copied into the Mac app on 29 Dec 2026; the two don't sync.

1. `npm install`
2. Create `.env` with `APP_PASSWORD` and `SESSION_SECRET` (any values, this computer only).
3. `netlify dev`, then open http://localhost:8888 in **Chrome**. Safari drops the `Secure` login cookie on plain `http://localhost`.
4. The first time, and whenever there is a new file in `netlify/database/migrations/`, while `netlify dev` is running: `netlify database migrations apply`.

`npm test` runs every test. `npm run build` type-checks and builds.

## Copy the data from the Sheet (once)

`data/sheet.xlsx` is an export of the Sheet, ignored by git. With the app running:

    python3 scripts/import_sheet.py http://localhost:8888

It asks for the app password, copies everything, then compares every value with the export. The Sheet itself is never touched. `npm test` also compares the app's totals with the Sheet's own.

Don't run it again once you use the app: it would bring back rows you deleted there.

## Where things are

| Path | What |
|---|---|
| `src/shared/calc.ts` | Every formula: final amount, shares, statement dates, month totals |
| `src/shared/lists.ts` | Cards, categories and their colours |
| `src/screens/`, `src/styles.css` | The screens and how they look |
| `server/` | Login, input checks and database queries. `mac.ts` is the Mac app's server and backups |
| `macapp/`, `scripts/build_mac.sh` | The Mac app's window, and how it's built |
| `netlify/database/migrations/` | Database tables. Never edit one that has been deployed; add a new file |
