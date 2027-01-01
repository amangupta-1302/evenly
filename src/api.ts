import type { Card, Data, Expense, FieldTable, FieldValue, Loan, Phone } from './shared/types'

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return (res.status === 204 ? undefined : await res.json()) as T
}

const json = (method: string, body: unknown): RequestInit =>
  ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export const getData = () => request<Data>('/api/data')

export const collectPhone = () => request<Phone>('/api/phone', { method: 'POST' })

export const putExpense = ({ id, ...e }: Expense) => request<void>(`/api/expenses/${id}`, json('PUT', e))

export const putLoan = ({ id, ...l }: Loan) => request<void>(`/api/loans/${id}`, json('PUT', l))

export const postCard = (card: Pick<Card, 'name' | 'cycleStart'>) => request<void>('/api/cards', json('POST', card))

export const removeRow = (table: 'expenses' | 'loans', id: string) => request<void>(`/api/${table}/${id}`, { method: 'DELETE' })

export const patchField = (table: FieldTable, key: string, field: string, value: FieldValue) =>
  request<void>(`/api/${table}/${encodeURIComponent(key)}`, json('PATCH', { field, value }))
