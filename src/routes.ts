import { useSyncExternalStore } from 'react'

export type Route = { name: 'monthly' | 'categories' | 'mine' | 'settings' } | { name: 'expenses'; month: string }

export function parseRoute(hash: string): Route {
  const [, screen, month] = hash.replace(/^#/, '').split('/')
  if (screen === 'categories' || screen === 'mine' || screen === 'settings') return { name: screen }
  if (screen === 'expenses' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) return { name: 'expenses', month }
  return { name: 'monthly' }
}

const onHashChange = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

// Hash routes so the phone's back button works without a router library.
export const useHash = (): string => useSyncExternalStore(onHashChange, () => location.hash)
