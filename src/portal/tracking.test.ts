import { describe, expect, it } from 'vitest'
import { advance } from '@/core/simulator'
import { seed } from '@/data/seed'
import { clientHistory, clientOrders, customerMap, recipientTracking, shipment } from './tracking'

describe('Seguimiento del cliente y del destinatario', () => {
  it('solo muestra las expediciones de la cuenta activa', () => {
    const s = seed('2026-12-17')
    const orders = clientOrders(s, { role: 'client', clientId: 'CL-01', name: 'Lumbre Hogar' })
    expect(orders.length).toBeGreaterThan(10)
    expect(orders.every((o) => o.clientId === 'CL-01')).toBe(true)
    expect(clientOrders(s, { role: 'client', name: 'Incompleto' })).toEqual([])
    expect(clientOrders(s, { role: 'truck', name: 'Conductor', clientId: 'CL-01' })).toEqual([])
  })
  it('descarta borradores, solicitudes y referencias desconocidas en el enlace público', () => {
    const s = seed('2026-12-17')
    for (const id of ['TR-2801', 'TR-2804', 'TR-inexistente'])
      expect(recipientTracking(s, id)).toBeUndefined()
  })
  it('limita el mapa del reparto a los dos puntos propios', () => {
    const s = seed('2026-12-17')
    const order = s.orders.find((o) => o.id === 'TR-2707')!
    const route = s.routes.find((r) => r.id === order.routeId)!
    expect(route.stops.length).toBeGreaterThan(20)
    const map = customerMap(s, order, shipment(s, order))
    expect(map.stops).toHaveLength(2)
    expect(map.vehicle).toBeUndefined()
    const result = recipientTracking(s, order.id)!
    expect(result.map?.stops.map((st) => st.label)).toEqual([order.origin.city, order.destination.city])
    const raw = JSON.stringify(result)
    for (const privateValue of [
      order.clientId,
      order.goods,
      order.origin.name,
      order.destination.street,
      order.origin.phone,
      order.destination.contact,
      route.id,
      route.driverId,
      route.vehicleId,
      'TR-2708',
    ]) {
      expect(raw).not.toContain(privateValue)
    }
  })
  it('actualiza el seguimiento por envío cuando se entrega y se programa un reintento', () => {
    const s = seed('2026-12-17')
    const near = recipientTracking(s, 'TR-2707')!
    const far = recipientTracking(s, 'TR-2720')!
    expect(near.map?.progress).not.toEqual(far.map?.progress)
    expect(near.map?.status).toBe('active')
    advance(s, 75)
    const completed = recipientTracking(s, 'TR-2707')!
    const retry = recipientTracking(s, 'TR-2711')!
    expect(completed.map?.status).toBe('done')
    expect(completed.map?.progress).toBe(1)
    expect(retry.caption).toBe('Segundo intento')
    expect(retry.map?.stops).toHaveLength(2)
    expect(JSON.stringify(retry)).not.toContain('timbre')
  })
  it('no expone notas, firma, fotos ni identidad del receptor', () => {
    const s = seed('2026-12-17')
    const order = s.orders.find((o) => o.id === 'TR-2701')!
    order.events.push({
      text: 'Entrega confirmada · Comentario privado',
      at: 600,
      date: s.today,
      by: 'Agente',
    })
    order.events.push({
      text: 'Nota con teléfono',
      at: 601,
      date: s.today,
      by: 'Agente',
      internal: true,
    })
    const history = JSON.stringify(clientHistory(order))
    expect(history).not.toMatch(/Agente|Comentario privado|teléfono/)
    const result = recipientTracking(s, order.id)!
    const proof = order.proofs[0]
    expect(result.step).toBe(3)
    expect(result.map?.status).toBe('done')
    const text = JSON.stringify(result)
    expect(text).not.toMatch(/signature|photos|data:image|Comentario privado/)
    expect(text).not.toContain(proof.receiver)
  })
  it('ajusta la hora con el retraso y deja de prometerla si hay una avería', () => {
    const s = seed('2026-12-17')
    const order = s.orders.find((o) => o.id === 'TR-2601')!
    const route = s.routes.find((r) => r.id === order.routeId)!
    const start = recipientTracking(s, order.id)!
    route.delay += 150
    const late = recipientTracking(s, order.id)!
    expect(late.map?.status).toBe('late')
    expect(late.when).not.toEqual(start.when)
    route.status = 'blocked'
    const blocked = recipientTracking(s, order.id)!
    expect(blocked.when).toBe('Hora por confirmar')
    expect(blocked.map?.eta).toBeUndefined()
  })
})
