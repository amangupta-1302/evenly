import { Chip, editCol, Table } from '../components/ui'
import { longDate, paise, rupeesExact } from '../format'
import { amountFor, cardColour, inMonth, whoName, type Whose } from '../shared/calc'
import { CATEGORIES, WHO } from '../shared/lists'
import type { Data, Expense } from '../shared/types'

// The list under Category Split and My Spending.
export default function Transactions({ data, month, whose, onEdit }: { data: Data; month: string; whose: Whose; onEdit: (e: Expense) => void }) {
  const amount = amountFor(data, whose)
  const name = whose === 'Me' ? 'My share' : 'Amount'
  return (
    <Table
      label="Transactions"
      className="tx"
      rows={inMonth(data, month).filter(e => amount(e) !== 0)}
      rowKey={e => e.id}
      total={{ name, of: amount }}
      cols={[
        editCol(e => e.description, onEdit),
        { head: 'Date', value: e => e.date, cell: e => longDate(e.date) },
        { head: 'Description', kind: 'key', value: e => e.description, cell: e => <button type="button" className="link" onClick={() => onEdit(e)}>{e.description}</button> },
        { head: 'Category', value: e => e.category, cell: e => <Chip text={e.category} colour={CATEGORIES[e.category]} /> },
        { head: 'Card', value: e => e.card, cell: e => <Chip text={e.card} colour={cardColour(data, e.card)} /> },
        { head: 'Who used it', value: e => e.who, cell: e => <Chip text={whoName(data, e.who)} colour={WHO[e.who]} /> },
        { head: name, num: true, value: e => paise(amount(e)), cell: e => rupeesExact(amount(e)) },
      ]}
    />
  )
}
