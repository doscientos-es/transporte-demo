import { km } from '@/geo/geometry'
import { addDays, event, norm, parseTime, uid } from './format'
import { quoteFor, priceQuote } from '@/finance/pricing'
import type { Address, Order, State } from './model'
import { distanceMinutes, requireItem } from './planning'

export function estimateOrder(s: State, order: Order) {
  order.km = Math.max(1, Math.round(km(order.origin, order.destination)))
  order.tollCost = order.km > 300 ? 1240 : 0
  const quote = quoteFor(s, { ...order, status: 'request', quote: undefined })
  const priced = priceQuote(order, quote)
  order.plannedCost = priced.cost
  order.fuelCost = priced.fuel
  return priced.revenue
}

export function initialOrder(
  s: State,
  clientId: string,
  channel: Order['channel'] = 'Oficina',
  id = uid('TR'),
): Order {
  const client = requireItem(s.clients, clientId)
  const [a, b] = client.addressIds
  const origin = structuredClone(requireItem(s.addresses, a))
  const destination = structuredClone(
    requireItem(s.addresses, b ?? s.addresses.find((x) => x.id !== a)!.id),
  )
  const start = Math.max(s.now + 20, 480)
  const date = start > 900 ? addDays(s.today, 1) : s.today
  const pickup = date === s.today ? start : 480
  const delivery = pickup + distanceMinutes(km(origin, destination)) + 30
  const order: Order = {
    id,
    clientId,
    origin,
    destination,
    status: 'request',
    date,
    channel,
    pickup: [pickup, pickup + 90],
    delivery: [delivery, delivery + 90],
    goods: 'Mobiliario embalado',
    units: 12,
    pallets: 6,
    kg: 2150,
    m3: 14,
    vehicleType: 'rigid',
    urgent: false,
    km: 0,
    emptyKm: 0,
    price: 0,
    plannedCost: 0,
    tollCost: 0,
    fuelCost: 0,
    waitMin: 0,
    requirements: [],
    proofs: [],
    notes: '',
    events: [],
  }
  estimateOrder(s, order)
  return order
}
export function orderError(o: Order) {
  if (!o.clientId || !o.date || !o.goods.trim()) return 'Indica cliente, fecha y mercancía.'
  if ([o.origin, o.destination].some((a) => !a.city.trim() || !a.name.trim() || !a.street.trim()))
    return 'Completa el centro, la dirección y la localidad de ambos puntos.'
  if (o.origin.city === o.destination.city && o.origin.street === o.destination.street)
    return 'Elige una entrega distinta del punto de recogida.'
  if (
    [...o.pickup, ...o.delivery].some((t) => !Number.isFinite(t) || t < 0) ||
    o.pickup[1] <= o.pickup[0] ||
    o.delivery[1] <= o.delivery[0] ||
    o.delivery[0] <= o.pickup[0]
  )
    return 'La entrega debe ser posterior a la recogida y cada franja debe terminar después de empezar.'
  if (
    !Number.isInteger(o.units) ||
    o.units < 1 ||
    !Number.isInteger(o.pallets) ||
    o.pallets < 0 ||
    o.kg <= 0 ||
    o.m3 <= 0 ||
    ![o.kg, o.m3, o.price].every(Number.isFinite) ||
    o.price < 0
  )
    return 'Revisa las cantidades y el precio. Se necesitan bultos, peso y volumen positivos.'
  if (o.km <= 0 || o.emptyKm < 0) return 'Revisa los kilómetros previstos.'
}
export function saveOrder(s: State, input: Order, direct: boolean, by: string) {
  const o = structuredClone(input)
  const error = orderError(o)
  if (error) throw new Error(error)
  if (o.date < s.today) throw new Error('Elige hoy o una fecha posterior.')
  if (direct && o.price <= 0) throw new Error('Introduce el precio acordado antes de planificar.')
  const old = s.orders.find((t) => t.id === o.id)
  if (
    old &&
    (!['request', 'quoted', 'accepted'].includes(old.status) || old.routeId || old.proofs.length)
  )
    throw new Error('Este servicio ya se está ejecutando. Revisa su ficha.')
  o.status = direct ? 'accepted' : 'request'
  o.quote = undefined
  if (!direct) o.price = 0
  const client = requireItem(s.clients, o.clientId)
  for (const name of ['origin', 'destination'] as const) {
    const address = o[name]
    const current = s.addresses.find((a) => a.id === address.id)
    if (
      !current ||
      current.city !== address.city ||
      current.name !== address.name ||
      current.street !== address.street
    ) {
      address.id = uid('CT')
      s.addresses.push(structuredClone(address))
    }
    if (!client.addressIds.includes(address.id)) client.addressIds.push(address.id)
  }
  o.events.push(
    event(
      s,
      old
        ? 'Datos de transporte revisados'
        : direct
          ? 'Orden de transporte confirmada'
          : 'Solicitud recibida por ' + o.channel,
      by,
    ),
  )
  if (old) Object.assign(old, o)
  else s.orders.unshift(o)
}
export function addressMatch(s: State, text: string, skip?: string): Address | undefined {
  const match = norm(text)
  const candidates = s.addresses.filter(
    (a) => a.id !== skip && (match.includes(norm(a.name)) || match.includes(norm(a.city))),
  )
  return candidates.sort(
    (a, b) =>
      Number(match.includes(norm(b.name))) - Number(match.includes(norm(a.name))) ||
      b.city.length - a.city.length,
  )[0]
}
export function extract(s: State, base: Order, text: string) {
  const o = structuredClone(base)
  const missing: string[] = []
  const msg = norm(text)
  const [from, to] = msg.split(/\b(?:hasta|destino|hacia|entrega(?:r)? en|a)\b|→/)
  const origin = addressMatch(s, from)
  const destination = addressMatch(s, to ?? '', origin?.id)
  if (origin) o.origin = structuredClone(origin)
  else missing.push('recogida')
  if (destination) o.destination = structuredClone(destination)
  else missing.push('entrega')
  if (msg.includes('manana')) o.date = addDays(s.today, 1)
  else if (msg.includes('hoy')) o.date = s.today
  else {
    const date = msg.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/)
    if (date)
      o.date =
        (date[3] ?? s.today.slice(0, 4)) +
        '-' +
        date[2].padStart(2, '0') +
        '-' +
        date[1].padStart(2, '0')
    else missing.push('fecha')
  }
  const times = [...msg.matchAll(/\b([01]?\d|2[0-3]):[0-5]\d\b/g)].map((t) => parseTime(t[0]))
  if (times.length === 4) {
    o.pickup = [times[0], times[1]]
    o.delivery = [times[2], times[3]]
  } else missing.push('franjas horarias')
  const quantities = [
    ['units', /(\d+)\s*(?:bultos?|cajas?|paquetes?)/],
    ['pallets', /(\d+)\s*pal[eé]s?/],
    ['kg', /([\d.,]+)\s*kg/],
    ['m3', /([\d.,]+)\s*m(?:3|³)/],
  ] as const
  for (const [key, re] of quantities) {
    const str = msg.match(re)?.[1]
    if (str) o[key] = Number(str.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'))
    else if (key !== 'pallets') missing.push({ units: 'bultos', kg: 'peso', m3: 'volumen' }[key])
  }
  const goods = text.match(/(?:mercanc[ií]a|contenido)\s*[:=]\s*([^.;\n]+)/i)
  if (goods) o.goods = goods[1].trim()
  else missing.push('mercancía')
  o.vehicleType =
    /trailer|articulado/.test(msg) || o.kg > 8500 || o.pallets > 17
      ? 'truck'
      : /furgoneta/.test(msg)
        ? 'van'
        : 'rigid'
  o.urgent = msg.includes('urgent')
  o.message = text
  estimateOrder(s, o)
  return { order: o, missing }
}
