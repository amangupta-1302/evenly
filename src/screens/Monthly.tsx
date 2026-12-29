import type { SaveField } from '../App'
import { Entry, Table } from '../components/ui'
import { monthName, rupees, today } from '../format'
import { inMonth, monthList, roommateMonth } from '../shared/calc'
import type { Data } from '../shared/types'

export default function Monthly({ data, saveField }: { data: Data; saveField: SaveField }) {
  return (
    <>
      <h1>Monthly Split</h1>
      <Table
        label="Monthly split"
        className="monthly"
        rows={monthList(data, today()).map(m => roommateMonth(data, m))}
        rowKey={r => r.month}
        cols={[
          { head: 'Month', kind: 'key', cell: r => (inMonth(data, r.month).length ? <a className="link" href={`#/expenses/${r.month}`}>{monthName(r.month)}</a> : monthName(r.month)) },
          { head: 'Electricity bill (enter)', num: true, kind: 'in', cell: r => (
            <Entry label={`Electricity bill for ${monthName(r.month)}`} value={r.bill} onSave={v => saveField('months', r.month, 'electricity', v)} />
          ) },
          { head: 'Card spends (his part)', num: true, cell: r => rupees(r.card) },
          { head: 'Rent (his share)', num: true, cell: r => rupees(r.rent) },
          { head: 'Electricity (his share)', num: true, cell: r => rupees(r.electricity) },
          { head: 'Total he owes', num: true, kind: 'strong', cell: r => rupees(r.total) },
          { head: 'Received (enter)', num: true, kind: 'in', cell: r => (
            <Entry label={`Received for ${monthName(r.month)}`} value={r.received} onSave={v => saveField('months', r.month, 'received', v)} />
          ) },
          { head: 'Balance due', num: true, kind: 'strong', cell: r => rupees(r.due) },
        ]}
      />
    </>
  )
}
