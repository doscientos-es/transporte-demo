import { useApp } from '@/core/app'
import { isOffice } from '@/shell/access'
import { ClientPage } from './account'
import { CenterPage, CentersDirectory } from './centers'
import { ClientDirectory } from './directory'
import { Missing } from './shared'
import './clients.css'

export function ClientsPage() {
  const { path, session } = useApp()
  if (!isOffice(session.role)) return <Missing />
  const [, screen, key] = path.split('/')
  if (screen === 'centros') return key ? <CenterPage key={key} id={key} /> : <CentersDirectory />
  return key ? <ClientPage key={key} id={key} /> : <ClientDirectory />
}
