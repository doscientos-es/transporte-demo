import { addDays, dateLabel, dayDiff, place, time } from '@/core/format'
import { shipmentMap } from '@/core/maps'
import type { Incident, Order, OrderStatus, Session, State } from '@/core/model'
import { etaOf, legProgress, unfinished } from '@/core/planning'
import { nearestProgress, positionAt } from '@/geo/geometry'
import type { MapRoute } from '@/geo/types'
import type { Tone } from '@/ui'

type Stage = { label: string; tone: Tone; step: number }
const stages: Record<OrderStatus, Stage> = {
  request: { label: 'Solicitud recibida', tone: 'neutral', step: 0 },
  quoted: { label: 'Por aceptar', tone: 'amber', step: 0 },
  accepted: { label: 'Confirmado', tone: 'blue', step: 1 },
  assigned: { label: 'Confirmado', tone: 'blue', step: 1 },
  published: { label: 'Programado', tone: 'blue', step: 1 },
  transit: { label: 'En ruta', tone: 'blue', step: 2 },
  delivered: { label: 'Entregado', tone: 'green', step: 3 },
  partial: { label: 'Entrega parcial', tone: 'amber', step: 2 },
  failed: { label: 'Intento fallido', tone: 'red', step: 2 },
  returned: { label: 'Devuelto', tone: 'amber', step: 2 },
  cancelled: { label: 'Cancelado', tone: 'neutral', step: 0 },
}

export const inHistory = (order: Order) =>
  Boolean(order.archived || ['delivered', 'returned', 'cancelled'].includes(order.status))

export const trackable = (order: Order) => !['request', 'quoted', 'cancelled'].includes(order.status)

export function clientOrders(s: State, session: Session) {
  if (session.role !== 'client' || !session.clientId) return []
  return s.orders.filter((o) => o.clientId === session.clientId)
}

export function day(iso: string, today: string) {
  const offset = dayDiff(iso, today)
  if (offset === 0) return 'Hoy'
  if (offset === 1) return 'Mañana'
  if (offset === -1) return 'Ayer'
  return dateLabel(iso, iso.slice(0, 4) !== today.slice(0, 4))
}

export const windowText = ([from, to]: [number, number]) => time(from) + '–' + time(to)

function dayAt(date: string, minute: number, today: string) {
  return day(addDays(date, Math.floor(minute / 1440)), today) + ', ' + time(minute)
}

// Las descripciones libres pueden contener teléfonos, matrículas o notas de operación.
const incidentTypes = new Set([
  'Destinatario ausente',
  'Dirección incorrecta',
  'Avería',
  'Retraso por tráfico',
  'Acceso restringido',
  'Mercancía dañada',
  'Falta de bultos',
  'Rechazo de mercancía',
  'Problema en la carga',
  'Espera en muelle',
  'Reprogramación',
  'Devolución',
  'Entrega parcial',
])
export function incidentLabel(issue: Incident) {
  return incidentTypes.has(issue.type) ? issue.type : 'Incidencia en el transporte'
}

