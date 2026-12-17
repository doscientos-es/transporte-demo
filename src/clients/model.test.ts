import { describe, expect, it } from 'vitest'
import { seed } from '@/data/seed'
import { initialOrder } from '@/core/orders'
import { invoiceParty } from '@/finance/actions'
import { quoteFor } from '@/finance/pricing'
import {
  accountRows,
  centerRows,
  changeCenter,
  newCenter,
  newClient,
  palletLedger,
  recoverPallets,
  saveCenter,
  saveClient,
  setArchived,
} from './model'

function catalog() {
  const s = seed('2027-01-03')
  const client = {
    ...newClient(),
    name: 'Logística del Mar',
    contact: 'Lidia Vaz',
    email: 'puerta@mar.example',
    phone: '000123456',
    taxId: 'B-00001515',
    rateKm: 224,
  }
  const hub = {
    ...newCenter(client),
    name: 'Nave de distribución',
    street: 'Calle del Viento, 18',
    city: 'valencia',
    dock: 'B1',
  }
  return { s, client, hub }
}

describe('Clientes y centros', () => {
  it('el centro principal alimenta la recogida y los datos de facturación y la tarifa alimenta los próximos presupuestos', () => {
    const { s, client, hub } = catalog()
    saveClient(s, client, true, hub)
    const order = initialOrder(s, client.id)
    expect(order.origin.city).toBe('Valencia')
    expect(order.origin.id).toBe(hub.id)
    expect(order.origin.lat).not.toBe(0)
    expect(order.destination.id).not.toBe(hub.id)
    expect(invoiceParty(s, client.id).address).toContain(hub.street)
    expect(quoteFor(s, order).rates.km).toBe(224)
    expect(() => changeCenter(s, client.id, hub.id, 'remove')).toThrow(/principal/)
    changeCenter(s, client.id, 'CT-01', 'add')
    changeCenter(s, client.id, 'CT-01', 'primary')
    expect(initialOrder(s, client.id).origin.id).toBe('CT-01')
    changeCenter(s, client.id, hub.id, 'remove')
    expect(s.clients.find((c) => c.id === client.id)?.addressIds).toEqual(['CT-01'])
    setArchived(s, client.id, true)
    const next = { ...client, id: 'CL-99', taxId: 'b00001515', addressIds: ['CT-01'] }
    expect(() => saveClient(s, next, true)).toThrow(/NIF/)
    setArchived(s, client.id, false)
    expect(s.clients.find((c) => c.id === client.id)?.archived).toBe(false)
  })
  it('no sustituye la dirección original de un porte al editar un centro compartido', () => {
    const { s, client, hub } = catalog()
    const o = s.orders.find((o) => s.addresses.some((a) => a.id === o.origin.id))!
    const a = s.addresses.find((a) => a.id === o.origin.id)!
    const before = structuredClone(o.origin)
    saveCenter(s, { ...a, street: 'Avenida del Parque, 1' }, false)
    expect(o.origin).toEqual(before)
    expect(s.addresses.find((row) => row.id === a.id)?.street).toBe('Avenida del Parque, 1')
    expect(() => saveClient(s, client, true, { ...hub, city: 'Localidad imposible' })).toThrow(
      /localidad/,
    )
    expect(s.clients.some((c) => c.id === client.id)).toBe(false)
    expect(() => saveCenter(s, { ...a, id: hub.id, street: 'Avenida del Parque, 1' }, true)).toThrow(
      /existe/,
    )
    expect(() => setArchived(s, 'CL-01', true)).toThrow(/curso/)
  })
  it('conserva el saldo por cliente y separa una recuperación posterior del POD firmado', () => {
    const { s } = catalog()
    const row = accountRows(s, true).find((r) => r.pallets.balance > 0)!
    const proof = structuredClone(row.orders.map((o) => o.proofs))
    const units = row.pallets.balance
    expect(() => recoverPallets(s, row.id, units + 1, 'A-1')).toThrow(/pendientes/)
    expect(() => recoverPallets(s, row.id, units, '')).toThrow(/albarán/)
    recoverPallets(s, row.id, units, 'A-1')
    const after = palletLedger(s, row.id)
    expect(after.balance).toBe(0)
    expect(after.incoming).toBe(after.outgoing)
    expect(after.rows.some((r) => r.note === 'A-1' && r.incoming === units)).toBe(true)
    expect(row.orders.map((o) => o.proofs)).toEqual(proof)
    expect(() => recoverPallets(s, row.id, units, 'A-1')).toThrow(/pendientes/)
  })
  it('separa saldos no permitidos y asigna la espera al centro correcto', () => {
    const { s } = catalog()
    expect(accountRows(s, false).every((r) => !r.result && !r.invoices.length && r.pending === 0)).toBe(
      true,
    )
    const o = s.orders.find((o) => o.id === 'TR-2501')!
    const center = centerRows(s).find((c) => c.id === o.destination.id)!
    expect(center.list.find((v) => v.order.id === o.id)?.wait).toBe(125)
    const both = centerRows(s)
      .flatMap((c) => c.list)
      .filter((v) => v.order.id === o.id)
    expect(both.reduce((n, v) => n + v.wait, 0)).toBe(o.waitMin)
  })
})
