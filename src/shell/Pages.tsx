import { lazy } from 'react'
import { useApp } from '@/core/app'
import { moduleOf } from './access'
import { Button, Empty } from '@/ui'
import { Dashboard } from '@/desk/Dashboard'
const Orders = lazy(() => import('@/orders/Orders').then((m) => ({ default: m.OrdersPage })))
const Finance = lazy(() => import('@/finance').then((m) => ({ default: m.FinancePage })))
const Driver = lazy(() => import('@/driver').then((m) => ({ default: m.DriverPage })))
export function Pages() {
  const { path, go } = useApp()
  const area = moduleOf(path)
  if (['presupuestos', 'facturacion', 'gastos', 'informes', 'documentos'].includes(area))
    return <Finance />
  if (area === 'expediciones' || area === 'bandeja' || path === '/portal/nueva') return <Orders />
  if (area === 'conductor') return <Driver />
  if (area === 'inicio') return <Dashboard />
  return (
    <Empty
      title="No se encuentra la página"
      action={<Button onClick={() => go('/')}>Volver al inicio</Button>}
    />
  )
}