export function shipment(s: State, order: Order) {
  const { status, date, delivery } = order
  const route = s.routes.find((r) => r.id === order.routeId)
  const drop = route?.stops.findLast((stop) => stop.orderId === order.id && stop.kind === 'dropoff')
  const arrived = status === 'transit' && drop?.arrivedAt != null
  const retry = route?.stops.some(
    (st) => st.orderId === order.id && st.kind === 'dropoff' && st.outcome === 'failed',
  )
  const issue = s.incidents.find((i) => i.orderId === order.id && i.status !== 'resolved')
  const blocked = route?.status === 'blocked' && (status === 'published' || status === 'transit')
  const estimate =
    !blocked && route && drop && (status === 'published' || status === 'transit')
      ? etaOf(s, route, drop)
      : undefined
  const proof = order.proofs.at(-1)
  const finished = status === 'delivered' || status === 'partial'
  const late = estimate != null && !arrived && estimate > delivery[1]
  const stage = stages[status]
  const label = blocked ? 'En pausa' : arrived ? 'En destino' : late ? 'Con retraso' : stage.label
  const tone: Tone = blocked || late ? 'amber' : stage.tone
  const requested = day(date, s.today) + ', ' + windowText(delivery)
  let caption = 'Entrega prevista'
  let when = estimate == null ? requested : dayAt(date, estimate, s.today)
  if (finished) {
    caption = status === 'delivered' ? 'Entrega confirmada' : 'Entrega parcial'
    when = proof ? dayAt(proof.date, proof.at, s.today) : day(date, s.today)
  } else if (blocked) {
    caption = 'Entrega en pausa'
    when = 'Hora por confirmar'
  } else if (status === 'failed') {
    caption = 'Intento de entrega'
    when = drop?.completedAt != null ? dayAt(date, drop.completedAt, s.today) : day(date, s.today)
  } else if (status === 'returned' || status === 'cancelled') {
    caption = 'Estado del envío'
    when = status === 'returned' ? 'Devuelto al origen' : 'Cancelado'
  } else if (status === 'request' || status === 'quoted') {
    caption = 'Entrega solicitada'
  } else if (arrived) caption = 'Llegada al destino'
  else if (retry && status === 'transit') caption = 'Segundo intento'
  else if (late) caption = 'Nueva hora prevista'
  return {
    label,
    tone,
    step: stage.step,
    caption,
    when,
    requested,
    estimate,
    arrived,
    blocked,
    late,
    issue: issue ? incidentLabel(issue) : blocked ? 'Transporte en pausa' : undefined,
  }
}

export type Shipment = ReturnType<typeof shipment>

// En un reparto con varias entregas, el porcentaje de la ruta completa no sirve
// para representar cada envío individual. Proyectamos el vehículo en la carretera
// del envío, sin publicar la dirección real de las paradas intermedias.
function personalProgress(s: State, order: Order, initial: number) {
  const route = s.routes.find((r) => r.id === order.routeId)
  if (order.status !== 'transit' || !route || route.stops.length <= 2) return initial
  if (route.stops.some((st) => st.orderId === order.id && st.kind === 'pickup' && unfinished(st)))
    return 0
  const index = route.stops.findIndex(unfinished)
  if (index < 1) return initial
  const start = route.stops[index - 1],
    end = route.stops[index]
  const a = s.orders.find((o) => o.id === start.orderId),
    b = s.orders.find((o) => o.id === end.orderId)
  if (!a || !b) return initial
  const actual = positionAt(place(a, start), place(b, end), legProgress(route, index, s.now))
  return Math.min(0.985, nearestProgress(order.origin, order.destination, actual))
}

/** Nunca incluye las demás paradas, el conductor, la matrícula ni las notas de tráfico. */
export function customerMap(s: State, order: Order, summary: Shipment, recipient = false): MapRoute {
  const base = shipmentMap(s, order)
  const delivered = order.status === 'delivered'
  const active = order.status === 'transit'
  const status = delivered
    ? 'done'
    : !active
      ? 'planned'
      : summary.issue
        ? 'incident'
        : summary.late
          ? 'late'
          : 'active'
  const eta = summary.estimate == null ? undefined : time(summary.estimate)
  const from = recipient ? order.origin.city : order.origin.name
  const to = recipient ? order.destination.city : order.destination.name
  const progress = summary.arrived || delivered ? 1 : personalProgress(s, order, base.progress)
  return {
    id: order.id,
    label: order.origin.city === order.destination.city ? 'Reparto en ' + order.origin.city : base.label,
    vehicleType: base.vehicleType,
    status,
    progress,
    eta,
    stops: [
      { lat: order.origin.lat, lng: order.origin.lng, kind: 'pickup', label: from, done: progress > 0 },
      {
        lat: order.destination.lat,
        lng: order.destination.lng,
        kind: 'dropoff',
        label: to,
        done: delivered,
        eta,
        incident: !delivered && !!summary.issue,
      },
    ],
  }
}

