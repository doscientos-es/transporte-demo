import { createContext, useContext } from 'react'
import type { Mutate, Role, Session, State } from './model'

export type NoticeTone = 'success' | 'error' | 'info'
export interface App {
  state: State
  session: Session
  mutate: Mutate
  go: (path: string, replace?: boolean) => void
  path: string
  params: URLSearchParams
  notify: (message: string, tone?: NoticeTone) => void
  switchRole: (role: Role, id?: string, path?: string) => void
  profiles: () => void
  present: () => void
}
export const AppContext = createContext<App | null>(null)
export function useApp() {
  const app = useContext(AppContext)
  if (!app) throw new Error('No se pudo cargar el espacio de trabajo.')
  return app
}
