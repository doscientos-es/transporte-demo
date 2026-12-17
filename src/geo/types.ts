import type { Point } from './places'

export type MapStop = Point & {
  label: string
  kind?: 'pickup' | 'dropoff' | 'hub'
  done?: boolean
  eta?: string
  incident?: boolean
  number?: number
}

export type MapRoute = {
  id: string
  label: string
  stops: MapStop[]
  /** Proporción de distancia ya recorrida, de 0 a 1. */
  progress: number
  status?: 'active' | 'planned' | 'late' | 'incident' | 'done'
  vehicle?: string
  vehicleType?: 'van' | 'truck' | 'rigid' | 'trailer'
  eta?: string
}

export type RouteMapProps = {
  routes: MapRoute[]
  selectedId?: string
  onSelect?: (id: string) => void
  /** Si se omite, el encuadre inicial incluye el conjunto de rutas. */
  focusId?: string
  /** Índice de base cero en las paradas de la ruta seleccionada. */
  selectedStop?: number
  onStop?: (routeId: string, index: number) => void
  compact?: boolean
  /** Desactivar cuando el destinatario solo debe consultar el estado actual. */
  allowReplay?: boolean
  className?: string
}
