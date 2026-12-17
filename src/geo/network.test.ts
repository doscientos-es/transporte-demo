import { describe, expect, it } from 'vitest'

import { fit, screen, zoom } from './camera'
import { airKm, km, nearestProgress, positionAt, project } from './geometry'
import { places, barcelonaRound } from './places'
import { roadKm, roadPath } from './roads'
import { trace, vehicle } from './trace'

describe('Red simplificada de transporte', () => {
  it('conecta los 116 accesos con distancia viaria en los dos sentidos', () => {
    const all = [...places, ...barcelonaRound]
    let pairs = 0
    for (const a of all)
      for (const b of all) {
        if (a === b) continue
        const length = roadKm(a, b)
        if (length == null || length < airKm(a, b) - 0.25 || length > 1800) {
          throw new Error(`Trayecto no válido ${a.city} → ${b.city} · ${length} km`)
        }
        pairs++
      }
    expect(pairs).toBe(13340)
  })
  it('recorre el corredor por Zaragoza y usa el mismo trazado para estimar la posición', () => {
    const [barcelona, madrid, zaragoza] = places
    const points = roadPath(barcelona, madrid)!
    expect(points.length).toBeGreaterThan(50)
    expect(points[0]).toMatchObject(barcelona)
    expect(points.at(-1)).toMatchObject({ lat: madrid.lat, lng: madrid.lng })
    expect(Math.min(...points.map((p) => airKm(p, zaragoza)))).toBeLessThan(14)
    expect(airKm(positionAt(barcelona, madrid, 0.5), zaragoza)).toBeLessThan(35)
    expect(airKm(positionAt(barcelona, madrid, 0), barcelona)).toBe(0)
    expect(airKm(positionAt(barcelona, madrid, 1), madrid)).toBe(0)
    const montpellier = places.find((p) => p.city === 'Montpellier')!
    expect(km(barcelona, montpellier)).toBeGreaterThan(320)
    expect(km(barcelona, montpellier)).toBeLessThan(390)
  })
  it('sitúa el relevo sobre el eje del recorrido sin mover el vehículo hacia atrás', () => {
    const [barcelona, madrid, zaragoza] = places
    const progress = nearestProgress(barcelona, madrid, zaragoza)
    expect(airKm(positionAt(barcelona, madrid, progress), zaragoza)).toBeLessThan(14)
    expect(progress).toBeGreaterThan(0.43)
    expect(progress).toBeLessThan(0.57)
    for (const fraction of [0, 0.13, 0.42, 0.69, 1]) {
      const position = positionAt(barcelona, madrid, fraction)
      expect(nearestProgress(barcelona, madrid, position)).toBeCloseTo(fraction, 5)
    }
    expect(nearestProgress(madrid, madrid, zaragoza)).toBe(0)
  })
  it('no inventa enlaces rectos fuera de la red y respeta las cargas repetidas', () => {
    const hub = { ...places[0], label: 'Plataforma' }
    const stops = [hub, hub, ...barcelonaRound.map((p) => ({ ...p, label: p.street }))]
    const route = { id: 'R', label: 'Reparto', progress: 0.65, stops }
    const line = trace(stops, false)
    expect(line.traced).toBe(true)
    expect(line.distance.at(-1)).toBeGreaterThan(14)
    expect(line.distance.at(-1)).toBeLessThan(62)
    expect(vehicle(line, route, 0).point).toEqual(project(hub))
    expect(vehicle(line, route, 1).point).toEqual(project(stops.at(-1)!))
    expect(trace([hub, { lat: 40, lng: -3, label: 'Nuevo' }], false).traced).toBe(false)
  })
  it.each([
    [350, 225],
    [680, 346],
    [970, 600],
  ])('encuadra el recorrido y conserva el punto de zoom a %i × %i', (width, height) => {
    const points = roadPath(places[0], places[1])!.map(project)
    const size = { width, height }
    const camera = fit(points, size)
    for (const p of points) {
      const px = screen(p, camera, size)
      expect(px.x).toBeGreaterThan(18)
      expect(px.x).toBeLessThan(width - 50)
      expect(px.y).toBeGreaterThan(15)
      expect(px.y).toBeLessThan(height - 15)
    }
    const before = screen(points[0], camera, size)
    const change = zoom(camera, 1.5, { x: before.x - width / 2, y: before.y - height / 2 })
    const after = screen(points[0], change, size)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })
})
