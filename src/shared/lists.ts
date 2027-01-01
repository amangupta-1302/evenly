import type { Who } from './types'

// By a card's place in the list; after the last, they start again.
export const CARD_COLOURS = ['#dcd0f7', '#c0e6c4', '#fad4bc', '#c5dcf7', '#b6e5df', '#dfdeda', '#f5cadf', '#f7dc7d', '#f2a9a4']

// Each category and its label colour.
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
