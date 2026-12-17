import type { MapRoute, MapStop } from '@/geo/types'
import { km } from '@/geo/geometry'
import { place, time } from './format'
import type { Route, State, Order } from './model'
import { etaOf, lateBy, nextStop, requireItem, unfinished } from './planning'

export function mapRoute(s: State, r: Route): MapRoute {
  const count = r.stops.filter((st) => st.kind === 'dropoff').length
  let number = 0
  const next = nextStop(r)
  const vehicle = s.vehicles.find((v) => v.id === r.vehicleId)
  const stops: MapStop[] = r.stops.map((st, i) => {
    const o = requireItem(s.orders, st.orderId)
    const a = place(o, st)
    const incident = s.incidents.some(
      (p) => (p.stopId ? p.stopId === st.id : p.orderId === o.id) && p.status !== 'resolved',
    )
    return {
      lat: a.lat,
      lng: a.lng,
      label: count > 1 ? a.street : a.city + ' · ' + a.name,
      done: !unfinished(st),
      kind: st.kind,
      eta: time(etaOf(s, r, st)),
      incident,
      number: count > 1 ? (st.kind === 'pickup' ? 0 : ++number) : i + 1,
    }
  })
  const index = r.stops.findIndex(unfinished)
  const segments = stops.map((st, i) => (i === 0 ? 0 : km(stops[i - 1], st)))
  const total = segments.reduce((n, x) => n + x, 0)
  let progress = r.status === 'done' ? 1 : 0
  if (index > 0 && next) {
    const before = r.stops[index - 1].completedAt ?? r.start
    const due = next.eta + r.delay
    const fraction =
      next.arrivedAt != null
        ? 1
        : Math.max(0, Math.min(0.985, (s.now - before) / Math.max(1, due - before)))
    progress =
      (segments.slice(0, index).reduce((n, x) => n + x, 0) + segments[index] * fraction) / (total || 1)
  }
  const status =
    r.status === 'blocked' || stops.some((st) => st.incident)
      ? 'incident'
      : r.status === 'done'
        ? 'done'
        : lateBy(s, r) > 0
          ? 'late'
          : r.status === 'active'
            ? 'active'
            : 'planned'
  return {
    id: r.id,
    label: r.name,
    vehicle: vehicle?.plate,
    vehicleType: vehicle?.type,
    eta: next ? time(etaOf(s, r, next)) : undefined,
    stops,
    status,
    progress,
  }
}
// A public view contains only the customer's two locations, never the other recipients.
export function shipmentMap(s: State, o: Order): MapRoute {
  const r = s.routes.find((t) => t.id === o.routeId)
  const base = r && mapRoute(s, r)
  const drop = r?.stops.findLast((st) => st.orderId === o.id && st.kind === 'dropoff')
  const eta = r && drop ? time(etaOf(s, r, drop)) : time(o.delivery[0])
  const delivered = o.status === 'delivered'
  const progress = delivered ? 1 : o.status === 'transit' && base ? base.progress : 0
  const incident = s.incidents.some((i) => i.orderId === o.id && i.status !== 'resolved')
  return {
    id: o.id,
    label: o.origin.city + ' → ' + o.destination.city,
    eta,
    status: incident ? 'incident' : delivered ? 'done' : o.status === 'transit' ? 'active' : 'planned',
    progress,
    vehicleType: o.vehicleType,
    stops: [
      { lat: o.origin.lat, lng: o.origin.lng, kind: 'pickup', done: progress > 0, label: o.origin.name },
      {
        lat: o.destination.lat,
        lng: o.destination.lng,
        kind: 'dropoff',
        label: o.destination.name,
        done: delivered,
        eta,
        incident,
      },
    ],
  }
}
