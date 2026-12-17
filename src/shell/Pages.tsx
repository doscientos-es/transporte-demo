import { lazy } from 'react'
import { useApp } from '@/core/app'
import { moduleOf } from './access'
import { Button, Empty } from '@/ui'
import { Dashboard } from '@/desk/Dashboard'
const Issues = lazy(() => import('@/issues').then((m) => ({ default: m.IssuePage })))
const Clients = lazy(() => import('@/clients').then((m) => ({ default: m.ClientsPage })))
const Fleet = lazy(() => import('@/fleet').then((m) => ({ default: m.FleetPage })))
const Traffic = lazy(() => import('@/traffic').then((m) => ({ default: m.TrafficPage })))
const Portal = lazy(() => import('@/portal').then((m) => ({ default: m.PortalPage })))
const PortalHeader = lazy(() =>
  import('@/portal/PortalHeader').then((m) => ({ default: m.PortalHeader })),
)
const Orders = lazy(() => import('@/orders/Orders').then((m) => ({ default: m.OrdersPage })))
const Finance = lazy(() => import('@/finance').then((m) => ({ default: m.FinancePage })))
const Driver = lazy(() => import('@/driver').then((m) => ({ default: m.DriverPage })))
export function Pages() {
  const { path, go, session } = useApp()
  const area = moduleOf(path)
  const header = session.role === 'client' ? <PortalHeader /> : null
  if (['presupuestos', 'facturacion', 'gastos', 'informes', 'documentos'].includes(area))
    return (
      <>
        {header}
        <Finance />
      </>
    )
  if (area === 'expediciones' || area === 'bandeja' || path === '/portal/nueva')
    return (
      <>
        {header}
        <Orders />
      </>
    )
  if (area === 'portal' || area === 'seguimiento') return <Portal />
  if (area === 'conductor') return <Driver />
  if (area === 'incidencias') return <Issues />
  if (area === 'clientes' || area === 'centros') return <Clients />
  if (area === 'flota' || area === 'conductores') return <Fleet />
  if (area === 'trafico') return <Traffic />
  if (area === 'inicio') return <Dashboard />
  return (
    <Empty
      title="No se encuentra la página"
      action={<Button onClick={() => go('/inicio')}>Volver al inicio</Button>}
    />
  )
}
