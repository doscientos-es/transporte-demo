import type { Invoice, Order, Session, State } from '@/core/model'
import { kindLabel } from '@/core/format'
import { serviceDay } from './actions'

export const documentKinds = {
  orden: 'Orden de transporte',
  albaran: 'Albarán',
  carta: 'Carta de porte',
  cmr: 'Carta de porte CMR',
  pod: 'Justificante de entrega',
  presupuesto: 'Presupuesto',
  factura: 'Factura',
  ticket: 'Ticket de gasto',
  vehiculo: 'Ficha de vehículo',
  conductor: 'Ficha de conductor',
}
export type DocumentType = keyof typeof documentKinds
export type DocumentRef = {
  id: string
  type: DocumentType
  ref: string
  title: string
  subtitle: string
  date: string
  clientId?: string
  orderIds: string[]
  routeIds: string[]
  vehicleIds: string[]
  driverIds: string[]
}

export const manager = (session: Session) => session.role === 'admin' || session.role === 'director'
export const isDriver = (session: Session) => session.role === 'truck' || session.role === 'van'

export function canSeeInvoice(session: Session, i: Invoice) {
  return (
    manager(session) ||
    (session.role === 'client' && session.clientId === i.clientId && i.status !== 'draft')
  )
}

export function canSeeQuote(session: Session, o: Order) {
  if (manager(session)) return true
  return (
    session.role === 'client' &&
    session.clientId === o.clientId &&
    o.status !== 'request' &&
    o.status !== 'cancelled' &&
    o.price > 0
  )
}

export function orderBelongsToDriver(s: State, o: Order, session: Session) {
  if (!isDriver(session) || !session.driverId) return false
  return (
    o.proofs.some((p) => p.driverId === session.driverId) ||
    s.routes.some(
      (r) =>
        r.id === o.routeId &&
        r.driverId === session.driverId &&
        r.status !== 'draft' &&
        r.stops.some((st) => st.orderId === o.id),
    )
  )
}

export function documentAllowed(s: State, session: Session, type: string, id: string) {
  const office = manager(session)
  const operational = office || session.role === 'traffic'
  switch (type) {
    case 'factura':
      return s.invoices.some((i) => i.id === id && canSeeInvoice(session, i))
    case 'ticket':
      return s.expenses.some(
        (e) => e.id === id && (office || (isDriver(session) && e.driverId === session.driverId)),
      )
    case 'vehiculo':
      return s.vehicles.some(
        (v) =>
          v.id === id &&
          (operational ||
            (isDriver(session) &&
              session.driverId &&
              (session.driverId === v.driverId ||
                s.routes.some(
                  (r) =>
                    r.driverId === session.driverId &&
                    r.status !== 'draft' &&
                    (r.vehicleId === id || r.trailerId === id),
                ) ||
                s.shifts.some((sh) => sh.vehicleId === id && sh.driverId === session.driverId)))),
      )
    case 'conductor':
      return s.drivers.some(
        (d) => d.id === id && (operational || (isDriver(session) && session.driverId === id)),
      )
    case 'presupuesto':
    case 'orden':
    case 'albaran':
    case 'carta':
    case 'cmr':
    case 'pod': {
      const o = s.orders.find((row) => row.id === id)
      if (!o) return false
      if (type === 'presupuesto')
        return canSeeQuote(session, o) && (o.status === 'request' ? Boolean(o.quote) : o.price > 0)
      if (o.status === 'request' || o.status === 'quoted') return false
      if (
        !operational &&
        !(session.role === 'client' && o.clientId === session.clientId) &&
        !orderBelongsToDriver(s, o, session)
      )
        return false
      if (type === 'pod')
        return o.proofs.some((p) => !isDriver(session) || p.driverId === session.driverId)
      if (type === 'cmr') return o.origin.country !== o.destination.country
      if (type === 'carta') return o.origin.country === o.destination.country
      return true
    }
    default:
      return false
  }
}

