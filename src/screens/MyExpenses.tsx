import type { ScreenProps } from '../App'
import { Figure, Pick, Table } from '../components/ui'
import { monthName, percent, rupees, today } from '../format'
import { inMonth, monthList, monthsInUse, myMonth, myShare, ranked, sum } from '../shared/calc'
import Transactions from './Transactions'

export default function MyExpenses({ data, view, setView, onEdit }: ScreenProps) {
  const all = myMonth(data, view.month), rows = ranked(all)
  const months = monthList(data, today()).map(month => {
    const all = myMonth(data, month), [rent, electricity] = all.slice(-2)
    return { month, cards: sum(all.slice(0, -2), r => r.value), rent: rent.value, electricity: electricity.value, total: sum(all, r => r.value) }
  }).filter(m => m.month <= today().slice(0, 7) || m.cards || m.electricity) // rent alone would list every month to come
  return (
    <>
      <h1>My Spending</h1>
      <div className="picks">
        <Pick label="Pick a month" value={view.month} options={monthsInUse(data, today())} name={monthName} onChange={month => setView({ month })} />
        <Figure label="Total I spent" value={rupees(sum(all, r => r.value))} />
      </div>
      <div className="pair">
        <div>
          <h2>By category</h2>
          <Table
            label="What I spent by category"
            rows={rows}
            rowKey={r => r.name}
            cols={[
              { head: 'Category', cell: r => r.name },
              { head: 'I spent', num: true, cell: r => rupees(r.value) },
              { head: 'Share', cell: r => <span className="share"><span className="bar"><i style={{ width: percent(r.share / (rows[0].share || 1)) }} /></span>{percent(r.share)}</span> },
            ]}
          />
        </div>
        <div>
          <h2>Month by month</h2>
          <Table
            label="Month by month"
            rows={months.reverse()}
            rowKey={m => m.month}
            cols={[
              { head: 'Month', kind: 'key', cell: m => monthName(m.month) },
              { head: 'Card & UPI', num: true, cell: m => rupees(m.cards) },
              { head: 'Rent', num: true, cell: m => rupees(m.rent) },
              { head: 'Electricity', num: true, cell: m => rupees(m.electricity) },
              { head: 'Total', num: true, kind: 'strong', cell: m => rupees(m.total) },
            ]}
          />
        </div>
      </div>
      <details className="fold">
        <summary>Transactions behind these numbers ({inMonth(data, view.month).filter(e => myShare(data, e) !== 0).length})</summary>
        <Transactions data={data} month={view.month} whose="Me" onEdit={onEdit} />
      </details>
    </>
  )
}
