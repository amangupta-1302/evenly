// Expenses added on the iPhone. Its Shortcut saves one file each in iCloud Drive; this adds them and clears the files.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { fromText, monthName, today } from '../src/format'
import { monthList, overDiscounted, settleMonth, whoName } from '../src/shared/calc'
import { CATEGORIES, WHO } from '../src/shared/lists'
import type { Data, Expense, Phone, Waiting, Who } from '../src/shared/types'
import { getData, saveExpense, type DB } from './repo'
import { isDate, parseExpense } from './validate'

const people = Object.keys(WHO) as Who[]

// A file iCloud hasn't downloaded yet can block for long. A read inside this process can't be stopped, and would
// keep the app from quitting, so cat does it and is killed when its time is up.
const readSoon = async (path: string, ms: number) =>
  (await promisify(execFile)('/bin/cat', [path], { timeout: ms, killSignal: 'SIGKILL' })).stdout

// The phone sends the words that were picked. why is '' when the expense can be added as it is.
function parse(text: string, d: Data): { expense: Expense; why: string } {
  const b = JSON.parse(text)
  const word = (v: unknown) => String(v ?? '').trim()
  const card = d.cards.find(c => c.name === word(b.card))?.name ?? ''
  const who = people.find(w => whoName(d, w) === word(b.who))
  const date = isDate(b.date) ? b.date : null
  const month = word(b.month) ? monthList(d, today()).find(m => monthName(m) === word(b.month)) : date && settleMonth(d, date, card)
  const sent = {
    date, card, description: word(b.description), category: word(b.category), amount: fromText(word(b.amount)),
    discountPct: fromText(word(b.discountPct), true), discountRs: fromText(word(b.discountRs)), who, month,
    refund: ({ '': false, Yes: true } as Record<string, boolean>)[word(b.refund)],
  }
  // From the contents, so the same file turning up again is the same expense.
  const id = createHash('sha256').update(text).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, '$1-$2-$3-$4-$5')
  // What the Fix form opens with: anything unusable gets a value the form can show.
  const expense: Expense = {
    ...sent, id, date: date ?? today(), amount: sent.amount || 0, refund: sent.refund === true, who: who ?? 'Me', month: month || today().slice(0, 7),
    category: Object.hasOwn(CATEGORIES, sent.category) ? sent.category : 'Other',
  }
  const why = !card ? `There’s no card called “${word(b.card)}”.`
    : !who ? `There’s no one called “${word(b.who)}”.`
    : expense.amount > 0 && overDiscounted(expense) ?'The discount is more than the amount.'
    : !parseExpense(sent) ? 'Something in it isn’t allowed. Check each field.'
    : ''
  return { expense, why }
}

// ms: how long a file may take to read. Less than the 5 seconds mac.ts gives a quit.
export async function collect(db: DB, dir: string, ms = 3000): Promise<Phone> {
  const inbox = join(dir, 'new'), waiting: Waiting[] = []
  let added = 0
  if (!existsSync(dirname(dir))) return { added, waiting, problem: '' } // no iCloud Drive on this Mac
  let names: string[]
  try {
    await mkdir(inbox, { recursive: true })
    names = (await readdir(inbox)).filter(name => !name.startsWith('.')).sort() // .DS_Store and the like
  } catch (e) {
    console.error(e)
    return { added, waiting, problem: 'The app can’t open iCloud Drive, so expenses from your iPhone aren’t being added. Allow Expenses in System Settings → Privacy & Security → Files & Folders, then press ⌘R.' }
  }
  const texts = await Promise.allSettled(names.map(name => readSoon(join(inbox, name), ms)))

  const d = await getData(db), saved = new Set(d.expenses.map(e => e.id))
  for (const [i, file] of names.entries()) {
    const text = texts[i]
    try {
      if (text.status === 'rejected') {
        if (!existsSync(join(inbox, file))) continue // another collection has just added it
        throw text.reason
      }
      const { expense, why } = parse(text.value, d)
      // Already added: leave it alone, as it may have been edited since.
      if (!saved.has(expense.id)) {
        if (why) { waiting.push({ file, expense, why }); continue }
        await saveExpense(db, expense)
        saved.add(expense.id)
        added++
      }
      await rm(join(inbox, file), { force: true }) // only now that the database has it
    } catch (e) {
      console.error(e)
      waiting.push({ file, expense: null, why: 'This file couldn’t be read. The app tries again each time it opens. If it stays, delete it in iCloud Drive → Shortcuts → Expenses → new.' })
    }
  }

  // What the phone offers. Written only when it changed, so iCloud isn't sent the same file again.
  const lists = JSON.stringify({
    cards: d.cards.filter(c => !c.removed).map(c => c.name), categories: Object.keys(CATEGORIES),
    who: people.map(w => whoName(d, w)), months: monthList(d, today()).map(monthName),
  })
  const path = join(dir, 'lists.json')
  if (await readSoon(path, ms).catch(() => '') !== lists) await writeFile(path, lists).catch(console.error)
  return { added, waiting, problem: '' }
}
