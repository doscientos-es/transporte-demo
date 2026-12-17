import { event, place, time } from '@/core/format'
import { etaOf, unfinished, windowOf } from '@/core/planning'
import type { Route, Shift, State, Stop, Vehicle } from '@/core/model'

export const inspectionItems = [
  'Luces, frenos y señales',
  'Neumáticos y niveles',
  'Puertas, cierres y sujeciones',
  'Documentación y equipo de seguridad',
]

export function duration(minutes: number) {
  const count = Math.max(0, Math.round(minutes))
  const hours = Math.floor(count / 60)
  const rest = count % 60
  return [hours && hours + ' h', (rest || !hours) && rest + ' min'].filter(Boolean).join(' ')
}

export const pending = unfinished

export function routesForDriver(s: State, driverId: string) {
  return s.routes
    .filter((r) => r.driverId === driverId && r.status !== 'draft')
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
}

export function selectRoute(routes: Route[], today: string, requested: string | null) {
  const todays = routes.filter((r) => r.date === today)
  return (
    routes.find((r) => r.id === requested) ??
    todays.find((r) => r.status === 'active' || r.status === 'blocked') ??
    todays.find((r) => r.status === 'published') ??
    todays.at(-1) ??
    routes.find((r) => r.date > today) ??
    routes.at(-1)
  )
}

export function ownRoute(s: State, driverId: string, routeId: string) {
  const route = s.routes.find((r) => r.id === routeId && r.driverId === driverId && r.status !== 'draft')
  if (!route) throw new Error('Esta ruta ya no está en tu agenda. Revisa las asignaciones.')
  return route
}

export function stopData(s: State, route: Route, stop: Stop) {
  const order = s.orders.find((o) => o.id === stop.orderId)
  if (!order) throw new Error('Falta el envío de esta parada.')
  const address = place(order, stop)
  const window = windowOf(order, stop)
  const eta = stop.completedAt == null ? etaOf(s, route, stop) : (stop.arrivedAt ?? stop.completedAt)
  return { order, address, window, eta }
}

export function currentShift(s: State, driverId: string) {
  return s.shifts.find((sh) => sh.driverId === driverId && sh.date === s.today && sh.end == null)
}

/** Un retorno puede usar otra jornada del mismo conductor y vehículo en la misma fecha. */
export function routeShift(s: State, route: Route) {
  const at = route.endedAt ?? s.now
  const visits = s.shifts.filter(
    (sh) =>
      sh.driverId === route.driverId &&
      sh.vehicleId === route.vehicleId &&
      sh.date === route.date &&
      sh.start <= at &&
      (sh.end == null || sh.end >= at),
  )
  const start = route.startedAt ?? route.start
  return visits.find((sh) => sh.start <= start && (sh.end ?? at) >= start) ?? visits.at(-1)
}

function openDuty(s: State, driverId: string) {
  const shift = currentShift(s, driverId)
  if (!shift) throw new Error('Inicia tu jornada antes de continuar.')
  return shift
}

export function currentStop(s: State, driverId: string, routeId: string, stopId: string) {
  const route = ownRoute(s, driverId, routeId)
  const stop = route.stops.find(pending)
  if (route.date !== s.today || route.status !== 'active' || stop?.id !== stopId) {
    throw new Error('La parada ha cambiado. Consulta la ruta actualizada.')
  }
  const shift = openDuty(s, driverId)
  if (shift.vehicleId !== route.vehicleId) throw new Error('Revisa el vehículo asignado a esta ruta.')
  if (ongoingBreak(shift)) throw new Error('Termina la pausa antes de continuar.')
  return { route, stop }
}

export function startDuty(
  s: State,
  driverId: string,
  routeId: string,
  odometer: number,
  checklist: string[],
) {
  const route = ownRoute(s, driverId, routeId)
  const vehicle = s.vehicles.find((v) => v.id === route.vehicleId)
  if (route.date !== s.today || !['published', 'active'].includes(route.status))
    throw new Error('Elige una ruta disponible para hoy.')
  if (currentShift(s, driverId)) throw new Error('Tu jornada ya ha empezado.')
  if (!vehicle || vehicle.status !== 'available' || vehicle.archived)
    throw new Error('El vehículo está fuera de servicio. Contacta con Tráfico.')
  if (inspectionItems.some((item) => !checklist.includes(item)))
    throw new Error('Falta revisar algún punto del vehículo.')
  if (!validOdometer(odometer, vehicle.odometer))
    throw new Error('El kilometraje debe respetar la última lectura del vehículo.')
  s.shifts.push({
    driverId,
    vehicleId: vehicle.id,
    date: s.today,
    start: s.now,
    odometer,
    checklist: [...inspectionItems],
    breaks: [],
  })
  vehicle.odometer = odometer
  vehicle.inspections.unshift({
    date: s.today,
    text: 'Revisión de salida a las ' + time(s.now) + ' · ' + inspectionItems.join(', '),
    cost: 0,
    odometer,
  })
}

export const ongoingBreak = (shift: Shift | undefined) => shift?.breaks.find((b) => b.end == null)

export function startBreak(s: State, driverId: string) {
  const shift = openDuty(s, driverId)
  if (ongoingBreak(shift)) throw new Error('Ya hay una pausa en curso.')
  shift.breaks.push({ start: s.now })
}

