import {
  Banknote,
  BarChart3,
  Building2,
  ClipboardList,
  ContactRound,
  Files,
  Inbox,
  LayoutDashboard,
  ReceiptText,
  Route as RouteIcon,
  Truck,
  TriangleAlert,
  Calculator,
} from 'lucide-react'
import type { Role, Session, State } from '@/core/model'
import { documentAllowed } from '@/finance/library'

export const profiles: Record<Role, { name: string; label: string; home: string; hint: string }> = {
  director: {
    name: 'Marta Puig',
    label: 'Dirección',
    home: '/inicio',
    hint: 'Operaciones y resultados',
  },
  traffic: {
    name: 'Dani Montes',
    label: 'Jefe de tráfico',
    home: '/trafico',
    hint: 'Flota, rutas e incidencias',
  },
  admin: { name: 'Mar Vega', label: 'Administración', home: '/inicio', hint: 'Pedidos y facturación' },
  truck: { name: 'Hugo Rueda', label: 'Conductor de camión', home: '/conductor', hint: 'Ruta nacional' },
  van: {
    name: 'Alba Miró',
    label: 'Repartidor de furgoneta',
    home: '/conductor',
    hint: 'Reparto urbano',
  },
  client: { name: 'Lumbre Hogar', label: 'Cliente', home: '/portal', hint: 'Envíos y justificantes' },
}

export function asProfile(s: State, role: Role, id?: string): Session {
  if (role === 'client') {
    const client =
      s.clients.find((c) => c.id === (id ?? 'CL-01') && !c.archived) ??
      s.clients.find((c) => !c.archived)!
    return { role, name: client.name, clientId: client.id }
  }
  if (role === 'truck' || role === 'van') {
    const driver =
      s.drivers.find((d) => d.id === (id ?? (role === 'van' ? 'D-02' : 'D-01')) && !d.archived) ??
      s.drivers.find((d) => !d.archived)!
    return { role, name: driver.name, driverId: driver.id }
  }
  return { role, name: profiles[role].name }
}
export const isOffice = (role: Role) => role === 'director' || role === 'admin' || role === 'traffic'
export const managesMoney = (role: Role) => role === 'director' || role === 'admin'
const everyone: Role[] = ['admin', 'traffic', 'director']
const money: Role[] = ['admin', 'director']
const desk: Role[] = ['traffic', 'director']
export const navigation = [
  { id: 'inicio', label: 'Inicio', href: '/inicio', icon: LayoutDashboard, group: '', roles: everyone },
  { id: 'bandeja', label: 'Solicitudes', href: '/bandeja', icon: Inbox, group: '', roles: money },
  { id: 'trafico', label: 'Tráfico', href: '/trafico', icon: RouteIcon, group: '', roles: desk },
  {
    id: 'expediciones',
    label: 'Expediciones',
    mobileLabel: 'Envíos',
    href: '/expediciones',
    icon: ClipboardList,
    group: '',
    roles: everyone,
  },
  {
    id: 'incidencias',
    label: 'Incidencias',
    mobileLabel: 'Avisos',
    href: '/incidencias',
    icon: TriangleAlert,
    group: '',
    roles: everyone,
  },
  {
    id: 'clientes',
    label: 'Clientes',
    href: '/clientes',
    icon: Building2,
    group: 'Recursos',
    roles: everyone,
  },
  { id: 'flota', label: 'Flota', href: '/flota', icon: Truck, group: 'Recursos', roles: everyone },
  {
    id: 'conductores',
    label: 'Conductores',
    href: '/conductores',
    icon: ContactRound,
    group: 'Recursos',
    roles: everyone,
  },
  {
    id: 'documentos',
    label: 'Documentos',
    href: '/documentos',
    icon: Files,
    group: 'Recursos',
    roles: everyone,
  },
  {
    id: 'presupuestos',
    label: 'Presupuestos',
    href: '/presupuestos',
    icon: Calculator,
    group: 'Gestión',
    roles: money,
  },
  { id: 'gastos', label: 'Gastos', href: '/gastos', icon: ReceiptText, group: 'Gestión', roles: money },
  {
    id: 'facturacion',
    label: 'Facturación',
    mobileLabel: 'Facturas',
    href: '/facturacion',
    icon: Banknote,
    group: 'Gestión',
    roles: money,
  },
  {
    id: 'informes',
    label: 'Rentabilidad',
    href: '/informes',
    icon: BarChart3,
    group: 'Gestión',
    roles: money,
  },
]
export const moduleOf = (path: string) => {
  const part = path.split('/')[1]
  return part === 'rutas' ? 'trafico' : part === 'centros' ? 'clientes' : part || 'inicio'
}
export function allowed(s: State, session: Session, path: string) {
  const [, part, ref, id] = path.split('/')
  if (part === 'centros') return isOffice(session.role)
  if (part === 'seguimiento') return true
  if (part === 'documentos' && ref) return documentAllowed(s, session, ref, id)
  if (session.role === 'client') {
    if (part === 'portal')
      return (
        !ref || ref === 'nueva' || s.orders.some((o) => o.clientId === session.clientId && o.id === ref)
      )
    if (part === 'presupuestos')
      return (
        !!ref &&
        s.orders.some((o) => o.clientId === session.clientId && o.id === ref && o.status !== 'request')
      )
    if (part === 'facturacion')
      return (
        !!ref &&
        s.invoices.some((i) => i.clientId === session.clientId && i.id === ref && i.status !== 'draft')
      )
    return false
  }
  if (!isOffice(session.role)) return part === 'conductor' || part === 'documentos'
  return navigation.some((n) => n.id === moduleOf(path) && n.roles.includes(session.role))
}
const partOfDriver = (path: string) => path === '/conductor' || path.startsWith('/conductor/')
export function initialSession(s: State, path: string): Session | null {
  if (path === '/') return null
  let saved: Session | null = null
  try {
    saved = JSON.parse(sessionStorage.getItem('tramo.profile') ?? 'null')
  } catch {
    /* Session cookies may be disabled. */
  }
  if (saved && Object.hasOwn(profiles, saved.role))
    return asProfile(s, saved.role, saved.driverId ?? saved.clientId)
  return asProfile(
    s,
    partOfDriver(path)
      ? 'truck'
      : path.startsWith('/portal') || path.startsWith('/seguimiento')
        ? 'client'
        : 'director',
  )
}
