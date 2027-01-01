# Adding expenses from the iPhone

Designed, built and tried from the iPhone to the Mac app on 1 Jan 2027.

## Why

Expenses happen away from the Mac. Today they have to be remembered and typed in later. This lets one be added on the iPhone in a few taps, with the same choices as the Mac form, for no cost.

**Done means:** an expense added on the phone, even with no signal, is in the Mac app the next time both are online and the app is open. None is ever lost or added twice.

## How it works

```
iPhone                          iCloud Drive/Shortcuts/Expenses/           Mac app
"Add expense" Shortcut ───────► new/2027-01-01 201530.json ─────────► checks it, saves it, deletes the file
asks the questions  ◄────────── lists.json ◄───────────────────────── cards, categories, names, months
```

1. The Shortcut asks for the amount, description, card, category and who used it, then offers **Save** or **More options**: date, settle month, discount %, discount ₹, refund.
2. It saves one small file per expense. iCloud carries it over, at once or when there is signal.
3. The app collects the files when it opens, on Reload, and when its window is shown again. Its screens load first, so a slow or missing iCloud never holds it up.
4. A file that can't be added stays where it is, and the app lists it with the reason and a **Fix** button.

It starts from a Home Screen icon, Back Tap, Siri or the Action button. That is set on the phone and needs nothing here.

## Approaches

| Way | Trade-off | |
|---|---|---|
| **Shortcut + iCloud Drive** | Free, works with no signal and with the Mac off. One question at a time, and only adds | **Picked** |
| The Mac's screens on the phone, over Tailscale | Free, but the Mac must be awake with the app open, and the API would need a login | |
| A real iPhone app | Best to use. $99 a year or a reinstall every 7 days, and a second app to look after | |
| Hosting it online | Puts the data on a server, which was removed on purpose | |
| Google Drive instead of iCloud | No dependable way to save to it from a Shortcut, and needs Google's app on the Mac | |

## The files

The phone sends the words that were picked, and the Mac turns them into what it stores. That keeps the Shortcut simple, and the rules in one place.

```json
{ "saved": "2027-01-01T20:15:30+05:30", "date": "2027-01-01", "amount": "450", "description": "Dinner",
  "card": "UPI", "category": "Food & Dining", "who": "Shared",
  "month": "", "discountPct": "10", "discountRs": "", "refund": "" }
```

| Blank | Means |
|---|---|
| `month` | Automatic: `settleMonth()` works it out from the date and card |
| `discountPct` and `discountRs` | The card's default discount, as in the form |
| `refund` | Not a refund. Otherwise it is `Yes` |

`lists.json` holds the cards in use, the categories, the three names and the months the form offers. The app rewrites it only when something in it changed.

## Rules

- **Save first, then delete.** A file is removed only after the database has its expense.
- **Never twice.** The expense's id is made from the file's contents, and `saved` has the seconds, so two identical teas still count as two. If the id is already in the database, the file is deleted and the expense is left alone, so a later edit is never overwritten.
- **Never silent.** Every file is either added or shown in the app with the reason.
- **Same checks as the form.** It goes through `parseExpense`, then `saveExpense`.
- **Real files only for real data.** With `EXPENSES_DIR` set, the phone folder is inside that folder. Otherwise a test run would move real expenses into throwaway data and delete the files.
- **Never in the way.** A file gets 3 seconds to be read, in a separate process that can be stopped. Read inside the server, one stuck download kept the app from quitting.
- **No iCloud, no problem.** If the folder isn't there, nothing is shown and the app works as it does today.

## When something is wrong

| What | The app says | To fix it |
|---|---|---|
| The card was renamed after the phone's list was made | There's no card called "…" | **Fix** opens the form, filled in, with the card left to pick |
| The discount is more than the amount | The discount is more than the amount | **Fix**, and correct it |
| Any other value that isn't allowed | Something in it isn't allowed | **Fix**, and correct it |
| The file can't be read, or hasn't downloaded yet | The file's name, and that it will try again | Nothing, or delete it in Finder if it never clears |
| macOS refused access to iCloud Drive | How to allow it in System Settings | Allow it, then Reload |

Saving from **Fix** uses the file's own id, so the next collection sees it is saved and removes the file.

## What changes in the code

| Where | What |
|---|---|
| `server/phone.ts` (new) | Read the folder, turn a file into an expense, save, delete, write `lists.json` |
| `server/app.ts` | `POST /api/phone`, which gives back how many were added and which are waiting |
| `server/mac.ts` | Which folder to use |
| `src/shared/types.ts`, `src/api.ts` | The shape of a waiting expense, and the request |
| `src/App.tsx`, `src/screens/Phone.tsx` (new) | Collect after loading, the message, and the list of waiting expenses |
| `scripts/make_shortcut.mjs` (new) | Makes the Shortcut |
| `src/screens/forms.tsx`, `src/styles.css` | Fix: the form filled in, with no card picked when the phone's isn't known. Spacing for the list |
| `macapp/Info.plist` | The sentence macOS shows when it asks for access |
| `docs/architecture.md`, `README.md` | The new part, and that phone expenses pass through iCloud |

No database change and no new package.

**Tests**, on a real Postgres like the others: every field carries over, automatic and picked settle months, each row of the table above, the same file twice, an expense edited before its file shows up again, and that `EXPENSES_DIR` never leads to the real folder.

## Left out

- Money lent, editing, deleting, totals and past expenses on the phone.
- A preview of the final amount and the split on the phone.
- Marking which expenses came from the phone.

## What only the real devices can show

| Question | Answer |
|---|---|
| Does a Shortcut save without asking where, and does the file reach the Mac? | Yes, 1 Jan 2027 |
| Can the Shortcut be made here and signed, instead of built by hand on the phone? | Yes, 1 Jan 2027 |
| Does macOS let the app read that folder? | Yes, 1 Jan 2027 |
| Does macOS ask again after each `npm run mac`? The app has no paid Apple signature, so it may | Not known yet |
| What happens to an expense added with no signal? | It is added once the internet is back, 1 Jan 2027 |

Keep Photos and Desktop & Documents Folders off in the Mac's iCloud settings: those are what could fill the 5 GB.
