import { km } from '@/geo/geometry'
import { addDays, time } from '@/core/format'
import { distanceMinutes, dwell, requireItem } from '@/core/planning'
import { invoiceParty } from '@/finance/actions'
import type { Address, Driver, Order, Route, State, Vehicle, Proof, Stop } from '@/core/model'
import { person } from './catalog'
import { ink } from './ink'

const goods = [
  'Mobiliario en kit',
  'Componentes de iluminación',
  'Recambios industriales',
  'Material de exposición',
  'Cajas de menaje',
  'Textil de hogar',
  'Equipos de climatización',
  'Bobinas de papel',
  'Azulejo embalado',
  'Suministros de oficina',
]
const quoteDay = (o: Order) => addDays(o.date, -2)
export function makeOrder(
  s: State,
  ref: number,
  client: number,
  from: number,
  to: number,
  vehicle: Order['vehicleType'],
  date: string,
  start: number,
  empty = 0,
): Order {
  const c = s.clients[client - 1],
    origin = s.addresses[from],
    destination = s.addresses[to]
  const distance = Math.max(1, Math.round(km(origin, destination)))
  const van = vehicle === 'van',
    heavy = vehicle === 'truck'
  const pallets = van ? 0 : heavy ? 12 + (ref % 18) : 2 + (ref % 11)
  const units = van ? 1 + (ref % 4) : pallets * (2 + (ref % 6))
  const kg = van ? units * 6 + (ref % 18) : Math.round(pallets * (335 + (ref % 230)))
  const m3 = van ? Math.round((units * 0.1 + 0.1) * 10) / 10 : Math.round(pallets * 1.9)
  const arrive = start + (van ? 3 : 15) + distanceMinutes(distance, van)
  const fuelCost = Math.round((distance + empty) * (heavy ? 30.5 : van ? 9.3 : 22) * 1.42)
  const tollCost = distance > 350 && ref % 3 === 0 ? 1350 : 0
  const labor = Math.round(
    ((arrive + distanceMinutes(empty, van) - start + (van ? 12 : 35)) / 60) * (van ? 1930 : 2430),
  )
  const plannedCost =
    fuelCost + tollCost + labor + Math.round((distance + empty) * (heavy ? 43 : van ? 17 : 32))
  const price =
    Math.round(
      Math.max(van ? 1850 : 9800, plannedCost * (client === 2 ? 1.055 : 1.26 + (ref % 15) / 100)) / 50,
    ) * 50
  const order: Order = {
    id: 'TR-' + ref,
    clientId: c.id,
    status: 'accepted',
    date,
    channel: (['Correo', 'Portal', 'Teléfono', 'WhatsApp'] as const)[ref % 4],
    origin: { ...origin },
    destination: { ...destination },
    goods: goods[ref % goods.length],
    units,
    pallets,
    kg,
    m3,
    requirements: [],
    vehicleType: vehicle,
    urgent: ref % 11 === 0,
    pickup: [start, start + 60],
    delivery: [arrive, arrive + 70],
    notes: van
      ? 'Entregar en mano. Confirmar el número de bultos.'
      : 'Comprobar el embalaje y anotar el intercambio de palés.',
    km: distance,
    emptyKm: empty,
    price,
    plannedCost,
    fuelCost,
    tollCost,
    waitMin: 0,
    proofs: [],
    events: [],
  }
  order.events = [
    { date: quoteDay(order), at: 631, text: 'Solicitud recibida por ' + order.channel, by: c.contact },
    { date: addDays(date, -1), at: 711, text: 'Transporte confirmado', by: c.name },
  ]
  return order
}

export function historicProof(o: Order, r: Route, at: number, seed: number): Proof {
  const { lat, lng } = o.destination
  return {
    date: r.date,
    at,
    position: { lat, lng },
    units: o.units,
    receiver: o.destination.contact,
    signature: ink[seed % ink.length],
    photos: [],
    note: '',
    damage: false,
    barcode: o.id,
    palletsOut: o.pallets,
    palletsIn: Math.max(0, o.pallets - (seed % 5 === 0 ? 2 : 0)),
    driverId: r.driverId,
    routeId: r.id,
    vehicleId: r.vehicleId,
  }
}
export function equipment(s: State, vnum: number) {
  const v = s.vehicles[vnum - 1]
  const driver = requireItem(s.drivers, v.driverId)
  const trucks = s.vehicles.filter((item) => item.type === 'truck')
  const trailer = v.type === 'truck' ? s.vehicles[30 + trucks.indexOf(v)] : undefined
  return { v, driver, trailer }
}

