import { useState, type FormEvent, type ReactNode } from 'react'
import { postCard, putExpense, putLoan, removeRow } from '../api'
import type { Save } from '../App'
import { Dialog } from '../components/ui'
import { allowed, fromText, monthName, rupeesExact, toText, today } from '../format'
import { finalAmount, FIRST_YEAR, lastYear, monthList, myShare, overDiscounted, roommateOwes, settleMonth, whoName, yearAllowed } from '../shared/calc'
import { CATEGORIES, WHO } from '../shared/lists'
import type { Data, Expense, Loan, Who } from '../shared/types'

const dateLimits = () => ({ min: `${FIRST_YEAR}-01-01`, max: `${lastYear(today())}-12-31` })

// Dialog, fields, error line and buttons shared by the forms.
function RowForm({ title, what, saved, why = '', save, onSave, onDelete, onClose, summary, children }: {
  title: string; what: string; saved: string; why?: string; save: Save; onSave: () => Promise<void>; onDelete?: () => Promise<void>
  onClose: () => void; summary?: ReactNode; children: ReactNode
}) {
  const [error, setError] = useState(why)
  const [busy, setBusy] = useState('') // the message the running save or delete will end with

  async function run(action: () => Promise<void>, done: string, close: () => void) {
    setBusy(done)
    const problem = await save(action, done)
    setBusy('')
    setError(problem)
    if (!problem) close()
  }

  return (
    <Dialog title={title} onClose={onClose}>
      {close => (
        // Scrolling over a focused number field would change the amount, so let go of the field first.
        <form autoComplete="off" onWheel={e => { if (e.target instanceof HTMLInputElement && e.target.type === 'number') e.target.blur() }}
          onSubmit={(e: FormEvent) => { e.preventDefault(); run(onSave, saved, close) }}>
          <div className="fields">{children}</div>
          <div className="stick">
            {summary}
            <p className="error" role="alert">{error}</p>
            <footer>
              {onDelete && (
                <button type="button" className="btn danger" disabled={busy !== ''} onClick={() => { if (confirm(`Delete this ${what}?`)) run(onDelete, 'Deleted', close) }}>Delete</button>
              )}
              <button className="btn pri" disabled={busy !== ''}>{busy === saved ? 'Saving…' : `Save ${what}`}</button>
            </footer>
          </div>
        </form>
      )}
    </Dialog>
  )
}

// why: what stopped this expense from the iPhone. It isn't saved yet, so there's nothing to delete.
export function ExpenseForm({ data, expense, why, save, onClose }: { data: Data; expense: Expense | null; why?: string; save: Save; onClose: () => void }) {
  // The id is made here, once, so pressing Save again after a lost connection can't add the expense twice.
  const [id] = useState(() => expense?.id ?? crypto.randomUUID())
  // A removed card is only offered on an expense that already has it.
  const cards = data.cards.filter(c => !c.removed || c.name === expense?.card).map(c => c.name)
  const [f, setF] = useState(() => {
    const e = expense ?? { date: today(), card: cards[0], description: '', category: 'Food & Dining', amount: null, discountPct: null, discountRs: null, refund: false, who: 'Me' as Who, month: settleMonth(data, today(), cards[0]) }
    return { date: e.date, card: e.card, description: e.description, category: e.category, refund: e.refund, who: e.who, month: e.month, amount: toText(e.amount), discountPct: toText(e.discountPct, true), discountRs: toText(e.discountRs) }
  })
  const set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change }))
  // The settle month follows the date and card until it's picked by hand.
  const [auto, setAuto] = useState(() => !expense || expense.month === settleMonth(data, expense.date, expense.card))
  const setWhen = (date: string, card: string) => set({ date, card, ...(auto && yearAllowed(date, lastYear(today())) && { month: settleMonth(data, date, card) }) })

  const row: Expense = { ...f, id, amount: fromText(f.amount) ?? 0, discountPct: fromText(f.discountPct, true), discountRs: fromText(f.discountRs) }
  const months = [...new Set([...monthList(data, today()), f.month])].sort()

  return (
    <RowForm
      title={why ? 'Fix expense' : expense ? 'Edit expense' : 'Add expense'}
      what="expense"
      why={why}
      saved={`Saved in ${monthName(f.month)}`}
      save={save}
      onSave={() => putExpense(row)}
      onDelete={expense && !why ? () => removeRow('expenses', id) : undefined}
      onClose={onClose}
      summary={
        <p className="summary" aria-live="polite">
          {row.amount > 0
            ? <><span>Final <b>{rupeesExact(finalAmount(data, row))}</b></span><span>You <b>{rupeesExact(myShare(data, row))}</b></span><span>{data.settings.roommateName} <b>{rupeesExact(roommateOwes(data, row))}</b></span></>
            : 'Enter an amount to see the split'}
        </p>
      }
    >
      <label className="f full amount"><span>Amount (₹)</span>
        <input type="number" inputMode="decimal" min="0.01" max="100000000" step="0.01" required data-first value={f.amount} onChange={e => set({ amount: e.target.value })} /></label>
      <label className="f full"><span>Description</span>
        <input maxLength={200} pattern=".*\S.*" title="A few words" required value={f.description} onChange={e => set({ description: e.target.value })} /></label>
      <label className="f solo"><span>Card</span>
        <select required value={f.card} onChange={e => setWhen(f.date, e.target.value)}>
          {f.card === '' && <option value="">Pick a card</option>}
          {cards.map(c => <option key={c}>{c}</option>)}
        </select></label>
      <label className="f solo"><span>Category</span>
        <select value={f.category} onChange={e => set({ category: e.target.value })}>{Object.keys(CATEGORIES).map(c => <option key={c}>{c}</option>)}</select></label>
      <label className="f"><span>Date</span>
        <input type="date" required {...dateLimits()} value={f.date} onChange={e => setWhen(e.target.value, f.card)} /></label>
      <label className="f"><span>Settle month</span>
        <select value={f.month} onChange={e => { setAuto(false); set({ month: e.target.value }) }}>{months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
      <fieldset className="f full who"><legend>Who used it</legend>
        {(Object.keys(WHO) as Who[]).map(w => (
          <label key={w}><input type="radio" name="who" checked={f.who === w} onChange={() => set({ who: w })} /><span>{whoName(data, w)}</span></label>
        ))}
      </fieldset>
      <label className="f"><span>Discount %</span>
        <input type="number" inputMode="decimal" min="0" max="100" step="any" value={f.discountPct} onChange={e => set({ discountPct: e.target.value })} /></label>
      <label className="f"><span>Discount ₹</span>
        <input type="number" inputMode="decimal" min="0" step="0.01" ref={el => el?.setCustomValidity(overDiscounted(row) ? 'The discount is more than the amount.' : '')}
          value={f.discountRs} onChange={e => set({ discountRs: e.target.value })} /></label>
      <label className="f check"><input type="checkbox" checked={f.refund} onChange={e => set({ refund: e.target.checked })} /><span>This is a refund</span></label>
    </RowForm>
  )
}

