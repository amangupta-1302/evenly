import { useState } from 'react'
import { Chip, editCol, Table, type Col } from '../components/ui'
import { longDate, monthName, paise, rupeesExact, toText } from '../format'
import { addMonths, finalAmount, inMonth, myShare, roommateOwes, statementCloses } from '../shared/calc'
import { CARDS, CATEGORIES, WHO } from '../shared/lists'
import type { Data, Expense } from '../shared/types'

export default function Expenses({ data, month, first, onFirst, onEdit }: {
  data: Data; month: string; first: string; onFirst: (month: string, done: string) => void; onEdit: (e: Expense) => void
}) {
  const [dates, setDates] = useState(false)
  const name = monthName(month)
  const remove = () => {
    if (confirm(`Remove ${name} from the tabs? Its amounts stay in Monthly Split and My Expenses.`)) onFirst(addMonths(month, 1), `${name} removed`)
  }
  const closes = (e: Expense) => statementCloses(data, e.date, e.card)
  const dateCols: Col<Expense>[] = [
    { head: 'Settle month', value: e => e.month, cell: e => monthName(e.month) },
    { head: 'Statement closes', value: closes, cell: e => { const c = closes(e); return c && longDate(c) } },
    { head: 'Bill month', value: e => (closes(e) ?? e.date).slice(0, 7), cell: e => monthName(closes(e) ?? e.date) },
  ]
  return (
    <>
      <div className="head">
        <h1>{name}</h1>
        <button type="button" className="btn" aria-pressed={dates} onClick={() => setDates(!dates)}>{dates ? 'Hide' : 'Show'} statement dates</button>
        {month === first && <button type="button" className="btn" onClick={remove}>Remove {name}</button>}
        {month < first && <button type="button" className="btn" onClick={() => onFirst(month, `${name} is back`)}>Put back {name}</button>}
      </div>
      <Table
        key={month} // each month starts unfiltered
        label={`Expenses in ${name}`}
        className="tx wide"
        rows={inMonth(data, month)}
        rowKey={e => e.id}
        total={{ name: 'Final amount', of: e => finalAmount(data, e) }}
        cols={[
          editCol(e => e.description, onEdit),
          { head: 'Date', value: e => e.date, cell: e => longDate(e.date) },
          { head: 'Card', value: e => e.card, cell: e => <Chip text={e.card} colour={CARDS[e.card]} /> },
          { head: 'Description', kind: 'key', value: e => e.description, cell: e => <button type="button" className="link" onClick={() => onEdit(e)}>{e.description}</button> },
          { head: 'Category', value: e => e.category, cell: e => <Chip text={e.category} colour={CATEGORIES[e.category]} /> },
          { head: 'Amount', num: true, value: e => e.amount, cell: e => rupeesExact(e.amount) },
          { head: 'Discount %', num: true, value: e => e.discountPct, cell: e => e.discountPct !== null && `${toText(e.discountPct, true)}%` },
          { head: 'Discount ₹', num: true, value: e => e.discountRs, cell: e => e.discountRs !== null && rupeesExact(e.discountRs) },
          { head: 'Refund?', value: e => (e.refund ? 'Yes' : null), cell: e => e.refund && 'Yes' },
          { head: 'Final amount', num: true, kind: 'strong', value: e => paise(finalAmount(data, e)), cell: e => rupeesExact(finalAmount(data, e)) },
          { head: 'Who used it', value: e => e.who, cell: e => <Chip text={e.who} colour={WHO[e.who]} /> },
          { head: 'Roommate owes', num: true, value: e => paise(roommateOwes(data, e)), cell: e => rupeesExact(roommateOwes(data, e)) },
          ...(dates ? dateCols : []),
          { head: 'My share', num: true, value: e => paise(myShare(data, e)), cell: e => rupeesExact(myShare(data, e)) },
        ]}
      />
    </>
  )
}