export function itinerary(
  s: State,
  o: Order,
  routeNo: number,
  vehicleNo: number,
  status: Route['status'],
  delay = 0,
  wait = 0,
  external?: Driver,
) {
  const { v, driver, trailer } = equipment(s, vehicleNo)
  const assigned = external ?? driver
  const id = 'R-' + routeNo
  const [start] = o.pickup,
    [arrival] = o.delivery
  const done = status === 'done',
    moving = status === 'active' || status === 'blocked' || done
  const end = arrival + dwell(o)
  const finish = end + delay + wait
  const first: Stop = { id: id + '-1', orderId: o.id, kind: 'pickup', eta: start }
  const last: Stop = { id: id + '-2', orderId: o.id, kind: 'dropoff', eta: arrival }
  const r: Route = {
    id,
    name: o.origin.city + ' → ' + o.destination.city,
    date: o.date,
    status,
    driverId: assigned.id,
    vehicleId: v.id,
    trailerId: trailer?.id,
    start,
    end,
    delay,
    km: o.km + o.emptyKm,
    emptyKm: o.emptyKm,
    stops: [first, last],
  }
  o.routeId = id
  o.status = done ? 'delivered' : moving ? 'transit' : status === 'draft' ? 'assigned' : 'published'
  o.events.push({
    date: addDays(o.date, -1),
    at: 785,
    text: 'Asignada a ' + assigned.name + ' · ' + v.plate,
    by: 'Tráfico',
    internal: true,
  })
  if (status !== 'draft')
    o.events.push({
      date: addDays(o.date, -1),
      at: 812,
      text: 'Recogida programada para las ' + time(start),
      by: 'Tráfico',
    })
  if (moving) {
    r.startedAt = start
    first.outcome = 'done'
    first.arrivedAt = start
    first.readyAt = start
    first.completedAt = start + dwell(o)
    o.events.push({
      date: o.date,
      at: first.completedAt,
      text: 'Recogida confirmada en ' + o.origin.city,
      by: assigned.name,
    })
  }
  if (done) {
    r.endedAt = finish
    last.arrivedAt = arrival + delay
    last.readyAt = finish - dwell(o)
    last.completedAt = finish
    last.outcome = 'done'
    o.waitMin = wait
    o.waitCause = wait ? 'Muelle ocupado. Acceso autorizado por recepción.' : undefined
    o.proofs.push(historicProof(o, r, finish, routeNo))
    o.events.push({
      date: o.date,
      at: last.arrivedAt,
      text: 'Llegada a ' + o.destination.name,
      by: assigned.name,
    })
    o.events.push({
      date: o.date,
      at: finish,
      text: 'Entrega firmada · ' + o.units + ' bultos',
      by: assigned.name,
    })
  }
  s.orders.push(o)
  s.routes.push(r)
  return r
}

export function expense(s: State, o: Order, r: Route, n: number, pending = false) {
  const v = requireItem(s.vehicles, r.vehicleId)
  const fuel = n % 3 !== 0
  const liters = Math.round(((r.km * v.liters100) / 100) * (1 + ((n % 9) - 3) / 100) * 100) / 100
  const amount = fuel ? Math.max(100, Math.round(liters * 146)) : n % 2 ? 1840 : 920
  s.expenses.push({
    id: 'GS-' + n,
    driverId: r.driverId,
    vehicleId: r.vehicleId,
    routeId: r.id,
    orderId: o.id,
    date: o.date,
    category: fuel ? 'Combustible' : n % 2 ? 'Dietas' : 'Aparcamiento',
    amount,
    description: fuel
      ? 'Estación Ronda · ' + o.destination.city
      : n % 2
        ? 'Menú de ruta · ' + o.origin.city
        : 'Estacionamiento · ' + o.destination.city,
    status: pending ? 'pending' : n % 17 === 0 ? 'rejected' : n % 5 ? 'approved' : 'reimbursed',
    rejectionReason: !pending && n % 17 === 0 ? 'Ticket pendiente de aclaración' : undefined,
    liters: fuel ? liters : undefined,
    fullTank: fuel,
  })
}

