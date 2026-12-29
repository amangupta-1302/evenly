import type { ScreenProps } from '../App'
import { Scatter } from '../components/charts'
import { Figure, Pick, Table } from '../components/ui'
import { monthName, percent, rupees, today } from '../format'
import { monthList, monthsInUse, myMonth, shareIn, sum } from '../shared/calc'
import Transactions from './Transactions'

export default function MyExpenses({ data, view, setView, onEdit }: ScreenProps) {
  const rows = myMonth(data, view.month)
  const total = sum(rows, r => r.value), share = shareIn(rows)
  const months = monthList(data, today()).map(month => {
    const all = myMonth(data, month), [rent, electricity] = all.slice(-2)
    return { month, cards: sum(all.slice(0, -2), r => r.value), rent: rent.value, electricity: electricity.value, total: sum(all, r => r.value) }
  })
  return (
    <>
      <h1>My Expenses</h1>
      <div className="picks">
        <Pick label="Pick a month" value={view.month} options={monthsInUse(data, today())} name={monthName} onChange={month => setView({ month })} />
        <Figure label="Total I spent" value={rupees(total)} />
      </div>
      <div className="duo mine">
        <div>
          <h2>By category</h2>
          <Table
            label="What I spent by category"
            rows={rows}
            rowKey={r => r.name}
            cols={[
              { head: 'Category', cell: r => r.name },
              { head: 'I spent', num: true, cell: r => rupees(r.value) },
              { head: 'Share', num: true, kind: 'dim', cell: r => percent(share(r)) },
            ]}
            foot={<tfoot><tr><td>Total</td><td className="num">{rupees(total)}</td><td className="num">{percent(sum(rows, share))}</td></tr></tfoot>}
          />
        </div>
        <div className="chart"><Scatter rows={rows} /></div>
      </div>
      <h2>Month by month</h2>
      <Table
        label="Month by month"
        rows={months}
        rowKey={m => m.month}
        cols={[
          { head: 'Month', kind: 'key', cell: m => monthName(m.month) },
          { head: 'Card & UPI (my share)', num: true, cell: m => rupees(m.cards) },
          { head: 'Rent (my share)', num: true, cell: m => rupees(m.rent) },
          { head: 'Electricity (my share)', num: true, cell: m => rupees(m.electricity) },
          { head: 'Total I spent', num: true, kind: 'strong', cell: m => rupees(m.total) },
        ]}
      />
      <h2>Transactions behind these numbers</h2>
      <Transactions data={data} month={view.month} whose="Me" onEdit={onEdit} />
    </>
  )
}
