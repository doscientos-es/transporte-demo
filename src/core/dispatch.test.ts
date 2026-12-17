import { it, expect } from 'vitest'
import { seed } from '@/data/seed'
import {
  applyPlan,
  applyRescue,
  applyReturn,
  returnOptions,
  rescueOptions,
  smartPlan,
  splitRoute,
  reorder,
} from './dispatch'
import { mapRoute } from './maps'
import { requireItem, routeOrders, vehicleKm } from './planning'
import { advance } from './simulator'
it('consolida servicios cercanos sin perder órdenes al dividir una ruta', () => {
  const s = seed('2027-04-04')
  const rows = s.orders.filter((o) => ['TR-2651', 'TR-2652', 'TR-2653'].includes(o.id))
  const plan = smartPlan(s, rows)
  expect(plan.plans).toHaveLength(1)
  expect(plan.after).toBeLessThan(plan.before)
  applyPlan(s, plan.plans)
  const r = requireItem(s.routes, plan.plans[0].id)
  const id = splitRoute(s, r.id, ['TR-2652'])
  expect(routeOrders(s, r)).toHaveLength(2)
  expect(requireItem(s.orders, 'TR-2652').routeId).toBe(id)
  expect(() => reorder(s, r.id, 0, r.stops.length - 1)).toThrow()
})
it('reasigna sin perder la carga ante una avería', () => {
  const s = seed('2027-04-04', 3),
    r = requireItem(s.routes, 'R-201')
  const progress = mapRoute(s, r).progress
  const oldVehicle = requireItem(s.vehicles, r.vehicleId)
  const initialKm = oldVehicle.odometer
  s.now += 20
  expect(mapRoute(s, r).progress).toBe(progress)
  const list = rescueOptions(s, r)
  expect(list.length).toBeGreaterThan(0)
  expect(list[0].at.city).toBe('Zaragoza')
  applyRescue(s, r.id, list[0].vehicle.id)
  expect(r.status).toBe('published')
  expect(r.vehicleId).not.toBe('V-01')
  expect(r.delay).toBeGreaterThanOrEqual(20 + list[0].minutes)
  expect(mapRoute(s, r).progress).toBeCloseTo(progress)
  expect(oldVehicle.odometer).toBeGreaterThan(initialKm)
  expect(vehicleKm(r, oldVehicle.id) + vehicleKm(r, r.vehicleId)).toBeCloseTo(r.km)
  s.now += list[0].minutes
  expect(mapRoute(s, r).progress).toBeCloseTo(progress)
  s.now += 20
  expect(mapRoute(s, r).progress).toBeGreaterThan(progress)
  expect(requireItem(s.incidents, 'IN-104').status).toBe('resolved')
})
it('calcula el desvío de un retorno real y lo publica una vez', () => {
  const s = seed('2027-04-04', 4),
    all = returnOptions(s)
  const offer = all.find((p) => p.order.id === 'TR-2650')!
  expect(offer.avoided).toBeGreaterThan(250)
  const id = applyReturn(s, offer.r.id, offer.order.id)
  expect(requireItem(s.routes, id).status).toBe('published')
  expect(returnOptions(s).some((p) => p.order.id === offer.order.id)).toBe(false)
})
it('el reloj genera POD y registra un segundo intento', () => {
  const s = seed('2027-04-04', 2)
  const done = s.orders.filter((o) => o.status === 'delivered').length
  advance(s, 310)
  expect(s.orders.filter((o) => o.status === 'delivered').length).toBeGreaterThan(done)
  expect(s.incidents.some((i) => i.orderId === 'TR-2711')).toBe(true)
})
