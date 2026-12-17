import { dateLabel, kindLabel, money, num, time } from '@/core/format'
import type { Address, Expense, Invoice, Order, Session, State } from '@/core/model'
import { invoiceParty } from './actions'
import { invoiceNet, vat } from './costs'
import { type DocumentType, documentAllowed, documentKinds, isDriver } from './library'
import { priceQuote, tariffs } from './pricing'

export type Section = { title: string; rows: [string, string][] }
export type Paper = {
  id: string
  type: DocumentType
  title: string
  date: string
  reference: string
  parties?: [Section, Section]
  sections: Section[]
  lines?: { title: string; detail: string; amount?: number; units?: string }[]
  totals?: [string, string][]
  evidence: { title: string; url: string; signature?: boolean }[]
  notes: string[]
  signatureFields?: string[]
  footer?: string
}

export const issuer = {
  name: 'Tramo Logística, S.L.',
  taxId: 'B-00000000',
  address: 'Calle del Port, 42 · Barcelona',
  email: 'operaciones@tramo.example',
}
const company: Section = {
  title: 'Transportista',
  rows: [
    ['Empresa', issuer.name],
    ['NIF', issuer.taxId],
    ['Domicilio', issuer.address],
    ['Contacto', issuer.email],
  ],
}
const day = (iso: string) => dateLabel(iso, true)
const windowLabel = (slot: [number, number]) => time(slot[0]) + ' – ' + time(slot[1])
const location = (a: Address) => a.street + ' · ' + a.city + ' (' + a.country + ')'
const heading = (type: DocumentType, id: string, date: string, reference: string): Paper => ({
  id,
  type,
  title: documentKinds[type],
  date,
  reference,
  sections: [],
  notes: [],
  evidence: [],
})

function customer(s: State, clientId: string, party?: Invoice['party']): Section {
  const contact = party ?? invoiceParty(s, clientId)
  return {
    title: 'Cliente',
    rows: [
      ['Empresa', contact.name],
      ['NIF', contact.taxId],
      ['Domicilio', contact.address || 'Sin dirección fiscal'],
    ],
  }
}
function totals(net: number, tax: number): Paper['totals'] {
  return [
    ['Base imponible', money(net)],
    ['IVA ' + num(tax) + ' %', money(vat(net, tax))],
    ['Total', money(net + vat(net, tax))],
  ]
}

function invoicePaper(s: State, i: Invoice) {
  const p = heading(
    'factura',
    i.id,
    i.date,
    i.creditOf ? 'Rectifica ' + i.creditOf : 'Vencimiento · ' + day(i.dueDate),
  )
  p.parties = [company, customer(s, i.clientId, i.party)]
  p.title = i.creditOf
    ? 'Factura rectificativa'
    : i.status === 'draft'
      ? 'Borrador de factura'
      : 'Factura'
  p.lines = i.lines.map((l) => ({ title: l.orderId, detail: l.label, amount: l.amount }))
  p.totals = totals(invoiceNet(i), i.taxRate)
  if (i.creditOf) {
    p.notes.push('Abono íntegro de ' + i.creditOf + ' · ' + (i.creditReason || 'Ajuste de servicio'))
  } else {
    p.notes.push('Transferencia bancaria · Referencia de pago ' + i.id)
  }
  p.footer = 'Sin validez fiscal'
  return p
}

function quotePaper(s: State, o: Order) {
  const q = o.quote
  const p = heading(
    'presupuesto',
    o.id,
    q?.proposedAt ?? o.events[0]?.date ?? s.today,
    'Servicio · ' + day(o.date),
  )
  p.parties = [company, customer(s, o.clientId)]
  p.sections.push({
    title: 'Servicio solicitado',
    rows: [
      ['Recogida', location(o.origin) + ' · ' + windowLabel(o.pickup)],
      ['Entrega', location(o.destination) + ' · ' + windowLabel(o.delivery)],
      ['Carga', cargo(o)],
      ['Vehículo', kindLabel[o.vehicleType]],
    ],
  })
  const calc = q && priceQuote(o, q)
  if (q && calc && calc.revenue === o.price) {
    const quantity = Number.isInteger(calc.units) ? num(calc.units) : num(calc.units, 3)
    p.lines = [
      {
        title: 'Transporte',
        detail: quantity + ' ' + tariffs[q.basis].unit + ' × ' + money(q.rates[q.basis]),
        amount: calc.base,
      },
    ]
    if (calc.priority)
      p.lines.push({
        title: 'Urgencia',
        detail: num(q.urgencyPercent) + ' % del transporte',
        amount: calc.priority,
      })
    if (q.tolls) p.lines.push({ title: 'Peajes', detail: 'Recorrido previsto', amount: q.tolls })
    if (calc.waiting)
      p.lines.push({ title: 'Espera prevista', detail: q.waitMin + ' min', amount: calc.waiting })
    if (q.supplement)
      p.lines.push({ title: 'Suplemento', detail: 'Servicios adicionales', amount: q.supplement })
  } else
    p.lines = [
      { title: 'Transporte', detail: o.origin.city + ' → ' + o.destination.city, amount: o.price },
    ]
  p.totals = totals(o.price, 21)
  if (q?.notes) p.notes.push(q.notes)
  if (q?.acceptedAt) p.notes.push('Aceptado el ' + day(q.acceptedAt))
  if (o.status === 'request') p.title = 'Borrador de presupuesto'
  return p
}

