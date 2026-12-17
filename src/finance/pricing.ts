import type { Order, State } from '@/core/model'
import type { Quote, Tariff } from './types'

export const tariffs: Record<Tariff, { label: string; unit: string }> = {
  km: { label: 'Por kilómetro', unit: 'km en carga' },
  fixed: { label: 'Importe fijo', unit: 'servicio' },
  stop: { label: 'Por parada', unit: 'paradas' },
  pallet: { label: 'Por palé', unit: 'palés' },
  weight: { label: 'Por peso', unit: 't' },
  volume: { label: 'Por volumen', unit: 'm³' },
}

/** Costing allowance only. The driver schedule is checked when the order is assigned. */
export function estimatedHours(o: Order, km: number, emptyKm: number) {
  const van = o.vehicleType === 'van'
  const drive = (km + emptyKm) / (van && km < 80 ? 35 : 72)
  const hours = drive + (van ? 0.35 : 1) + (van ? 0 : Math.max(0, Math.ceil(drive / 4.5) - 1) * 0.75)
  return Math.ceil(hours * 4) / 4
}

export function adjustDistance(o: Order, q: Quote, key: 'km' | 'emptyKm', distance: number): Quote {
  const updated = { ...q, [key]: distance }
  if (!q.manualHours && Number.isFinite(updated.km + updated.emptyKm))
    updated.hours = estimatedHours(o, updated.km, updated.emptyKm)
  return updated
}

export function quoteFor(s: State, o: Order): Quote {
  if (o.quote) return structuredClone(o.quote)
  const client = s.clients.find((c) => c.id === o.clientId)
  const v = s.vehicles.find((v) => v.type === o.vehicleType && !v.archived)
  const driver = v && s.drivers.find((d) => d.id === v.driverId)
  const van = o.vehicleType === 'van'
  const km = client?.rateKm ?? 155
  const calculated = Math.max(van ? 2200 : 9200, Math.round(o.km * km))
  const historic = o.status !== 'request'
  const fixed = historic && o.price > 0 ? o.price : calculated
  return {
    basis: historic ? 'fixed' : van && o.km < 25 ? 'stop' : 'km',
    rates: {
      km,
      fixed,
      pallet: Math.round(calculated / Math.max(1, o.pallets)),
      stop: van ? 2400 : calculated,
      weight: Math.ceil(calculated / Math.max(0.1, o.kg / 1000)),
      volume: Math.ceil(calculated / Math.max(0.1, o.m3)),
    },
    km: o.km,
    emptyKm: o.emptyKm,
    stops: 1,
    hours: estimatedHours(o, o.km, o.emptyKm),
    waitMin: 0,
    hourly: driver?.hourly ?? 2400,
    vehicleKm: v?.costKm ?? (van ? 18 : 42),
    liters100: v?.liters100 ?? (van ? 9 : 30),
    fuelLiter: 142,
    tolls: historic ? 0 : o.tollCost,
    supplement: 0,
    urgencyPercent: !historic && o.urgent ? 15 : 0,
    target: 18,
    notes: '',
  }
}

export function unitsFor(o: Order, q: Quote, basis: Tariff = q.basis) {
  return { km: q.km, fixed: 1, stop: q.stops, pallet: o.pallets, weight: o.kg / 1000, volume: o.m3 }[
    basis
  ]
}

export function targetPrice(cost: number, percent: number) {
  if (!(percent >= 0 && percent < 100)) throw new Error('Elige un margen entre el 0 y el 99 %.')
  return Math.ceil((cost * 10000) / (10000 - Math.round(percent * 100)))
}

export function priceQuote(o: Order, q: Quote, basis: Tariff = q.basis) {
  const totalKm = q.km + q.emptyKm
  const fuel = Math.round((totalKm * q.liters100 * q.fuelLiter) / 100)
  const running = Math.round(totalKm * q.vehicleKm)
  const labor = Math.round(q.hours * q.hourly)
  const waiting = Math.round((q.waitMin * q.hourly) / 60)
  const cost = running + fuel + labor + waiting + q.tolls
  const units = unitsFor(o, q, basis)
  const base = Math.round(q.rates[basis] * units)
  const priority = Math.round((base * q.urgencyPercent) / 100)
  const revenue = base + priority + q.supplement + q.tolls + waiting
  const margin = revenue - cost
  const percent = revenue > 0 ? (margin / revenue) * 100 : 0
  const target = targetPrice(cost, Math.min(99, Math.max(0, q.target || 0)))
  const emptyCost = Math.round(q.emptyKm * (q.vehicleKm + (q.liters100 * q.fuelLiter) / 100))
  return {
    totalKm,
    fuel,
    running,
    labor,
    waiting,
    cost,
    units,
    base,
    priority,
    revenue,
    margin,
    percent,
    target,
    emptyCost,
  }
}

/** Convert the target into a fixed rate before supplements and rounding. */
export function withGoal(o: Order, q: Quote): Quote {
  const { target, waiting } = priceQuote(o, q)
  const fixed = Math.max(
    1,
    Math.ceil((target - q.tolls - waiting - q.supplement) / (1 + q.urgencyPercent / 100)),
  )
  return { ...q, basis: 'fixed', rates: { ...q.rates, fixed } }
}

export function validateQuote(o: Order, q: Quote) {
  if (!Object.hasOwn(tariffs, q.basis) || unitsFor(o, q) <= 0)
    throw new Error('Falta cantidad para la tarifa elegida. Cambia la unidad de venta.')
  const nonNegative = [
    q.emptyKm,
    q.tolls,
    q.waitMin,
    q.supplement,
    q.liters100,
    q.urgencyPercent,
    q.target,
  ]
  const positive = [q.rates[q.basis], q.km, q.stops, q.hours, q.hourly, q.vehicleKm, q.fuelLiter]
  if (
    nonNegative.some((n) => !Number.isFinite(n) || n < 0) ||
    positive.some((n) => !Number.isFinite(n) || n <= 0)
  )
    throw new Error('Revisa los importes, la distancia y las horas de trabajo.')
  if (
    q.target > 99 ||
    q.urgencyPercent > 100 ||
    q.stops > 500 ||
    !Number.isInteger(q.stops) ||
    q.km + q.emptyKm > 50000 ||
    q.waitMin > 1440 ||
    q.liters100 > 150 ||
    q.hours > 1000
  )
    throw new Error('Revisa los límites del presupuesto.')
  const { revenue, cost } = priceQuote(o, q)
  if (![revenue, cost].every((n) => Number.isSafeInteger(n) && n > 0 && n < 1000000000))
    throw new Error('Comprueba el precio final y su coste.')
}
