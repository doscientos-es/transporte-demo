import { describe, expect, it } from 'vitest'
import {
  acceptQuote,
  creditInvoice,
  discardDraft,
  dockSuggestion,
  draftInvoice,
  issueInvoice,
  payInvoice,
  reviewDock,
  reviewExpenses,
  saveQuote,
} from './actions'
import {
  billingBlock,
  breakdown,
  canBill,
  economics,
  invoiceBalance,
  invoiceNet,
  invoiceTotal,
  vat,
} from './costs'
import { financeFixture } from './fixture.test-utils'
import { adjustDistance, priceQuote, quoteFor, targetPrice, unitsFor, withGoal } from './pricing'

describe('Tarifa y presupuesto', () => {
  it('el retorno modifica combustible y horas salvo que el comercial haya fijado una jornada manual', () => {
    const { state: s, order: o } = financeFixture()
    const q = quoteFor(s, o)
    const longer = adjustDistance(o, q, 'emptyKm', 400)
    expect(longer.hours).toBeGreaterThan(q.hours)
    expect(priceQuote(o, longer).fuel).toBeGreaterThan(priceQuote(o, q).fuel)
    expect(adjustDistance(o, { ...q, manualHours: true }, 'emptyKm', 400).hours).toEqual(q.hours)
  })
  it('calcula sobre venta y combina tonelaje, urgencia y espera con kilómetros de retorno', () => {
    const { state: s, order: o } = financeFixture()
    expect(targetPrice(80000, 20)).toBe(100000)
    o.status = 'request'
    const q = quoteFor(s, o)
    q.basis = 'weight'
    q.rates.weight = 54000
    q.urgencyPercent = 15
    q.waitMin = 30
    q.hourly = 2200
    q.hours = 10
    q.vehicleKm = 30
    q.fuelLiter = 150
    q.liters100 = 30
    expect(unitsFor(o, q)).toBe(1.25)
    expect(priceQuote(o, q)).toMatchObject({
      base: 67500,
      priority: 10125,
      revenue: 82725,
      fuel: 28800,
      waiting: 1100,
      cost: 75100,
      totalKm: 640,
      emptyCost: 1500,
    })
    expect(priceQuote(o, withGoal(o, q)).percent).toBeGreaterThanOrEqual(q.target)
  })
  it('conserva referencia entre borrador, oferta y aceptación y no reemplaza una venta aceptada', () => {
    const { state: s, order: o } = financeFixture()
    o.status = 'request'
    const q = quoteFor(s, o)
    q.rates.km = 1
    saveQuote(s, o.id, q, false)
    expect(o.status).toBe('request')
    expect(() => saveQuote(s, o.id, q)).toThrow(/coste/)
    saveQuote(s, o.id, withGoal(o, q))
    expect(o.status).toBe('quoted')
    acceptQuote(s, o.id)
    expect(o.status).toBe('accepted')
    expect(o.id).toBe('TR-1')
    expect(() => saveQuote(s, o.id, q)).toThrow()
    expect(() => acceptQuote(s, o.id)).toThrow()
  })
})
describe('Costes por expedición', () => {
  it('sustituye combustible y peajes previstos, añade parking, distingue pendiente y no duplica el reembolso', () => {
    const { state: s, order: o, ticket: e } = financeFixture()
    s.expenses = [
      e,
      { ...e, id: 'E-2', category: 'Peajes', amount: 4600, status: 'approved' },
      { ...e, id: 'E-3', category: 'Aparcamiento', amount: 1520, status: 'reimbursed' },
    ]
    expect(economics(s, o).cost).toBe(85340)
    expect(breakdown(s, o, false).cost).toBe(82120)
    reviewExpenses(s, ['E-1'], 'approved', 'Lara')
    reviewExpenses(s, ['E-1'], 'reimbursed', 'Lara')
    expect(breakdown(s, o, false).cost).toBe(85340)
    expect(() => reviewExpenses(s, ['E-1'], 'reimbursed', 'Lara')).toThrow()
  })
  it('prorratea el ticket sin perder céntimos ni duplicar un gasto específico', () => {
    const { state: s, order: o, ticket: e } = financeFixture()
    s.orders.push({ ...o, id: 'TR-2' }, { ...o, id: 'TR-3' })
    s.expenses = [
      { ...e, amount: 30001 },
      { ...e, id: 'E-2', orderId: 'TR-2', amount: 1600, category: 'Dietas' },
    ]
    const rows = s.orders.map((x) => breakdown(s, x))
    expect(rows.reduce((n, x) => n + x.fuelCost, 0)).toBe(30001)
    expect(rows.map((x) => x.extras)).toEqual([0, 1600, 0])
    reviewExpenses(s, ['E-1'], 'rejected', 'Lara', 'Duplicado')
    expect(breakdown(s, o).fuelCost).toBe(26000)
  })
  it('retiene la espera hasta revisión y separa coste horario de importe comercial pactado', () => {
    const { state: s, order: o } = financeFixture()
    o.waitMin = 125
    expect(dockSuggestion(60)).toBe(0)
    expect(dockSuggestion(125)).toBe(8000)
    expect(dockSuggestion(950)).toBe(40000)
    expect(canBill(s, o)).toBe(false)
    expect(economics(s, o).margin).toBe(15000)
    reviewDock(s, o.id, 8000, 'Acordado con el cliente')
    expect(economics(s, o).margin).toBe(23000)
    draftInvoice(s, [o.id])
    expect(s.invoices[0].lines).toHaveLength(2)
    expect(invoiceNet(s.invoices[0])).toBe(108000)
    expect(() => reviewDock(s, o.id, 1000, 'Doble')).toThrow()
  })
})
describe('Ciclo de facturación y cobro', () => {
  it('retiene las incidencias, entrega incompleta o sin evidencia y admite la foto de última milla', () => {
    const { state: s, order: o } = financeFixture()
    o.proofs[0].signature = ''
    expect(billingBlock(s, o)).toMatch(/justificante/)
    o.proofs[0].photos = ['foto']
    o.proofs[0].units = 2
    expect(canBill(s, o)).toBe(false)
    o.proofs[0].units = 3
    expect(canBill(s, o)).toBe(true)
    s.incidents.push({
      id: 'INC-1',
      orderId: o.id,
      type: 'Daños',
      priority: 'Alta',
      date: s.today,
      at: s.now,
      owner: 'Lucía',
      status: 'open',
      text: 'Faltan piezas',
      photos: [],
      events: [],
      blocksBilling: true,
    })
    expect(() => draftInvoice(s, [o.id])).toThrow(/Incidencia/)
    s.incidents[0].status = 'resolved'
    expect(canBill(s, o)).toBe(true)
  })
  it('agrupa por cliente y mes, reserva desde borrador y revalida antes de emitir', () => {
    const { state: s, order: o } = financeFixture()
    const other = structuredClone(o)
    other.id = 'TR-2'
    s.orders.push(other)
    const ids = [o.id, other.id]
    other.clientId = 'CL-2'
    expect(() => draftInvoice(s, ids)).toThrow(/cliente/)
    other.clientId = o.clientId
    other.proofs[0].date = '2026-11-18'
    expect(() => draftInvoice(s, ids)).toThrow(/mes/)
    other.proofs[0].date = s.today
    const draft = draftInvoice(s, ids)
    expect(() => draftInvoice(s, [o.id])).toThrow(/Reservada/)
    other.price = 150000
    expect(() => issueInvoice(s, draft)).toThrow(/cambiado/)
    discardDraft(s, draft)
    const id = issueInvoice(s, draftInvoice(s, ids))
    expect(invoiceTotal(s.invoices[0])).toBe(302500)
    expect(s.invoices[0].dueDate).toBe('2027-01-16')
    payInvoice(s, id)
    expect(invoiceBalance(s, s.invoices[0])).toBe(0)
    expect(() => payInvoice(s, id)).toThrow()
  })
  it.each([true, false])(
    'abono completo con pago previo %s, simetría fiscal y bloqueo de segunda factura',
    (paid) => {
      const { state: s, order: o } = financeFixture()
      o.price = 100050
      const id = issueInvoice(s, draftInvoice(s, [o.id]))
      if (paid) payInvoice(s, id)
      const credit = creditInvoice(s, id, 'Reclamación')
      expect(vat(-50, 21)).toBe(-11)
      expect(invoiceTotal(s.invoices[0])).toBe(-121061)
      expect(invoiceBalance(s, s.invoices[1])).toBe(0)
      expect(invoiceBalance(s, s.invoices[0])).toBe(paid ? -121061 : 0)
      if (paid) payInvoice(s, credit)
      expect(() => creditInvoice(s, id, 'Intento')).toThrow()
      expect(canBill(s, o)).toBe(false)
      expect(economics(s, o).revenue).toBe(0)
    },
  )
})
