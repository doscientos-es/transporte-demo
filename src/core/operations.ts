import { addDays, event, place, remaining, time, uid } from './format'
import type { Incident, Order, Proof, Route, State, Stop } from './model'
import {
  conflicts,
  dwell,
  nextStop,
  requireItem,
  routeOrders,
  unfinished,
  readyDriver,
  readyVehicle,
  updateOdometer,
} from './planning'

export const reasons = [
  'Destinatario ausente',
  'Dirección incorrecta',
  'Avería',
  'Retraso por tráfico',
  'Acceso restringido',
  'Mercancía dañada',
  'Falta de bultos',
  'Rechazo de mercancía',
  'Entrega parcial',
  'Problema en la carga',
  'Espera en muelle',
  'Reprogramación',
  'Devolución',
  'Otra incidencia',
]
export type Report = {
  author?: string
  orderId: string
  type: string
  text: string
  photos?: string[]
  action: 'notify' | 'retry' | 'reschedule' | 'fail' | 'return' | 'breakdown' | 'delay'
  date?: string
  delay?: number
  stopId?: string
}

function current(s: State, routeId: string, stopId: string, arrived = true) {
  const route = requireItem(s.routes, routeId)
  const stop = nextStop(route)
  if (route.status !== 'active' || route.date !== s.today || !stop || stop.id !== stopId)
    throw new Error('Esta parada ya no está activa. Comprueba tu jornada.')
  if (arrived && stop.arrivedAt == null) throw new Error('Primero confirma la llegada.')
  const driver = requireItem(s.drivers, route.driverId)
  const vehicle = requireItem(s.vehicles, route.vehicleId)
  if (!readyVehicle(vehicle, s.today))
    throw new Error('Este vehículo está fuera de servicio. Contacta con tráfico.')
  if (
    s.shifts.some(
      (q) =>
        q.driverId === driver.id &&
        q.date === s.today &&
        q.end == null &&
        q.breaks.some((b) => b.end == null),
    )
  )
    throw new Error('Finaliza la pausa para continuar.')
  const order = requireItem(s.orders, stop.orderId)
  return { route, stop, order, driver, vehicle }
}
export function startRoute(s: State, routeId: string) {
  const r = requireItem(s.routes, routeId)
  if (r.date !== s.today || r.status !== 'published' || !nextStop(r))
    throw new Error('Solo se pueden iniciar rutas publicadas para hoy.')
  const vehicle = requireItem(s.vehicles, r.vehicleId)
  const driver = requireItem(s.drivers, r.driverId)
  if (!readyVehicle(vehicle, r.date) || !readyDriver(driver, r.date, vehicle.type))
    throw new Error('El vehículo o el conductor no están disponibles.')
  const error = conflicts(s, r).find((p) => !p.warning)
  if (error) throw new Error(error.message)
  if (
    s.routes.some(
      (other) =>
        other.id !== r.id &&
        ['active', 'blocked'].includes(other.status) &&
        [other.vehicleId, other.driverId, other.trailerId].some(
          (id) => id && [r.vehicleId, r.driverId, r.trailerId].includes(id),
        ),
    )
  )
    throw new Error('Hay otra ruta en curso con estos recursos.')
  r.status = 'active'
  r.startedAt ??= s.now
  for (const order of routeOrders(s, r, true)) {
    if (order.routeId !== r.id) continue
    order.status = 'transit'
    order.events.push(event(s, 'Ruta iniciada', driver.name))
  }
}

