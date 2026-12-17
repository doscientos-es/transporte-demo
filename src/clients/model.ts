import type { Address, Client, Order, State } from '@/core/model'
import { addDays, norm, uid } from '@/core/format'
import { serviceDay } from '@/finance/actions'
import { entries, filterOrders, groups } from '@/finance/analysis'
import { invoiceBalance } from '@/finance/costs'

export function activeOrder(o: Order) {
  return !o.archived && !['cancelled', 'delivered', 'returned', 'failed'].includes(o.status)
}

export function palletLedger(s: State, clientId: string) {
  const proofs = s.orders
    .filter((o) => o.clientId === clientId)
    .flatMap((o) =>
      o.proofs.map((p, i) => ({
        id: o.id + '-' + (i + 1),
        orderId: o.id,
        date: p.date,
        at: p.at,
        outgoing: p.palletsOut,
        incoming: p.palletsIn,
        note: o.destination.name + ' · ' + o.destination.city,
      })),
    )
    .filter((p) => p.outgoing || p.incoming)
  const recovered = s.recoveries
    .map((r, i) => ({ ...r, id: 'REC-' + String(i + 1).padStart(3, '0') }))
    .filter((r) => r.clientId === clientId)
    .map((r) => ({
      id: r.id,
      orderId: '',
      date: r.date,
      at: undefined,
      outgoing: 0,
      incoming: r.units,
      note: r.note,
    }))
  const rows = [...proofs, ...recovered].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.at ?? 1440) - (a.at ?? 1440),
  )
  const outgoing = rows.reduce((n, r) => n + r.outgoing, 0)
  const incoming = rows.reduce((n, r) => n + r.incoming, 0)
  return { rows, outgoing, incoming, balance: outgoing - incoming }
}

export function recoverPallets(s: State, clientId: string, units: number, note: string) {
  if (!s.clients.some((c) => c.id === clientId)) throw new Error('No se encuentra el cliente.')
  const outstanding = palletLedger(s, clientId).balance
  if (!Number.isSafeInteger(units) || units <= 0 || units > outstanding)
    throw new Error('Indica una cantidad entera que no supere los palés pendientes.')
  if (!note.trim()) throw new Error('Añade el albarán o el lugar de recogida.')
  s.recoveries.push({ clientId, date: s.today, units, note: note.trim() })
}

export function accountRows(s: State, showMoney: boolean) {
  const earned = showMoney
    ? groups(
        entries(s, filterOrders(s, { start: addDays(s.today, -29), end: s.today })),
        (r) => r.order.clientId,
      )
    : []
  const margin = new Map(earned.map((g) => [g.id, g]))
  const balances = new Map(showMoney ? s.invoices.map((i) => [i.id, invoiceBalance(s, i)]) : [])
  return s.clients.map((client) => {
    const orders = s.orders.filter(
      (o) => o.clientId === client.id && (showMoney || !['request', 'quoted'].includes(o.status)),
    )
    const active = orders
      .filter(activeOrder)
      .sort((a, b) => a.date.localeCompare(b.date) || a.pickup[0] - b.pickup[0])
    const history = orders
      .filter((o) => !activeOrder(o))
      .sort((a, b) => serviceDay(b).localeCompare(serviceDay(a)))
    const ids = new Set(orders.map((o) => o.id))
    const issues = s.incidents
      .filter((i) => ids.has(i.orderId))
      .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
    const incidents = issues.filter((i) => i.status !== 'resolved')
    const result = margin.get(client.id)
    const invoices = showMoney ? s.invoices.filter((i) => i.clientId === client.id) : []
    const due = invoices.filter((i) => (balances.get(i.id) ?? 0) > 0)
    const total = (rows: typeof due) => rows.reduce((n, i) => n + (balances.get(i.id) ?? 0), 0)
    const centers = client.addressIds
      .map((id) => s.addresses.find((a) => a.id === id))
      .filter((a): a is Address => !!a)
    const pallets = palletLedger(s, client.id)
    const recent = history.find((o) => o.status !== 'cancelled')
    return {
      id: client.id,
      client,
      centers,
      orders,
      active,
      history,
      incidents,
      issues,
      pallets,
      result,
      invoices,
      pending: total(due),
      overdue: total(due.filter((i) => i.dueDate < s.today)),
      last: recent ? serviceDay(recent) : (active[0]?.date ?? ''),
    }
  })
}
export type Account = ReturnType<typeof accountRows>[number]