function cargo(o: Order) {
  return [
    o.goods,
    num(o.units) + ' bultos',
    o.pallets ? num(o.pallets) + ' palés' : null,
    num(o.kg) + ' kg',
    num(o.m3, 1) + ' m³',
  ]
    .filter(Boolean)
    .join(' · ')
}

function consignment(s: State, session: Session, o: Order, type: DocumentType) {
  const intl = type === 'cmr'
  const isPOD = type === 'pod'
  const proofs = o.proofs.filter((proof) => !isDriver(session) || proof.driverId === session.driverId)
  const p = heading(
    type,
    o.id,
    isPOD ? (proofs.at(-1)?.date ?? o.date) : o.date,
    o.origin.city + ' → ' + o.destination.city,
  )
  const client = s.clients.find((c) => c.id === o.clientId)
  const route = s.routes.find((r) => r.id === (isPOD ? proofs.at(-1)?.routeId : o.routeId))
  const vehicle = s.vehicles.find((v) => v.id === (isPOD ? proofs.at(-1)?.vehicleId : route?.vehicleId))
  const trailer = s.vehicles.find((v) => v.id === route?.trailerId)
  const driver = s.drivers.find((d) => d.id === (isPOD ? proofs.at(-1)?.driverId : route?.driverId))
  const party = (title: string, address: Address, slot: [number, number]): Section => ({
    title,
    rows: [
      ['Centro', address.name],
      ['Dirección', location(address)],
      ['Franja', windowLabel(slot)],
      ['Contacto', address.contact + (address.phone ? ' · ' + address.phone : '')],
    ],
  })
  p.parties = [
    party(intl ? '1 · Remitente' : 'Recogida', o.origin, o.pickup),
    party(intl ? '2 · Destinatario' : 'Entrega', o.destination, o.delivery),
  ]
  const loading = route?.stops.find((stop) => stop.orderId === o.id && stop.kind === 'pickup')
  const rows: Section['rows'] = [
    ['Cliente', client?.name ?? o.clientId],
    ['Porteador', driver?.carrier ?? issuer.name + ' · ' + issuer.taxId],
    [
      'Vehículo',
      vehicle ? [vehicle.plate, trailer?.plate].filter(Boolean).join(' / ') : kindLabel[o.vehicleType],
    ],
  ]
  if (driver && session.role !== 'client') rows.push(['Conductor', driver.name])
  if (loading?.completedAt !== undefined)
    rows.push(['Recogida confirmada', day(route?.date ?? o.date) + ' · ' + time(loading.completedAt)])
  if (type === 'carta' || intl) {
    rows.push(
      ['NIF del cargador', client?.taxId || 'Pendiente'],
      ['Domicilio del cargador', invoiceParty(s, o.clientId).address || location(o.origin)],
      ['Precio', 'Según contrato de transporte ' + o.id],
    )
  }
  p.sections.push({ title: intl ? '16 · Transportista y carga' : 'Datos del transporte', rows })
  p.lines = [
    {
      title: o.goods,
      detail: [num(o.kg) + ' kg', num(o.m3, 1) + ' m³', o.pallets ? num(o.pallets) + ' palés' : '']
        .filter(Boolean)
        .join(' · '),
      units: num(o.units) + ' bultos',
    },
  ]
  if (isPOD) {
    const delivered = proofs.reduce((n, proof) => n + proof.units, 0)
    p.reference =
      delivered === o.units
        ? 'Recibido · ' + delivered + ' de ' + o.units + ' bultos'
        : 'Parcial · ' + delivered + ' de ' + o.units + ' bultos'
    proofs.forEach((proof, i) => {
      const title = proofs.length > 1 ? 'Entrega ' + (i + 1) : 'Recepción'
      const note = proof.damage
        ? 'Daños · ' + (proof.note || 'Revisar mercancía')
        : proof.note || (delivered === o.units ? 'Sin reservas' : 'Entrega parcial')
      const data: Section['rows'] = [
        ['Recibe', proof.receiver],
        ['Día y hora', day(proof.date) + ' · ' + time(proof.at)],
        ['Cantidad', proof.units + ' de ' + o.units + ' bultos'],
        [
          'Ubicación',
          num(proof.position.lat, 3) + '° / ' + num(proof.position.lng, 3) + '° · ' + o.destination.city,
        ],
        ['Reservas', note],
      ]
      if (proof.barcode) data.push(['Código', proof.barcode])
      if (proof.palletsOut || proof.palletsIn)
        data.push(['Palés', proof.palletsOut + ' entregados · ' + proof.palletsIn + ' recuperados'])
      p.sections.push({ title, rows: data })
      if (proof.signature)
        p.evidence.push({ title: 'Firma · ' + proof.receiver, url: proof.signature, signature: true })
      proof.photos.forEach((url, n) =>
        p.evidence.push({ title: 'Foto ' + (n + 1) + ' · ' + proof.receiver, url }),
      )
    })
  } else {
    if (o.requirements.length) p.notes.push('Requisitos · ' + o.requirements.join(', '))
    if (type === 'orden') {
      p.sections.push({
        title: 'Accesos',
        rows: [
          ['Origen', [o.origin.dock, o.origin.access].filter(Boolean).join(' · ') || 'Sin indicaciones'],
          [
            'Destino',
            [o.destination.dock, o.destination.access].filter(Boolean).join(' · ') || 'Sin indicaciones',
          ],
        ],
      })
      if (o.notes && session.role !== 'client') p.notes.push(o.notes)
    }
    if (intl)
      p.notes.push(
        'El transporte queda sujeto al Convenio CMR, con independencia de cualquier estipulación en contrario.',
      )
    if (intl || type === 'carta') p.signatureFields = ['Remitente', 'Porteador', 'Destinatario']
    if (type === 'albaran') p.signatureFields = ['Expedidor', 'Recibí conforme']
    if (proofs.length) p.notes.push('Justificante de entrega asociado · ' + o.id)
  }
  return p
}
function ticketPaper(s: State, e: Expense) {
  const p = heading('ticket', e.id, e.date, e.category)
  const rows: Section['rows'] = [
    ['Conductor', s.drivers.find((d) => d.id === e.driverId)?.name ?? e.driverId],
    ['Vehículo', s.vehicles.find((v) => v.id === e.vehicleId)?.plate ?? e.vehicleId],
    ['Ruta', e.routeId],
    ['Concepto', e.description],
  ]
  if (e.orderId) rows.push(['Expedición', e.orderId])
  if (e.liters)
    rows.push([
      'Repostaje',
      num(e.liters, 2) + ' l' + (e.odometer ? ' · ' + num(e.odometer) + ' km' : ''),
    ])
  rows.push(['Importe', money(e.amount)])
  p.sections.push({ title: 'Detalle del gasto', rows })
  if (e.receipt) p.evidence.push({ title: 'Justificante adjunto', url: e.receipt })
  if (e.rejectionReason) p.notes.push('Motivo de rechazo · ' + e.rejectionReason)
  return p
}