const eventLabels: [RegExp, string][] = [
  [/^Solicitud recibida/, 'Solicitud recibida'],
  [/^Datos de transporte revisados/, 'Datos del envío actualizados'],
  [/^Presupuesto disponible/, 'Presupuesto disponible'],
  [/^Presupuesto aceptado/, 'Presupuesto aceptado'],
  [/^(Transporte confirmado|Orden de transporte confirmada)/, 'Transporte confirmado'],
  [/^Recogida programada/, 'Recogida programada'],
  [/^Ruta iniciada/, 'Transporte en marcha'],
  [/^(Recogida confirmada|Mercancía recogida|Salida del centro)/, 'Mercancía recogida'],
  [/^Entrega confirmada/, 'Entrega confirmada'],
  [/^Entrega parcial/, 'Entrega parcial'],
  [/^Reprogramada para el/, 'Entrega reprogramada'],
  [/^Segundo intento previsto/, 'Segundo intento programado'],
  [/^Retraso previsto/, 'Hora de llegada actualizada'],
  [/^Nuevo vehículo confirmado/, 'Vehículo de relevo confirmado'],
  [/^Transporte detenido/, 'Transporte en pausa'],
  [/^Incidencia resuelta/, 'Incidencia resuelta'],
  [/^Incidencia ·/, 'Incidencia registrada'],
  [/^Expedición cancelada/, 'Envío cancelado'],
  [/^Factura emitida/, 'Factura disponible'],
  [/^Abono /, 'Abono registrado'],
]

export function clientHistory(o: Order) {
  return o.events
    .flatMap((event) => {
      if (event.internal) return []
      const label =
        eventLabels.find(([pattern]) => pattern.test(event.text))?.[1] ??
        (event.text === 'Llegada a ' + o.origin.name
          ? 'Llegada al punto de recogida'
          : event.text === 'Llegada a ' + o.destination.name
            ? 'Llegada al destino'
            : undefined)
      return label ? [{ label, at: event.at, date: event.date }] : []
    })
    .reverse()
}

/** Datos que consume la pantalla pública. No se pasan al componente ni la orden ni sus eventos. */
export function recipientTracking(s: State, id: string) {
  const order = s.orders.find((o) => o.id === id && trackable(o))
  if (!order) return
  const summary = shipment(s, order)
  const { label, tone, caption, when, step } = summary
  let message = ''
  if (order.status === 'partial') message = 'Queda mercancía pendiente de entrega.'
  else if (order.status === 'failed')
    message =
      'No se pudo completar la entrega. Consulta con el remitente para concertar un nuevo intento.'
  else if (order.status === 'returned')
    message = 'Contacta con el remitente para consultar la devolución.'
  else if (summary.blocked)
    message = 'El transporte se ha detenido. La nueva hora aparecerá aquí cuando se confirme.'
  else if (summary.arrived) message = 'El vehículo ha llegado al punto de entrega.'
  else if (summary.late) message = 'La entrega se ha retrasado. La hora prevista ya incluye el cambio.'
  else if (summary.issue && order.status !== 'delivered')
    message = 'Estamos revisando una incidencia en tu envío.'
  const showMap = !['failed', 'partial', 'returned'].includes(order.status)
  const history = clientHistory(order)
  const at = (labels: string[]) => {
    const item = history.find((event) => labels.includes(event.label))
    return item ? dayAt(item.date, item.at, s.today) : undefined
  }
  return {
    id,
    label,
    tone,
    caption,
    when,
    step,
    message,
    origin: order.origin.city,
    destination: order.destination.city,
    confirmed: at(['Transporte confirmado', 'Presupuesto aceptado']) ?? at(['Recogida programada']),
    pickedUp: at(['Mercancía recogida']),
    window: summary.estimate == null || summary.arrived ? '' : windowText(order.delivery),
    map: showMap ? customerMap(s, order, summary, true) : undefined,
  }
}
