# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

A personal expense tracker that runs as a Mac app, fully offline.

Documents live in `docs/`; put new ones there, not in the root or outside the project. [docs/commands.md](docs/commands.md) has every command, including backups. The line below loads the architecture and the rules the code relies on, so keep that file current when they change:

@docs/architecture.md

## Commands

```sh
npm test                                    # every test, about a second, no setup
npx vitest run src/shared/calc.test.ts      # one file
npx vitest run -t "refund"                  # by test name
npx tsc --noEmit                            # type check; there is no linter
npm run mac                                 # build and replace /Applications/Expenses.app; fails if the app is open
```

There is no dev server: `vite` alone has no `/api`. To try a change in a browser, run `npm run mac`, then start the built server on empty data (port 47815, so the app must be closed):

```sh
EXPENSES_DIR="$(mktemp -d)" node /Applications/Expenses.app/Contents/Resources/server/mac.js
```

**The user's real data is in `~/Library/Application Support/Expenses`.** Never point a test or a manual run at it, and never copy or move it while the app is open.
w