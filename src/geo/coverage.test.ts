import { expect, it } from 'vitest'
import { applyRescue, applyReturn, rescueOptions, returnOptions } from '@/core/dispatch'
import { mapRoute } from '@/core/maps'
import { requireItem } from '@/core/planning'
import { seed } from '@/data/seed'
import { fit, screen } from './camera'
import { trace, vehicle } from './trace'
import type { MapRoute } from './types'

function verifyRoute(route: MapRoute) {
  const shape = trace(route.stops, false)
  expect(shape.traced, route.label).toBe(true)
  expect(shape.distance.at(-1), route.label).toBeGreaterThan(0)
  const { point } = vehicle(shape, route, route.progress)
  for (const [width, height] of [
    [350, 225],
    [680, 346],
    [970, 600],
  ]) {
    const size = { width, height }
    const camera = fit(shape.points, size)
    const p = screen(point, camera, size)
    expect(p.x, route.label).toBeGreaterThan(14)
    expect(p.x, route.label).toBeLessThan(width - 50)
    expect(p.y, route.label).toBeGreaterThan(15)
    expect(p.y, route.label).toBeLessThan(height - 25)
  }
  return point
}

it('encuadra el vehículo de todas las rutas activas, la avería, el relevo y el retorno', () => {
  const s = seed('2026-12-17')
  const active = s.routes.filter((route) => route.date === s.today && route.status === 'active')
  expect(active.length).toBeGreaterThanOrEqual(9)
  for (const route of active) verifyRoute(mapRoute(s, route))
  const incident = seed(s.today, 3)
  const blocked = requireItem(incident.routes, 'R-201')
  const before = verifyRoute(mapRoute(incident, blocked))
  const rescue = rescueOptions(incident, blocked)[0]
  applyRescue(incident, blocked.id, rescue.vehicle.id)
  expect(verifyRoute(mapRoute(incident, blocked))).toEqual(before)
  const back = seed(s.today, 4)
  const option = returnOptions(back).find((item) => item.order.id === 'TR-2650')!
  const id = applyReturn(back, option.r.id, option.order.id)
  verifyRoute(mapRoute(back, requireItem(back.routes, id)))
})
