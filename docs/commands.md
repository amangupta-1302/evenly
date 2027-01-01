# Commands

Run these from the project folder unless it says otherwise. The why behind them is in [README.md](../README.md) and [architecture.md](architecture.md).

## Most used

| Command | What it does |
|---|---|
| `npm run mac` | Build the Mac app into Applications. Quit Expenses first. Your data stays |
| `open -a Expenses` | Open the Mac app |
| `osascript -e 'quit app "Expenses"'` | Quit the Mac app |
| `npm test` | Run every test once |
| `node scripts/make_shortcut.mjs` | Make the iPhone's "Add expense" Shortcut. Press Add Shortcut when it opens, and delete the older one |

## First time on a new Mac

```sh
brew install node
xcode-select --install   # Swift compiler
npm install
```

## Tests and checks

| Command | What it does |
|---|---|
| `npx vitest` | Run tests again on every save. `q` quits |
| `npx vitest run src/shared/calc.test.ts` | Run one test file |
| `npx vitest run -t "refund"` | Run only tests with "refund" in the name |
| `npx tsc --noEmit` | Type check only |
| `npm run build` | Type check, then build the screens into `dist/`. `npm run mac` does this for you |

The app applies new files in `server/migrations/` by itself, the first time it opens after `npm run mac`.

## Data, backups, log

| Command | What it does |
|---|---|
| `cat ~/Library/Logs/Expenses.log` | Why it didn't start |
| `open ~/Library/Application\ Support/Expenses` | Show the data folder in Finder |
| `ls ~/Library/Application\ Support/Expenses/backups` | List the backups |

**Quit Expenses before either of these.** Copying or moving the data while it's open can ruin it.

Back up now. Pick a new name each time; the app never deletes a backup that isn't named as a date:

```sh
cd ~/Library/Application\ Support/Expenses && cp -Rc db backups/before-my-change
```

Bring back a backup. Change the date to one from the list; the current data is kept as `db-old-<time>`:

```sh
cd ~/Library/Application\ Support/Expenses && ls -d backups/2026-12-29 && mv db "db-old-$(date +%H%M%S)" && cp -Rc backups/2026-12-29 db
```

## Try the built Mac app on empty data

Your real data isn't touched. Quit Expenses first (both use the same port), then open the address it prints. Ctrl-D stops it.

```sh
EXPENSES_DIR="$(mktemp -d)" node /Applications/Expenses.app/Contents/Resources/server/mac.js
```
