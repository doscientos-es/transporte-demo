import { decode } from './decode'
import { barcelonaRound, type Point, places } from './places'
import compact from './roadbook.json?raw'

// El catálogo ocupa los primeros nodos. Más adelante solo hay bifurcaciones.
// Cada tramo conserva sentido, distancia y tiempo, incluso en la versión ligera.
type Edge = [from: number, to: number, metres: number, ms: number, path: string]
const edges: Edge[] = JSON.parse(compact)
export const overviewPaths = () => edges.map((edge) => edge[4])
const outgoing: number[][] = []
for (const [i, edge] of edges.entries()) {
  ;(outgoing[edge[0]] ??= []).push(i)
}

const stops = [...places, ...barcelonaRound]
const key = (point: Point) => point.lat + ':' + point.lng
const indices = new Map(stops.map((p, index) => [key(p), index]))
const trees = new Map<number, Int32Array>()

/** Camino de menor tiempo. Se comparte el árbol entre todos los destinos del mismo centro. */
function pathsFrom(origin: number) {
  const prior = trees.get(origin)
  if (prior) return prior
  const costs = new Float64Array(outgoing.length).fill(Infinity)
  const prev = new Int32Array(outgoing.length).fill(-1)
  const queued = new Uint8Array(outgoing.length)
  const queue = [origin]
  costs[origin] = 0
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const node = queue[cursor]
    queued[node] = 0
    for (const index of outgoing[node] ?? []) {
      const [, to, , ms] = edges[index]
      const cost = costs[node] + ms
      if (cost >= costs[to]) continue
      costs[to] = cost
      prev[to] = index
      if (!queued[to]) {
        queue.push(to)
        queued[to] = 1
      }
    }
  }
  trees.set(origin, prev)
  return prev
}

function pathIndices(a: Point, b: Point) {
  const start = indices.get(key(a))
  let end = indices.get(key(b))
  if (start == null || end == null || !edges.length) return undefined
  const path = pathsFrom(start)
  const journey: number[] = []
  while (start !== end) {
    const index: number = path[end]
    if (index == null || index < 0 || journey.length > path.length) return undefined
    journey.push(index)
    end = edges[index][0]
  }
  return journey.reverse()
}

export function roadKm(a: Point, b: Point) {
  const route = pathIndices(a, b)
  if (!route) return undefined
  return Math.round(route.reduce((total, index) => total + edges[index][2], 0) / 100) / 10
}

let detail: Edge[] | undefined
let pending: Promise<void> | undefined
const paths = new Map<string, Point[]>()

export function loadDetails() {
  pending ??= fetch('/maps/red.json')
    .then((r) => r.json())
    .then((rows: Edge[]) => {
      // Una actualización de caché no debe cambiar la red de una pestaña abierta.
      if (
        rows.length === edges.length &&
        rows.every((r, i) => r[0] === edges[i][0] && r[1] === edges[i][1] && r[2] === edges[i][2])
      )
        detail = rows
    })
    .catch(() => {
      pending = undefined
    })
  return pending
}

export function roadPath(a: Point, b: Point, fine = false) {
  const route = pathIndices(a, b)
  if (!route) return undefined
  const source = fine && detail ? detail : edges
  const result: Point[] = [a]
  for (const index of route) {
    const code = source[index][4]
    let line = paths.get(code)
    if (!line) {
      line = decode(code)
      paths.set(code, line)
    }
    for (const point of line) {
      const last = result[result.length - 1]
      if (last.lng !== point.lng || last.lat !== point.lat) result.push(point)
    }
  }
  const last = result[result.length - 1]
  if (last.lng !== b.lng || last.lat !== b.lat) result.push(b)
  return result
}
