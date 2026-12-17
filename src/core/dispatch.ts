import { airKm, km, positionAt } from '@/geo/geometry'
import { event, place, time, uid } from './format'
import {
  assign,
  conflicts,
  distanceMinutes,
  loadOf,
  legProgress,
  updateOdometer,
  newRoute,
  nextStop,
  occupied,
  overlaps,
  readyDriver,
  readyVehicle,
  requireItem,
  routeName,
  routeOrders,
  schedule,
  stopFor,
  suggestion,
  unfinished,
} from './planning'
import { resolve } from './operations'
import type { Address, Driver, Order, Route, State, Vehicle } from './model'

export function parking(s: State, vehicle: Vehicle, at = s.now, day = s.today) {
  const prior = s.routes
    .filter(
      (r) =>
        r.vehicleId === vehicle.id &&
        r.date === day &&
        r.status === 'done' &&
        (r.endedAt ?? r.end) <= at,
    )
    .sort((a, b) => (b.endedAt ?? b.end) - (a.endedAt ?? a.end))[0]
  const stop = prior?.stops.findLast((st) => st.outcome === 'done')
  return stop ? place(requireItem(s.orders, stop.orderId), stop) : requireItem(s.addresses, vehicle.base)
}
const total = (list: number[]) => list.reduce((sum, n) => sum + n, 0)
const one = (n: number) => Math.round(n * 10) / 10
export function smartPlan(s: State, selected: Order[]) {
  const draft = { ...s, routes: [...s.routes], orders: [...s.orders] }
  const todo = selected
    .filter((o) => !o.archived && o.status === 'accepted' && !o.routeId)
    .slice()
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.pickup[1] - b.pickup[1] || Number(b.urgent) - Number(a.urgent),
    )
  const plans: Route[] = []
  const unplaced: Order[] = []
  const grouped: Order[][] = []
  const independent = total(todo.map((o) => o.km + o.emptyKm))
  while (todo.length) {
    const first = todo.shift()!
    const group = [first]
    let best = suggestion(draft, newRoute(draft, group))
    if (!best || conflicts(s, best).some((c) => c.warning)) {
      unplaced.push(first)
      continue
    }
    const near = todo
      .filter(
        (o) =>
          o.date === first.date &&
          o.vehicleType === first.vehicleType &&
          airKm(o.origin, first.origin) < 15 &&
          airKm(o.destination, first.destination) < 55,
      )
      .sort((a, b) => airKm(a.destination, first.destination) - airKm(b.destination, first.destination))
    for (const order of near) {
      if (group.length >= 12) break
      const combined = newRoute(draft, [...group, order])
      if (combined.km > best.km + order.km + order.emptyKm) continue
      const fit = suggestion(draft, combined)
      if (!fit || conflicts(draft, fit).length) continue
      best = fit
      group.push(order)
      todo.splice(todo.indexOf(order), 1)
    }
    plans.push(best)
    grouped.push(group)
    draft.routes.push(best)
  }
  return {
    plans,
    unplaced,
    grouped,
    before: one(independent - total(unplaced.map((o) => o.km + o.emptyKm))),
    after: one(total(plans.map((r) => r.km))),
  }
}
export function applyPlan(s: State, routes: Route[], publish = false) {
  if (!routes.length) throw new Error('No hay rutas compatibles para guardar.')
  for (const plan of routes) assign(s, plan, publish)
}

