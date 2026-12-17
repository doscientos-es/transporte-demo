import type { Address, Event, Order, OrderStatus, State, Stop, VehicleType } from './model'

const currency = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const numbers = [0, 1, 2, 3].map(
  (d) =>
    new Intl.NumberFormat('es-ES', {
      maximumFractionDigits: d,
      minimumFractionDigits: d,
      useGrouping: 'always',
    }),
)
export const money = (cents: number) => currency.format(cents / 100)
export const num = (n: number, digits = 0) => (numbers[digits] ?? numbers[0]).format(n)
export const time = (min: number) => {
  const count = ((Math.round(min) % 1440) + 1440) % 1440
  return String(Math.floor(count / 60)).padStart(2, '0') + ':' + String(count % 60).padStart(2, '0')
}
export const parseTime = (text: string) => {
  const [h, m] = text.split(':').map(Number)
  return h * 60 + m
}
export const dateLabel = (iso: string, year = false) =>
  !iso
    ? '—'
    : new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        year: year ? 'numeric' : undefined,
      })
export function addDays(iso: string, days: number) {
  const date = new Date(iso + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
export const dayDiff = (end: string, start: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86400000)
export function madridDay() {
  const parts = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k)?.value).join('-')
}
export const norm = (value: string) =>
  String(value ?? '')
    .toLocaleLowerCase('es-ES')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .trim()
export const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 7).toUpperCase()
export const event = (s: State, text: string, by = 'Operaciones', internal = false): Event => ({
  date: s.today,
  at: s.now,
  text,
  by,
  internal,
})
export const place = (order: Order, stop: Stop): Address =>
  stop.kind === 'pickup' ? order.origin : order.destination
export const remaining = (o: Order) => Math.max(0, o.units - o.proofs.reduce((n, p) => n + p.units, 0))
export const kindLabel: Record<VehicleType, string> = {
  van: 'Furgoneta',
  rigid: 'Camión rígido',
  truck: 'Tráiler',
  trailer: 'Semirremolque',
}
export const statusLabel: Record<OrderStatus, string> = {
  request: 'Solicitud',
  quoted: 'Presupuestada',
  accepted: 'Por asignar',
  assigned: 'Asignada',
  published: 'Publicada',
  transit: 'En ruta',
  delivered: 'Entregada',
  partial: 'Parcial',
  failed: 'Fallida',
  returned: 'Devuelta',
  cancelled: 'Cancelada',
}

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const quote = (v: string | number) => {
    let cell = typeof v === 'number' ? String(v).replace('.', ',') : v
    if (typeof v === 'string' && /^[\s]*[=@+\-\t\r]/.test(cell)) cell = "'" + cell
    return '"' + cell.replaceAll('"', '""') + '"'
  }
  const csv = rows.map((row) => row.map(quote).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.endsWith('.csv') ? name : name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