export function finishBreak(s: State, driverId: string, minutes: number) {
  const resting = ongoingBreak(openDuty(s, driverId))
  if (!resting) throw new Error('No hay ninguna pausa abierta.')
  if (!Number.isInteger(minutes) || minutes < Math.max(1, s.now - resting.start) || minutes > 1440)
    throw new Error('Revisa la duración. Debe incluir el tiempo que ya llevas en pausa.')
  resting.end = resting.start + minutes
  s.now = resting.end
}

export function validOdometer(value: number, min: number) {
  return Number.isSafeInteger(value) && value >= min && value < 10_000_000
}

export function endDuty(s: State, driverId: string, odometer: number) {
  const shift = openDuty(s, driverId)
  const vehicle = s.vehicles.find((v) => v.id === shift.vehicleId)
  if (ongoingBreak(shift)) throw new Error('Cierra la pausa antes de terminar la jornada.')
  if (s.routes.some((r) => r.driverId === driverId && r.date === s.today && r.status === 'active'))
    throw new Error('Todavía hay una ruta en curso. Revisa las paradas pendientes.')
  if (!vehicle || !validOdometer(odometer, Math.max(shift.odometer, vehicle.odometer)))
    throw new Error('El kilometraje final no puede ser menor que la última lectura.')
  vehicle.odometer = odometer
  shift.end = s.now
  shift.endOdometer = odometer
}

export function markDockReady(
  s: State,
  driverId: string,
  routeId: string,
  stopId: string,
  minutes: number,
) {
  const { route, stop } = currentStop(s, driverId, routeId, stopId)
  if (stop.arrivedAt == null || stop.readyAt != null) throw new Error('Revisa la hora de llegada.')
  if (!Number.isInteger(minutes) || minutes < Math.max(0, s.now - stop.arrivedAt) || minutes > 1440)
    throw new Error('Revisa el tiempo en muelle.')
  const { order } = stopData(s, route, stop)
  s.now = stop.arrivedAt + minutes
  stop.readyAt = s.now
  order.events.push(
    event(
      s,
      'Muelle disponible · ' + duration(minutes) + ' de espera',
      s.drivers.find((d) => d.id === driverId)?.name,
    ),
  )
}

export function breakMinutes(shift: Shift, now: number) {
  return shift.breaks.reduce((sum, b) => sum + Math.max(0, (b.end ?? now) - b.start), 0)
}

/** Reparto nacional ligero y conducción con previsión de pausas se presentan por separado. */
export function showDrivingTime(s: State, r: Route, v: Vehicle) {
  const weight = v.mma + (s.vehicles.find((t) => t.id === r.trailerId)?.mma ?? 0)
  return (
    weight > 3500 ||
    (weight > 2500 &&
      r.stops.some((stop) => {
        const order = s.orders.find((o) => o.id === stop.orderId)
        return order && (order.origin.country !== 'ES' || order.destination.country !== 'ES')
      }))
  )
}

/** Cuenta solo tramos en viaje registrados, descontando pausas, operaciones de muelle y horas sin ruta.
 * Aproximación orientativa, sin datos de tacógrafo. */
export function drivingEstimate(s: State, shift: Shift) {
  let segmentStart = shift.start
  let firstPart = false
  const end = shift.end ?? s.now
  for (const b of shift.breaks) {
    const length = (b.end ?? end) - b.start
    if (length >= 45 || (firstPart && length >= 30)) {
      segmentStart = b.end ?? end
      firstPart = false
    } else if (length >= 15) firstPart = true
  }
  let travelled = 0
  for (const route of s.routes) {
    if (
      route.driverId !== shift.driverId ||
      route.vehicleId !== shift.vehicleId ||
      route.date !== shift.date ||
      route.startedAt == null
    )
      continue
    let departed = route.startedAt
    for (const stop of route.stops) {
      if (stop.arrivedAt == null && stop.outcome) continue
      const start = Math.max(departed, segmentStart)
      const finish = Math.min(stop.arrivedAt ?? route.endedAt ?? end, end)
      const pauses = shift.breaks.reduce(
        (sum, b) => sum + Math.max(0, Math.min(finish, b.end ?? end) - Math.max(start, b.start)),
        0,
      )
      travelled += Math.max(0, finish - start - pauses)
      if (stop.completedAt == null) break
      departed = stop.completedAt
    }
  }
  return { travelled, left: Math.max(0, 270 - travelled), pause: firstPart ? 30 : 45 }
}

export function routeStats(r: Route) {
  const deliveries = r.stops.filter((stop) => stop.kind === 'dropoff')
  const ids = new Set(deliveries.map((stop) => stop.orderId))
  const delivered = new Set(
    deliveries.filter((stop) => stop.outcome === 'done').map((stop) => stop.orderId),
  )
  const pendingIds = new Set(deliveries.filter(pending).map((stop) => stop.orderId))
  return {
    delivered: delivered.size,
    total: ids.size,
    pending: pendingIds.size,
    incidents: ids.size - delivered.size - pendingIds.size,
    visited: r.stops.filter((stop) => !pending(stop)).length,
    collected: r.stops.filter((stop) => stop.kind === 'pickup' && stop.outcome === 'done').length,
  }
}