export function returnOptions(s: State) {
  const options = []
  const available = s.orders.filter(
    (o) => o.status === 'accepted' && !o.routeId && o.date === s.today && !o.archived,
  )
  for (const r of s.routes.filter(
    (r) => r.date === s.today && r.status === 'done' && r.endedAt != null,
  )) {
    const v = requireItem(s.vehicles, r.vehicleId)
    if (v.type === 'van' || !readyVehicle(v, s.today)) continue
    const base = requireItem(s.addresses, v.base)
    const stop = r.stops.findLast((st) => st.kind === 'dropoff' && st.outcome === 'done')
    if (!stop) continue
    const end = requireItem(s.orders, stop.orderId).destination
    const original = km(end, base)
    if (
      original < 65 ||
      s.routes.some(
        (a) => a.id !== r.id && a.date === r.date && a.vehicleId === v.id && a.start > r.start,
      )
    )
      continue
    const d = requireItem(s.drivers, r.driverId)
    for (const order of available) {
      const approach = km(end, order.origin),
        back = km(order.destination, base)
      const empty = one(approach + back)
      if (empty >= original * 0.72) continue
      const start = Math.max(s.now + distanceMinutes(approach), order.pickup[0])
      const candidate = {
        ...newRoute(s, [order], start),
        vehicleId: r.vehicleId,
        driverId: r.driverId,
        trailerId: r.trailerId,
      }
      candidate.emptyKm = empty
      candidate.km = one(order.km + empty)
      const additionalHours = (candidate.end - start - 30) / 60
      if (conflicts(s, candidate).length || additionalHours + (r.end - r.start - 30) / 60 > 9) continue
      const hourly = d.hourly
      const perKm = v.costKm + v.liters100 * 1.42
      const costEmpty = Math.round(original * perKm + (distanceMinutes(original) * hourly) / 60)
      const costLoaded =
        Math.round(
          candidate.km * perKm +
            ((candidate.end - start + distanceMinutes(approach) + distanceMinutes(back)) * hourly) / 60,
        ) + order.tollCost
      const benefit = order.price - costLoaded + costEmpty
      if (benefit <= 0) continue
      options.push({
        r,
        v,
        d,
        end,
        base,
        original,
        order,
        approach,
        back,
        empty,
        avoided: one(original - empty),
        candidate,
        costEmpty,
        costLoaded,
        benefit,
      })
    }
  }
  return options.sort((a, b) => b.benefit - a.benefit)
}
export function applyReturn(s: State, routeId: string, orderId: string) {
  const option = returnOptions(s).find((x) => x.r.id === routeId && x.order.id === orderId)
  if (!option) throw new Error('La vuelta ya no está disponible. Actualiza la propuesta.')
  const { order, candidate, v, costLoaded } = option
  order.emptyKm = option.empty
  order.plannedCost = costLoaded
  order.fuelCost = Math.round(candidate.km * v.liters100 * 1.42)
  order.events.push(
    event(
      s,
      'Retorno de ' + routeId + ' · ' + option.avoided + ' km en vacío evitados',
      'Tráfico',
      true,
    ),
  )
  assign(s, candidate, true)
  return candidate.id
}

