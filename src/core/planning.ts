import { km } from '@/geo/geometry'
import { addDays, dayDiff, event, kindLabel, place, time, uid } from './format'
import type { Address, Driver, Order, Route, State, Stop, Vehicle, VehicleType } from './model'

export function requireItem<T extends { id: string }>(rows: T[], id: string | undefined) {
  const found = rows.find((item) => item.id === id)
  if (!found) throw new Error('El registro ya no está disponible. Actualiza la selección.')
  return found
}
export const routeLabels = {
  draft: 'Asignada',
  published: 'Publicada',
  active: 'En ruta',
  blocked: 'Inmovilizada',
  done: 'Finalizada',
}
export const unfinished = (stop: Stop) => !stop.outcome && stop.completedAt == null
export const nextStop = (route: Route) => route.stops.find(unfinished)
export function routeOrders(s: State, route: Route, pendingOnly = false) {
  const ids = new Set(route.stops.filter((st) => !pendingOnly || unfinished(st)).map((st) => st.orderId))
  return s.orders.filter((o) => ids.has(o.id))
}
export const isAway = (driver: Driver, day: string) =>
  driver.absences.some((a) => a.start <= day && a.end >= day)
export const canDrive = (driver: Driver, type: VehicleType) =>
  type === 'van' || (type === 'rigid' && driver.license !== 'B') || driver.license === 'C+E'
export const readyVehicle = (v: Vehicle, day: string) =>
  !v.archived && v.status === 'available' && v.itv >= day && v.insurance >= day
export const readyDriver = (d: Driver, day: string, type: VehicleType) =>
  !d.archived &&
  !isAway(d, day) &&
  canDrive(d, type) &&
  d.licenseUntil >= day &&
  (type === 'van' || (!!d.capUntil && d.capUntil >= day))
export function occupied(s: State, id: string, day = s.today, at = s.now) {
  return s.routes.some(
    (r) =>
      r.date === day &&
      [r.vehicleId, r.trailerId, r.driverId].includes(id) &&
      r.status !== 'done' &&
      (r.status === 'blocked' || r.status === 'active' || (r.start <= at && r.end + r.delay > at)),
  )
}
export const windowOf = (o: Order, st: Stop) => (st.kind === 'pickup' ? o.pickup : o.delivery)
export function lateBy(s: State, route: Route, stop = nextStop(route)) {
  if (!stop) return 0
  const o = requireItem(s.orders, stop.orderId)
  const eta = stop.arrivedAt ?? Math.max(stop.eta + route.delay, route.date === s.today ? s.now : 0)
  return Math.max(0, eta - windowOf(o, stop)[1])
}
export function etaOf(s: State, r: Route, st: Stop) {
  return st.arrivedAt ?? Math.max(st.eta + r.delay, r.date === s.today ? s.now : 0)
}
export function distanceMinutes(distance: number, van = false) {
  if (!distance) return 0
  const mins = Math.ceil((distance / (distance < 25 ? (van ? 26 : 30) : distance < 80 ? 55 : 76)) * 60)
  return mins + (van ? 0 : Math.floor((mins - 1) / 270) * 45)
}
export const dwell = (o: Order) => (o.vehicleType === 'van' ? 3 : 15)
export const stopFor = (o: Order, kind: Stop['kind']): Stop => ({
  id: uid('P'),
  orderId: o.id,
  kind,
  eta: kind === 'pickup' ? o.pickup[0] : o.delivery[0],
})
export function orderedStops(orders: Order[]) {
  const pickups = orders
    .filter((o) => !o.proofs.length)
    .map((o) => stopFor(o, 'pickup'))
    .sort((a, b) => a.eta - b.eta)
  let last = orders.find((o) => o.id === pickups.at(-1)?.orderId)?.origin ?? orders[0].origin
  const remaining = orders.slice()
  const drops: Stop[] = []
  while (remaining.length) {
    const value = (o: Order) =>
      km(last, o.destination) + Math.max(0, o.delivery[0] - orders[0].delivery[0]) * 0.13
    remaining.sort((a, b) => value(a) - value(b))
    const o = remaining.shift()!
    drops.push(stopFor(o, 'dropoff'))
    last = o.destination
  }
  return [...pickups, ...drops]
}
export function routeName(s: State, stops: Stop[]) {
  if (!stops.length) return 'Ruta sin paradas'
  const first = requireItem(s.orders, stops[0].orderId)
  const last = requireItem(s.orders, stops.at(-1)!.orderId)
  const start = first.origin.city,
    end = last.destination.city
  return start === end ? 'Reparto · ' + start : start + ' → ' + end
}
// Hold the vehicle at the point where it stopped until its replacement arrives.
export function legProgress(r: Route, index: number, now: number) {
  const next = r.stops[index]
  if (index < 1 || !next) return 0
  if (next.arrivedAt != null) return 1
  const rescue = r.handovers?.findLast((h) => h.stopId === next.id)
  const before = rescue?.readyAt ?? r.stops[index - 1].completedAt ?? r.start
  const start = rescue?.fraction ?? 0
  const due = next.eta + r.delay
  const at = r.blockedAt ?? now
  return Math.min(0.985, start + (1 - start) * Math.max(0, (at - before) / Math.max(1, due - before)))
}

