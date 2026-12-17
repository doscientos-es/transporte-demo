import type { Expense, Order, State } from '@/core/model'
import { addDays, dayDiff } from '@/core/format'
import { serviceDay } from './actions'
import { breakdown } from './costs'

export type Scope = {
  client?: string
  driver?: string
  vehicle?: string
  route?: string
  order?: string
  start: string
  end: string
}
export function period(s: State, params: URLSearchParams): Scope {
  const range = params.get('periodo') ?? '30'
  const iso = (text: string | null) =>
    text && /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(Date.parse(text)) ? text : ''
  const end = range === 'custom' ? iso(params.get('fin')) || s.today : s.today
  const start =
    range === 'custom'
      ? iso(params.get('inicio')) || addDays(end, -29)
      : addDays(end, 1 - (['7', '30', '90'].includes(range) ? Number(range) : 30))
  return {
    start,
    end,
    client: params.get('cliente') || undefined,
    driver: params.get('conductor') || undefined,
    vehicle: params.get('vehiculo') || undefined,
    route: params.get('ruta') || undefined,
    order: params.get('orden') || undefined,
  }
}

export function previous(scope: Scope): Scope {
  const days = dayDiff(scope.end, scope.start) + 1
  return { ...scope, start: addDays(scope.start, -days), end: addDays(scope.start, -1) }
}
export function filterOrders(s: State, scope: Scope) {
  const routes = new Map(s.routes.map((r) => [r.id, r]))
  return s.orders.filter((o) => {
    if (!['delivered', 'failed', 'returned'].includes(o.status)) return false
    if (
      (scope.client && scope.client !== o.clientId) ||
      (scope.route && scope.route !== o.routeId) ||
      (scope.order && scope.order !== o.id)
    )
      return false
    const date = serviceDay(o)
    if (date < scope.start || date > scope.end) return false
    const r = routes.get(o.routeId ?? '')
    if (scope.driver && r?.driverId !== scope.driver) return false
    return !scope.vehicle || r?.vehicleId === scope.vehicle || r?.trailerId === scope.vehicle
  })
}
export function entries(s: State, orders: Order[]) {
  const routes = new Map(s.routes.map((r) => [r.id, r]))
  const billed = new Map<string, number>()
  for (const invoice of s.invoices)
    if (invoice.status !== 'draft')
      for (const line of invoice.lines)
        billed.set(line.orderId, (billed.get(line.orderId) ?? 0) + line.amount)
  return orders.map((o) => {
    const calc = breakdown(s, o)
    const route = routes.get(o.routeId ?? '')
    const proof = o.proofs.at(-1)
    const arrival =
      route?.stops.findLast(
        (stop) => stop.orderId === o.id && stop.kind === 'dropoff' && stop.outcome === 'done',
      )?.arrivedAt ?? proof?.at
    const late = arrival != null ? Math.max(0, arrival - o.delivery[1]) : 0
    return {
      id: o.id,
      order: o,
      route,
      date: serviceDay(o),
      ...calc,
      late,
      billed: billed.get(o.id) ?? 0,
      failed: o.status === 'failed' || o.status === 'returned',
    }
  })
}
export type Entry = ReturnType<typeof entries>[number]
export function summarise(rows: Entry[]) {
  const sum = (read: (r: Entry) => number) => rows.reduce((n, r) => n + read(r), 0)
  const revenue = sum((r) => r.revenue),
    cost = sum((r) => r.cost),
    margin = revenue - cost
  const delivered = rows.filter((r) => r.order.status === 'delivered' && r.order.proofs.length)
  const late = delivered.filter((r) => r.late > 0)
  const km = sum((r) => r.order.km + r.order.emptyKm)
  const empty = sum((r) => r.order.emptyKm)
  return {
    revenue,
    cost,
    margin,
    percent: revenue > 0 ? (margin / revenue) * 100 : 0,
    planned: sum((r) => r.order.plannedCost),
    vehicle: sum((r) => r.base),
    fuel: sum((r) => r.fuelCost),
    tolls: sum((r) => r.tollCost),
    wait: sum((r) => r.wait),
    waitMin: sum((r) => r.order.waitMin),
    extras: sum((r) => r.extras),
    billed: sum((r) => r.billed),
    pending: sum((r) => r.pending),
    fee: sum((r) => r.order.waitFee ?? 0),
    km,
    empty,
    delivered: delivered.length,
    onTime: delivered.length ? (100 * (delivered.length - late.length)) / delivered.length : undefined,
    late: late.length,
    failed: rows.filter((r) => r.failed).length,
    lost: sum((r) => (r.failed ? r.cost : 0)),
    costKm: km ? Math.round(cost / km) : undefined,
    emptyPct: km ? (100 * empty) / km : undefined,
    count: rows.length,
  }
}
export type Summary = ReturnType<typeof summarise>