function closestBase(s: State, r: Route): Address {
  const next = nextStop(r)!
  const address = place(requireItem(s.orders, next.orderId), next)
  const previous = r.stops.findLast((st) => st.outcome === 'done')
  if (!previous) return address
  const from = place(requireItem(s.orders, previous.orderId), previous)
  const point = positionAt(from, address, legProgress(r, r.stops.indexOf(next), s.now))
  return s.addresses.slice().sort((a, b) => airKm(a, point) - airKm(b, point))[0]
}
export type Rescue = {
  vehicle: Vehicle
  driver: Driver
  at: Address
  distance: number
  minutes: number
  eta: number
  plan: Route
}
export function rescueOptions(s: State, r: Route) {
  if (r.status !== 'blocked' || !nextStop(r)) return []
  const at = closestBase(s, r)
  const main = requireItem(s.vehicles, r.vehicleId)
  const options: Rescue[] = []
  for (const vehicle of s.vehicles) {
    if (
      vehicle.id === r.vehicleId ||
      vehicle.type !== main.type ||
      !readyVehicle(vehicle, s.today) ||
      occupied(s, vehicle.id)
    )
      continue
    const distance = km(parking(s, vehicle), at)
    const minutes = distanceMinutes(distance) + 25
    const idle = r.startedAt == null ? 0 : Math.max(0, s.now - (r.blockedAt ?? s.now))
    const delay = Math.max(r.delay + minutes + idle, s.now + minutes - nextStop(r)!.eta)
    const tentative = { ...r, vehicleId: vehicle.id, rescuePoint: at, delay }
    const used = new Set(s.routes.filter((a) => overlaps(a, tentative)).map((a) => a.driverId))
    const driver = s.drivers
      .filter((d) => readyDriver(d, s.today, vehicle.type) && !used.has(d.id) && !occupied(s, d.id))
      .sort(
        (a, b) =>
          Number(b.id === vehicle.driverId) - Number(a.id === vehicle.driverId) ||
          Number(!b.carrier) - Number(!a.carrier),
      )[0]
    if (!driver) continue
    const trailer = s.vehicles.find((v) => v.id === r.trailerId)
    const trailerId =
      trailer && !readyVehicle(trailer, s.today)
        ? s.vehicles.find((v) => v.type === 'trailer' && readyVehicle(v, s.today) && !occupied(s, v.id))
            ?.id
        : r.trailerId
    const plan = { ...tentative, driverId: driver.id, trailerId }
    if (conflicts(s, plan).some((p) => !p.warning)) continue
    const eta = nextStop(r)!.eta + delay
    options.push({ vehicle, driver, at, distance, minutes, eta, plan })
  }
  return options.sort((a, b) => a.minutes - b.minutes)
}
export function applyRescue(s: State, routeId: string, vehicleId: string) {
  const route = requireItem(s.routes, routeId)
  const choice = rescueOptions(s, route).find((c) => c.vehicle.id === vehicleId)
  if (!choice) throw new Error('Ya no hay disponibilidad. Actualiza el relevo.')
  const previous = requireItem(s.vehicles, route.vehicleId)
  const oldDriver = route.driverId
  const name = choice.driver.name
  const orders = routeOrders(s, route, true)
  const shift = s.shifts.find((w) => w.driverId === oldDriver && w.date === s.today && w.end == null)
  const current = nextStop(route)!
  const index = route.stops.indexOf(current)
  const fraction = legProgress(route, index, s.now)
  const address = (i: number) => place(requireItem(s.orders, route.stops[i].orderId), route.stops[i])
  let driven = 0
  for (let i = 1; i <= index; i++)
    driven += km(address(i - 1), address(i)) * (i === index ? fraction : 1)
  if (index > 0) driven += requireItem(s.orders, route.stops[0].orderId).emptyKm
  for (const leg of route.handovers ?? []) driven += leg.approach - leg.distance
  const leg = {
    stopId: current.id,
    previousVehicle: previous.id,
    previousDriver: oldDriver,
    distance: one(Math.max(0, driven)),
    approach: choice.distance,
    readyAt: s.now + choice.minutes,
    fraction,
  }
  Object.assign(route, choice.plan)
  route.blockedAt = undefined
  route.handovers = [...(route.handovers ?? []), leg]
  if (shift) {
    updateOdometer(s, oldDriver, previous.id, route.date)
    shift.end = s.now
    shift.endOdometer = previous.odometer
    const pause = shift.breaks.find((b) => b.end == null)
    if (pause) pause.end = s.now
  }
  route.status = 'published'
  route.km = one(route.km + choice.distance)
  route.emptyKm = one(route.emptyKm + choice.distance)
  for (const o of orders) {
    const stop = route.stops.find(
      (st) => st.kind === 'dropoff' && st.orderId === o.id && unfinished(st),
    )!
    o.events.push(
      event(
        s,
        'Relevo de ' + previous.plate + ' por ' + choice.vehicle.plate + ' · ' + name,
        'Tráfico',
        true,
      ),
    )
    o.events.push(
      event(
        s,
        'Nuevo vehículo confirmado. Entrega prevista a las ' + time(stop.eta + route.delay),
        'Tráfico',
      ),
    )
    o.status = 'transit'
  }
  const cost = Math.round(
    (choice.vehicle.costKm + choice.vehicle.liters100 * 1.42) * choice.distance +
      (choice.minutes * choice.driver.hourly) / 60,
  )
  if (cost)
    s.expenses.unshift({
      id: uid('GS'),
      date: s.today,
      vehicleId: route.vehicleId,
      driverId: route.driverId,
      routeId: route.id,
      category: 'Otros',
      amount: cost,
      description: 'Relevo en ' + choice.at.city + ' · traslado y espera',
      status: 'pending',
    })
  for (const issue of s.incidents.filter(
    (i) => i.routeId === routeId && i.status !== 'resolved' && i.type === 'Avería',
  ))
    resolve(s, issue.id, 'Relevo en ' + choice.at.city + ' con ' + name + ' · ' + choice.vehicle.plate)
}

