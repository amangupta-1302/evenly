# Expenses

A personal expense tracker for the Mac, with the monthly split with a roommate.

- [docs/architecture.md](docs/architecture.md): what it is, how it is built, where things are, and how the numbers are worked out
- [docs/commands.md](docs/commands.md): every command, including backups

## The Mac app

Open **Expenses** from Applications. It asks for Touch ID or your Mac password each time, and needs no internet. Closing the window quits it.

- **Your data:** `~/Library/Application Support/Expenses/db`. Each day's first opening copies it to `backups/` beside it; the newest 14 are kept.
- **Bring back a backup:** quit the app, rename `db` to `db-old`, then copy the day you want from `backups/` and name it `db`.
- **After changing the code:** quit the app, then `npm run mac` builds it again. Your data stays.
- **It needs** Node from Homebrew (`brew install node`), plus Xcode to build.
- **If it won't start:** the reason is in `~/Library/Logs/Expenses.log`.

## Tests

`npm test` runs every test.
