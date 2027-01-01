import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { fromText, rupeesExact, toText } from '../format'
import { sum } from '../shared/calc'

type Value = string | number | null
// value is what the column is filtered and sorted by. A column without one has no filter.
export interface Col<T> { head: string; cell: (row: T) => ReactNode; value?: (row: T) => Value; num?: boolean; kind?: 'in' | 'strong' | 'key' | 'key in' | 'dim' }
type Ticked = Record<string, Value[] | undefined> // by column name; missing = not filtered

export const passing = <T,>(rows: T[], cols: Col<T>[], ticked: Ticked): T[] =>
  rows.filter(r => cols.every(c => !c.value || (ticked[c.head]?.includes(c.value(r)) ?? true)))

// Each different value with a row that has it: smallest first, blanks last.
export const choices = <T,>(rows: T[], value: (row: T) => Value): [Value, T][] =>
  [...new Map(rows.map(r => [value(r), r]))].sort(([a], [b]) =>
    a === null ? 1 : b === null ? -1 : typeof a === 'number' ? a - Number(b) : a.localeCompare(String(b)))

// A column name that opens a tick list, like Excel's.
function Filter<T>({ col, value, rows, ticked, onTick }: {
  col: Col<T>; value: (row: T) => Value; rows: T[]; ticked: Value[] | undefined; onTick: (ticked: Value[] | undefined) => void
}) {
  const id = useId()
  const list = choices(rows, value), all = list.map(([v]) => v), picked = ticked ?? all
  const every = all.every(v => picked.includes(v))
  const tick = (next: Value[]) => onTick(all.every(v => next.includes(v)) ? undefined : next)
  return (
    <>
      <button type="button" className={ticked ? 'filter on' : 'filter'} popoverTarget={id} aria-label={`${col.head}, filter${ticked ? ' on' : ''}`}>
        {col.head}
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 6.5 8 10l3.5-3.5" /></svg>
      </button>
      <div popover="auto" id={id} className="ticks" role="group" aria-label={`Filter ${col.head}`}>
        <label>
          <input type="checkbox" checked={every} ref={box => { if (box) box.indeterminate = !every && all.some(v => picked.includes(v)) }} onChange={e => tick(e.target.checked ? all : [])} />
          Select all
        </label>
        {list.map(([v, r]) => (
          <label key={JSON.stringify(v)}>
            <input type="checkbox" checked={picked.includes(v)} onChange={e => tick(e.target.checked ? [...picked, v] : picked.filter(p => p !== v))} />
            {/* The key column's cell is a button, so its plain text goes here. */}
            <span>{v === null ? '(Blanks)' : col.kind === 'key' ? v : col.cell(r)}</span>
          </label>
        ))}
      </div>
    </>
  )
}