function invoice(s: State, o: Order, n: number, age: number) {
  const dueDate = addDays(o.date, requireItem(s.clients, o.clientId).paymentDays)
  const paid = age > 16 && n % 9 !== 0
  const status = paid ? 'paid' : age < 4 && n % 3 === 0 ? 'draft' : 'issued'
  const id =
    (status === 'draft' ? 'B-' : 'F-') + o.date.slice(0, 4) + '-' + String(4200 - n).padStart(4, '0')
  const party = invoiceParty(s, o.clientId)
  s.invoices.push({
    id,
    clientId: o.clientId,
    date: o.date,
    dueDate,
    status,
    paidAt: paid ? addDays(o.date, 16) : undefined,
    taxRate: 21,
    lines: [
      {
        orderId: o.id,
        label: o.origin.city + ' → ' + o.destination.city + ' · ' + o.goods,
        amount: o.price,
      },
    ],
    party,
  })
  o.events.push({
    date: o.date,
    at: (o.proofs[0]?.at ?? 800) + 12,
    text: status === 'draft' ? 'Incluida en borrador ' + id : 'Factura emitida · ' + id,
    by: 'Administración',
    internal: status === 'draft',
  })
  if (paid)
    o.events.push({ date: addDays(o.date, 16), at: 708, text: 'Cobro registrado', by: 'Administración' })
}

const flows = [
  [0, 1],
  [1, 3],
  [2, 0],
  [3, 0],
  [4, 2],
  [6, 1],
  [7, 2],
  [3, 8],
  [5, 4],
  [10, 1],
  [1, 11],
  [11, 12],
  [13, 1],
  [14, 2],
  [1, 9],
  [3, 6],
  [1, 13],
  [15, 10],
  [2, 3],
  [0, 94],
  [0, 5],
  [0, 6],
  [10, 15],
  [8, 9],
  [18, 33],
  [51, 42],
  [13, 14],
]
export function history(s: State) {
  const daily = [1, 3, 4, 5, 6, 7, 8, 10, 11, 13, 14, 16, 17, 19, 22, 23, 24, 27]
  const fleetDistance: Record<string, number> = {}
  for (let n = 0; n < 324; n++) {
    const age = 1 + Math.floor(n / 6),
      date = addDays(s.today, -age)
    const vehicleNo = daily[(n * 5 + Math.floor(n / 6)) % daily.length]
    const { v } = equipment(s, vehicleNo)
    const client = n % 5 === 0 ? 2 : n % 7 === 1 ? 1 : ((n * 17) % s.clients.length) + 1
    const [a, b] = flows[(n * 19 + age) % flows.length]
    const early = 332 + (n % 6) * 12
    const o = makeOrder(
      s,
      1900 - n,
      client,
      a,
      b,
      v.type === 'rigid' ? 'rigid' : 'truck',
      date,
      early,
      client === 2 ? 44 + (n % 62) : 5 + (n % 36),
    )
    const wait = client === 2 ? 65 + (n % 55) : n % 8 === 0 ? 45 : n % 15
    const delay = n % 9 === 3 ? 85 + (n % 18) : n % 13
    const external = n % 11 === 0 ? s.drivers[30 + (n % 8)] : undefined
    const r = itinerary(s, o, 1900 - n, vehicleNo, 'done', delay, wait, external)
    o.waitReviewed = true
    const offset = fleetDistance[v.id] ?? 0
    const meter = v.odometer - offset
    fleetDistance[v.id] = offset + Math.round(r.km)
    s.shifts.push({
      driverId: r.driverId,
      vehicleId: v.id,
      date,
      start: early - 18,
      end: r.endedAt! + 12,
      odometer: meter - Math.round(r.km),
      endOdometer: meter,
      checklist: ['Inspección de salida completada'],
      breaks: r.km > 345 ? [{ start: early + 240, end: early + 285 }] : [],
    })
    if (n % 14 === 4 || delay > 70) {
      const type = delay > 70 ? 'Retraso por tráfico' : 'Acceso restringido'
      s.incidents.push({
        id: 'IN-' + (900 - n),
        orderId: o.id,
        routeId: r.id,
        stopId: r.stops[1].id,
        driverId: r.driverId,
        type,
        priority: 'Media',
        date,
        at: o.delivery[0] - 24,
        owner: 'Tráfico',
        status: 'resolved',
        text: 'Nueva cita acordada con el almacén.',
        photos: [],
        events: [{ date, at: r.endedAt!, text: 'Entrega confirmada por recepción', by: 'Tráfico' }],
      })
    }
    if (n % 18 === 6 || n % 24 === 7) {
      o.status = n % 18 === 6 ? 'returned' : 'failed'
      o.proofs = []
      r.stops[1].outcome = o.status
      o.events.pop()
      o.events.push({
        date,
        at: r.endedAt!,
        text: o.status === 'returned' ? 'Mercancía devuelta al remitente' : 'Destinatario ausente',
        by: 'Tráfico',
      })
      s.incidents.push({
        id: 'IN-H' + n,
        orderId: o.id,
        routeId: r.id,
        stopId: r.stops[1].id,
        driverId: r.driverId,
        type: o.status === 'returned' ? 'Devolución' : 'Destinatario ausente',
        priority: 'Media',
        date,
        at: r.endedAt!,
        owner: 'Tráfico',
        status: 'resolved',
        text: 'Retorno autorizado por el remitente.',
        photos: [],
        events: [{ date, at: r.endedAt!, text: 'Retorno conciliado', by: 'Tráfico' }],
      })
    } else if (age > 2 || n % 2 === 0) invoice(s, o, n, age)
    if (n % 4 !== 1) {
      expense(s, o, r, 3400 - n, n <= 4)
      const ticket = s.expenses.at(-1)!
      if (ticket.liters) ticket.odometer = meter
    }
  }
}