function centerWait(s: State, o: Order, origin: boolean) {
  if (!o.waitMin) return 0
  const stopTimes = s.routes
    .find((r) => r.id === o.routeId)
    ?.stops.filter(
      (st) =>
        st.orderId === o.id && st.arrivedAt != null && st.readyAt != null && st.readyAt > st.arrivedAt,
    )
  if (!stopTimes?.length) return origin ? 0 : o.waitMin
  return stopTimes
    .filter((st) => (st.kind === 'pickup') === origin)
    .reduce((n, st) => n + st.readyAt! - st.arrivedAt!, 0)
}

export function centerRows(s: State, includeRequests = true) {
  const visits = new Map<string, { id: string; order: Order; pickup: boolean; wait: number }[]>()
  function record(o: Order, pickup: boolean) {
    const id = pickup ? o.origin.id : o.destination.id
    const list = visits.get(id) ?? []
    list.push({ id: o.id + (pickup ? '-R' : '-E'), order: o, pickup, wait: centerWait(s, o, pickup) })
    visits.set(id, list)
  }
  for (const order of s.orders) {
    if (
      order.status === 'cancelled' ||
      (!includeRequests && ['request', 'quoted'].includes(order.status))
    )
      continue
    record(order, true)
    record(order, false)
  }
  return s.addresses.map((address) => {
    const list = visits.get(address.id) ?? []
    const clients = s.clients.filter((c) => c.addressIds.includes(address.id))
    const finished = list.filter((v) => !activeOrder(v.order))
    const active = list
      .filter((v) => activeOrder(v.order))
      .sort((a, b) => a.order.date.localeCompare(b.order.date) || a.order.pickup[0] - b.order.pickup[0])
    const total = list.reduce((n, v) => n + v.wait, 0)
    const waiting = list.filter((v) => v.wait > 0).length
    const last =
      finished
        .map((v) => serviceDay(v.order))
        .sort()
        .at(-1) ?? ''
    return { id: address.id, address, clients, list, finished, active, total, waiting, last }
  })
}
export type Center = ReturnType<typeof centerRows>[number]

export function newClient(): Client {
  return {
    id: uid('CL'),
    name: '',
    phone: '',
    email: '',
    contact: '',
    taxId: '',
    addressIds: [],
    rateKm: 175,
    paymentDays: 30,
  }
}

export function newCenter(client?: Client): Address {
  return {
    id: uid('CT'),
    name: '',
    city: '',
    country: 'ES',
    lat: 0,
    lng: 0,
    street: '',
    dock: '',
    hours: '08:00 – 18:00',
    contact: client?.contact ?? '',
    phone: client?.phone ?? '',
    access: '',
  }
}

export function cityCatalog(s: State) {
  const unique = new Map<string, Address>()
  for (const a of s.addresses) if (!unique.has(norm(a.city))) unique.set(norm(a.city), a)
  return [...unique.values()].sort((a, b) => a.city.localeCompare(b.city, 'es'))
}

function centerData(s: State, input: Address, create: boolean) {
  const old = s.addresses.find((a) => a.id === input.id)
  if (create === !!old) throw new Error('El centro ha cambiado. Vuelve a abrir la ficha.')
  const name = input.name.trim(),
    street = input.street.trim()
  const city =
    old && norm(old.city) === norm(input.city)
      ? old
      : cityCatalog(s).find((a) => norm(a.city) === norm(input.city))
  if (!city) throw new Error('Elige una localidad de la lista para ubicar el centro.')
  if (!name || !street) throw new Error('Completa el nombre del centro y la dirección.')
  if (!input.dock.trim() || !input.hours.trim())
    throw new Error('Completa el punto de acceso y el horario.')
  if (
    s.addresses.some(
      (a) =>
        a.id !== input.id &&
        norm(a.name) === norm(name) &&
        norm(a.street) === norm(street) &&
        norm(a.city) === norm(city.city),
    )
  )
    throw new Error('Ya existe un centro con ese nombre y dirección. Puedes vincularlo a la ficha.')
  return {
    ...input,
    name,
    street,
    city: city.city,
    country: city.country,
    lat: city.lat,
    lng: city.lng,
    access: input.access.trim(),
    hours: input.hours.trim(),
    contact: input.contact.trim(),
    phone: input.phone.trim(),
    dock: input.dock.trim(),
  }
}

