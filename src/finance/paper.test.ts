import { describe, expect, it } from 'vitest'
import type { Session } from '@/core/model'
import { draftInvoice, issueInvoice } from './actions'
import { financeFixture } from './fixture.test-utils'
import { documentAllowed, documents } from './library'
import { buildPaper } from './paper'
import { makePdf } from './pdf'

const admin: Session = { name: 'Alba', role: 'admin' }
const traffic: Session = { name: 'Ares', role: 'traffic' }
const driver: Session = { name: 'Mar', role: 'truck', driverId: 'D-1' }
const client: Session = { name: 'Alfa', role: 'client', clientId: 'CL-1' }
const image =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

describe('Documentos y perfiles', () => {
  it('el borrador es privado y los datos de facturación emitidos conservan el cliente original', () => {
    const { state: s, order: o } = financeFixture()
    const draft = draftInvoice(s, [o.id])
    expect(documentAllowed(s, client, 'factura', draft)).toBe(false)
    const id = issueInvoice(s, draft)
    s.clients[0].name = 'Otro nombre'
    expect(buildPaper(s, client, 'factura', id)?.parties?.[1].rows[0][1]).toBe('Alfa')
    expect(buildPaper(s, { ...client, clientId: 'CL-2' }, 'factura', id)).toBeUndefined()
    expect(buildPaper(s, traffic, 'factura', id)).toBeUndefined()
    expect(buildPaper(s, driver, 'factura', id)).toBeUndefined()
    expect(buildPaper(s, driver, 'presupuesto', o.id)).toBeUndefined()
    expect(buildPaper(s, admin, 'factura', id)?.totals?.at(-1)?.[1]).toMatch(/1210|1\.210/)
  })
  it('aplica el mismo filtro a catálogo, descarga directa, justificante, conductores y CMR', () => {
    const { state: s, order: o, ticket: e } = financeFixture()
    s.expenses = [e]
    expect(documentAllowed(s, driver, 'cmr', o.id)).toBe(false)
    expect(documentAllowed(s, driver, 'carta', o.id)).toBe(true)
    o.destination.country = 'FR'
    expect(documentAllowed(s, driver, 'cmr', o.id)).toBe(true)
    expect(documentAllowed(s, driver, 'carta', o.id)).toBe(false)
    expect(documents(s, { ...driver, driverId: 'D-2' })).toEqual([])
    expect(documents(s, { ...client, clientId: 'CL-2' })).toEqual([])
    expect(documents(s, driver).map((d) => d.type)).toContain('ticket')
    expect(documents(s, client).map((d) => d.type)).not.toContain('ticket')
    for (const session of [admin, client, driver, traffic])
      for (const doc of documents(s, session))
        expect(buildPaper(s, session, doc.type, doc.ref)).toBeDefined()
  })
  it('genera PDF con firma, evidencias y paginación de facturas largas', () => {
    const { state: s, order: o } = financeFixture()
    o.proofs[0].signature = image
    o.proofs[0].photos = [image]
    const paper = buildPaper(s, client, 'pod', o.id)!
    expect(paper.evidence[0]).toMatchObject({ signature: true, url: image })
    expect(makePdf(paper).output()).toContain('/Image')
    const invoice = buildPaper(s, admin, 'factura', draftInvoice(s, [o.id]))!
    invoice.lines = Array.from({ length: 80 }, () => invoice.lines![0])
    expect(makePdf(invoice).getNumberOfPages()).toBeGreaterThan(2)
  })
})
