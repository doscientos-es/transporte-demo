import { describe, expect, it } from 'vitest'
import { seed } from '@/data/seed'
import {
  saveQuote,
  acceptQuote,
  draftInvoice,
  issueInvoice,
  payInvoice,
  reviewDock,
} from '@/finance/actions'
import { canBill, economics, invoiceTotal } from '@/finance/costs'
import { quoteFor } from '@/finance/pricing'
import { extract, orderError } from './orders'
import {
  arrive,
  deliver,
  pickup,
  report,
  reschedule,
  startRoute,
  changeVehicleStatus,
} from './operations'
import {
  assign,
  conflicts,
  newRoute,
  publishRoute,
  requireItem,
  routeOrders,
  suggestion,
  duplicateRoute,
} from './planning'
import { addDays, remaining } from './format'
import { mapRoute } from './maps'
import { ink } from '@/data/ink'

const base = () => seed('2027-01-03')
describe('Día de trabajo y vínculos', () => {
  it('mantiene integridad y plazos, también en el cambio de año', () => {
    const s = base()
    for (const rows of [
      s.orders,
      s.clients,
      s.addresses,
      s.drivers,
      s.vehicles,
      s.routes,
      s.expenses,
      s.invoices,
      s.incidents,
    ]) {
      expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
    }
    expect(s.orders.length).toBeGreaterThan(370)
    expect(s.addresses).toHaveLength(116)
    for (const o of s.orders) {
      expect(s.clients.some((c) => c.id === o.clientId)).toBe(true)
      if (o.routeId)
        expect(requireItem(s.routes, o.routeId).stops.some((st) => st.orderId === o.id)).toBe(true)
      if (o.status === 'delivered') {
        expect(remaining(o), o.id).toBe(0)
        expect(o.proofs[0].at, o.id).toBeLessThanOrEqual(o.date === s.today ? s.now : 1439)
      }
      if (o.status !== 'request') expect(orderError(o), o.id).toBeUndefined()
      for (const field of [o.price, o.plannedCost, o.tollCost, o.fuelCost])
        expect(Number.isSafeInteger(field)).toBe(true)
    }
    for (const r of s.routes) {
      expect(s.vehicles.some((v) => v.id === r.vehicleId)).toBe(true)
      expect(s.drivers.some((d) => d.id === r.driverId)).toBe(true)
      if (r.status !== 'done') {
        expect(
          conflicts(s, r).filter((p) => !p.warning),
          r.id,
        ).toEqual([])
        expect(mapRoute(s, r).progress, r.id).toBeLessThanOrEqual(1)
      }
    }
    const billed = s.invoices.flatMap((i) => i.lines.map((l) => l.orderId))
    expect(new Set(billed).size).toBe(billed.length)
    for (const i of s.invoices) expect(invoiceTotal(i)).toBeGreaterThan(0)
    for (const e of s.expenses) {
      const r = requireItem(s.routes, e.routeId)
      expect(r.driverId).toBe(e.driverId)
      expect(r.vehicleId).toBe(e.vehicleId)
    }
  })
  it('extrae un correo y dirige la misma referencia desde presupuesto hasta cobro', () => {
    const s = base(),
      o = requireItem(s.orders, 'TR-2801')
    const result = extract(s, o, o.message!)
    expect(result.missing).toEqual([])
    expect(result.order.origin.city).toBe('Barcelona')
    expect(result.order.destination.city).toBe('Madrid')
    expect(result.order.kg).toBe(9600)
    saveQuote(s, o.id, quoteFor(s, o))
    expect(o.status).toBe('quoted')
    acceptQuote(s, o.id)
    const r = suggestion(s, newRoute(s, [o]))!
    expect(r).toBeDefined()
    assign(s, r)
    expect(o.status).toBe('assigned')
    publishRoute(s, r.id)
    expect(o.status).toBe('published')
    startRoute(s, r.id)
    arrive(s, r.id, r.stops[0].id)
    pickup(s, r.id, r.stops[0].id)
    const stopId = r.stops[1].id
    arrive(s, r.id, stopId)
    deliver(s, r.id, stopId, {
      date: s.today,
      at: s.now,
      receiver: 'Ana',
      photos: [],
      signature: ink[0],
      driverId: r.driverId,
      vehicleId: r.vehicleId,
      routeId: r.id,
      units: o.units,
      damage: false,
      note: '',
      position: o.destination,
      palletsIn: 10,
      palletsOut: 18,
    })
    expect(o.proofs[0].signature).toBe(ink[0])
    expect(o.status).toBe('delivered')
    expect(canBill(s, o)).toBe(true)
    const draft = draftInvoice(s, [o.id])
    expect(() => draftInvoice(s, [o.id])).toThrow()
    const id = issueInvoice(s, draft)
    payInvoice(s, id)
    expect(requireItem(s.invoices, id).status).toBe('paid')
    expect(() => draftInvoice(s, [o.id])).toThrow()
  })
  it('conserva intentos y separa una ausencia del reparto pendiente', () => {
    const s = seed('2026-03-26', 2),
      r = requireItem(s.routes, 'R-202'),
      next = r.stops[1]
    expect(routeOrders(s, r, true)).toHaveLength(20)
    arrive(s, r.id, next.id)
    const i = report(s, {
      orderId: next.orderId,
      stopId: next.id,
      text: 'Timbre sin respuesta',
      type: 'Destinatario ausente',
      action: 'retry',
    })
    expect(r.stops.at(-1)?.orderId).toBe(next.orderId)
    expect(next.outcome).toBe('failed')
    reschedule(s, i.id, addDays(s.today, 1))
    expect(routeOrders(s, r, true)).toHaveLength(19)
    expect(requireItem(s.orders, next.orderId).routeId).toBeUndefined()
  })
  it('inmoviliza el vehículo, bloquea el reparto y evita solapes', () => {
    const s = base(),
      r = requireItem(s.routes, 'R-201')
    changeVehicleStatus(s, r.vehicleId, 'workshop', 'Revisión')
    expect(r.status).toBe('blocked')
    const order = requireItem(s.orders, 'TR-2650')
    const plan = {
      ...newRoute(s, [order]),
      vehicleId: r.vehicleId,
      driverId: r.driverId,
      trailerId: r.trailerId,
    }
    expect(conflicts(s, plan).filter((p) => !p.warning).length).toBeGreaterThanOrEqual(2)
    expect(() => assign(s, plan)).toThrow()
    expect(suggestion(s, plan)?.vehicleId).not.toBe(r.vehicleId)
  })
  it('reserva las recurrencias y preserva el día original', () => {
    const s = base()
    const r = requireItem(s.routes, 'R-211'),
      copies = duplicateRoute(s, r, addDays(s.today, 1), 2, 7)
    expect(copies).toHaveLength(2)
    expect(copies[1].date).toBe(addDays(s.today, 8))
    expect(copies[0].stops[0].orderId).not.toBe(r.stops[0].orderId)
    expect(r.date).toBe(s.today)
  })
  it('retiene la espera, suma solo el suplemento aprobado y descuenta un gasto', () => {
    const s = base(),
      o = requireItem(s.orders, 'TR-2501')
    const before = economics(s, o)
    expect(canBill(s, o)).toBe(false)
    reviewDock(s, o.id, 8000, 'Conforme del cliente')
    expect(canBill(s, o)).toBe(true)
    expect(economics(s, o).margin).toBe(before.margin + 8000)
    s.expenses.push({
      ...s.expenses.find((x) => x.orderId === o.id)!,
      id: 'TEST',
      amount: 910,
      category: 'Otros',
    })
    expect(economics(s, o).margin).toBe(before.margin + 7090)
  })
})
