import { addDays, madridDay } from '@/core/format'
import { report } from '@/core/operations'
import { extract, initialOrder } from '@/core/orders'
import { quoteFor, priceQuote } from '@/finance/pricing'
import type { State } from '@/core/model'
import { catalog } from './catalog'
import { activeShift, cityRound, equipment, expense, history, itinerary, makeOrder } from './history'

export const proposalText =
  'De Barcelona a Madrid hoy. Recogida 11:00–12:30 y entrega 20:30–22:00. Mercancía: Mobiliario en kit. 18 palés, 72 bultos, 9.600 kg, 36 m³. Necesitamos tráiler.'

function inbox(s: State) {
  const messages = [
    proposalText,
    'Desde Valencia hasta Alicante mañana. 24 bultos, 2 palés, 300 kg, 3 m³. Mercancía: Muestras de cerámica. Cargar 09:00–10:00 y descargar 13:15–15:00.',
    'De Zaragoza a Bilbao mañana, 14 bultos, 5 palés y 1.700 kg. Mercancía: Recambios de maquinaria. Consultar volumen y cita de muelle.',
    'De Tarragona hacia Girona hoy. 13:00–14:00, entrega 17:30–19:00. Mercancía: Perfilería de aluminio. 12 palés, 36 bultos, 4200 kg, 20 m³.',
    'De Madrid a Valladolid mañana. 8 bultos de 340 kg. Mercancía: Paneles de madera. 4 m³. Furgoneta urgente.',
    'De Lleida a Barcelona hoy. Mercancía: Embalajes de cartón. 8 palés, 48 cajas, 2130 kg, 21 m³. 12:00–13:00 y 16:00–18:00.',
    'De Barcelona a Perpiñán mañana. Mercancía: Textil de hogar. 15 palés, 60 bultos, 3200 kg, 31 m³. 07:00–08:00 y 12:00–14:00.',
  ]
  messages.forEach((text, i) => {
    const base = initialOrder(
      s,
      s.clients[i === 3 ? 0 : i].id,
      (['Correo', 'WhatsApp', 'Teléfono', 'Portal'] as const)[i % 4],
      'TR-' + (2801 + i),
    )
    const { order, missing } = extract(s, base, text)
    if (i === 2) {
      order.m3 = 0
      order.pickup = [480, 570]
      order.delivery = [800, 960]
    }
    if (i === 4) {
      order.pickup = [420, 490]
      order.delivery = [690, 730]
    }
    order.events = [
      {
        date: s.today,
        at: 612 - 15 * i,
        text: 'Solicitud recibida por ' + order.channel,
        by: s.clients[i === 3 ? 0 : i].contact,
      },
    ]
    if (i > 2 && !missing.length) {
      order.status = 'quoted'
      const q = quoteFor(s, order)
      q.proposedAt = s.today
      q.basis = 'fixed'
      q.rates.fixed = Math.ceil((order.plannedCost * 1.35) / 100) * 100
      order.quote = q
      order.price = priceQuote(order, q).revenue
      order.events.push({
        date: s.today,
        at: 620 - 11 * i,
        text: 'Presupuesto disponible',
        by: 'Comercial',
      })
    }
    s.orders.push(order)
  })
}

