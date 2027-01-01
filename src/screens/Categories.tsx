import type { ScreenProps } from '../App'
import { colour, Donut } from '../components/charts'
import { Figure, Pick, Table } from '../components/ui'
import { monthName, percent, rupees, today } from '../format'
import { byCategory, monthsInUse, ranked, sum, whoName, type Whose } from '../shared/calc'
import Transactions from './Transactions'

export default function Categories({ data, view, setView, onEdit }: ScreenProps) {
  const TITLE: Record<Whose, string> = { Me: 'My spend', Roommate: `${data.settings.roommateName}’s spend`, Both: 'Combined spend' }
  const rows = byCategory(data, view.month, view.whose)
  const total = rupees(sum(rows, r => r.value))
  const title = `${TITLE[view.whose]} in ${monthName(view.month)}`
  return (
    <>
      <h1>Category Split</h1>
      <div className="duo">
        <div>
          <div className="picks">
            <Pick label="Month" value={view.month} options={monthsInUse(data, today())} name={monthName} onChange={month => setView({ month })} />
            <Pick label="Whose spend" value={view.whose} options={Object.keys(TITLE)} name={whose => whoName(data, whose as Whose)} onChange={whose => setView({ whose: whose as Whose })} />
            <Figure label="Total" value={total} />
          </div>
          <Table
            label="Spend by category"
            rows={ranked(rows).map((r, i) => ({ ...r, colour: colour(i) }))}
            rowKey={r => r.name}
            cols={[
              { head: 'Category', cell: r => <><i className="swatch" style={{ background: r.colour }} />{r.name}</> },
              { head: 'Amount', num: true, cell: r => rupees(r.value) },
              { head: 'Share', num: true, kind: 'dim', cell: r => percent(r.share) },
            ]}
          />
        </div>
        <div className="chart">
          <h3>{title}: {total}</h3>
          <Donut title={title} rows={rows} labels />
          <Donut title={title} rows={rows} labels={false} />
        </div>
      </div>
      <h2>Transactions</h2>
      <Transactions data={data} month={view.month} whose={view.whose} onEdit={onEdit} />
    </>
  )
}
