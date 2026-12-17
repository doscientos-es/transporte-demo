import { addDays, event, money, uid } from '@/core/format'
import { orderError } from '@/core/orders'
import type { Expense, Invoice, Order, State } from '@/core/model'
import { billingBlock, invoiceTotal, needsDockReview } from './costs'
import { priceQuote, validateQuote } from './pricing'
import type { Quote } from './types'

function getOrder(s: State, id: string) {
  const o = s.orders.find((row) => row.id === id)
  if (!o) throw new Error('No se encuentra la expedición.')
  return o
}

function getInvoice(s: State, id: string) {
  const i = s.invoices.find((row) => row.id === id)
  if (!i) throw new Error('No se encuentra la factura.')
  return i
}

export function saveQuote(s: State, id: string, q: Quote, share = true) {
  const o = getOrder(s, id)
  if (o.archived || (o.status !== 'request' && o.status !== 'quoted'))
    throw new Error('Solo se puede revisar un presupuesto sin aceptar.')
  if (!share && o.status === 'quoted')
    throw new Error('Guarda y comparte la nueva versión para actualizar la oferta.')
  const missing = orderError({ ...o, km: q.km, emptyKm: q.emptyKm })
  if (share && missing) throw new Error(missing)
  validateQuote(o, q)
  const { cost, fuel, revenue } = priceQuote(o, q)
  if (share && revenue < cost)
    throw new Error(
      'El precio no cubre el coste previsto. Revisa la tarifa o aplica el precio objetivo.',
    )
  o.quote = { ...structuredClone(q), proposedAt: share ? s.today : undefined }
  o.km = q.km
  o.emptyKm = q.emptyKm
  o.price = revenue
  o.plannedCost = cost
  o.fuelCost = fuel
  o.tollCost = q.tolls
  if (share) o.status = 'quoted'
  o.events.push(
    event(
      s,
      share
        ? 'Presupuesto disponible por ' + money(revenue) + ' antes de IVA'
        : 'Borrador de presupuesto guardado',
      'Comercial',
      !share,
    ),
  )
}

export function acceptQuote(s: State, id: string) {
  const o = getOrder(s, id)
  if (o.archived || o.status !== 'quoted' || o.price <= 0)
    throw new Error('La oferta ya no está disponible.')
  const error = orderError(o)
  if (error) throw new Error(error)
  o.status = 'accepted'
  if (o.quote) o.quote.acceptedAt = s.today
  o.events.push(
    event(
      s,
      'Presupuesto aceptado · Pendiente de asignación',
      s.clients.find((c) => c.id === o.clientId)?.name ?? 'Cliente',
    ),
  )
}

export function dockSuggestion(min: number, rate = 4000) {
  // Indicative commercial rate for one day. The customer must agree the actual amount.
  return Math.max(0, Math.min(10, Math.ceil((min - 60) / 60))) * rate
}

export function reviewDock(s: State, id: string, fee: number, note: string) {
  const o = getOrder(s, id)
  if (!needsDockReview(o) || s.invoices.some((i) => i.lines.some((l) => l.orderId === id)))
    throw new Error('Esta espera ya no está disponible para revisar.')
  if (!Number.isSafeInteger(fee) || fee < 0 || fee > 10000000)
    throw new Error('Indica un importe válido.')
  if (!note.trim()) throw new Error('Anota el acuerdo o el motivo para no repercutir la espera.')
  o.waitFee = fee
  o.waitReviewed = true
  o.events.push(event(s, 'Espera en muelle · ' + note.trim(), 'Administración', true))
  if (fee)
    o.events.push(event(s, 'Suplemento acordado por espera en muelle · ' + money(fee), 'Administración'))
}

export function serviceDay(o: Order) {
  return o.proofs.at(-1)?.date || o.date
}

export function invoiceParty(s: State, clientId: string) {
  const client = s.clients.find((c) => c.id === clientId)
  if (!client) throw new Error('No se encuentra el cliente.')
  const address = s.addresses.find((a) => a.id === client.addressIds[0])
  return {
    name: client.name,
    taxId: client.taxId,
    address: address ? [address.street, address.city].filter(Boolean).join(', ') : '',
  }
}

function nextNumber(s: State, prefix: string) {
  const series = prefix + '-' + s.today.slice(0, 4) + '-'
  const last = s.invoices.reduce(
    (max, i) => (i.id.startsWith(series) ? Math.max(max, Number(i.id.slice(series.length)) || 0) : max),
    0,
  )
  return series + String(last + 1).padStart(4, '0')
}

function linesFor(orders: Order[]) {
  return orders.flatMap((o) => {
    const lines: Invoice['lines'] = [
      {
        orderId: o.id,
        label: o.origin.city + ' → ' + o.destination.city + ' · ' + o.goods,
        amount: o.price,
      },
    ]
    if (o.waitFee)
      lines.push({ orderId: o.id, label: 'Espera en muelle · ' + o.waitMin + ' min', amount: o.waitFee })
    return lines
  })
}

function checkGroup(s: State, ids: string[], except?: string) {
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new Error('Selecciona cada expedición una sola vez.')
  const orders = ids.map((id) => getOrder(s, id))
  for (const o of orders) {
    const reason = billingBlock(s, o, except)
    if (reason) throw new Error(o.id + ' · ' + reason)
    if (o.clientId !== orders[0].clientId) throw new Error('Agrupa solo servicios del mismo cliente.')
    if (serviceDay(o).slice(0, 7) !== serviceDay(orders[0]).slice(0, 7))
      throw new Error('Agrupa solo servicios del mismo mes de entrega.')
  }
  return orders
}

