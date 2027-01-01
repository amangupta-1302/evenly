import { longDate, rupeesExact } from '../format'
import type { Phone as FromPhone, Waiting } from '../shared/types'

// Above every screen: what came from the iPhone but couldn't be added, until it's fixed.
export default function Phone({ phone: { waiting, problem }, onFix }: { phone: FromPhone; onFix: (w: Waiting) => void }) {
  if (!waiting.length && !problem) return null
  return (
    <section className="waiting" aria-label="From your iPhone">
      {problem && <p className="error">{problem}</p>}
      {waiting.length > 0 && <p><b>{waiting.length === 1 ? '1 expense from your iPhone needs' : `${waiting.length} expenses from your iPhone need`} fixing</b></p>}
      {waiting.length > 0 && (
        <div className="rows">
          {waiting.map(w => (
            <div className="row" key={w.file}>
              <span>
                {w.expense?.description || w.file} {w.expense && <span className="dim">{rupeesExact(w.expense.amount)} · {longDate(w.expense.date)}</span>}
                <br /><span className="error">{w.why}</span>
              </span>
              {w.expense && <button type="button" className="btn edit" aria-label={`Fix ${w.expense.description || w.file}`} onClick={() => onFix(w)}>Fix</button>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