export function vehicleKm(r: Route, vehicleId: string) {
  const before = r.handovers ?? []
  const earlier = before.reduce((n, h) => n + (h.previousVehicle === vehicleId ? h.distance : 0), 0)
  const current = r.vehicleId === vehicleId ? r.km - before.reduce((n, h) => n + h.distance, 0) : 0
  return Math.round(Math.max(0, earlier + current) * 10) / 10
}
export function updateOdometer(s: State, driverId: string, vehicleId: string, date: string) {
  const shift = s.shifts.find(
    (w) => w.vehicleId === vehicleId && w.driverId === driverId && w.date === date && w.end == null,
  )
  if (!shift) return
  const v = requireItem(s.vehicles, vehicleId)
  const distance = s.routes
    .filter((t) => t.date === date)
    .reduce((n, t) => {
      if (
        t.driverId === driverId &&
        t.vehicleId === vehicleId &&
        t.status === 'done' &&
        t.startedAt != null &&
        (t.endedAt ?? 0) >= shift.start
      )
        return n + vehicleKm(t, vehicleId)
      return (
        n +
        (t.handovers ?? []).reduce(
          (a, h) =>
            a +
            (h.previousDriver === driverId && h.previousVehicle === vehicleId && h.readyAt >= shift.start
              ? h.distance
              : 0),
          0,
        )
      )
    }, 0)
  v.odometer = Math.max(v.odometer, shift.odometer + Math.round(distance))
}
export function schedule(s: State, r: Route) {
  let prev: Address | undefined
  let at = r.start,
    total = 0,
    empty = 0
  const aboard = new Set<string>()
  const pickupIds = new Set(r.stops.filter((st) => st.kind === 'pickup').map((st) => st.orderId))
  r.stops.forEach((st) => {
    if (!pickupIds.has(st.orderId)) aboard.add(st.orderId)
  })
  for (const stop of r.stops) {
    const order = requireItem(s.orders, stop.orderId)
    const address = place(order, stop)
    const d = prev ? km(prev, address) : 0
    if (!aboard.size) empty += d
    total += d
    const eta = Math.max(at + distanceMinutes(d, order.vehicleType === 'van'), windowOf(order, stop)[0])
    if (unfinished(stop)) stop.eta = eta
    at = stop.completedAt ?? stop.eta + dwell(order)
    if (stop.kind === 'pickup') aboard.add(order.id)
    else aboard.delete(order.id)
    prev = address
  }
  const first = r.stops[0] && requireItem(s.orders, r.stops[0].orderId)
  // An agreed empty approach is part of the trip, outside the customer stops.
  const approach = (first?.emptyKm ?? 0) + (r.handovers ?? []).reduce((n, h) => n + h.approach, 0)
  r.km = Math.round((total + approach) * 10) / 10
  r.emptyKm = Math.round((empty + approach) * 10) / 10
  r.end = Math.max(r.start + 5, at)
  return r
}
export function newRoute(s: State, orders: Order[], start?: number) {
  if (!orders.length) throw new Error('Elige al menos una expedición.')
  const stops = orderedStops(orders),
    date = orders[0].date
  const r: Route = {
    id: uid('R'),
    name: routeName(s, stops),
    date,
    status: 'draft',
    driverId: '',
    vehicleId: '',
    start: start ?? Math.max(date === s.today ? s.now : 0, stops[0].eta),
    end: 0,
    stops,
    delay: 0,
    km: 0,
    emptyKm: 0,
  }
  return schedule(s, r)
}