export function buildPaper(s: State, session: Session, type: string, id: string): Paper | undefined {
  if (!documentAllowed(s, session, type, id)) return
  switch (type) {
    case 'factura':
      return invoicePaper(
        s,
        s.invoices.find((i) => i.id === id)!,
      )
    case 'presupuesto':
      return quotePaper(
        s,
        s.orders.find((o) => o.id === id)!,
      )
    case 'ticket':
      return ticketPaper(
        s,
        s.expenses.find((e) => e.id === id)!,
      )
    case 'vehiculo': {
      const v = s.vehicles.find((row) => row.id === id)!
      const p = heading(type, v.plate, s.today, v.model)
      p.sections.push(
        {
          title: 'Características',
          rows: [
            ['Clase', kindLabel[v.type]],
            ['Modelo', v.model],
            ['Matrícula', v.plate],
            ['Capacidad', num(v.kg) + ' kg · ' + num(v.m3, 1) + ' m³ · ' + num(v.pallets) + ' palés'],
            ['MMA', num(v.mma) + ' kg'],
            ['Equipamiento', v.equipment.join(' · ') || 'De serie'],
          ],
        },
        {
          title: 'Control de flota',
          rows: [
            ['Kilometraje', num(v.odometer) + ' km'],
            ['Próxima revisión', num(v.nextService) + ' km'],
            ['ITV hasta', day(v.itv)],
            ['Seguro hasta', day(v.insurance)],
          ],
        },
      )
      if (v.inspections.length)
        p.sections.push({
          title: 'Intervenciones',
          rows: v.inspections.map((i) => [day(i.date), i.text + ' · ' + num(i.odometer) + ' km']),
        })
      return p
    }
    case 'conductor': {
      const d = s.drivers.find((row) => row.id === id)!
      const p = heading(type, d.id, s.today, d.name)
      p.sections.push({
        title: 'Datos profesionales',
        rows: [
          ['Conductor', d.name],
          ['Empresa', d.carrier || issuer.name],
          ['Teléfono', d.phone],
          ['Correo', d.email],
          ['Permiso', d.license],
          ['Válido hasta', day(d.licenseUntil)],
        ],
      })
      if (d.capUntil) p.sections[0].rows.push(['CAP hasta', day(d.capUntil)])
      return p
    }
    case 'carta':
    case 'cmr':
    case 'orden':
    case 'albaran':
    case 'pod':
      return consignment(
        s,
        session,
        s.orders.find((o) => o.id === id)!,
        type,
      )
  }
}