export function addToRoute(s: State, routeId: string, orderId: string) {
  const r = requireItem(s.routes, routeId),
    o = requireItem(s.orders, orderId)
  if (
    !['draft', 'published', 'active'].includes(r.status) ||
    o.status !== 'accepted' ||
    o.date !== r.date ||
    o.archived
  )
    throw new Error('Selecciona una orden pendiente del mismo día.')
  r.stops.push(stopFor(o, 'pickup'), stopFor(o, 'dropoff'))
  schedule(s, r)
  const issue = conflicts(s, r).find((p) => !p.warning)
  if (issue) throw new Error(issue.message)
  o.routeId = r.id
  o.status = r.status === 'active' ? 'transit' : r.status === 'draft' ? 'assigned' : 'published'
  o.events.push(event(s, 'Recogida añadida a la ruta ' + r.id, 'Tráfico'))
}
export function splitRoute(s: State, id: string, ids: string[]) {
  const r = requireItem(s.routes, id)
  const orders = routeOrders(s, r, true)
  const picked = orders.filter((o) => ids.includes(o.id))
  if (!['draft', 'published'].includes(r.status) || !picked.length || picked.length >= orders.length)
    throw new Error('Selecciona parte de la ruta antes de iniciar la marcha.')
  r.stops = r.stops.filter((st) => !ids.includes(st.orderId))
  r.name = routeName(s, r.stops)
  schedule(s, r)
  for (const o of picked) {
    o.routeId = undefined
    o.status = 'accepted'
  }
  const other = suggestion(s, newRoute(s, picked, r.start))
  if (!other) throw new Error('Sin recursos para la segunda ruta. Revisa las cargas seleccionadas.')
  assign(s, other)
  return other.id
}
export function reorder(s: State, id: string, from: number, to: number) {
  const r = requireItem(s.routes, id)
  const first = r.stops.findIndex(unfinished)
  if (
    first < 0 ||
    from < first ||
    [r.stops[from], r.stops[to]].some((st) => !st || !unfinished(st) || st.arrivedAt != null) ||
    to < first ||
    Math.max(from, to) >= r.stops.length ||
    r.status === 'blocked'
  )
    throw new Error('Solo se pueden mover paradas pendientes.')
  const [stop] = r.stops.splice(from, 1)
  r.stops.splice(to, 0, stop)
  schedule(s, r)
  const error = conflicts(s, r).find((p) => !p.warning)
  if (error) throw new Error(error.message)
  for (const order of routeOrders(s, r, true))
    order.events.push(event(s, 'Secuencia de paradas actualizada', 'Tráfico'))
}
export function utilization(s: State, r: Route) {
  const peak = loadOf(s, r)
  const v = requireItem(s.vehicles, r.trailerId ?? r.vehicleId)
  return Math.round(100 * Math.max(peak.kg / v.kg, peak.pallets / (v.pallets || 1), peak.m3 / v.m3))
}
