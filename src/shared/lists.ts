import type { Who } from './types'

// The Sheet's own names and label colours.
export const CARDS: Record<string, string> = {
  'Jupiter RuPay Card': '#dcd0f7',
  'Swiggy HDFC Card': '#c0e6c4',
  'Amazon ICICI Card': '#fad4bc',
  UPI: '#c5dcf7',
  'Debit card': '#b6e5df',
  Cash: '#dfdeda',
}

export const CATEGORIES: Record<string, string> = {
  'Food & Dining': '#fad4bc',
  Groceries: '#c0e6c4',
  Shopping: '#f5cadf',
  'Fuel & Transport': '#f7dc7d',
  'Bills & Utilities': '#b6e5df',
  Health: '#fbe0de',
  'Personal care': '#e9e3fa',
  Entertainment: '#c5dcf7',
  Travel: '#daf1ee',
  Gifts: '#f8cbc8',
  Household: '#fbeab0',
  Subscriptions: '#cdbdf2',
  Education: '#e0edfb',
  Fitness: '#dff2e1',
  Insurance: '#efeeec',
  Investments: '#8fd4cb',
  'Family & Friends': '#fae3ee',
  'EMI & Loans': '#f2a9a4',
  Other: '#dfdeda',
}

export const WHO: Record<Who, string> = { Me: '#dfdeda', Roommate: '#f8cbc8', Shared: '#c5dcf7' }
