import type { getDatabase } from '@netlify/database'
import type { Card, Data, Expense, FieldTable, FieldValue, Loan, Month, Settings } from '../src/shared/types'

export type DB = ReturnType<typeof getDatabase>

// Dates leave Postgres as text and money as float8, so pg never returns JS Dates or numbers as strings.
export async function getData(db: DB): Promise<Data> {
  const [expenses, months, settings, cards, loans] = await Promise.all([
    db.sql<Expense>`
      SELECT id, to_char(spent_on, 'YYYY-MM-DD') AS date, card, description, category, amount::float8 AS amount,
             discount_pct::float8 AS "discountPct", discount_rs::float8 AS "discountRs", refund, who, settle_month AS month
      FROM expenses ORDER BY spent_on DESC, added_order DESC`.execute(),
    db.sql<Month>`SELECT month, electricity::float8 AS electricity, received::float8 AS received, tab FROM months ORDER BY month`.execute(),
    db.sql<Settings>`
      SELECT rent::float8 AS rent, rent_share::float8 AS "rentShare", electricity_share::float8 AS "electricityShare", shared_share::float8 AS "sharedShare",
             my_name AS "myName", roommate_name AS "roommateName"
      FROM settings`.execute(),
    db.sql<Card>`
      SELECT name, cycle_start AS "cycleStart", due_day AS "dueDay", discount_pct::float8 AS "discountPct", removed FROM cards ORDER BY position`.execute(),
    db.sql<Loan>`
      SELECT id, to_char(lent_on, 'YYYY-MM-DD') AS date, person, reason, amount::float8 AS amount, received::float8 AS received
      FROM loans ORDER BY lent_on DESC, added_order DESC`.execute(),
  ])
  return { expenses, months, settings: settings[0], cards, loans }
}

// Same id again = update, so a retry after a lost connection never adds a second row.
export async function saveExpense(db: DB, e: Expense): Promise<void> {
  await db.sql`
    INSERT INTO expenses (id, spent_on, card, description, category, amount, discount_pct, discount_rs, refund, who, settle_month)
    VALUES (${e.id}::uuid, ${e.date}::date, ${e.card}, ${e.description}, ${e.category}, ${e.amount}::numeric,
            ${e.discountPct}::numeric, ${e.discountRs}::numeric, ${e.refund}, ${e.who}, ${e.month})
    ON CONFLICT (id) DO UPDATE SET
      spent_on = EXCLUDED.spent_on, card = EXCLUDED.card, description = EXCLUDED.description, category = EXCLUDED.category,
      amount = EXCLUDED.amount, discount_pct = EXCLUDED.discount_pct, discount_rs = EXCLUDED.discount_rs,
      refund = EXCLUDED.refund, who = EXCLUDED.who, settle_month = EXCLUDED.settle_month`.execute()
}

export async function saveLoan(db: DB, l: Loan): Promise<void> {
  await db.sql`
    INSERT INTO loans (id, lent_on, person, reason, amount, received)
    VALUES (${l.id}::uuid, ${l.date}::date, ${l.person}, ${l.reason}, ${l.amount}::numeric, ${l.received}::numeric)
    ON CONFLICT (id) DO UPDATE SET
      lent_on = EXCLUDED.lent_on, person = EXCLUDED.person, reason = EXCLUDED.reason, amount = EXCLUDED.amount, received = EXCLUDED.received`.execute()
}

export async function addCard(db: DB, c: Pick<Card, 'name' | 'cycleStart'>): Promise<void> {
  await db.pool.query('INSERT INTO cards (name, cycle_start, position) SELECT $1, $2::int, max(position) + 1 FROM cards', [c.name, c.cycleStart])
}

export async function deleteRow(db: DB, table: 'expenses' | 'loans', id: string): Promise<void> {
  await db.pool.query(`DELETE FROM ${table} WHERE id = $1::uuid`, [id])
}

const KEY: Record<FieldTable, string> = { months: 'month', settings: 'id', cards: 'name', loans: 'id' }
// The only names that ever reach the SQL text below; anything else is undefined and throws.
const COLUMN: Record<string, string> = {
  electricity: 'electricity', received: 'received', rent: 'rent', rentShare: 'rent_share', electricityShare: 'electricity_share',
  sharedShare: 'shared_share', myName: 'my_name', roommateName: 'roommate_name', tab: 'tab',
  name: 'name', cycleStart: 'cycle_start', dueDay: 'due_day', discountPct: 'discount_pct', removed: 'removed', amount: 'amount',
}

// One field at a time, so saving the bill can't put back an old "received" amount.
export async function setField(db: DB, table: FieldTable, key: string, field: string, value: FieldValue): Promise<boolean> {
  const column = COLUMN[field]
  if (!column) throw new Error(`Unknown field ${field}`)
  const query = table === 'months'
    ? `INSERT INTO months (month, ${column}) VALUES ($1, $2) ON CONFLICT (month) DO UPDATE SET ${column} = EXCLUDED.${column}`
    : `UPDATE ${table} SET ${column} = $2 WHERE ${KEY[table]}::text = $1`
  return (await db.pool.query(query, [key, value])).rowCount === 1
}
