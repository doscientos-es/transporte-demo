import { useApp } from '@/core/app'
import { Billing } from './billing'
import { NotAvailable } from './common'
import { DocumentList, DocumentPage } from './documents'
import { ExpensesPage } from './expenses'
import { InvoiceDetail } from './invoice-detail'
import { manager } from './library'
import { QuoteDetail, QuoteList } from './quotes'
import { Reports } from './reports'

export function FinancePage() {
  const { session, path } = useApp()
  const [, screen, key, id] = path.split('/')
  const office = manager(session)
  if (screen === 'documentos') return key && id ? <DocumentPage type={key} id={id} /> : <DocumentList />
  if (!office && session.role !== 'client') return <NotAvailable />
  if (screen === 'presupuestos') return key ? <QuoteDetail key={key} id={key} /> : <QuoteList />
  if (screen === 'facturacion') return key ? <InvoiceDetail key={key} id={key} /> : <Billing />
  if (!office) return <NotAvailable />
  if (screen === 'gastos') return <ExpensesPage />
  if (screen === 'informes') return <Reports routeId={key === 'ruta' ? id : undefined} />
  return <NotAvailable />
}
