import type { Data, Expense, FieldTable, Loan } from './shared/types'

export class LockedError extends Error {}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  if (res.status === 401) throw new LockedError()
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return (res.status === 204 ? undefined : await res.json()) as T
}

const json = (method: string, body: unknown): RequestInit =>
  ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export async function login(password: string): Promise<boolean> {
  try {
    await request<void>('/api/login', json('POST', { password }))
    return true
  } catch (e) {
    if (e instanceof LockedError) return false
    throw e
  }
}

export const getData = () => request<Data>('/api/data')

export const putExpense = ({ id, ...e }: Expense) => request<void>(`/api/expenses/${id}`, json('PUT', e))

export const putLoan = ({ id, ...l }: Loan) => request<void>(`/api/loans/${id}`, json('PUT', l))

export const removeRow = (table: 'expenses' | 'loans', id: string) => request<void>(`/api/${table}/${id}`, { method: 'DELETE' })

export const patchField = (table: FieldTable, key: string, field: string, value: number | string | null) =>
  request<void>(`/api/${table}/${encodeURIComponent(key)}`, json('PATCH', { field, value }))
