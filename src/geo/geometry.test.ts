import { describe, expect, it } from 'vitest'

import { airKm, cumulativeKm, km, locate, project, unproject } from './geometry'
import { barcelonaRound, places } from './places'

describe('Cartografía local', () => {
  it('mantiene centros y puntos de reparto distintos en el área cubierta', () => {
    const all = [...places, ...barcelonaRound]
    expect(places[0].city).toBe('Barcelona')
    expect(barcelonaRound).toHaveLength(20)
    expect(new Set(all.map(({ lat, lng }) => `${lat}/${lng}`)).size).toBe(all.length)
    for (const point of all) {
      expect(point.lat).toBeGreaterThan(36)
      expect(point.lat).toBeLessThan(44)
      expect(point.lng).toBeGreaterThan(-10)
      expect(point.lng).toBeLessThan(4)
      const { x, y } = project(point)
      expect(unproject(x, y).lat).toBeCloseTo(point.lat, 6)
      expect(unproject(x, y).lng).toBeCloseTo(point.lng, 6)
    }
  })

  it('separa la distancia geodésica del trayecto en carretera', () => {
    const [barcelona, madrid] = places
    expect(km(barcelona, barcelona)).toBe(0)
    expect(airKm(barcelona, madrid)).toBeCloseTo(495.5, 0)
    expect(km(barcelona, madrid)).toBeGreaterThan(580)
    expect(km(barcelona, madrid)).toBeLessThan(660)
  })

  it('interpola el avance por kilómetros y limita ambos extremos', () => {
    const points = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 4 },
    ]
    const distances = [0, 1, 4]
    expect(locate(points, distances, 0.5)).toEqual({ point: { x: 2, y: 2 }, index: 2, angle: 180 })
    expect(locate(points, distances, -1).point).toEqual(points[0])
    expect(locate(points, distances, 1.5).point).toEqual(points[2])
    expect(locate([points[0]], [0], 0.4).point).toEqual(points[0])
    expect(cumulativeKm([places[0], places[0], places[1]])).toEqual([0, 0, airKm(places[0], places[1])])
  })
})