export function arrive(s: State, routeId: string, stopId: string) {
  const { route, stop, order, driver } = current(s, routeId, stopId, false)
  if (stop.arrivedAt != null) throw new Error('Ya se registró la llegada.')
  s.now = Math.max(s.now, stop.eta + route.delay)
  stop.arrivedAt = s.now
  route.delay = Math.max(route.delay, s.now - stop.eta)
  order.events.push(event(s, 'Llegada a ' + place(order, stop).name, driver.name))
}
function finishStop(s: State, order: Order, route: Route, stop: Stop) {
  stop.readyAt ??= s.now
  const wait = Math.max(0, stop.readyAt - (stop.arrivedAt ?? s.now))
  if (wait) {
    order.waitMin += wait
    order.waitCause ??= 'Espera en ' + place(order, stop).name
    order.waitReviewed = false
  }
  s.now = Math.max(s.now, stop.readyAt) + dwell(order)
  stop.completedAt = s.now
  route.delay = Math.max(route.delay, stop.completedAt - stop.eta - dwell(order))
  closeIfDone(s, route)
}
export function closeIfDone(s: State, r: Route) {
  if (!nextStop(r)) {
    r.status = 'done'
    r.endedAt = s.now
    updateOdometer(s, r.driverId, r.vehicleId, r.date)
  }
}
export function pickup(s: State, routeId: string, stopId: string, note?: string) {
  const { route, stop, order, driver } = current(s, routeId, stopId)
  if (stop.kind !== 'pickup') throw new Error('La parada actual es una entrega.')
  stop.outcome = 'done'
  stop.note = note
  finishStop(s, order, route, stop)
  order.status = 'transit'
  order.events.push(event(s, 'Mercancía recogida en ' + order.origin.city, driver.name))
  if (note) order.events.push(event(s, note, driver.name, true))
}
export function deliver(s: State, routeId: string, stopId: string, proof: Proof) {
  const { route, stop, order, driver, vehicle } = current(s, routeId, stopId)
  if (stop.kind !== 'dropoff' || order.status === 'delivered')
    throw new Error('No hay una entrega pendiente en esta parada.')
  const left = remaining(order)
  if (!Number.isInteger(proof.units) || proof.units < 1 || proof.units > left)
    throw new Error('Comprueba los bultos pendientes de entregar.')
  const partial = proof.units < left
  if (!proof.receiver.trim()) throw new Error('Identifica a la persona que recibe.')
  if ((partial || proof.damage) && !proof.note.trim()) throw new Error('Anota la diferencia o el daño.')
  if (!proof.signature && (vehicle.type !== 'van' || !proof.photos.length || partial || proof.damage))
    throw new Error('Es necesaria la firma de recepción.')
  if (
    [proof.palletsOut, proof.palletsIn].some((n) => !Number.isInteger(n) || n < 0) ||
    proof.palletsOut > order.pallets - order.proofs.reduce((n, p) => n + p.palletsOut, 0)
  )
    throw new Error('Comprueba la cantidad de palés entregados.')
  stop.outcome = partial ? 'partial' : 'done'
  finishStop(s, order, route, stop)
  const { lat, lng } = order.destination
  order.proofs.push({
    ...proof,
    position: { lat, lng },
    at: s.now,
    date: s.today,
    driverId: driver.id,
    routeId,
    vehicleId: route.vehicleId,
  })
  order.status = partial ? 'partial' : 'delivered'
  order.events.push(
    event(
      s,
      (partial ? 'Entrega parcial' : 'Entrega confirmada') + ' · ' + proof.units + ' bultos',
      driver.name,
    ),
  )
  if (partial || proof.damage)
    report(s, {
      orderId: order.id,
      stopId,
      type: proof.damage ? 'Mercancía dañada' : 'Entrega parcial',
      text: proof.note,
      photos: proof.photos,
      action: 'notify',
    })
}
export function report(s: State, input: Report) {
  const { action, type, text, orderId, stopId, photos = [] } = input
  const o = requireItem(s.orders, orderId)
  const r = s.routes.find((r) => r.id === o.routeId)
  const stop = r?.stops.find((st) => (stopId ? st.id === stopId : st.orderId === o.id && unfinished(st)))
  const driver = s.drivers.find((d) => d.id === r?.driverId)
  const by = input.author ?? driver?.name ?? 'Tráfico'
  const incident: Incident = {
    id: uid('IN'),
    orderId,
    routeId: r?.id,
    stopId: stop?.id,
    driverId: driver?.id,
    type,
    priority:
      action === 'breakdown' || /dañ|parcial|avería|falta|rechazo/i.test(type) ? 'Alta' : 'Media',
    date: s.today,
    at: s.now,
    owner: 'Tráfico',
    status: 'open',
    text,
    photos,
    events: [event(s, text || type, by)],
    blocksBilling: /dañ|parcial|falta|rechazo/i.test(type) || action === 'return' || action === 'fail',
  }
  if (!text.trim()) throw new Error('Describe brevemente lo ocurrido.')
  if (!r && action !== 'notify' && action !== 'reschedule')
    throw new Error('Este cambio requiere una ruta asignada.')
  if (stop && stop.orderId !== o.id) throw new Error('Esta parada pertenece a otra expedición.')
  s.incidents.unshift(incident)
  o.events.push(event(s, 'Incidencia · ' + type, by))
  if (action === 'breakdown' && r) {
    if (r.status !== 'active' && r.status !== 'published')
      throw new Error('No hay una ruta publicada o en marcha.')
    const vehicle = requireItem(s.vehicles, r.vehicleId)
    vehicle.status = 'breakdown'
    vehicle.inspections.unshift({
      date: s.today,
      text: 'Inmovilizado · ' + text,
      cost: 0,
      odometer: vehicle.odometer,
    })
    r.status = 'blocked'
    r.blockedAt = s.now
    for (const other of routeOrders(s, r, true)) {
      if (other.id !== o.id)
        other.events.push(event(s, 'Transporte detenido. Buscando otro vehículo.', 'Tráfico'))
    }
  } else if (action === 'delay' && r) {
    const delay = input.delay ?? 30
    if (!Number.isInteger(delay) || delay < 1 || delay > 720)
      throw new Error('Introduce un retraso entre 1 y 720 minutos.')
    r.delay += delay
    for (const affected of routeOrders(s, r, true))
      affected.events.push(event(s, 'Retraso previsto de ' + delay + ' min', 'Tráfico'))
  } else if (action === 'reschedule') {
    reschedule(s, incident.id, input.date ?? addDays(s.today, 1))
  } else if (r && (action === 'retry' || action === 'fail' || action === 'return')) {
    if (!stop || !unfinished(stop)) throw new Error('Selecciona una parada pendiente.')
    if (action === 'retry' && stop.kind !== 'dropoff')
      throw new Error('Los reintentos se aplican a entregas.')
    if (action === 'retry') {
      const eta = Math.max(s.now + 15, (r.stops.at(-1)?.eta ?? 0) + 10)
      r.stops.push({ id: uid('P'), orderId, kind: stop.kind, eta })
      r.end = eta + dwell(o)
      o.events.push(event(s, 'Segundo intento previsto a las ' + time(eta + r.delay), by))
    } else {
      for (const st of r.stops.filter((st) => st.orderId === o.id && unfinished(st))) {
        st.outcome = action === 'return' ? 'returned' : 'failed'
        st.completedAt = s.now
      }
      o.status = action === 'return' ? 'returned' : 'failed'
    }
    stop.outcome = action === 'return' ? 'returned' : 'failed'
    stop.completedAt = s.now
    stop.note = text
    closeIfDone(s, r)
  }
  return incident
}
export function reschedule(s: State, id: string, date: string) {
  const i = requireItem(s.incidents, id),
    o = requireItem(s.orders, i.orderId)
  if (
    ['cancelled', 'delivered', 'returned', 'request', 'quoted'].includes(o.status) ||
    !date ||
    date < s.today
  )
    throw new Error('Elige una fecha válida para una expedición pendiente.')
  const r = s.routes.find((r) => r.id === o.routeId)
  if (r) {
    for (const st of r.stops.filter((st) => st.orderId === o.id && unfinished(st))) {
      st.outcome = 'rescheduled'
      st.completedAt = s.now
    }
    closeIfDone(s, r)
  }
  o.routeId = undefined
  o.status = 'accepted'
  o.date = date
  o.events.push(event(s, 'Reprogramada para el ' + date.split('-').reverse().join('/'), 'Tráfico'))
  resolve(s, id, 'Reprogramada para ' + date + '. Pendiente de asignar.')
}
export function resolve(s: State, id: string, note: string) {
  const i = requireItem(s.incidents, id)
  const o = requireItem(s.orders, i.orderId)
  if (i.status === 'resolved') throw new Error('La incidencia ya está resuelta.')
  if (s.routes.some((r) => r.id === i.routeId && r.status === 'blocked') && i.type === 'Avería')
    throw new Error('Asigna un relevo o vuelve a poner en servicio el vehículo antes de cerrar.')
  if (!note.trim()) throw new Error('Indica cómo se ha resuelto.')
  i.status = 'resolved'
  i.events.push(event(s, note, i.owner))
  o.events.push(event(s, 'Incidencia resuelta · ' + i.type, 'Tráfico'))
}
export function changeVehicleStatus(
  s: State,
  vehicleId: string,
  status: 'available' | 'workshop' | 'breakdown',
  text: string,
) {
  const vehicle = requireItem(s.vehicles, vehicleId)
  vehicle.status = status
  vehicle.inspections.unshift({ date: s.today, text, cost: 0, odometer: vehicle.odometer })
  for (const r of s.routes.filter(
    (r) => [r.vehicleId, r.trailerId].includes(vehicleId) && r.status !== 'done',
  )) {
    const next = nextStop(r)
    if (!next) continue
    if (status === 'available') {
      if (
        r.status === 'blocked' &&
        [r.vehicleId, r.trailerId].every(
          (id) => !id || requireItem(s.vehicles, id).status === 'available',
        )
      ) {
        if (r.blockedAt != null && r.startedAt != null) r.delay += Math.max(0, s.now - r.blockedAt)
        r.blockedAt = undefined
        r.status = r.startedAt == null ? 'published' : 'active'
        for (const issue of s.incidents.filter(
          (i) => i.routeId === r.id && i.type === 'Avería' && i.status !== 'resolved',
        ))
          resolve(s, issue.id, 'Vehículo de nuevo disponible')
      }
    } else if (r.status !== 'blocked') {
      const issue = report(s, {
        orderId: next.orderId,
        stopId: next.id,
        type: 'Avería',
        text,
        action: 'notify',
      })
      issue.priority = 'Alta'
      if (r.status !== 'draft') {
        r.status = 'blocked'
        r.blockedAt = s.now
      }
    }
  }
}
export function cancelOrder(s: State, id: string) {
  const o = requireItem(s.orders, id)
  if (!['request', 'quoted', 'accepted', 'assigned', 'published'].includes(o.status) || o.proofs.length)
    throw new Error('Ya no se puede cancelar esta expedición.')
  if (o.routeId) {
    const route = requireItem(s.routes, o.routeId)
    for (const stop of route.stops.filter((st) => st.orderId === id && unfinished(st))) {
      stop.outcome = 'cancelled'
      stop.completedAt = s.now
    }
    closeIfDone(s, route)
  }
  o.status = 'cancelled'
  o.events.push(event(s, 'Expedición cancelada'))
}
