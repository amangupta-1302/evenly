const inr = (digits: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits })
const whole = inr(0), exact = inr(2)

// Tiny leftovers from float maths would otherwise print as -₹0.
export const rupees = (v: number) => whole.format(Math.abs(v) < 0.5 ? 0 : v)
export const rupeesExact = (v: number) => exact.format(Math.abs(v) < 0.005 ? 0 : v)
export const paise = (v: number) => +v.toFixed(2) // the number rupeesExact shows, so a filter never lists one figure twice
export const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthName = (month: string) => `${MONTHS[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`
export const longDate = (date: string) => `${+date.slice(8)} ${monthName(date)}`
export const today = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD in the phone's own time zone

// What to say when a yellow field's value is refused. The limits themselves are in server/validate.ts.
const LIMITS: Record<string, string> = {
  cycleStart: 'a whole number from 1 to 28', dueDay: 'a whole number from 1 to 31', amount: 'an amount from 0.01 to 10 crore, with 2 decimals at most',
  name: 'a name no other card has, 40 letters at most', myName: 'a name, 20 letters at most', roommateName: 'a name, 20 letters at most',
}
export const allowed = (field: string) =>
  `Enter ${LIMITS[field] ?? (/Share|Pct/.test(field) ? 'a percentage from 0 to 100' : 'an amount from 0 to 10 crore, with 2 decimals at most')}.`

// What the yellow fields show and read. A blank field is null; percentages are typed as 10, stored as 0.1.
export const toText = (v: number | string | null, isPercent = false) => (v === null ? '' : String(isPercent ? +(Number(v) * 100).toFixed(4) : v))
export function fromText(text: string, isPercent = false): number | null {
  const t = text.replaceAll(',', '').trim()
  if (t === '') return null
  return isPercent ? +(Number(t) / 100).toFixed(6) : Number(t)
}