export function saveCenter(s: State, input: Address, create: boolean, clientId?: string) {
  const next = centerData(s, input, create)
  const client = s.clients.find((c) => c.id === clientId)
  if (clientId && !client) throw new Error('No se encuentra el cliente.')
  if (create) s.addresses.push(next)
  else s.addresses = s.addresses.map((a) => (a.id === next.id ? next : a))
  if (client && !client.addressIds.includes(next.id)) client.addressIds.push(next.id)
}

export function saveClient(s: State, input: Client, create: boolean, newAddress?: Address) {
  const old = s.clients.find((c) => c.id === input.id)
  if (create === !!old) throw new Error('La cuenta ha cambiado. Vuelve a abrir la ficha.')
  const name = input.name.trim(),
    taxId = input.taxId.trim().toUpperCase()
  if (!name || !input.contact.trim() || !taxId)
    throw new Error('Completa el nombre, el NIF y la persona de contacto.')
  if (!input.phone.trim() || !/^\S+@\S+\.\S+$/.test(input.email.trim()))
    throw new Error('Completa el teléfono y un correo válido.')
  const tax = (text: string) => norm(text).replace(/[-\s.]/g, '')
  if (s.clients.some((c) => c.id !== input.id && tax(c.taxId) === tax(taxId)))
    throw new Error('El NIF ya pertenece a otro cliente. Revisa también los archivados.')
  if (!Number.isSafeInteger(input.rateKm) || input.rateKm < 1 || input.rateKm > 5000)
    throw new Error('Introduce un precio entre 0,01 € y 50 € por kilómetro.')
  if (!Number.isInteger(input.paymentDays) || input.paymentDays < 0 || input.paymentDays > 365)
    throw new Error('Usa un plazo entre 0 y 365 días.')
  const extra = newAddress ? centerData(s, newAddress, true) : undefined
  const addressIds = [...new Set([...(extra ? [extra.id] : []), ...input.addressIds])]
  if (
    !addressIds.length ||
    addressIds.some((id) => id !== extra?.id && !s.addresses.some((a) => a.id === id))
  )
    throw new Error('Elige un centro principal o registra uno nuevo.')
  const next = {
    ...input,
    name,
    taxId,
    addressIds,
    email: input.email.trim(),
    phone: input.phone.trim(),
    contact: input.contact.trim(),
    archived: old?.archived ?? false,
  }
  if (extra) s.addresses.push(extra)
  if (create) s.clients.unshift(next)
  else s.clients = s.clients.map((c) => (c.id === next.id ? next : c))
}

export function setArchived(s: State, clientId: string, archived: boolean) {
  const client = s.clients.find((c) => c.id === clientId)
  if (!client) throw new Error('No se encuentra el cliente.')
  if (archived && s.orders.some((o) => o.clientId === clientId && activeOrder(o)))
    throw new Error('Resuelve primero los servicios en curso y las solicitudes abiertas.')
  if (archived && !s.clients.some((c) => !c.archived && c.id !== clientId))
    throw new Error('Se necesita al menos un cliente activo.')
  client.archived = archived
}

export function changeCenter(
  s: State,
  clientId: string,
  centerId: string,
  operation: 'add' | 'remove' | 'primary',
) {
  const client = s.clients.find((c) => c.id === clientId)
  if (!client || !s.addresses.some((a) => a.id === centerId))
    throw new Error('No se encuentra la cuenta o el centro.')
  const others = client.addressIds.filter((id) => id !== centerId)
  if (operation === 'remove' && !others.length)
    throw new Error('La cuenta necesita un centro principal.')
  if (operation === 'remove') client.addressIds = others
  else if (operation === 'primary') client.addressIds = [centerId, ...others]
  else if (!client.addressIds.includes(centerId)) client.addressIds.push(centerId)
}
