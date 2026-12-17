import type { Expense, Invoice, Order, State } from '@/core/model'

export function invoiceNet(invoice: Invoice) {
  return invoice.lines.reduce((net, line) => net + line.amount, 0)
}

/** A credit note must reverse even a VAT rounding of exactly half a cent. */
export function vat(net: number, rate: number) {
  return Math.sign(net) * Math.round((Math.abs(net) * rate) / 100) || 0
}

export function invoiceTotal(invoice: Invoice) {
  const net = invoiceNet(invoice)
  return net + vat(net, invoice.taxRate)
}

export function invoiceBalance(s: State, invoice: Invoice) {
  if (invoice.status !== 'issued' || s.invoices.some((i) => i.creditOf === invoice.id)) return 0
  return invoiceTotal(invoice)
}

export function billingBlock(s: State, o: Order, except?: string): string | undefined {
  if (o.archived) return 'Expedición archivada'
  if (o.status !== 'delivered') return 'Falta completar la entrega'
  if (!o.proofs.length || o.proofs.some((proof) => !proof.signature && !proof.photos.length))
    return 'Falta el justificante de entrega'
  if (o.proofs.reduce((n, proof) => n + proof.units, 0) !== o.units)
    return 'Faltan unidades por conciliar'
  if (o.price <= 0) return 'Falta el precio acordado'
  const invoice = s.invoices.find(
    (i) => i.id !== except && !i.creditOf && i.lines.some((l) => l.orderId === o.id),
  )
  if (invoice)
    return invoice.status === 'draft' ? 'Reservada en ' + invoice.id : 'Incluida en ' + invoice.id
  if (s.incidents.some((i) => i.orderId === o.id && i.blocksBilling && i.status !== 'resolved'))
    return 'Incidencia pendiente de resolución'
  if (needsDockReview(o)) return 'Revisar espera en muelle'
  return undefined
}

export function canBill(s: State, o: Order) {
  return !billingBlock(s, o)
}

export function needsDockReview(o: Order) {
  return o.waitMin > 60 && !o.waitReviewed && !o.waitFee && !o.archived && o.status === 'delivered'
}

export function sale(o: Order) {
  return o.price + (o.waitFee ?? 0)
}

export function waitHourly(s: State, o: Order) {
  const route = s.routes.find((r) => r.id === o.routeId)
  return s.drivers.find((d) => d.id === route?.driverId)?.hourly ?? o.quote?.hourly ?? 2400
}

export function dockCost(s: State, o: Order) {
  return Math.round((o.waitMin * waitHourly(s, o)) / 60)
}

/** Use the same allocation basis for forecast and confirmed amounts.
 * The cumulative rounding leaves no missing cents when dividing a shared ticket. */
function ticketShare(amount: number, id: string, orders: Order[], category: Expense['category']) {
  if (orders.length === 1) return orders[0].id === id ? amount : 0
  const basis = (o: Order) =>
    category === 'Combustible' ? o.fuelCost : category === 'Peajes' ? o.tollCost : o.plannedCost
  const total = orders.reduce((a, o) => a + basis(o), 0)
  const den = total || orders.length
  let sum = 0
  for (const o of orders) {
    const part = total ? basis(o) : 1
    if (o.id === id) return Math.round(((sum + part) * amount) / den) - Math.round((sum * amount) / den)
    sum += part
  }
  return 0
}

export function ticketAllocations(s: State, o: Order) {
  const shares: { ticket: Expense; amount: number }[] = []
  const routes = new Set(
    s.routes
      .filter((r) => r.id === o.routeId || r.stops.some((stop) => stop.orderId === o.id))
      .map((r) => r.id),
  )
  if (o.routeId) routes.add(o.routeId)
  const distribution = new Map<string, Order[]>()
  for (const e of s.expenses) {
    if (e.status === 'rejected') continue
    if (e.orderId) {
      if (e.orderId === o.id) shares.push({ ticket: e, amount: e.amount })
      continue
    }
    if (!routes.has(e.routeId)) continue
    let orders = distribution.get(e.routeId)
    if (!orders) {
      const members = new Set(
        s.routes.find((r) => r.id === e.routeId)?.stops.map((stop) => stop.orderId),
      )
      orders = s.orders.filter((row) => row.routeId === e.routeId || members.has(row.id))
      const executed = orders.filter((row) => row.status !== 'cancelled')
      if (executed.length) orders = executed
      distribution.set(e.routeId, orders)
    }
    if (!orders.some((row) => row.id === o.id)) continue
    shares.push({ ticket: e, amount: ticketShare(e.amount, o.id, orders, e.category) })
  }
  return shares
}

export function breakdown(s: State, o: Order, includePending = true) {
  const tickets = ticketAllocations(s, o).filter(
    ({ ticket }) => includePending || ticket.status !== 'pending',
  )
  const cancelled = o.status === 'cancelled'
  const fuel = tickets.filter(({ ticket }) => ticket.category === 'Combustible')
  const tolls = tickets.filter(({ ticket }) => ticket.category === 'Peajes')
  const others = tickets.filter(
    ({ ticket }) => ticket.category !== 'Combustible' && ticket.category !== 'Peajes',
  )
  const subtotal = (rows: typeof tickets) => rows.reduce((a, e) => a + e.amount, 0)
  const base = cancelled ? 0 : Math.max(0, o.plannedCost - o.fuelCost - o.tollCost)
  const fuelCost = fuel.length ? subtotal(fuel) : cancelled ? 0 : o.fuelCost
  const tollCost = tolls.length ? subtotal(tolls) : cancelled ? 0 : o.tollCost
  const extras = subtotal(others)
  const wait = dockCost(s, o)
  const cost = base + fuelCost + tollCost + extras + wait
  const credits = s.invoices
    .filter((i) => i.creditOf && i.status !== 'draft')
    .reduce(
      (a, i) => a + i.lines.reduce((b, line) => b + (line.orderId === o.id ? line.amount : 0), 0),
      0,
    )
  const revenue = (cancelled || o.status === 'returned' || o.status === 'failed' ? 0 : sale(o)) + credits
  const margin = revenue - cost
  const percent = revenue > 0 ? (margin / revenue) * 100 : 0
  return {
    revenue,
    cost,
    margin,
    percent,
    base,
    fuelCost,
    tollCost,
    extras,
    wait,
    tickets,
    credits,
    hasFuel: !!fuel.length,
    hasTolls: !!tolls.length,
    pending: subtotal(tickets.filter((t) => t.ticket.status === 'pending')),
  }
}

export function economics(s: State, o: Order) {
  const { revenue, cost, margin, percent } = breakdown(s, o)
  return { revenue, cost, margin, percent }
}
