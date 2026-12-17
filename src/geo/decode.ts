import type { Point } from './places'

/** Inverso de scripts/geo/catalogue.py. Pares diferenciales de longitud y latitud. */
export function decode(text: string): Point[] {
  let index = 0
  let x = 0
  let y = 0
  const points: Point[] = []
  function delta() {
    let v = 0
    let shift = 0
    while (index < text.length && shift <= 30) {
      const part = text.charCodeAt(index++) - 63
      v |= (part & 31) << shift
      if (part < 32) return v & 1 ? ~(v >>> 1) : v >>> 1
      shift += 5
    }
    throw new Error('Geometría incompleta')
  }
  while (index < text.length) {
    x += delta()
    y += delta()
    points.push({ lng: x / 100000, lat: y / 100000 })
  }
  return points
}