export function groups(rows: Entry[], key: (r: Entry) => string | undefined) {
  const map = new Map<string, Entry[]>()
  for (const row of rows) {
    const id = key(row)
    if (!id) continue
    const bucket = map.get(id)
    if (bucket) bucket.push(row)
    else map.set(id, [row])
  }
  return Array.from(map, ([id, records]) => ({ id, records, ...summarise(records) }))
}
export type Group = ReturnType<typeof groups>[number]
export function timeline(rows: Entry[], scope: Scope) {
  const days = dayDiff(scope.end, scope.start) + 1
  if (days < 1 || !Number.isFinite(days)) return []
  const span = Math.max(1, Math.ceil(days / 12))
  return Array.from({ length: Math.ceil(days / span) }, (_, i) => {
    const start = addDays(scope.start, i * span)
    const last = addDays(start, span - 1)
    const end = last > scope.end ? scope.end : last
    const range = rows.filter((r) => r.date >= start && r.date <= end)
    return { start, end, rows: range, ...summarise(range) }
  })
}
export function tariffSimulation(rows: Entry[], rate: number, next: number) {
  const eligible = rows.filter((r) => !r.failed && r.revenue > 0)
  const gain = eligible.reduce((n, r) => n + Math.round(r.order.km * (next - rate)), 0)
  const { revenue, cost } = summarise(rows)
  const margin = revenue + gain - cost
  return {
    gain,
    margin,
    revenue: revenue + gain,
    percent: revenue + gain > 0 ? (margin / (revenue + gain)) * 100 : 0,
    eligible: eligible.length,
    km: eligible.reduce((n, r) => n + r.order.km, 0),
  }
}

/** Minimum rate in cents for the selected mix of deliveries. Includes per-service rounding. */
export function rateForMargin(rows: Entry[], rate: number, margin = 0) {
  const { cost, revenue } = summarise(rows)
  const { km } = tariffSimulation(rows, rate, rate)
  if (km <= 0 || margin >= 100 || margin < 0) return
  const goal = Math.ceil((cost * 100) / (100 - margin))
  const estimate = Math.max(1, Math.ceil(rate + (goal - revenue) / km))
  if (estimate > 5000 || !Number.isFinite(estimate)) return
  let low = 1,
    high = 5000
  while (low < high) {
    const midpoint = Math.floor((low + high) / 2)
    if (tariffSimulation(rows, rate, midpoint).revenue >= goal) high = midpoint
    else low = midpoint + 1
  }
  return tariffSimulation(rows, rate, high).revenue >= goal ? high : undefined
}

/** Between consecutive full tanks, include intermediate purchases but exclude the initial fill. */
export function consumption(expenses: Expense[]) {
  const rows = expenses
    .filter((e) => e.category === 'Combustible' && ['approved', 'reimbursed'].includes(e.status))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.odometer ?? 0) - (b.odometer ?? 0))
  let last: number | undefined
  let liters = 0,
    dist = 0,
    cost = 0,
    volume = 0,
    spend = 0,
    legs = 0
  let vehicle: string | undefined
  for (const e of rows) {
    if (vehicle && vehicle !== e.vehicleId) return
    vehicle = e.vehicleId
    if (!e.liters) {
      last = undefined
      continue
    }
    volume += e.liters
    spend += e.amount
    if (!e.fullTank || !e.odometer) continue
    if (last !== undefined && e.odometer > last) {
      liters += volume
      cost += spend
      dist += e.odometer - last
      legs++
    }
    last = e.odometer
    volume = 0
    spend = 0
  }
  return dist
    ? { liters100: (liters * 100) / dist, costKm: Math.round(cost / dist), km: dist, liters, legs }
    : undefined
}

export function costParts(t: Summary) {
  return [
    { label: 'Vehículo y conductor', value: t.vehicle, color: 'var(--fn-labor)' },
    { label: 'Combustible', value: t.fuel, color: 'var(--fn-fuel)' },
    { label: 'Peajes', value: t.tolls, color: 'var(--fn-cyan)' },
    { label: 'Esperas en muelle', value: t.wait, color: 'var(--fn-wait)' },
    { label: 'Otros gastos', value: t.extras, color: 'var(--fn-other)' },
  ]
}