export function activeShift(s: State, r: Route, v: Vehicle) {
  const start = r.startedAt ?? r.start
  s.shifts.push({
    driverId: r.driverId,
    vehicleId: v.id,
    date: r.date,
    start: start - 20,
    odometer: v.odometer,
    checklist: [
      'Luces, frenos y señales',
      'Neumáticos y niveles',
      'Puertas, cierres y sujeciones',
      'Documentación y equipo de seguridad',
    ],
    breaks: [],
  })
}

export function cityRound(s: State, count: number) {
  const { v, driver } = equipment(s, 2)
  const orders = Array.from({ length: 20 }, (_, i) =>
    makeOrder(s, 2701 + i, 1, 0, 96 + i, 'van', s.today, 455),
  )
  const stops: Stop[] = []
  let prev: Address = orders[0].origin,
    total = 0
  const r: Route = {
    id: 'R-202',
    name: 'Barcelona · Eixample y centro',
    start: 455,
    end: 0,
    status: 'active',
    driverId: driver.id,
    vehicleId: v.id,
    date: s.today,
    stops,
    delay: 0,
    km: 0,
    emptyKm: 0,
    startedAt: 455,
  }
  stops.push({
    id: 'R-202-0',
    orderId: orders[0].id,
    kind: 'pickup',
    eta: 455,
    arrivedAt: 455,
    completedAt: 473,
    readyAt: 455,
    outcome: 'done',
    note: 'Carga conjunta de 20 expediciones',
  })
  let eta = 473
  for (const [i, o] of orders.entries()) {
    const segment = Math.max(0.2, km(prev, o.destination))
    prev = o.destination
    total += segment
    eta += Math.max(12, Math.ceil((segment / 20) * 60) + 5)
    if (i === count) eta = Math.max(eta, s.now + 9)
    const stop: Stop = { id: 'R-202-' + (i + 1), orderId: o.id, kind: 'dropoff', eta }
    o.km = Math.round(segment * 10) / 10
    o.goods = ['Cajas de menaje', 'Ropa de cama', 'Muestras para exposición', 'Lámparas de mesa'][i % 4]
    o.delivery = [eta - 5, eta + 44]
    o.routeId = r.id
    o.status = i < count ? 'delivered' : 'transit'
    o.requirements = ['Acceso urbano']
    o.price = 1750 + o.units * 280
    o.fuelCost = Math.round(segment * 14)
    o.plannedCost = 740 + o.fuelCost + Math.round(segment * 17)
    o.events.push({ date: s.today, at: 473, text: 'Salida del centro de distribución', by: driver.name })
    if (i < count) {
      stop.arrivedAt = eta
      stop.completedAt = eta + 3
      stop.readyAt = eta
      stop.outcome = 'done'
      o.proofs.push(historicProof(o, r, eta + 3, i))
      o.events.push({
        date: s.today,
        at: eta + 3,
        text: 'Entrega confirmada por ' + person(i + 111),
        by: driver.name,
      })
    }
    stops.push(stop)
    s.orders.push(o)
  }
  r.km = Math.round(total * 10) / 10
  r.end = eta + 3
  s.routes.push(r)
  activeShift(s, r, v)
}
