import { useEffect, useRef, useState } from 'react'
import { collectPhone, getData, patchField } from './api'
import { allowed, monthName, today } from './format'
import { parseRoute, useHash } from './routes'
import Categories from './screens/Categories'
import Expenses from './screens/Expenses'
import { CardForm, ExpenseForm, LoanForm } from './screens/forms'
import Monthly from './screens/Monthly'
import MyExpenses from './screens/MyExpenses'
import Phone from './screens/Phone'
import Settings from './screens/Settings'
import { isRemoved, monthsInUse, type Whose } from './shared/calc'
import type { Data, Expense, FieldTable, FieldValue, Loan, Phone as FromPhone } from './shared/types'
import { switchTheme } from './theme'

// Runs a change, refreshes, and gives back '' or what went wrong.
export type Save = (action: () => Promise<void>, done: string, refused?: string) => Promise<string>
export type SaveField = (table: FieldTable, key: string, field: string, value: FieldValue) => Promise<boolean>
export interface View { month: string; whose: Whose }
export interface ScreenProps { data: Data; view: View; setView: (change: Partial<View>) => void; onEdit: (e: Expense) => void }

export default function App() {
  const hash = useHash()
  const route = parseRoute(hash)
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState<View>(() => ({ month: today().slice(0, 7), whose: 'Me' }))
  const [phone, setPhone] = useState<FromPhone>({ added: 0, waiting: [], problem: '' })
  // why: what stopped an expense from the iPhone, when the form is there to fix it.
  const [form, setForm] = useState<{ expense: Expense | null; why?: string } | { loan: Loan | null } | 'card' | null>(null)
  const [toast, setToast] = useState('')
  const latest = useRef(0)

  async function reload(): Promise<boolean> {
    const n = ++latest.current
    try {
      const fresh = await getData()
      if (n === latest.current) setData(fresh) // an older, slower answer must not replace a newer one
      return true
    } catch {
      setFailed(true) // shown only on the first load; later the last data stays
      return false
    }
  }
  // Runs once the screens have loaded, so a slow iCloud never holds them up.
  async function collect() {
    const fresh = await collectPhone().catch((): FromPhone => ({ added: 0, waiting: [], problem: 'Couldn’t check for expenses from your iPhone. Press ⌘R to try again.' }))
    setPhone(fresh)
    if (fresh.added && (await reload())) setToast(`${fresh.added} ${fresh.added === 1 ? 'expense' : 'expenses'} added from your iPhone`)
  }
  const refresh = async () => { if (await reload()) await collect() }
  useEffect(() => {
    refresh()
    // Left open in the background, the app would still show yesterday's date and month.
    const onShow = () => { if (document.visibilityState === 'visible') refresh() }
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
  }, [hash, data === null]) // the tabs appear with the first data

  const save: Save = async (action, done, refused = 'That value isn’t allowed here.') => {
    try {
      await action()
    } catch (e) {
      const problem = e instanceof Error && e.message.startsWith('400') ? refused : 'Couldn’t save. Try again.'
      setToast(problem)
      return problem
    }
    setToast((await reload()) ? done : 'Saved. Refresh the page to see it.')
    return ''
  }
  const saveField: SaveField = async (table, key, field, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) { setToast(allowed(field)); return false }
    return (await save(() => patchField(table, key, field, value), 'Saved', allowed(field))) === ''
  }
  // Collecting again clears the file of the expense that was just fixed.
  const saveFix: Save = async (...change) => { const problem = await save(...change); if (!problem) collect(); return problem }

  if (!data) return <p className="wait" role="status">{failed ? 'Couldn’t load your expenses. Press ⌘R to try again.' : 'Loading…'}</p>

  const months = monthsInUse(data, today())
  // A month disappears if its last expense is deleted, or when it's removed.
  const existing = (month: string) => [month, today().slice(0, 7)].find(m => months.includes(m)) ?? months[0]
  const shown = { ...view, month: existing(view.month) }
  // A removed month still opens from its link in Monthly Split.
  const opened = route.name !== 'expenses' ? null : isRemoved(data, route.month) ? route.month : existing(route.month)
  const setTab = (month: string, shown: boolean) => {
    const name = monthName(month)
    if (shown || confirm(`Remove ${name} from the tabs? Its amounts stay in Monthly Split and My Expenses.`))
      save(() => patchField('months', month, 'tab', shown), shown ? `${name} is in the tabs` : `${name} removed`)
  }
  const screen: ScreenProps = { data, view: shown, setView: change => setView({ ...shown, ...change }), onEdit: expense => setForm({ expense }) }
  const tab = (to: string, name: string, on: boolean) => <a key={to} href={to} aria-current={on ? 'page' : undefined}>{name}</a>

  return (
    <>
      <div className="top">
        <strong>Expenses</strong>
        <button type="button" className="btn icon" aria-label="Refresh" title="Refresh" onClick={() => location.reload()}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8.3M21 3v5.3h-5.3" /></svg>
        </button>
        <button type="button" className="btn icon" aria-label="Switch between light and dark" title="Switch between light and dark" onClick={switchTheme}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></svg>
        </button>
        <a className="btn icon" href="#/settings" aria-label="Settings" title="Settings" aria-current={route.name === 'settings' ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="9" strokeWidth="3" strokeDasharray="3.534" /></svg>
        </a>
        <button type="button" className="btn pri desk" onClick={() => setForm({ expense: null })}>Add expense</button>
      </div>
      <nav className="nav" aria-label="Sections">
        {tab('#/', 'Monthly Split', route.name === 'monthly')}
        {tab('#/categories', 'Category Split', route.name === 'categories')}
        {tab('#/mine', 'My Expenses', route.name === 'mine')}
        {/* shortcut: one tab per month, add a month picker when a year of tabs gets long */}
        {months.map(m => tab(`#/expenses/${m}`, monthName(m), m === opened))}
      </nav>
      <main>
        <Phone phone={phone} onFix={setForm} />
        {route.name === 'monthly' && <Monthly data={data} saveField={saveField} />}
        {route.name === 'categories' && <Categories {...screen} />}
        {route.name === 'mine' && <MyExpenses {...screen} />}
        {opened && <Expenses data={data} month={opened} setTab={setTab} onEdit={screen.onEdit} />}
        {route.name === 'settings' && <Settings data={data} saveField={saveField} setTab={setTab} onAddCard={() => setForm('card')} onLoan={loan => setForm({ loan })} />}
      </main>
      <button type="button" className="btn pri fab phone" onClick={() => setForm({ expense: null })}>Add expense</button>
      {form === 'card' && <CardForm save={save} onClose={() => setForm(null)} />}
      {form && form !== 'card' && 'expense' in form && <ExpenseForm data={data} expense={form.expense} why={form.why} save={form.why ? saveFix : save} onClose={() => setForm(null)} />}
      {form && form !== 'card' && 'loan' in form && <LoanForm loan={form.loan} save={save} onClose={() => setForm(null)} />}
      <p className={toast ? 'toast on' : 'toast'} role="status">{toast}</p>
    </>
  )
}
