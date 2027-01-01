import { useState } from 'react'
import { Chip, editCol, RemoveButton, Table, type Col } from '../components/ui'
import { longDate, monthName, paise, rupeesExact, today, toText } from '../format'
import { cardColour, finalAmount, inMonth, isRemoved, monthsInUse, myShare, roommateOwes, statementCloses, whoName } from '../shared/calc'
import { CATEGORIES, WHO } from '../shared/lists'
import type { Data, Expense } from '../shared/types'

export default function Expenses({ data, month, setTab, onEdit }: {
  data: Data; month: string; setTab: (month: string, shown: boolean) => void; onEdit: (e: Expense) => void
}) {
  const [dates, setDates] = useState(false)
  const name = monthName(month)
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
        <RemoveButton big name={name} removed={isRemoved(data, month)} only={monthsInUse(data, today()).length === 1} onSet={removed => setTab(month, !removed)} />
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
          { head: 'Card', value: e => e.card, cell: e => <Chip text={e.card} colour={cardColour(data, e.card)} /> },
          { head: 'Description', kind: 'key', value: e => e.description, cell: e => <button type="button" className="link" onClick={() => onEdit(e)}>{e.description}</button> },
          { head: 'Category', value: e => e.category, cell: e => <Chip text={e.category} colour={CATEGORIES[e.category]} /> },
          { head: 'Amount', num: true, value: e => e.amount, cell: e => rupeesExact(e.amount) },
          { head: 'Discount %', num: true, value: e => e.discountPct, cell: e => e.discountPct !== null && `${toText(e.discountPct, true)}%` },
          { head: 'Discount ₹', num: true, value: e => e.discountRs, cell: e => e.discountRs !== null && rupeesExact(e.discountRs) },
          { head: 'Refund?', value: e => (e.refund ? 'Yes' : null), cell: e => e.refund && 'Yes' },
          { head: 'Final amount', num: true, kind: 'strong', value: e => paise(finalAmount(data, e)), cell: e => rupeesExact(finalAmount(data, e)) },
          { head: 'Who used it', value: e => e.who, cell: e => <Chip text={whoName(data, e.who)} colour={WHO[e.who]} /> },
          { head: `${data.settings.roommateName} owes`, num: true, value: e => paise(roommateOwes(data, e)), cell: e => rupeesExact(roommateOwes(data, e)) },
          ...(dates ? dateCols : []),
          { head: 'My share', num: true, value: e => paise(myShare(data, e)), cell: e => rupeesExact(myShare(data, e)) },
        ]}
      />
    </>
  )
}
