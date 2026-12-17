import type { Route, Stop } from '@/core/model'

export const sections = {
  inicio: 'Mi jornada',
  ruta: 'Mi ruta',
  gastos: 'Mis gastos',
  documentos: 'Documentos',
  cuenta: 'Mi cuenta',
  servicios: 'Mis servicios',
  entrega: 'Confirmar entrega',
  recogida: 'Confirmar recogida',
  incidencia: 'Comunicar incidencia',
  gasto: 'Registrar gasto',
} as const

export type Section = keyof typeof sections
export function sectionOf(path: string): Section {
  const section = path.split('/')[2]
  return Object.hasOwn(sections, section) ? (section as Section) : 'inicio'
}

export function linkTo(section: Section, route?: Route, stop?: Stop, params?: Record<string, string>) {
  const values = new URLSearchParams()
  if (route) values.set('ruta', route.id)
  if (stop) values.set('parada', stop.id)
  for (const [key, value] of Object.entries(params ?? {})) if (value) values.set(key, value)
  return (
    '/conductor' +
    (section === 'inicio' ? '' : '/' + section) +
    (values.size ? '?' + values.toString() : '')
  )
}
export function docLink(type: string, id: string, from: string) {
  return '/documentos/' + type + '/' + encodeURIComponent(id) + '?volver=' + encodeURIComponent(from)
}
export type StopProps = { route: Route; stop: Stop }