function dueDate(s: State, clientId: string) {
  return addDays(s.today, s.clients.find((c) => c.id === clientId)?.paymentDays ?? 30)
}

export function draftInvoice(s: State, ids: string[]) {
  const orders = checkGroup(s, ids)
  const clientId = orders[0].clientId
  // A discarded draft must never be reached via the link to a different draft.
  const id = uid('B-' + s.today.slice(0, 4))
  const invoice: Invoice = {
    id,
    clientId,
    date: s.today,
    dueDate: dueDate(s, clientId),
    status: 'draft',
    lines: linesFor(orders),
    taxRate: 21,
    party: invoiceParty(s, clientId),
  }
  s.invoices.unshift(invoice)
  for (const o of orders) o.events.push(event(s, 'Incluida en borrador ' + id, 'Administración', true))
  return id
}

export function invoiceOrders(s: State, invoice: Invoice) {
  const ids = new Set(invoice.lines.map((l) => l.orderId))
  return s.orders.filter((o) => ids.has(o.id))
}

export function issueInvoice(s: State, id: string) {
  const invoice = getInvoice(s, id)
  if (invoice.status !== 'draft' || invoice.creditOf)
    throw new Error('Solo se puede emitir un borrador pendiente.')
  const orders = checkGroup(s, [...new Set(invoice.lines.map((l) => l.orderId))], id)
  const current = linesFor(orders)
  if (
    orders[0].clientId !== invoice.clientId ||
    current.length !== invoice.lines.length ||
    current.some(
      (l, idx) => l.amount !== invoice.lines[idx].amount || l.orderId !== invoice.lines[idx].orderId,
    )
  )
    throw new Error('El servicio ha cambiado. Descarta este borrador y genera uno nuevo.')
  invoice.id = nextNumber(s, 'F')
  invoice.date = s.today
  invoice.dueDate = dueDate(s, invoice.clientId)
  invoice.party = invoiceParty(s, invoice.clientId)
  invoice.status = 'issued'
  for (const o of orders) o.events.push(event(s, 'Factura emitida · ' + invoice.id, 'Administración'))
  return invoice.id
}

export function discardDraft(s: State, id: string) {
  const invoice = getInvoice(s, id)
  if (invoice.status !== 'draft') throw new Error('Una factura emitida no puede descartarse.')
  for (const o of invoiceOrders(s, invoice))
    o.events.push(event(s, 'Liberada del borrador ' + id, 'Administración', true))
  s.invoices = s.invoices.filter((i) => i.id !== id)
}

export function relatedCredit(s: State, invoice: Invoice) {
  return s.invoices.find((i) => i.creditOf === invoice.id)
}

export function payInvoice(s: State, id: string) {
  const invoice = getInvoice(s, id)
  if (invoice.status !== 'issued' || relatedCredit(s, invoice))
    throw new Error('Este documento no tiene saldo pendiente.')
  invoice.status = 'paid'
  invoice.paidAt = s.today
  for (const o of invoiceOrders(s, invoice))
    o.events.push(
      event(
        s,
        (invoice.creditOf ? 'Devolución registrada · ' : 'Cobro registrado · ') + id,
        'Administración',
      ),
    )
}

export function creditInvoice(s: State, id: string, reason: string) {
  const invoice = getInvoice(s, id)
  if (invoice.status === 'draft' || invoice.creditOf || relatedCredit(s, invoice))
    throw new Error('Esta factura no admite otro abono.')
  if (!reason.trim()) throw new Error('Indica el motivo del abono.')
  const credit: Invoice = {
    id: nextNumber(s, 'R'),
    clientId: invoice.clientId,
    date: s.today,
    dueDate: s.today,
    creditOf: invoice.id,
    creditReason: reason.trim(),
    taxRate: invoice.taxRate,
    party: invoice.party ?? invoiceParty(s, invoice.clientId),
    lines: invoice.lines.map((l) => ({ ...l, amount: -l.amount })),
    status: invoice.status === 'paid' ? 'issued' : 'paid',
  }
  if (credit.status === 'paid') credit.paidAt = s.today
  if (invoiceTotal(credit) !== -invoiceTotal(invoice)) throw new Error('No se pudo conciliar el abono.')
  s.invoices.unshift(credit)
  for (const o of invoiceOrders(s, invoice))
    o.events.push(event(s, 'Abono ' + credit.id + ' de la factura ' + invoice.id, 'Administración'))
  return credit.id
}

export function reviewExpenses(
  s: State,
  ids: string[],
  status: Exclude<Expense['status'], 'pending'>,
  by: string,
  note = '',
) {
  if (!ids.length) throw new Error('Selecciona al menos un gasto.')
  if (status === 'rejected' && !note.trim()) throw new Error('Indica al conductor qué debe corregir.')
  const expenses = ids.map((id) => {
    const e = s.expenses.find((row) => row.id === id)
    const allowed = status === 'reimbursed' ? 'approved' : 'pending'
    if (!e || e.status !== allowed) throw new Error('El gasto ' + id + ' ya no admite esta acción.')
    return e
  })
  for (const e of expenses) {
    e.status = status
    e.review = { date: s.today, by, note: note.trim() }
    if (status === 'rejected') e.rejectionReason = note.trim()
  }
}
