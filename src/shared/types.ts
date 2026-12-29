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

export interface Month { month: string; electricity: number | null; received: number | null }

// Months before firstMonth were removed from the tabs; null = none were.
export interface Settings { rent: number; rentShare: number; electricityShare: number; sharedShare: number; firstMonth: string | null }

export interface Card { name: string; cycleStart: number; dueDay: number | null; discountPct: number | null }

export interface Loan { id: string; date: string; person: string; reason: string; amount: number; received: number | null }

export interface Data { expenses: Expense[]; months: Month[]; settings: Settings; cards: Card[]; loans: Loan[] }

export type FieldTable = 'months' | 'settings' | 'cards' | 'loans'
