import type { Point } from './places'
import { roadKm, roadPath } from './roads'

const rad = Math.PI / 180

/** Distancia geodésica para proximidad, interpolación y puntos sin ruta precalculada. */
export function airKm(a: Point, b: Point) {
  const lat = Math.sin(((b.lat - a.lat) * rad) / 2)
  const lng = Math.sin(((b.lng - a.lng) * rad) / 2)
  const angle = lat * lat + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * lng * lng
  return 12742 * Math.asin(Math.sqrt(Math.min(1, angle)))
}

/** Distancia de carretera o, fuera del catálogo, aproximación por ámbito. */
export function km(a: Point, b: Point) {
  const known = roadKm(a, b)
  if (known !== undefined) return known
  const distance = airKm(a, b)
  const detour = distance < 15 ? 1.38 : distance < 85 ? 1.26 : 1.21
  return Math.round(distance * detour * 10) / 10
}

/** Coordenadas Web Mercator normalizadas. El mundo ocupa una unidad. */
export function project(p: Point) {
  const lat = Math.max(-85, Math.min(85, p.lat))
  return {
    x: p.lng / 360 + 0.5,
    y: 0.5 - Math.asinh(Math.tan(lat * rad)) / (2 * Math.PI),
  }
}

export function unproject(x: number, y: number): Point {
  return {
    lng: (x - 0.5) * 360,
    lat: Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) / rad,
  }
}

export type XY = { x: number; y: number }

export function cumulativeKm(points: Point[]) {
  let distance = 0
  return points.map((point, index) => {
    if (index > 0) distance += airKm(points[index - 1], point)
    return distance
  })
}

/** Posición estimada entre dos centros para localizar un relevo cercano. */
export function positionAt(a: Point, b: Point, progress: number): Point {
  if (progress <= 0) return { lat: a.lat, lng: a.lng }
  if (progress >= 1) return { lat: b.lat, lng: b.lng }
  const line = roadPath(a, b) ?? [a, b]
  const { point } = locate(line.map(project), cumulativeKm(line), progress)
  return unproject(point.x, point.y)
}

/** El progreso se mide por distancia, no por el número de vértices de una curva. */
export function locate(points: XY[], distances: number[], progress: number) {
  const total = distances.at(-1) ?? 0
  if (!total || points.length < 2) {
    return { point: points[0] ?? { x: 0, y: 0 }, index: 0, angle: 0 }
  }
  const target = Math.max(0, Math.min(1, progress)) * total
  let start = 1
  let end = distances.length - 1
  while (start < end) {
    const mid = Math.floor((start + end) / 2)
    if (distances[mid] < target) start = mid + 1
    else end = mid
  }
  const prev = points[start - 1]
  const next = points[start]
  const ratio = (target - distances[start - 1]) / (distances[start] - distances[start - 1] || 1)
  const dx = next.x - prev.x
  const dy = next.y - prev.y
  return {
    point: { x: prev.x + dx * ratio, y: prev.y + dy * ratio },
    index: start,
    angle: Math.atan2(dy, dx) / rad + 90,
  }
}
