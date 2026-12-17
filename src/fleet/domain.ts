import type { Driver, Route, Shift, State, Vehicle } from '@/core/model'
import { addDays, dayDiff, dateLabel } from '@/core/format'
import { changeVehicleStatus } from '@/core/operations'
import { canDrive, isAway, occupied, readyDriver, readyVehicle, requireItem } from '@/core/planning'
import type { Tone } from '@/ui'

export type Resource = Driver | Vehicle
export type Absence = Driver['absences'][number]
export type Settlement = State['settlements'][number]
export const isVehicle = (item: Resource): item is Vehicle => 'plate' in item
export const resourceName = (item: Resource) => (isVehicle(item) ? item.plate : item.name)
export const rootPath = (item: Resource) => (isVehicle(item) ? '/flota' : '/conductores')
export const recordPath = (item: Resource) => rootPath(item) + '/' + item.id
export const baseName = (s: State, id: string) =>
  s.addresses.find((a) => a.id === id)?.city ?? 'Sin base'
export const routeUses = (r: Route, id: string) =>
  !!id && [r.driverId, r.vehicleId, r.trailerId].includes(id)
export function roster(s: State, id: string) {
  return s.routes
    .filter((r) => routeUses(r, id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
}
export const pendingRoutes = (s: State, id: string) => roster(s, id).filter((r) => r.status !== 'done')
export const permitUntil = (d: Driver) =>
  d.license === 'B' ? d.licenseUntil : [d.licenseUntil, d.capUntil ?? ''].sort()[0]
export const renewalDate = (item: Resource) =>
  isVehicle(item) ? [item.itv, item.insurance].sort()[0] : permitUntil(item)
export function renewal(date: string, today: string): { label: string; tone: Tone } {
  if (!date) return { label: 'Sin documento', tone: 'red' }
  const days = dayDiff(date, today)
  if (days < 0) return { label: 'Vencido', tone: 'red' }
  if (days === 0) return { label: 'Vence hoy', tone: 'red' }
  if (days <= 30) return { label: days === 1 ? 'Mañana' : 'En ' + days + ' días', tone: 'amber' }
  return { label: 'En vigor', tone: 'green' }
}
export const attention = (v: Vehicle) => v.nextService - v.odometer <= 1000
export const dateOk = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d

export const availability = {
  disponible: ['Disponible', 'green'],
  ocupado: ['En servicio', 'blue'],
  taller: ['En taller', 'amber'],
  averia: ['Avería', 'red'],
  ausencia: ['Ausente', 'amber'],
  caducado: ['Doc. vencida', 'red'],
  archivado: ['Archivado', 'neutral'],
} as const
export type Availability = keyof typeof availability
export function resourceState(s: State, item: Resource): Availability {
  if (item.archived) return 'archivado'
  if (isVehicle(item)) {
    if (item.status === 'workshop') return 'taller'
    if (item.status === 'breakdown') return 'averia'
    if (!readyVehicle(item, s.today)) return 'caducado'
  } else {
    if (isAway(item, s.today)) return 'ausencia'
    if (!readyDriver(item, s.today, 'van')) return 'caducado'
  }
  return occupied(s, item.id) ? 'ocupado' : 'disponible'
}

export function compatible(s: State, driver: Driver) {
  return s.vehicles
    .filter((v) => !v.archived && v.type !== 'trailer' && canDrive(driver, v.type))
    .sort(
      (a, b) =>
        Number(b.driverId === driver.id) - Number(a.driverId === driver.id) ||
        Number(resourceState(s, b) === 'disponible') - Number(resourceState(s, a) === 'disponible') ||
        a.plate.localeCompare(b.plate),
    )
}
export function archiveResource(s: State, id: string, archived: boolean) {
  const item = requireItem<Resource>([...s.drivers, ...s.vehicles], id)
  if (archived) {
    const conflict = pendingRoutes(s, id)[0]
    if (conflict) throw new Error('Reasigna la ruta ' + conflict.id + ' antes de archivar.')
    if (s.shifts.some((sh) => sh.end == null && [sh.vehicleId, sh.driverId].includes(id)))
      throw new Error('Hay una jornada abierta. Finalízala antes de archivar.')
  }
  item.archived = archived
}

export function absenceBlock(s: State, d: Driver, a: Absence) {
  if (!dateOk(a.start) || !dateOk(a.end) || a.end < a.start)
    return 'Comprueba las fechas de la ausencia.'
  if (a.start < s.today) return 'La fecha de inicio no puede ser anterior a hoy.'
  if (!a.reason.trim()) return 'Indica el motivo de la ausencia.'
  if (d.absences.some((other) => other.start <= a.end && other.end >= a.start))
    return 'Ya existe una ausencia para esos días.'
  const shift = s.shifts.find(
    (sh) => sh.driverId === d.id && sh.date >= a.start && sh.date <= a.end && sh.end == null,
  )
  if (shift) return 'Hay una jornada abierta. Ciérrala antes de registrar la ausencia.'
  const conflicts = pendingRoutes(s, d.id).filter((r) => r.date >= a.start && r.date <= a.end)
  if (conflicts.length) return 'Reasigna antes ' + conflicts.map((r) => r.id).join(', ') + '.'
}
export function addAbsence(s: State, id: string, absence: Absence) {
  const d = requireItem(s.drivers, id)
  const error = absenceBlock(s, d, absence)
  if (error) throw new Error(error)
  d.absences.push({ ...absence, reason: absence.reason.trim() })
  d.absences.sort((a, b) => a.start.localeCompare(b.start))
}
export function cancelAbsence(s: State, id: string, start: string) {
  const d = requireItem(s.drivers, id)
  const a = d.absences.find((a) => a.start === start)
  if (!a || a.end < s.today) throw new Error('La ausencia ya no está activa.')
  if (a.start < s.today) a.end = addDays(s.today, -1)
  else d.absences = d.absences.filter((item) => item !== a)
}

export function breakDuration(sh: Shift, now: number) {
  return sh.breaks.reduce((n, b) => n + Math.max(0, (b.end ?? sh.end ?? now) - b.start), 0)
}
export function shiftDuration(sh: Shift, now: number) {
  return Math.max(0, (sh.end ?? now) - sh.start - breakDuration(sh, now))
}
export function workMinutes(s: State, r: Route) {
  const start = r.startedAt ?? r.start,
    end = r.endedAt ?? r.end + r.delay
  const pauses = s.shifts
    .filter((sh) => sh.date === r.date && sh.vehicleId === r.vehicleId && sh.driverId === r.driverId)
    .flatMap((sh) => sh.breaks)
    .reduce((n, b) => n + Math.max(0, Math.min(end, b.end ?? s.now) - Math.max(start, b.start)), 0)
  return Math.max(0, Math.round(end - start - pauses))
}
export function unbilledServices(s: State, d: Driver) {
  if (!d.carrier) return []
  const closed = new Set(s.settlements.filter((x) => x.driverId === d.id).flatMap((x) => x.routeIds))
  return roster(s, d.id)
    .filter(
      (r) =>
        r.status === 'done' &&
        r.date <= s.today &&
        !closed.has(r.id) &&
        r.stops.some((st) => st.outcome === 'done' || st.outcome === 'partial'),
    )
    .map((route) => {
      const minutes = workMinutes(s, route)
      return { route, minutes, amount: Math.round((minutes * d.hourly) / 60) }
    })
    .filter((row) => row.amount > 0)
}
export function settle(s: State, driverId: string, routeIds: string[], expected: number) {
  const d = requireItem(s.drivers, driverId)
  if (!d.carrier) throw new Error('Solo se liquidan los servicios de colaboradores externos.')
  const items = unbilledServices(s, d).filter((line) => routeIds.includes(line.route.id))
  const amount = items.reduce((sum, line) => sum + line.amount, 0)
  if (!items.length || items.length !== routeIds.length || !amount || amount !== expected)
    throw new Error('La selección ha cambiado. Revisa las rutas y el importe pendiente.')
  s.settlements.unshift({ driverId, date: s.today, routeIds: [...routeIds], amount })
}
export const checkList = [
  'Neumáticos y frenos',
  'Luces y señalización',
  'Cierres y sujeciones',
  'Documentación a bordo',
]
export type Intervention = {
  type: 'Inspección' | 'Revisión' | 'Reparación'
  note: string
  cost: number
  odometer: number
  nextService: number
  checks: string[]
}
export function intervention(s: State, id: string, change: Intervention) {
  const v = requireItem(s.vehicles, id)
  if (!change.note.trim()) throw new Error('Indica el trabajo realizado o el resultado de la revisión.')
  if (change.type === 'Inspección' && checkList.some((item) => !change.checks.includes(item)))
    throw new Error('Falta algún punto de la inspección.')
  if (!Number.isInteger(change.odometer) || change.odometer < v.odometer || change.odometer > 9999999)
    throw new Error('La lectura debe ser igual o superior a la anterior.')
  if (!Number.isInteger(change.cost) || change.cost < 0)
    throw new Error('Comprueba el importe de la intervención.')
  if (change.nextService !== v.nextService || change.type === 'Revisión') {
    if (
      !Number.isInteger(change.nextService) ||
      change.nextService <= change.odometer ||
      change.nextService > 9999999
    )
      throw new Error('La próxima revisión debe superar la lectura actual.')
    v.nextService = change.nextService
  }
  v.odometer = change.odometer
  const text =
    change.type +
    ' · ' +
    change.note.trim() +
    (change.type === 'Inspección' ? ' · ' + checkList.join(', ') : '')
  v.inspections.unshift({ date: s.today, text, cost: change.cost, odometer: change.odometer })
}
export const vehicleStatus = { workshop: 'En taller', breakdown: 'Avería', available: 'En servicio' }
export function setService(s: State, id: string, status: Vehicle['status'], note: string) {
  const v = requireItem(s.vehicles, id)
  if (v.status === status) throw new Error('Este ya es el estado actual.')
  if (!note.trim()) throw new Error('Escribe el motivo del cambio.')
  if (status === 'available' && (v.itv < s.today || v.insurance < s.today))
    throw new Error('Renueva la documentación antes de volver a poner el vehículo en servicio.')
  changeVehicleStatus(s, id, status, vehicleStatus[status] + ' · ' + note.trim())
}
export const rangeLabel = (a: Absence) =>
  a.start === a.end ? dateLabel(a.start, true) : dateLabel(a.start) + ' – ' + dateLabel(a.end, true)
