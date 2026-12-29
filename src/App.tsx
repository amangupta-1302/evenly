import { Activity, useEffect, useRef, useState } from 'react'
import { getData, LockedError, patchField } from './api'
import { allowed, monthName, today } from './format'
import { parseRoute, useHash } from './routes'
import Categories from './screens/Categories'
import Expenses from './screens/Expenses'
import { ExpenseForm, LoanForm } from './screens/forms'
import Monthly from './screens/Monthly'
import MyExpenses from './screens/MyExpenses'
import Settings from './screens/Settings'
import Unlock from './screens/Unlock'
import { monthsInUse, type Whose } from './shared/calc'
import type { Data, Expense, FieldTable, Loan } from './shared/types'
import { switchTheme } from './theme'

// Runs a change, refreshes, and gives back '' or what went wrong.
export type Save = (action: () => Promise<void>, done: string, refused?: string) => Promise<string>
export type SaveField = (table: FieldTable, key: string, field: string, value: number | null) => Promise<boolean>
export interface View { month: string; whose: Whose }
export interface ScreenProps { data: Data; view: View; setView: (change: Partial<View>) => void; onEdit: (e: Expense) => void }

export default function App() {
  const hash = useHash()
  const route = parseRoute(hash)
  const [data, setData] = useState<Data | null>(null)
  const [locked, setLocked] = useState<boolean | null>(null) // null until the first load
  const [view, setView] = useState<View>(() => ({ month: today().slice(0, 7), whose: 'Me' }))
  const [form, setForm] = useState<{ expense: Expense | null } | { loan: Loan | null } | null>(null)
  const [toast, setToast] = useState('')
  const latest = useRef(0)

  async function reload(): Promise<boolean> {
    const n = ++latest.current
    try {
      const fresh = await getData()
      if (n === latest.current) { // an older, slower answer must not replace a newer one
        setData(fresh)
        setLocked(false)
      }
      return true
    } catch (e) {
      // 401 locks. Any other failure locks only on the first load (fail closed); later the last data stays.
      setLocked(l => (e instanceof LockedError ? true : (l ?? true)))
      return false
    }
  }
  useEffect(() => {
    reload()
    // An installed app resumes from the background without reloading: refresh so changes made
    // on the other device show up, and an expired session locks.
    const onShow = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    window.scrollTo(0, 0)
    document.querySelector('.nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [hash, locked])

  const save: Save = async (action, done, refused = 'That value isn’t allowed here.') => {
    try {
      await action()
    } catch (e) {
      if (e instanceof LockedError) setLocked(true)
      const problem = e instanceof LockedError ? 'You were signed out. Unlock, then try again.'
        : e instanceof Error && e.message.startsWith('400') ? refused : 'Couldn’t save. Check your connection and try again.'
      setToast(problem)
      return problem
    }
    setToast((await reload()) ? done : 'Saved. Refresh the page to see it.')
    return ''
  }
  const saveField: SaveField = async (table, key, field, value) => {
    if (value !== null && !Number.isFinite(value)) { setToast(allowed(field)); return false }
    return (await save(() => patchField(table, key, field, value), 'Saved', allowed(field))) === ''
  }

  if (locked === null) return <p className="wait" role="status">Loading…</p>
  if (!data) return <Unlock onUnlocked={reload} />

  const months = monthsInUse(data, today())
  // A month disappears if its last expense is deleted, or when it's removed.
  const existing = (month: string) => [month, today().slice(0, 7)].find(m => months.includes(m)) ?? months[0]
  const shown = { ...view, month: existing(view.month) }
  // A removed month still opens from its link in Monthly Split.
  const opened = route.name !== 'expenses' ? null : route.month < (data.settings.firstMonth ?? '') ? route.month : existing(route.month)
  const startTabsAt = async (month: string, done: string) => {
    if (!(await save(() => patchField('settings', 'flat', 'firstMonth', month), done))) location.hash = `#/expenses/${month}`
  }
  const screen: ScreenProps = { data, view: shown, setView: change => setView({ ...shown, ...change }), onEdit: expense => setForm({ expense }) }
  const tab = (to: string, name: string, on: boolean) => <a key={to} href={to} aria-current={on ? 'page' : undefined}>{name}</a>

  return (
    <>
      {locked ? <Unlock onUnlocked={reload} /> : (
        <>
          <div className="top">
            <strong>Expenses</strong>
            <button type="button" className="btn icon" aria-label="Switch between light and dark" title="Switch between light and dark" onClick={switchTheme}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></svg>
            </button>
            <button type="button" className="btn pri desk" onClick={() => setForm({ expense: null })}>Add expense</button>
          </div>
          <nav className="nav" aria-label="Sections">
            {tab('#/', 'Monthly Split', route.name === 'monthly')}
            {tab('#/categories', 'Category Split', route.name === 'categories')}
            {tab('#/mine', 'My Expenses', route.name === 'mine')}
            {/* shortcut: one tab per month, add a month picker when a year of tabs gets long */}
            {months.map(m => tab(`#/expenses/${m}`, monthName(m), m === opened))}
            {tab('#/settings', 'Settings', route.name === 'settings')}
          </nav>
          <main>
            {route.name === 'monthly' && <Monthly data={data} saveField={saveField} />}
            {route.name === 'categories' && <Categories {...screen} />}
            {route.name === 'mine' && <MyExpenses {...screen} />}
            {opened && <Expenses data={data} month={opened} first={months[0]} onFirst={startTabsAt} onEdit={screen.onEdit} />}
            {route.name === 'settings' && <Settings data={data} saveField={saveField} onLoan={loan => setForm({ loan })} />}
          </main>
          <button type="button" className="btn pri fab phone" onClick={() => setForm({ expense: null })}>Add expense</button>
        </>
      )}
      {/* Hidden, not removed, while locked: a session that ends mid-form doesn't lose what was typed. */}
      <Activity mode={locked ? 'hidden' : 'visible'}>
        {form && 'expense' in form && <ExpenseForm data={data} expense={form.expense} save={save} onClose={() => setForm(null)} />}
        {form && 'loan' in form && <LoanForm loan={form.loan} save={save} onClose={() => setForm(null)} />}
      </Activity>
      <p className={toast ? 'toast on' : 'toast'} role="status">{toast}</p>
    </>
  )
}
