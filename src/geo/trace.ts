import { screen, type Camera, type Size } from './camera'
import { cumulativeKm, locate, project, type XY } from './geometry'
import type { Point } from './places'
import { roadPath } from './roads'
import type { MapRoute, MapStop } from './types'

export type Trace = {
  points: XY[]
  distance: number[]
  traced: boolean
}

export function trace(stops: MapStop[], fine: boolean): Trace {
  const shape: Point[] = stops.length ? [stops[0]] : []
  let traced = true
  for (let i = 1; i < stops.length; i++) {
    const line = roadPath(stops[i - 1], stops[i], fine)
    if (!line) {
      // No fabricar un recorrido en línea recta fuera del ámbito cartografiado.
      traced = false
      shape.push(stops[i])
    } else {
      for (let j = 1; j < line.length; j++) shape.push(line[j])
    }
  }
  return { points: shape.map(project), distance: cumulativeKm(shape), traced }
}

export function vehicle(trace: Trace, route: MapRoute, fraction: number) {
  if (trace.traced) return locate(trace.points, trace.distance, fraction)
  const done = route.stops.filter((s) => s.done).length
  const index = Math.max(0, done - 1)
  return { point: trace.points[index] ?? trace.points[0], index, angle: 0 }
}

export function path(points: XY[], camera: Camera, size: Size) {
  let prev: XY | undefined
  let d = ''
  for (const [i, point] of points.entries()) {
    const next = screen(point, camera, size)
    if (
      i !== points.length - 1 &&
      prev &&
      Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y) < 1.15
    ) {
      continue
    }
    prev = next
    d += (d ? 'L' : 'M') + next.x.toFixed(1) + ' ' + next.y.toFixed(1)
  }
  return d
}

export function tracesKey(routes: MapRoute[]) {
  // La simulación actualiza las ETA con frecuencia. La geometría solo depende de las paradas.
  return JSON.stringify(routes.map((r) => [r.id, ...r.stops.map((s) => [s.lat, s.lng])]))
}

export function progress(route: MapRoute) {
  return route.status === 'done' ? 1 : Math.max(0, Math.min(1, route.progress))
}

export type Pin = XY & {
  route: MapRoute
  angle: number
  stop?: number
  number?: number
}

export type Cluster = XY & { pins: Pin[] }

/** El vehículo seleccionado y la próxima parada ganan las colisiones. */
export function cluster(pins: Pin[], radius: number): Cluster[] {
  const groups: Cluster[] = []
  for (const pin of pins) {
    const group = groups.find((p) => Math.hypot(pin.x - p.x, pin.y - p.y) < radius)
    if (group) group.pins.push(pin)
    else groups.push({ x: pin.x, y: pin.y, pins: [pin] })
  }
  return groups
}