export function Table<T>({ label, cols, rows, rowKey, className, foot, total }: {
  label: string; cols: Col<T>[]; rows: T[]; rowKey: (row: T) => string; className?: string; foot?: ReactNode; total?: { name: string; of: (row: T) => number }
}) {
  const [ticked, setTicked] = useState<Ticked>({})
  const shown = passing(rows, cols, ticked), filtered = cols.some(c => ticked[c.head])
  return (
    <>
      {total && (
        <p className="count">
          <span role="status">
            {filtered ? <>Showing <b>{shown.length} of {rows.length}</b></> : <><b>{rows.length}</b> transaction{rows.length !== 1 && 's'}</>} · {total.name} <b>{rupeesExact(sum(shown, total.of))}</b>
          </span>
          {filtered && <button type="button" className="btn" onClick={() => setTicked({})}>Clear filters</button>}
        </p>
      )}
      <div className="scroll" role="region" aria-label={label} tabIndex={0}>
        <table className={className}>
          <thead>
            <tr>
              {cols.map(c => (
                <th key={c.head} scope="col" className={c.num ? 'num' : c.kind?.startsWith('key') ? 'key' : undefined}>
                  {c.value ? <Filter col={c} value={c.value} rows={rows} ticked={ticked[c.head]} onTick={next => setTicked({ ...ticked, [c.head]: next })} /> : c.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={rowKey(r)}>{cols.map(c => <td key={c.head} className={`${c.num ? 'num ' : ''}${c.kind ?? ''}`}>{c.cell(r)}</td>)}</tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={cols.length} className="none">{filtered ? 'No rows match these filters' : 'Nothing here yet'}</td></tr>}
          </tbody>
          {foot}
        </table>
      </div>
    </>
  )
}

// Goes first in a list, so a phone shows it without scrolling sideways.
export const editCol = <T,>(name: (row: T) => string, onEdit: (row: T) => void): Col<T> => ({
  head: 'Edit', cell: r => <button type="button" className="btn edit" aria-label={`Edit ${name(r)}`} onClick={() => onEdit(r)}>Edit</button>,
})

// Takes a card or a month out of use, or brings it back. The only one left can't be removed.
export function RemoveButton({ name, removed, only, big, onSet }: { name: string; removed: boolean; only: boolean; big?: boolean; onSet: (removed: boolean) => void }) {
  const word = removed ? 'Put back' : 'Remove'
  if (only && !removed) return null
  return <button type="button" className={big ? 'btn' : 'btn edit'} aria-label={`${word} ${name}`} onClick={() => onSet(!removed)}>{big ? `${word} ${name}` : word}</button>
}

export const Chip = ({ text, colour }: { text: string; colour: string }) => <span className="chip" style={{ '--c': colour } as CSSProperties}>{text}</span>

export function Pick({ label, value, options, name = o => o, onChange }: {
  label: string; value: string; options: string[]; name?: (option: string) => string; onChange: (value: string) => void
}) {
  return (
    <label className="pick">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o} value={o}>{name(o)}</option>)}</select>
    </label>
  )
}

export const Figure = ({ label, value }: { label: string; value: string }) => <div><span>{label}</span><b className="fig">{value}</b></div>

// A yellow "you fill this in" cell. Saves when you leave it or press Enter; keeps what you typed if saving fails.
export function Entry({ label, value, isPercent, isText, onSave }: {
  label: string; value: Value; isPercent?: boolean; isText?: boolean; onSave: (value: Value) => Promise<boolean>
}) {
  const [draft, setDraft] = useState<string | null>(null) // null = showing the saved value
  const [bad, setBad] = useState(false)
  const saving = useRef<Promise<boolean>>(null)

  // Saves go one after another, so on a slow connection the last one typed still wins.
  async function commit() {
    if (draft === null) return
    const before = saving.current
    const save = async () => {
      await before
      return (!before && draft.trim() === toText(value, isPercent)) || onSave(isText ? draft.trim() : fromText(draft, isPercent))
    }
    const mine = (saving.current = save())
    const saved = await mine
    if (saving.current !== mine) return // something newer is being saved
    saving.current = null
    setBad(!saved)
    if (saved) setDraft(now => (now === draft ? null : now))
  }

  return (
    <input
      className={isText ? 'entry text' : 'entry'}
      inputMode={isText ? 'text' : 'decimal'}
      autoComplete="off"
      placeholder="enter"
      aria-label={label}
      aria-invalid={bad}
      value={draft ?? toText(value, isPercent)}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
    />
  )
}

// The native dialog handles Escape, the focus trap and giving focus back.
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // The cleanup also runs when the lock screen hides the form: close without telling the app, so it can come back.
  useEffect(() => {
    const dialog = ref.current!
    const closed = () => { if (!dialog.open) onClose() } // StrictMode closes and reopens it at once
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-first]')?.focus()
    dialog.addEventListener('close', closed)
    return () => { dialog.removeEventListener('close', closed); dialog.close() }
  }, [])
  const close = () => ref.current!.close()
  return (
    <dialog ref={ref} aria-labelledby="dialog-title">
      <header><h2 id="dialog-title">{title}</h2><button type="button" className="btn" onClick={close}>Cancel</button></header>
      {children(close)}
    </dialog>
  )
}
