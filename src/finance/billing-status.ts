import type { Invoice, Order, State } from '@/core/model'
import { relatedCredit, serviceDay } from './actions'
import { billingBlock, invoiceBalance, needsDockReview } from './costs'

export const invoiceStatuses = {
  draft: 'Borrador',
  paid: 'Cobrada',
  due: 'Pendiente de cobro',
  overdue: 'Vencida',
  credited: 'Abonada',
  offset: 'Compensado',
  refund: 'Por devolver',
  refunded: 'Devuelto',
}
export function invoiceState(s: State, i: Invoice): keyof typeof invoiceStatuses {
  if (i.status === 'draft') return 'draft'
  if (i.creditOf) {
    if (i.status === 'issued') return 'refund'
    return s.invoices.some((original) => original.id === i.creditOf && original.status === 'paid')
      ? 'refunded'
      : 'offset'
  }
  if (relatedCredit(s, i)) return 'credited'
  if (i.status === 'paid') return 'paid'
  return i.dueDate < s.today ? 'overdue' : 'due'
}
export function billingLists(s: State, clientId?: string | null) {
  const reserved = new Set(
    s.invoices.filter((i) => !i.creditOf).flatMap((i) => i.lines.map((l) => l.orderId)),
  )
  const pending: Order[] = [],
    waits: Order[] = [],
    blocked: Order[] = []
  const stops = new Set(
    s.incidents.filter((i) => i.status !== 'resolved' && i.blocksBilling).map((i) => i.orderId),
  )
  for (const o of s.orders) {
    if (o.archived || reserved.has(o.id) || (clientId && o.clientId !== clientId)) continue
    if (o.status === 'partial' || (stops.has(o.id) && o.status !== 'cancelled')) {
      blocked.push(o)
      continue
    }
    if (o.status !== 'delivered') continue
    if (needsDockReview(o)) {
      waits.push(o)
      continue
    }
    if (billingBlock(s, o)) blocked.push(o)
    else pending.push(o)
  }
  return {
    pending,
    waits,
    blocked,
    due: s.invoices.filter((i) => (!clientId || clientId === i.clientId) && invoiceBalance(s, i) > 0),
    expired: s.invoices.filter(
      (i) => (!clientId || clientId === i.clientId) && invoiceState(s, i) === 'overdue',
    ),
  }
}
export function groupedBy(orders: Order[]) {
  const groups = new Map<string, Order[]>()
  for (const o of orders) {
    const key = o.clientId + '-' + serviceDay(o).slice(0, 7)
    const group = groups.get(key)
    if (group) group.push(o)
    else groups.set(key, [o])
  }
  return [...groups.values()]
}
