import type { SaveField } from '../App'
import { Chip, editCol, Entry, Table } from '../components/ui'
import { longDate, rupees, rupeesExact, today } from '../format'
import { cardCycle, pending, stillOwed, toCsv } from '../shared/calc'
import { CARDS } from '../shared/lists'
import type { Data, Loan, Settings as Flat } from '../shared/types'

const SPLIT: { field: keyof Omit<Flat, 'firstMonth'>; label: string; isPercent: boolean }[] = [
  { field: 'rentShare', label: 'Roommate’s share of rent (%)', isPercent: true },
  { field: 'electricityShare', label: 'Roommate’s share of electricity (%)', isPercent: true },
  { field: 'sharedShare', label: 'Roommate’s share of “Shared” card spends (%)', isPercent: true },
  { field: 'rent', label: 'Total monthly rent for the flat (₹)', isPercent: false },
]

function download(data: Data) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff', toCsv(data)], { type: 'text/csv' })) // the BOM makes Excel read ₹ correctly
  link.download = `expenses-${today()}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export default function Settings({ data, saveField, onLoan }: { data: Data; saveField: SaveField; onLoan: (loan: Loan | null) => void }) {
  return (
    <>
      <h1>Settings</h1>
      <div className="rows">
        {SPLIT.map(({ field, label, isPercent }) => (
          <div className="row" key={field}>
            <span>{label}</span>
            <Entry label={label} value={data.settings[field]} isPercent={isPercent} onSave={v => saveField('settings', 'flat', field, v)} />
          </div>
        ))}
      </div>

      <h2>Cards</h2>
      <Table
        label="Cards"
        rows={data.cards.map(c => ({ ...c, ...cardCycle(data, c, today()) }))}
        rowKey={c => c.name}
        cols={[
          { head: 'Card', kind: 'key', cell: c => <Chip text={c.name} colour={CARDS[c.name]} /> },
          { head: 'Cycle starts (day)', num: true, kind: 'in', cell: c => (
            <Entry label={`Cycle start day, ${c.name}`} value={c.cycleStart} onSave={v => saveField('cards', c.name, 'cycleStart', v)} />
          ) },
          { head: 'Current statement closes', cell: c => longDate(c.closes) },
          { head: 'Spent this cycle', num: true, kind: 'strong', cell: c => rupees(c.spent) },
          { head: 'Payment due day (enter)', num: true, kind: 'in', cell: c => (
            <Entry label={`Payment due day, ${c.name}`} value={c.dueDay} onSave={v => saveField('cards', c.name, 'dueDay', v)} />
          ) },
          { head: 'Discount % (enter)', num: true, kind: 'in', cell: c => (
            <Entry label={`Default discount, ${c.name}`} value={c.discountPct} isPercent onSave={v => saveField('cards', c.name, 'discountPct', v)} />
          ) },
        ]}
      />

      <div className="head section">
        <div><h2>Money owed to me</h2><p>Total still to get back: <b>{rupees(stillOwed(data.loans))}</b></p></div>
        <button type="button" className="btn" onClick={() => onLoan(null)}>Add money lent</button>
      </div>
      <Table
        label="Money owed to me"
        rows={data.loans}
        rowKey={l => l.id}
        cols={[
          editCol<Loan>(l => l.person, onLoan),
          { head: 'Date', cell: l => longDate(l.date) },
          { head: 'Person', kind: 'key', cell: l => <button type="button" className="link" onClick={() => onLoan(l)}>{l.person}</button> },
          { head: 'Reason', cell: l => l.reason },
          { head: 'Amount given', num: true, kind: 'in', cell: l => (
            <Entry label={`Given to ${l.person}`} value={l.amount} onSave={v => saveField('loans', l.id, 'amount', v)} />
          ) },
          { head: 'Received back', num: true, kind: 'in', cell: l => (
            <Entry label={`Received from ${l.person}`} value={l.received} onSave={v => saveField('loans', l.id, 'received', v)} />
          ) },
          { head: 'Pending', num: true, kind: 'strong', cell: l => rupeesExact(pending(l)) },
          { head: 'Status', cell: l => (pending(l) > 0 ? <Chip text="Pending" colour="#f7dc7d" /> : <Chip text="Settled" colour="#c0e6c4" />) },
        ]}
      />

      <h2>Backup</h2>
      <p>Every expense in one file that opens in Excel or Google Sheets.</p>
      <button type="button" className="btn" onClick={() => download(data)}>Download CSV</button>
    </>
  )
}
