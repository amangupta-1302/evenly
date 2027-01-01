export type Who = 'Me' | 'Roommate' | 'Shared'

// Dates are 'YYYY-MM-DD', months 'YYYY-MM', and every percentage or share is a fraction (0.1 = 10%).
export interface Expense {
  id: string
  date: string
  card: string
  description: string
  category: string
  amount: number
  discountPct: number | null
  discountRs: number | null
  refund: boolean
  who: Who
  month: string // the month it is settled in
}

// tab: true = added to the tabs by hand, false = removed from them, null = the app decides.
export interface Month { month: string; electricity: number | null; received: number | null; tab: boolean | null }

export interface Settings { rent: number; rentShare: number; electricityShare: number; sharedShare: number; myName: string; roommateName: string }

// No cycleStart = no statement, like UPI. A removed card stays here, so its past expenses keep their numbers and colour.
export interface Card { name: string; cycleStart: number | null; dueDay: number | null; discountPct: number | null; removed: boolean }

export interface Loan { id: string; date: string; person: string; reason: string; amount: number; received: number | null }

export interface Data { expenses: Expense[]; months: Month[]; settings: Settings; cards: Card[]; loans: Loan[] }

// A file from the iPhone that couldn't be added, and why. Its expense has card '' when the app has no such card, and is null when the file can't be read.
export interface Waiting { file: string; expense: Expense | null; why: string }

// problem: why none could be collected, or ''.
export interface Phone { added: number; waiting: Waiting[]; problem: string }

export type FieldTable = 'months' | 'settings' | 'cards' | 'loans'
export type FieldValue = number | string | boolean | null