/** Build only authorised list/search metadata. A direct link is checked separately. */
export function documents(s: State, session: Session) {
  const refs: DocumentRef[] = []
  const customers = new Map(s.clients.map((c) => [c.id, c.name]))
  const routes = new Map(s.routes.map((r) => [r.id, r]))
  const orders = new Map(s.orders.map((o) => [o.id, o]))
  function add(
    type: DocumentType,
    ref: string,
    subtitle: string,
    date: string,
    extra: Partial<
      Pick<DocumentRef, 'orderIds' | 'routeIds' | 'clientId' | 'driverIds' | 'vehicleIds' | 'title'>
    > = {},
  ) {
    refs.push({
      id: type + '/' + ref,
      type,
      ref,
      title: documentKinds[type],
      subtitle,
      date,
      orderIds: [],
      routeIds: [],
      vehicleIds: [],
      driverIds: [],
      ...extra,
    })
  }
  function related(rows: Order[]) {
    const linked = rows.flatMap((o) => (o.routeId ? [routes.get(o.routeId)] : [])).filter((r) => !!r)
    return {
      orderIds: rows.map((o) => o.id),
      clientId: rows[0]?.clientId,
      routeIds: linked.map((r) => r.id),
      driverIds: linked.map((r) => r.driverId),
      vehicleIds: linked.flatMap((r) => (r.trailerId ? [r.vehicleId, r.trailerId] : [r.vehicleId])),
    }
  }

  for (const o of s.orders) {
    if (session.role === 'client' && o.clientId !== session.clientId) continue
    if (isDriver(session) && !orderBelongsToDriver(s, o, session)) continue
    const subtitle = [
      session.role === 'client' ? undefined : customers.get(o.clientId),
      o.origin.city + ' → ' + o.destination.city,
    ]
      .filter(Boolean)
      .join(' · ')
    const data = related([o])
    if (canSeeQuote(session, o) && (o.status === 'request' ? o.quote : o.price > 0))
      add('presupuesto', o.id, subtitle, o.quote?.proposedAt || o.date, data)
    if (o.status === 'request' || o.status === 'quoted') continue
    if (o.proofs.some((p) => !isDriver(session) || p.driverId === session.driverId))
      add('pod', o.id, subtitle, serviceDay(o), data)
    for (const type of [
      'orden',
      'albaran',
      o.origin.country === o.destination.country ? 'carta' : 'cmr',
    ] as const)
      add(type, o.id, subtitle, o.date, data)
  }
  for (const i of s.invoices) {
    if (!canSeeInvoice(session, i)) continue
    const rows = [...new Set(i.lines.map((l) => l.orderId))]
      .map((id) => orders.get(id))
      .filter((o) => !!o)
    add(
      'factura',
      i.id,
      [customers.get(i.clientId), rows.map((o) => o.id).join(' · ')].filter(Boolean).join(' · '),
      i.date,
      {
        ...related(rows),
        clientId: i.clientId,
        title: i.creditOf ? 'Abono' : i.status === 'draft' ? 'Borrador de factura' : 'Factura',
      },
    )
  }
  for (const e of s.expenses) {
    if (!manager(session) && !(isDriver(session) && session.driverId === e.driverId)) continue
    const rows = e.orderId ? [orders.get(e.orderId)].filter((o) => !!o) : []
    add('ticket', e.id, e.category + ' · ' + e.description, e.date, {
      ...related(rows),
      routeIds: [e.routeId],
      vehicleIds: [e.vehicleId],
      driverIds: [e.driverId],
    })
  }
  for (const v of s.vehicles)
    if (documentAllowed(s, session, 'vehiculo', v.id)) {
      const linked = s.routes.filter((r) => r.vehicleId === v.id || r.trailerId === v.id)
      add('vehiculo', v.id, v.plate + ' · ' + v.model + ' · ' + kindLabel[v.type], v.itv, {
        vehicleIds: [v.id],
        driverIds: linked.map((r) => r.driverId),
        routeIds: linked.map((r) => r.id),
      })
    }
  for (const d of s.drivers)
    if (documentAllowed(s, session, 'conductor', d.id)) {
      const linked = s.routes.filter((r) => r.driverId === d.id)
      add('conductor', d.id, d.name + ' · Permiso ' + d.license, d.licenseUntil, {
        driverIds: [d.id],
        vehicleIds: linked.map((r) => r.vehicleId),
        routeIds: linked.map((r) => r.id),
      })
    }
  return refs.sort((a, b) => {
    const resource = (r: DocumentRef) => r.type === 'vehiculo' || r.type === 'conductor'
    return Number(resource(a)) - Number(resource(b)) || b.date.localeCompare(a.date)
  })
}
