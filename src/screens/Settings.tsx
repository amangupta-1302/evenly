import { useState } from 'react'
import type { SaveField } from '../App'
import { Chip, editCol, Entry, RemoveButton, Table } from '../components/ui'
import { longDate, monthName, rupees, rupeesExact, today } from '../format'
import { addMonths, cardCycle, inMonth, isRemoved, monthsInUse, pending, stillOwed, toCsv } from '../shared/calc'
import type { Data, Loan, Settings as Flat } from '../shared/types'

function download(data: Data) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff', toCsv(data)], { type: 'text/csv' })) // the BOM makes Excel read ₹ correctly
  link.download = `expenses-${today()}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export default function Settings({ data, saveField, setTab, onAddCard, onLoan }: {
  data: Data; saveField: SaveField; setTab: (month: string, shown: boolean) => void; onAddCard: () => void; onLoan: (loan: Loan | null) => void
}) {
  const name = data.settings.roommateName
  const flat: { field: keyof Flat; label: string; isPercent?: boolean; isText?: boolean }[] = [
    { field: 'myName', label: 'My name', isText: true },
    { field: 'roommateName', label: 'Roommate’s name', isText: true },
    { field: 'rentShare', label: `${name}’s share of rent (%)`, isPercent: true },
    { field: 'electricityShare', label: `${name}’s share of electricity (%)`, isPercent: true },
    { field: 'sharedShare', label: `${name}’s share of “Shared” card spends (%)`, isPercent: true },
    { field: 'rent', label: 'Total monthly rent for the flat (₹)' },
  ]

  const inUse = data.cards.filter(c => !c.removed)
  const removeCard = (card: string, removed: boolean) => {
    if (!removed || confirm(`Remove ${card}? Its expenses stay, but you can’t pick it for new ones.`)) saveField('cards', card, 'removed', removed)
  }

  const tabs = monthsInUse(data, today())
  const months = [...new Set([...tabs, ...data.months.map(m => m.month).filter(m => isRemoved(data, m))])].sort()
  // A year back to a year ahead.
  const others = Array.from({ length: 25 }, (_, i) => addMonths(today(), i - 12)).filter(m => !months.includes(m))
  const [picked, setPicked] = useState('')
  const month = others.includes(picked) ? picked : others.find(m => m > tabs.at(-1)!) ?? others[0]

  return (
    <>
      <h1>Settings</h1>
      <div className="rows">
        {flat.map(({ field, label, isPercent, isText }) => (
          <div className="row" key={field}>
            <span>{label}</span>
            <Entry label={label} value={data.settings[field]} isPercent={isPercent} isText={isText} onSave={v => saveField('settings', 'flat', field, v)} />
          </div>
        ))}
      </div>

      <div className="head section">
        <div><h2>Cards</h2><p>A new name also shows on the card’s past expenses.</p></div>
        <button type="button" className="btn" onClick={onAddCard}>Add card</button>
      </div>
      <Table
        label="Cards"
        rows={data.cards.map((c, i) => ({ ...c, ...cardCycle(data, c, today()), place: String(i) })).sort((a, b) => +a.removed - +b.removed)}
        rowKey={c => c.place} // not the name: a rename would rebuild the row while you type in its next cell
        cols={[
          { head: 'Card (enter)', kind: 'key in', cell: c => <Entry label={`Name of ${c.name}`} value={c.name} isText onSave={v => saveField('cards', c.name, 'name', v)} /> },
          { head: 'Cycle starts (day)', num: true, kind: 'in', cell: c => (
            <Entry label={`Cycle start day, ${c.name}`} value={c.cycleStart} onSave={v => saveField('cards', c.name, 'cycleStart', v)} />
          ) },
          { head: 'Current statement closes', cell: c => c.closes && longDate(c.closes) },
          { head: 'Spent this cycle', num: true, kind: 'strong', cell: c => c.spent !== null && rupees(c.spent) },
          { head: 'Payment due day (enter)', num: true, kind: 'in', cell: c => (
            <Entry label={`Payment due day, ${c.name}`} value={c.dueDay} onSave={v => saveField('cards', c.name, 'dueDay', v)} />
          ) },
          { head: 'Discount % (enter)', num: true, kind: 'in', cell: c => (
            <Entry label={`Default discount, ${c.name}`} value={c.discountPct} isPercent onSave={v => saveField('cards', c.name, 'discountPct', v)} />
          ) },
          { head: 'Remove', cell: c => <RemoveButton name={c.name} removed={c.removed} only={inUse.length === 1} onSet={removed => removeCard(c.name, removed)} /> },
        ]}
      />

      <h2>Months</h2>
      <div className="rows">
        {months.map(m => ({ m, count: inMonth(data, m).length })).map(({ m, count }) => (
          <div className="row" key={m}>
            <span><a className="link" href={`#/expenses/${m}`}>{monthName(m)}</a> <span className="dim">{count} {count === 1 ? 'expense' : 'expenses'}</span></span>
            <RemoveButton name={monthName(m)} removed={isRemoved(data, m)} only={tabs.length === 1} onSet={removed => setTab(m, !removed)} />
          </div>
        ))}
        {month && (
          <div className="row">
            <select aria-label="Month to add" value={month} onChange={e => setPicked(e.target.value)}>{others.map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select>
            <button type="button" className="btn edit" onClick={() => setTab(month, true)}>Add month</button>
          </div>
        )}
      </div>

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
