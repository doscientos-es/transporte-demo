import { useEffect, useMemo, useState } from 'react'

import { type Camera, type Size, intersects, type Rect } from './camera'
import { decode } from './decode'
import { project, type XY } from './geometry'
import { overviewPaths } from './roads'
import coast from './land.json'

const layerNames = [
  'land',
  'regions',
  'borders',
  'urban',
  'rivers',
  'lakes',
  'roads',
  'green',
  'river',
  'water',
  'express',
  'large',
  'small',
  'local',
] as const
type Layer = (typeof layerNames)[number]
type VectorFile = Partial<Record<Layer, string[]>> & {
  cities?: [string, number, number, number][]
  shields?: [string, number, number][]
  frame?: [number, number, number, number]
}
export type Label = XY & { text: string; rank: number }
export type Layers = Partial<Record<Layer, Path2D>> & {
  cities: Label[]
  shields: Label[]
  frame?: Rect
}

export type Atlas = {
  base: Layers
  relief?: HTMLCanvasElement
  roads?: Layers
  metro?: Layers
  backup?: Path2D
}

export const units = 1_000_000
export const terrainBox = frame(-10.5, 34.5, 5.5, 45)

function frame(west: number, south: number, east: number, north: number): Rect {
  const corner = project({ lat: north, lng: west })
  const end = project({ lat: south, lng: east })
  return { left: corner.x, top: corner.y, right: end.x, bottom: end.y }
}

function layers(file: VectorFile) {
  const paths: Layers = {
    cities: (file.cities ?? []).map(([text, lng, lat, rank]) => ({
      text,
      rank,
      ...project({ lat, lng }),
    })),
    shields: (file.shields ?? []).map(([text, lng, lat]) => ({
      text,
      rank: 0,
      ...project({ lat, lng }),
    })),
    frame: file.frame ? frame(...file.frame) : undefined,
  }
  for (const key of layerNames) {
    const lines = file[key]
    if (!lines?.length) continue
    const path = new Path2D()
    for (const line of lines) {
      let start = true
      for (const location of decode(line)) {
        const { x, y } = project(location)
        if (start) path.moveTo(x * units, y * units)
        else path.lineTo(x * units, y * units)
        start = false
      }
    }
    paths[key] = path
  }
  return paths
}

async function retrieve(name: string) {
  const response = await fetch('/maps/' + name)
  if (!response.ok) throw new Error('No se pudo leer la cartografía')
  return response
}

async function loadRelief() {
  const bytes = new Uint8Array(await (await retrieve('relieve.bin')).arrayBuffer())
  const canvas = document.createElement('canvas')
  canvas.width = 1152
  canvas.height = 960
  const ctx = canvas.getContext('2d')
  if (!ctx || bytes.length * 2 !== canvas.width * canvas.height) throw new Error('Relieve incompleto')
  const field = ctx.createImageData(canvas.width, canvas.height)
  for (let i = 0; i < bytes.length * 2; i++) {
    const level = i % 2 ? bytes[i >> 1] & 15 : bytes[i >> 1] >> 4
    field.data[i * 4] = 106
    field.data[i * 4 + 1] = 171
    field.data[i * 4 + 2] = 132
    field.data[i * 4 + 3] = 8 * level
  }
  ctx.putImageData(field, 0, 0)
  return canvas
}

// Las vistas de oficina, conductor y cliente comparten la misma caché en memoria.
// Un fallo conserva la base incorporada y admite reintentar al volver a abrir el mapa.
const cache = new Map<string, Promise<Layers>>()
function vector(name: string) {
  let pending = cache.get(name)
  if (!pending) {
    pending = retrieve(name + '.json')
      .then((r) => r.json())
      .then(layers)
    cache.set(name, pending)
    pending.catch(() => cache.delete(name))
  }
  return pending
}
let terrain: Promise<HTMLCanvasElement> | undefined
let fallback: Layers | undefined
let roadBackup: Path2D | undefined
function backup() {
  // El grafo ligero ya está en el paquete. Solo construimos este fondo si faltan las capas.
  return (roadBackup ??= layers({ roads: overviewPaths() }).roads)
}

function metroName(camera: Camera, size: Size) {
  if (camera.scale < 136000) return ''
  const dx = size.width / (2 * camera.scale)
  const dy = size.height / (2 * camera.scale)
  const visible = {
    left: camera.x - dx,
    right: camera.x + dx,
    top: camera.y - dy,
    bottom: camera.y + dy,
  }
  if (intersects(visible, frame(1.95, 41.25, 2.35, 41.57))) return 'barcelona'
  if (intersects(visible, frame(-3.87, 40.24, -3.43, 40.59))) return 'madrid'
  return ''
}

export function useAtlas(camera: Camera, size: Size): Atlas {
  const [base, setBase] = useState<Layers>(() => (fallback ??= layers(coast)))
  const [relief, setRelief] = useState<HTMLCanvasElement>()
  const [roads, setRoads] = useState<Layers>()
  const [metro, setMetro] = useState<{ city: string; data: Layers }>()
  const [backupRoads, setBackupRoads] = useState<Path2D>()
  const city = metroName(camera, size)
  const regional = camera.scale > 16000
  useEffect(() => {
    let active = true
    vector('iberia')
      .then((value) => {
        if (active) setBase(value)
      })
      .catch(() => {
        if (active) setBackupRoads(backup())
      })
    terrain ??= loadRelief()
    terrain
      .then((value) => {
        if (active) setRelief(value)
      })
      .catch(() => {
        terrain = undefined
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!city) return
    let active = true
    vector(city)
      .then((data) => {
        if (active) setMetro({ city, data })
      })
      .catch(() => {
        if (active) setBackupRoads(backup())
      })
    return () => {
      active = false
    }
  }, [city])

  useEffect(() => {
    if (!regional) return
    let active = true
    vector('vias')
      .then((data) => {
        if (active) setRoads(data)
      })
      .catch(() => {
        if (active) setBackupRoads(backup())
      })
    return () => {
      active = false
    }
  }, [regional])
  return useMemo(
    () => ({
      base,
      relief,
      roads,
      metro: metro?.city === city ? metro.data : undefined,
      backup: backupRoads,
    }),
    [base, relief, roads, metro, city, backupRoads],
  )
}
