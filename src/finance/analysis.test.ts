import { describe, expect, it } from 'vitest'
import { seed } from '@/data/seed'
import { draftInvoice, issueInvoice, reviewDock } from './actions'
import {
  consumption,
  entries,
  filterOrders,
  groups,
  period,
  previous,
  rateForMargin,
  summarise,
  tariffSimulation,
  timeline,
} from './analysis'
import { billingLists, groupedBy } from './billing-status'
import { canBill, economics, invoiceNet } from './costs'
import { financeFixture } from './fixture.test-utils'
import { documents, documentAllowed } from './library'
import { asProfile } from '@/shell/access'

describe('Resultados de explotación', () => {
  it.each(['2026-12-17', '2026-12-31', '2027-01-01', '2028-02-29'])(
    'los borradores se agrupan por cliente y mes y se emiten en la serie del año de %s',
    (date) => {
      const s = seed(date)
      const buckets = groupedBy(billingLists(s).pending)
      expect(buckets.length).toBeGreaterThan(1)
      for (const rows of buckets) {
        expect(new Set(rows.map((o) => o.clientId)).size).toBe(1)
        expect(new Set(rows.map((o) => (o.proofs.at(-1)?.date || o.date).slice(0, 7))).size).toBe(1)
      }
      const drafts = s.invoices.filter((i) => i.status === 'draft')
      expect(drafts.length).toBeGreaterThan(0)
      for (const draft of drafts)
        expect(issueInvoice(s, draft.id).startsWith('F-' + date.slice(0, 4) + '-')).toBe(true)
      expect(new Set(s.invoices.map((i) => i.id)).size).toBe(s.invoices.length)
      const lists = billingLists(s, 'CL-02')
      for (const list of Object.values(lists))
        expect(list.every((row) => row.clientId === 'CL-02')).toBe(true)
    },
  )
  it('cuadra las series temporales y atribución al cliente aunque cambie el año', () => {
    const s = seed('2027-01-03', 5)
    const scope = period(s, new URLSearchParams('cliente=CL-02'))
    const rows = entries(s, filterOrders(s, scope))
    expect(previous(scope).end).toBe('2026-12-04')
    expect(rows.length).toBeGreaterThan(10)
    const t = summarise(rows)
    expect(t.margin).toBe(t.revenue - t.cost)
    expect(t.cost).toBe(t.vehicle + t.fuel + t.tolls + t.wait + t.extras)
    const buckets = timeline(rows, scope)
    expect(buckets.reduce((n, b) => n + b.revenue, 0)).toBe(t.revenue)
    expect(buckets.reduce((n, b) => n + b.cost, 0)).toBe(t.cost)
    expect(groups(rows, (r) => r.order.clientId)).toHaveLength(1)
    const price = s.clients.find((c) => c.id === scope.client)!.rateKm
    const impact = tariffSimulation(rows, price, price + 15)
    expect(impact.margin).toBeGreaterThan(t.margin)
    expect(impact.km).toBeGreaterThan(0)
    const threshold = rateForMargin(rows, price)!
    expect(tariffSimulation(rows, price, threshold).margin).toBeGreaterThanOrEqual(0)
    expect(tariffSimulation(rows, price, threshold - 1).margin).toBeLessThan(0)
    expect(tariffSimulation(rows, price, rateForMargin(rows, price, 5)!).percent).toBeGreaterThanOrEqual(
      5,
    )
    expect(s.clients.find((c) => c.id === scope.client)?.rateKm).toBe(price)
  })
  it('aplica una espera de muelle una vez y conserva el ticket en el coste', () => {
    const s = seed('2026-12-17', 6)
    const o = s.orders.find((o) => o.id === 'TR-2501')!
    expect(billingLists(s).waits.some((row) => row.id === o.id)).toBe(true)
    const initial = economics(s, o)
    expect(initial.margin).toBeLessThan(0)
    reviewDock(s, o.id, 8000, 'Acuerdo confirmado')
    expect(economics(s, o).margin).toBe(initial.margin + 8000)
    expect(canBill(s, o)).toBe(true)
    const id = issueInvoice(s, draftInvoice(s, [o.id]))
    expect(invoiceNet(s.invoices.find((i) => i.id === id)!)).toBe(o.price + 8000)
    expect(canBill(s, o)).toBe(false)
  })
  it('mide litros entre dos llenados completos, incluyendo compras intermedias', () => {
    const { ticket: e } = financeFixture()
    const full = { ...e, status: 'approved' as const, liters: 60, fullTank: true, amount: 9000 }
    const start = { ...full, odometer: 1200 }
    const middle = { ...full, id: 'E-2', liters: 20, odometer: 1380, fullTank: false, amount: 3100 }
    const end = { ...full, id: 'E-3', odometer: 1600 }
    expect(consumption([start, middle])).toBeUndefined()
    expect(consumption([end, middle, start])).toMatchObject({
      km: 400,
      liters: 80,
      costKm: 30,
      liters100: 20,
    })
    expect(consumption([start, { ...end, vehicleId: 'V-2' }])).toBeUndefined()
  })
  it('los enlaces del catálogo no ofrecen acceso a entidades ajenas', () => {
    const s = seed('2026-12-17')
    for (const role of ['traffic', 'director', 'admin', 'truck', 'van', 'client'] as const) {
      const session = asProfile(s, role)
      const refs = documents(s, session)
      expect(refs.length).toBeGreaterThan(0)
      expect(refs.every((d) => documentAllowed(s, session, d.type, d.ref))).toBe(true)
      if (role === 'client') expect(refs.every((r) => r.clientId === session.clientId)).toBe(true)
      if (role === 'traffic' || role === 'van' || role === 'truck')
        expect(refs.some((d) => d.type === 'factura' || d.type === 'presupuesto')).toBe(false)
    }
  })
})
