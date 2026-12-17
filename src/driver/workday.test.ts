import { describe, expect, it } from 'vitest'
import { addDays, remaining } from '@/core/format'
import { arrive, deliver, pickup, report, startRoute } from '@/core/operations'
import { nextStop, requireItem } from '@/core/planning'
import { seed } from '@/data/seed'
import { canBill } from '@/finance/costs'
import { documentAllowed } from '@/finance/library'
import { currentShift, endDuty, inspectionItems, markDockReady, routeStats, startDuty } from './duty'
import { makeProof } from './proof'

describe('Recorridos de la jornada con las reglas compartidas', () => {
  it('resuelve veinte visitas, una nueva fecha y un segundo intento sin duplicar la expedición', () => {
    const s = seed('2026-12-17', 2)
    const r = requireItem(s.routes, 'R-202')
    expect(routeStats(r)).toMatchObject({ pending: 20, delivered: 0 })
    const courier = { role: 'van', name: 'Reparto', driverId: r.driverId } as const
    const nextDay = addDays(s.today, 1)
    const van = requireItem(s.vehicles, r.vehicleId)
    const initial = van.odometer
    const first = nextStop(r)!
    arrive(s, r.id, first.id)
    report(s, {
      action: 'retry',
      orderId: first.orderId,
      stopId: first.id,
      type: 'Destinatario ausente',
      text: 'Segundo intento por la tarde.',
      photos: ['foto del acceso'],
    })
    expect(r.stops.at(-1)?.orderId).toBe(first.orderId)
    expect(routeStats(r).pending).toBe(20)
    const second = nextStop(r)!
    arrive(s, r.id, second.id)
    report(s, {
      action: 'reschedule',
      orderId: second.orderId,
      stopId: second.id,
      type: 'Reprogramación',
      text: 'Nueva cita.',
      date: nextDay,
    })
    expect(requireItem(s.orders, second.orderId)).toMatchObject({ status: 'accepted', date: nextDay })
    expect(documentAllowed(s, courier, 'albaran', second.orderId)).toBe(false)
    for (let i = 0; i < 19; i++) {
      const st = nextStop(r)!
      const o = requireItem(s.orders, st.orderId)
      arrive(s, r.id, st.id)
      deliver(
        s,
        r.id,
        st.id,
        makeProof(s, o, r, {
          units: remaining(o),
          palletsIn: 0,
          palletsOut: 0,
          barcode: o.id,
          receiver: o.destination.contact,
          signature: '',
          photos: ['paquete entregado'],
          damage: false,
          note: '',
        }),
      )
      expect(documentAllowed(s, courier, 'pod', o.id)).toBe(true)
      expect(documentAllowed(s, { ...courier, driverId: 'D-01' }, 'pod', o.id)).toBe(false)
      expect(canBill(s, o)).toBe(true)
    }
    const original = requireItem(s.orders, first.orderId)
    expect(original.proofs).toHaveLength(1)
    expect(s.incidents.find((i) => i.stopId === first.id)?.photos).toEqual(['foto del acceso'])
    expect(r.status).toBe('done')
    expect(routeStats(r)).toMatchObject({ total: 20, delivered: 19, incidents: 1, pending: 0 })
    expect(van.odometer).toBe(initial + Math.round(r.km))
    endDuty(s, r.driverId, van.odometer)
    expect(currentShift(s, r.driverId)).toBeUndefined()
  })
  it('inicia un servicio publicado, registra muelle y bloquea la factura si hay daños', () => {
    const s = seed('2026-12-17')
    const r = requireItem(s.routes, 'R-211')
    const v = requireItem(s.vehicles, r.vehicleId)
    const o = requireItem(s.orders, r.stops[0].orderId)
    startDuty(s, r.driverId, r.id, v.odometer, inspectionItems)
    startRoute(s, r.id)
    arrive(s, r.id, r.stops[0].id)
    markDockReady(s, r.driverId, r.id, r.stops[0].id, 70)
    pickup(s, r.id, r.stops[0].id, 'Carga verificada')
    expect(o.waitMin).toBe(70)
    const delivery = nextStop(r)!
    arrive(s, r.id, delivery.id)
    deliver(
      s,
      r.id,
      delivery.id,
      makeProof(s, o, r, {
        units: remaining(o),
        palletsIn: 1,
        palletsOut: o.pallets,
        barcode: o.id,
        receiver: o.destination.contact,
        signature: 'firma',
        photos: ['detalle'],
        damage: true,
        note: 'Caja golpeada',
      }),
    )
    expect(o.status).toBe('delivered')
    expect(o.proofs.at(-1)).toMatchObject({
      note: 'Caja golpeada',
      damage: true,
      vehicleId: r.vehicleId,
      driverId: r.driverId,
    })
    expect(canBill(s, o)).toBe(false)
    expect(s.incidents[0]).toMatchObject({ orderId: o.id, blocksBilling: true, photos: ['detalle'] })
  })
})
