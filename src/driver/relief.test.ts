import { describe, expect, it } from 'vitest'
import { applyRescue, applyReturn, rescueOptions, returnOptions } from '@/core/dispatch'
import { remaining } from '@/core/format'
import type { Route, State } from '@/core/model'
import { arrive, deliver, pickup, startRoute } from '@/core/operations'
import { nextStop, requireItem, vehicleKm } from '@/core/planning'
import { seed } from '@/data/seed'
import { documentAllowed } from '@/finance/library'
import {
  currentShift,
  currentStop,
  drivingEstimate,
  endDuty,
  inspectionItems,
  ownRoute,
  routeShift,
  routesForDriver,
  selectRoute,
  startDuty,
} from './duty'
import { makeProof } from './proof'

const day = '2026-12-17'
function complete(s: State, r: Route) {
  startRoute(s, r.id)
  for (const stop of r.stops) {
    if (stop.outcome) continue
    currentStop(s, r.driverId, r.id, stop.id)
    arrive(s, r.id, stop.id)
    if (stop.kind === 'pickup') {
      pickup(s, r.id, stop.id, 'Carga comprobada')
    } else {
      const order = requireItem(s.orders, stop.orderId)
      deliver(
        s,
        r.id,
        stop.id,
        makeProof(s, order, r, {
          receiver: order.destination.contact,
          units: remaining(order),
          palletsOut: order.pallets,
          palletsIn: order.pallets,
          damage: false,
          signature: 'firma',
          photos: [],
          note: '',
          barcode: order.id,
        }),
      )
      expect(order.proofs.at(-1)).toMatchObject({
        driverId: r.driverId,
        vehicleId: r.vehicleId,
        routeId: r.id,
      })
    }
  }
  expect(r.status).toBe('done')
}

describe('Relevos y retornos en la aplicación del conductor', () => {
  it('transfiere la carga de R-201 sin duplicar la recogida ni los kilómetros', () => {
    const s = seed(day, 3)
    const r = requireItem(s.routes, 'R-201')
    const previous = r.driverId
    const oldV = requireItem(s.vehicles, r.vehicleId)
    const duty = currentShift(s, previous)!
    const choice = rescueOptions(s, r)[0]
    const origin = structuredClone(r.stops[0])
    applyRescue(s, r.id, choice.vehicle.id)
    expect(currentShift(s, previous)).toBeUndefined()
    expect(duty.endOdometer).toBe(duty.odometer + Math.round(vehicleKm(r, oldV.id)))
    expect(ownRoute(s, choice.driver.id, r.id)).toBe(r)
    expect(nextStop(r)?.kind).toBe('dropoff')
    expect(() => ownRoute(s, previous, r.id)).toThrow('agenda')
    expect(routesForDriver(s, previous)).not.toContain(r)
    expect(selectRoute(routesForDriver(s, r.driverId), s.today, r.id)).toBe(r)
    const vehicle = requireItem(s.vehicles, r.vehicleId)
    const before = vehicle.odometer
    startDuty(s, r.driverId, r.id, before, inspectionItems)
    expect(drivingEstimate(s, currentShift(s, r.driverId)!).travelled).toBe(0)
    complete(s, r)
    expect(r.stops[0]).toEqual(origin)
    expect(vehicle.odometer).toBe(before + Math.round(vehicleKm(r, vehicle.id)))
    expect(vehicleKm(r, oldV.id) + vehicleKm(r, vehicle.id)).toBeCloseTo(r.km)
    expect(
      documentAllowed(s, { name: 'Relevo', role: 'truck', driverId: r.driverId }, 'pod', origin.orderId),
    ).toBe(true)
    endDuty(s, r.driverId, vehicle.odometer)
    expect(routeShift(s, r)?.end).toBe(s.now)
  })
  it.each([true, false])('asigna TR-2650 con la jornada anterior cerrada = %s', (closed) => {
    const s = seed(day, 4)
    const offer = returnOptions(s).find((option) => option.order.id === 'TR-2650')!
    const first = offer.r
    const original = routeShift(s, first)!
    const d = offer.d
    const v = offer.v
    if (!closed) {
      original.end = undefined
      original.endOdometer = undefined
    }
    const id = applyReturn(s, first.id, offer.order.id)
    const second = selectRoute(routesForDriver(s, d.id), day, null)!
    expect(second.id).toBe(id)
    expect(second.status).toBe('published')
    const start = v.odometer
    if (closed) startDuty(s, d.id, id, start, inspectionItems)
    const shift = currentShift(s, d.id)!
    if (closed) {
      expect(shift).not.toBe(original)
      expect(drivingEstimate(s, shift).travelled).toBe(0)
    } else expect(shift).toBe(original)
    complete(s, second)
    expect(routeShift(s, second)).toBe(shift)
    expect(routeShift(s, first)).toBe(original)
    const length = vehicleKm(second, v.id) + (closed ? 0 : vehicleKm(first, v.id))
    expect(v.odometer).toBe(shift.odometer + Math.round(length))
    endDuty(s, d.id, v.odometer)
    expect(routeShift(s, second)?.endOdometer).toBe(v.odometer)
    expect(routeShift(s, first)).toBe(original)
  })
})