export function loadOf(s: State, r: Route) {
  let kg = 0,
    m3 = 0,
    pallets = 0
  const peak = { kg, m3, pallets }
  const actions = new Set(r.stops.filter((st) => st.kind === 'pickup').map((st) => st.orderId))
  const aboard = new Set<string>()
  function change(o: Order, loading: boolean) {
    if (loading === aboard.has(o.id)) return
    const sign = loading ? 1 : -1
    kg += sign * o.kg
    m3 += sign * o.m3
    pallets += sign * o.pallets
    if (loading) aboard.add(o.id)
    else aboard.delete(o.id)
    peak.kg = Math.max(peak.kg, kg)
    peak.m3 = Math.max(peak.m3, m3)
    peak.pallets = Math.max(peak.pallets, pallets)
  }
  for (const st of r.stops) if (!actions.has(st.orderId)) change(requireItem(s.orders, st.orderId), true)
  for (const st of r.stops)
    if (!['cancelled', 'rescheduled', 'failed'].includes(st.outcome ?? ''))
      change(requireItem(s.orders, st.orderId), st.kind === 'pickup')
  return peak
}

const rank = { van: 0, rigid: 1, truck: 2, trailer: 3 }
export function requiredType(orders: Order[]) {
  return orders.reduce<Order['vehicleType']>(
    (max, o) => (rank[o.vehicleType] > rank[max] ? o.vehicleType : max),
    'van',
  )
}
export function overlaps(other: Route, r: Route) {
  const offset = dayDiff(other.date, r.date) * 1440
  return (
    r.id !== other.id &&
    other.status !== 'done' &&
    other.start + offset < r.end + r.delay &&
    (other.end + offset + other.delay > r.start || (other.status === 'blocked' && offset === 0))
  )
}
export type Problem = { message: string; warning?: boolean }
export function conflicts(s: State, r: Route): Problem[] {
  const problems: Problem[] = []
  function fail(message: string) {
    problems.push({ message })
  }
  const v = s.vehicles.find((v) => v.id === r.vehicleId),
    d = s.drivers.find((d) => d.id === r.driverId)
  const trailer = s.vehicles.find((v) => v.id === r.trailerId)
  const orders = routeOrders(s, r, true)
  const load = loadOf(s, r)
  if (!orders.length) fail('La ruta necesita al menos una parada pendiente.')
  if (!v || v.type === 'trailer') fail('Selecciona el vehículo de tracción.')
  if (!d) fail('Selecciona quién conduce.')
  if (v) {
    if (!readyVehicle(v, r.date))
      fail(v.plate + ' está fuera de servicio o tiene la documentación caducada. Elige otro vehículo.')
    if (v.type === 'truck' && (!trailer || trailer.type !== 'trailer'))
      fail('Asigna un semirremolque disponible para la cabeza tractora.')
    if (v.type !== 'truck' && trailer) fail('Este vehículo no admite semirremolque.')
    if (trailer && !readyVehicle(trailer, r.date))
      fail('El semirremolque no está disponible para esta fecha.')
    if (rank[v.type] < rank[requiredType(orders)])
      fail(
        'Se necesita ' +
          kindLabel[requiredType(orders)].toLowerCase() +
          ' o un vehículo de capacidad superior.',
      )
    if (orders.some((o) => o.requirements.includes('Acceso urbano')) && v.type !== 'van')
      fail('El acceso urbano solo admite furgonetas.')
    const capacity = trailer ?? v
    const needs = Array.from(new Set(orders.flatMap((o) => o.requirements))).filter(
      (x) =>
        !['Acceso urbano'].includes(x) && !capacity.equipment.includes(x) && !v.equipment.includes(x),
    )
    if (needs.length)
      fail('Falta equipamiento para el servicio. Busca ' + needs.join(', ').toLowerCase() + '.')
    for (const [key, unit] of [
      ['kg', 'kg'],
      ['m3', 'm³'],
      ['pallets', 'palés'],
    ] as const) {
      const max = Math.min(v[key], capacity[key])
      if (load[key] > max + 0.001)
        fail(
          'Exceso de ' +
            Math.round((load[key] - max) * 10) / 10 +
            ' ' +
            unit +
            '. El límite es ' +
            max +
            ' ' +
            unit +
            '. Divide la carga o cambia el vehículo.',
        )
    }
    if (d && !readyDriver(d, r.date, v.type))
      fail(d.name + ' está ausente o no dispone del permiso y documentación necesarios.')
  }
  for (const other of s.routes.filter((a) => overlaps(a, r))) {
    const conflict =
      other.driverId === r.driverId
        ? 'El conductor'
        : other.vehicleId === r.vehicleId
          ? 'El vehículo'
          : other.trailerId && other.trailerId === r.trailerId
            ? 'El semirremolque'
            : ''
    if (conflict)
      fail(
        conflict +
          ' ya está en ' +
          other.id +
          ' de ' +
          time(other.start) +
          ' a ' +
          time(other.end + other.delay) +
          '. Ajusta la salida o el recurso.',
      )
  }
  if (r.date < s.today || (r.date === s.today && r.status === 'draft' && r.start < s.now))
    problems.push({
      message: 'La salida prevista ya ha pasado. Revisa el horario antes de publicar.',
      warning: true,
    })
  const picked = new Set<string>()
  for (const stop of r.stops) {
    const o = requireItem(s.orders, stop.orderId)
    if (stop.kind === 'pickup') picked.add(o.id)
    if (!unfinished(stop)) continue
    if (
      stop.kind === 'dropoff' &&
      r.stops.some((st) => st.orderId === o.id && st.kind === 'pickup') &&
      !picked.has(o.id)
    )
      fail('La recogida de ' + o.id + ' debe preceder a su entrega.')
    const end = windowOf(o, stop)[1]
    if (stop.eta + r.delay > end)
      problems.push({
        message:
          o.id +
          ' llegaría ' +
          (stop.eta + r.delay - end) +
          ' min después de las ' +
          time(end) +
          '. Adelanta la salida o acuerda otra ventana.',
        warning: true,
      })
  }
  return problems
}
export function suggestion(s: State, r: Route) {
  const orders = routeOrders(s, r, true)
  if (!orders.length) return
  const type = requiredType(orders)
  const origin = r.rescuePoint ?? orders[0].origin
  const busy = new Set(
    s.routes.filter((o) => overlaps(o, r)).flatMap((o) => [o.driverId, o.vehicleId, o.trailerId]),
  )
  const load = loadOf(s, r)
  const free = s.vehicles.filter(
    (v) =>
      readyVehicle(v, r.date) &&
      !busy.has(v.id) &&
      v.kg >= load.kg &&
      v.m3 + 0.001 >= load.m3 &&
      v.pallets >= load.pallets,
  )
  const nearest = (v: Vehicle) => km(requireItem(s.addresses, v.base), origin)
  const vans = free
    .filter((v) => v.type !== 'trailer' && rank[v.type] >= rank[type])
    .sort((a, b) => rank[a.type] - rank[b.type] || nearest(a) - nearest(b))
  for (const v of vans) {
    const d = s.drivers
      .filter((d) => readyDriver(d, r.date, v.type) && !busy.has(d.id))
      .sort(
        (a, b) =>
          Number(b.id === v.driverId) - Number(a.id === v.driverId) ||
          Number(!b.carrier) - Number(!a.carrier),
      )[0]
    if (!d) continue
    for (const trailer of v.type === 'truck'
      ? free.filter((tr) => tr.type === 'trailer')
      : [undefined]) {
      const plan = { ...r, vehicleId: v.id, driverId: d.id, trailerId: trailer?.id }
      if (!conflicts(s, plan).some((p) => !p.warning)) return plan
    }
  }
}
export function assign(s: State, r: Route, publish = false) {
  const existing = s.routes.find((a) => a.id === r.id)
  if (existing && ['active', 'blocked', 'done'].includes(existing.status))
    throw new Error('Esta ruta ya comenzó. Usa el relevo de tráfico.')
  const copy = structuredClone(r)
  copy.status = publish ? 'published' : 'draft'
  const error = conflicts(s, copy).find((p) => !p.warning)
  if (error) throw new Error(error.message)
  const orders = routeOrders(s, copy, true)
  if (
    orders.some(
      (o) =>
        (o.routeId && o.routeId !== copy.id) ||
        !['accepted', 'assigned', 'published'].includes(o.status),
    )
  )
    throw new Error('Solo puedes asignar expediciones aceptadas y libres.')
  if (existing) {
    for (const o of routeOrders(s, existing, true))
      if (!orders.some((other) => other.id === o.id)) {
        o.status = 'accepted'
        o.routeId = undefined
        o.events.push(event(s, 'Pendiente de nueva asignación', 'Tráfico'))
      }
    Object.assign(existing, copy)
  } else s.routes.unshift(copy)
  const d = requireItem(s.drivers, r.driverId)
  for (const order of orders) {
    order.routeId = r.id
    order.date = r.date
    order.status = publish ? 'published' : 'assigned'
    order.events.push(
      event(
        s,
        (publish ? 'Ruta publicada para ' : 'Asignación guardada con ') + d.name,
        'Tráfico',
        true,
      ),
    )
    if (publish) order.events.push(event(s, 'Recogida programada para las ' + time(r.start), 'Tráfico'))
  }
}
export function publishRoute(s: State, id: string) {
  const route = requireItem(s.routes, id)
  if (route.status !== 'draft') throw new Error('La ruta ya no está en preparación.')
  assign(s, route, true)
}
export function cloneOrder(s: State, o: Order, date: string, asRequest = false) {
  const next: Order = {
    ...structuredClone(o),
    id: uid('TR'),
    date,
    routeId: undefined,
    status: asRequest ? 'request' : 'accepted',
    proofs: [],
    events: [
      event(s, asRequest ? 'Solicitud recibida' : 'Orden duplicada desde ' + o.id, 'Operaciones'),
    ],
    archived: false,
    message: undefined,
    waitFee: undefined,
    waitReviewed: undefined,
    waitMin: 0,
    waitCause: undefined,
    quote: undefined,
  }
  if (asRequest) next.price = 0
  s.orders.unshift(next)
  return next
}
export function duplicateRoute(s: State, r: Route, startDay: string, count = 1, period = 1) {
  if (startDay <= s.today || count < 1 || count > 15 || !Number.isInteger(count))
    throw new Error('Elige una fecha futura y de una a quince repeticiones.')
  const created: Route[] = []
  for (let i = 0; i < count; i++) {
    const date = addDays(startDay, period * i)
    const orders = routeOrders(s, r)
      .filter((o) => o.status !== 'cancelled')
      .map((o) => cloneOrder(s, o, date))
    if (!orders.length) throw new Error('La ruta no tiene expediciones para repetir.')
    const run = {
      ...newRoute(s, orders, r.start),
      name: r.name,
      vehicleId: r.vehicleId,
      driverId: r.driverId,
      trailerId: r.trailerId,
      recurrence: count > 1 ? r.id : undefined,
    }
    const choice = conflicts(s, run).some((p) => !p.warning) ? suggestion(s, run) : run
    if (!choice)
      throw new Error('Sin recursos disponibles para ' + date + '. Reduce el número de repeticiones.')
    assign(s, choice)
    created.push(choice)
  }
  return created
}