export function seed(today = madridDay(), scenario = 0): State {
  const s: State = {
    today,
    now: 620,
    scenario,
    ...catalog(today),
    routes: [],
    orders: [],
    invoices: [],
    incidents: [],
    expenses: [],
    shifts: [],
    recoveries: [],
    settlements: [],
  }
  const tomorrow = addDays(today, 1)
  inbox(s)
  if (scenario === 1) s.orders = s.orders.filter((o) => o.id !== 'TR-2801')
  function run(
    ref: number,
    num: number,
    unit: number,
    c: number,
    a: number,
    b: number,
    start: number,
    status: 'active' | 'done' | 'draft' | 'published',
    date = today,
    delay = 0,
    wait = 0,
  ) {
    const { v } = equipment(s, unit)
    const type = v.type === 'trailer' ? 'truck' : v.type
    const order = makeOrder(s, ref, c, a, b, type, date, start, ref % 13)
    const r = itinerary(s, order, num, unit, status, delay, wait)
    if (status === 'active') activeShift(s, r, v)
    if (status === 'done')
      s.shifts.push({
        driverId: r.driverId,
        vehicleId: r.vehicleId,
        date,
        start: start - 15,
        end: r.endedAt! + 5,
        odometer: v.odometer - Math.round(r.km),
        endOdometer: v.odometer,
        checklist: ['Revisión de salida completada'],
        breaks: [],
      })
    return order
  }
  run(2601, 201, 1, 1, 0, 1, 352, 'active')
  cityRound(s, scenario === 2 ? 0 : 6)
  run(2603, 203, 3, 2, 1, 3, 481, 'active')
  run(2605, 205, 5, 4, 3, 0, 473, 'active')
  run(2606, 206, 6, 6, 1, 11, 410, 'active')
  run(2607, 207, 7, 5, 3, 9, 559, 'active')
  run(2608, 208, 8, 7, 2, 10, 520, 'active')
  run(2609, 209, 9, 8, 1, 45, 612, 'active')
  run(2610, 210, 10, 3, 0, 94, 550, 'active')
  run(2611, 211, 11, 11, 5, 4, 723, 'published')
  run(2612, 212, 12, 1, 0, 26, 755, 'draft')
  run(2614, 214, 14, 10, 2, 15, 825, 'draft')
  run(2615, 215, 15, 9, 18, 33, 867, 'published')
  run(2616, 216, 16, 2, 0, 7, 757, 'published')
  // An early morning delivery leaves a truck in Zaragoza before its return to Barcelona.
  run(2604, 204, 4, 3, 0, 2, 290, 'done')
  const dock = run(2501, 191, 17, 2, 49, 43, 338, 'done', today, 0, 125)
  dock.price = dock.plannedCost + 2200
  dock.waitCause =
    'Acceso al muelle 8 demorado por el turno anterior. Recepción registra cita y entrada.'
  dock.proofs[0].note = dock.waitCause
  dock.events.splice(dock.events.length - 1, 0, {
    date: today,
    at: dock.proofs[0].at - 15,
    by: dock.destination.contact,
    text: 'Muelle liberado tras 125 minutos de espera',
  })
  run(2502, 192, 18, 1, 1, 43, 452, 'done')
  run(2503, 193, 20, 1, 0, 31, 410, 'done')
  run(2504, 194, 21, 6, 3, 58, 442, 'done')
  run(2505, 195, 22, 3, 3, 57, 465, 'done')
  const delayed = report(s, {
    orderId: 'TR-2603',
    type: 'Retraso por tráfico',
    text: 'Retenciones en la A-3. El almacén mantiene la cita hasta las 14:30.',
    action: 'delay',
    delay: 95,
  })
  delayed.id = 'IN-103'
  delayed.owner = 'Marta Puig'
  const gate = report(s, {
    orderId: 'TR-2607',
    type: 'Acceso restringido',
    text: 'El acceso habitual está cerrado. Se necesita el código de la puerta sur.',
    action: 'notify',
  })
  gate.id = 'IN-102'
  gate.priority = 'Alta'
  gate.at = 590
  gate.events[0].at = 590
  const damage = report(s, {
    orderId: 'TR-2505',
    type: 'Mercancía dañada',
    text: 'Una caja presenta un golpe. Revisar la reserva del receptor.',
    action: 'notify',
  })
  damage.id = 'IN-101'
  damage.status = 'progress'
  damage.owner = 'Administración'
  damage.at = 566
  damage.events[0].at = 566
  const damaged = s.orders.find((o) => o.id === 'TR-2505')!
  damaged.proofs[0].damage = true
  damaged.proofs[0].note = 'Una caja presenta un golpe en el lateral.'
  expense(
    s,
    damaged,
    s.routes.find((r) => r.id === 'R-195')!,
    4143,
    true,
  )
  expense(
    s,
    dock,
    s.routes.find((r) => r.id === 'R-191')!,
    4107,
    true,
  )

  const back = makeOrder(s, 2650, 8, 2, 0, 'truck', today, 675)
  back.price = 63200
  back.goods = 'Papel estucado'
  back.requirements = ['Lona lateral']
  back.pallets = 20
  back.kg = 12400
  back.m3 = 45
  s.orders.push(back)
  const pending = [
    [0, 31],
    [0, 32],
    [0, 33],
    [0, 34],
    [1, 44],
    [1, 43],
    [3, 7],
    [2, 5],
    [0, 3],
    [1, 0],
    [6, 4],
    [2, 1],
    [0, 2],
    [5, 18],
  ]
  pending.forEach(([a, b], i) => {
    const order = makeOrder(
      s,
      2651 + i,
      4 + i,
      a,
      b,
      i < 6 ? 'van' : i % 2 ? 'truck' : 'rigid',
      i < 9 ? today : tomorrow,
      i < 6 ? 690 : 750,
    )
    order.pickup[1] += 60
    order.delivery[1] += i < 6 ? 180 : 60
    if (i === 0) order.urgent = true
    if (i === 1) order.requirements = ['Acceso urbano']
    if (i === 7) order.requirements = ['Frío']
    s.orders.push(order)
  })
  for (let i = 1; i <= 6; i++) {
    const date = addDays(today, i)
    run(2900 + i * 10, 230 + i * 10, 1, 1, 0, 1, 385, i === 1 ? 'published' : 'draft', date)
    run(2901 + i * 10, 231 + i * 10, 5, 2, 3, 7, 572, 'draft', date)
    run(2902 + i * 10, 232 + i * 10, 6, 12, 1, 2, 644, 'published', date)
    if (i !== 5 && i !== 6) run(2903 + i * 10, 233 + i * 10, 2, 8, 18, 24, 564, 'published', date)
  }
  history(s)
  if (scenario === 3) {
    const incident = report(s, {
      orderId: 'TR-2601',
      type: 'Avería',
      text: 'Pérdida de potencia en el corredor A-2. Vehículo detenido en zona segura junto a Zaragoza.',
      action: 'breakdown',
    })
    incident.id = 'IN-104'
  }
  return s
}