export function CardForm({ save, onClose }: { save: Save; onClose: () => void }) {
  const [name, setName] = useState('')
  const [start, setStart] = useState('')
  return (
    <RowForm title="Add card" what="card" saved="Card added" save={(action, done) => save(action, done, allowed('name'))}
      onSave={() => postCard({ name, cycleStart: fromText(start) })} onClose={onClose}>
      <label className="f full"><span>Name</span>
        <input maxLength={40} pattern=".*\S.*" title="A name" required data-first value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="f full"><span>Day its billing cycle starts, 1 to 28 (leave empty for UPI or cash)</span>
        <input type="number" inputMode="numeric" min="1" max="28" value={start} onChange={e => setStart(e.target.value)} /></label>
    </RowForm>
  )
}

export function LoanForm({ loan, save, onClose }: { loan: Loan | null; save: Save; onClose: () => void }) {
  const [id] = useState(() => loan?.id ?? crypto.randomUUID())
  const [f, setF] = useState(() => ({
    date: loan?.date ?? today(), person: loan?.person ?? '', reason: loan?.reason ?? '', amount: toText(loan?.amount ?? null), received: toText(loan?.received ?? null),
  }))
  const set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change }))
  return (
    <RowForm
      title={loan ? 'Edit money lent' : 'Add money lent'}
      what="entry"
      saved="Saved"
      save={save}
      onSave={() => putLoan({ ...f, id, amount: fromText(f.amount) ?? 0, received: fromText(f.received) })}
      onDelete={loan ? () => removeRow('loans', id) : undefined}
      onClose={onClose}
    >
      <label className="f full amount"><span>Amount given (₹)</span>
        <input type="number" inputMode="decimal" min="0.01" max="100000000" step="0.01" required data-first value={f.amount} onChange={e => set({ amount: e.target.value })} /></label>
      <label className="f"><span>Person</span>
        <input maxLength={200} pattern=".*\S.*" title="A name" required value={f.person} onChange={e => set({ person: e.target.value })} /></label>
      <label className="f"><span>Date</span>
        <input type="date" required {...dateLimits()} value={f.date} onChange={e => set({ date: e.target.value })} /></label>
      <label className="f full"><span>Reason (optional)</span>
        <input maxLength={200} value={f.reason} onChange={e => set({ reason: e.target.value })} /></label>
      <label className="f"><span>Received back (₹)</span>
        <input type="number" inputMode="decimal" min="0" max="100000000" step="0.01" value={f.received} onChange={e => set({ received: e.target.value })} /></label>
    </RowForm>
  )
}
