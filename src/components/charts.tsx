import { percent, rupees } from '../format'
import { ranked, sum, type Row } from '../shared/calc'

export const colour = (i: number) => (i < 8 ? `var(--s${i + 1})` : 'var(--s9)')

const LABEL_GAP = 34

// Ring with a label per slice on a laptop; on a phone the table next to it is the legend.
export function Donut({ title, rows, labels }: { title: string; rows: Row[]; labels: boolean }) {
  const total = sum(rows, r => r.value)
  const shown = ranked(rows).map((r, i) => ({ ...r, colour: colour(i) })).filter(r => r.value > 0)
  const W = labels ? 680 : 280, cx = W / 2, R = labels ? 156 : 132, inner = R * 0.62
  // 3 decimals: with fewer, a full ring's arc ends exactly where it starts and SVG draws nothing.
  const at = (angle: number, r: number) => `${(cx + r * Math.sin(angle)).toFixed(3)} ${(cy - r * Math.cos(angle)).toFixed(3)}`

  const whole = sum(shown, r => r.value) || 1
  let from = 0
  const raw = shown.map(r => { const start = from; from += (r.value / whole) * 2 * Math.PI; return { ...r, start, end: from } })
  // Turn the ring so the small slices face left, where their labels have room.
  const small = raw.filter(s => s.end - s.start < 0.5)
  const turn = small.length > 1 ? 1.5 * Math.PI - (small[0].start + small.at(-1)!.end) / 2 : 0
  const slices = raw.map(s => ({ ...s, start: s.start + turn, end: s.end + turn, mid: (s.start + s.end) / 2 + turn }))
  const onSide = (side: 1 | -1) => slices.filter(s => (Math.sin(s.mid) >= 0) === (side > 0))
  // Taller when one side has more labels than fit in 400.
  const H = labels ? Math.max(400, 36 + LABEL_GAP * (Math.max(onSide(1).length, onSide(-1).length) - 1)) : 280, cy = H / 2

  function arc(start: number, end: number) {
    const pad = slices.length > 1 ? 0.01 : 0
    const a = start + pad, b = Math.max(a + 0.002, Math.min(end - pad, start + 6.283)), large = b - a > Math.PI ? 1 : 0
    return `M${at(a, R)}A${R} ${R} 0 ${large} 1 ${at(b, R)}L${at(b, inner)}A${inner} ${inner} 0 ${large} 0 ${at(a, inner)}Z`
  }

  // Labels sit level with their slice, then get pushed apart so none overlap.
  function placed(side: 1 | -1) {
    const list = onSide(side).map(s => ({ ...s, y: cy - (R + 18) * Math.cos(s.mid) })).sort((a, b) => a.y - b.y)
    list.forEach((s, i) => { s.y = Math.max(s.y, 14, i ? list[i - 1].y + LABEL_GAP : 14) })
    for (let i = list.length - 1; i >= 0; i--) list[i].y = Math.min(list[i].y, i < list.length - 1 ? list[i + 1].y - LABEL_GAP : H - 22)
    return list.map(s => ({ ...s, x: cx + side * (R + 34), bend: cx + side * (R + 28), anchor: side > 0 ? ('start' as const) : ('end' as const) }))
  }

  return (
    <svg className={`donut ${labels ? 'desk' : 'phone'}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${rupees(total)}`}>
      {slices.map(s => <path key={s.name} d={arc(s.start, s.end)} fill={s.colour}><title>{`${s.name}: ${rupees(s.value)}, ${percent(s.share)}`}</title></path>)}
      <text x={cx} y={cy + 4} textAnchor="middle" className="big">{rupees(total)}</text>
      <text x={cx} y={cy + 24} textAnchor="middle" className="sub">total</text>
      {labels && [...placed(1), ...placed(-1)].map(s => (
        <g key={s.name}>
          <polyline points={`${at(s.mid, R + 3)} ${at(s.mid, R + 12)} ${s.bend} ${s.y}`} className="lead" />
          <text x={s.x} y={s.y - 1} textAnchor={s.anchor} className="name">{s.name}</text>
          <text x={s.x} y={s.y + 14} textAnchor={s.anchor} className="sub">{`${rupees(s.value)}, ${percent(s.share)}`}</text>
        </g>
      ))}
    </svg>
  )
}
