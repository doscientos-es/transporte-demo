import type { SignatureValue } from '@doscientos/ui/signature-pad'
import { remaining } from '@/core/format'
import type { Order, Proof, Route, State } from '@/core/model'

export function enoughInk(value: SignatureValue | null) {
  return Boolean(
    value?.strokes.some((stroke) => {
      const point = stroke[0]
      return point && stroke.some((p) => Math.hypot(p.x - point.x, p.y - point.y) >= 8)
    }),
  )
}

export function codeMatches(order: Order, code: string) {
  return code.trim().toUpperCase() === order.id.toUpperCase()
}

export const pendingPallets = (order: Order) =>
  Math.max(0, order.pallets - order.proofs.reduce((total, p) => total + p.palletsOut, 0))

export interface DeliveryInput {
  units: number
  receiver: string
  photos: string[]
  signature: string
  damage: boolean
  note: string
  barcode: string
  palletsIn: number
  palletsOut: number
}

export function deliveryProblem(order: Order, preferPhoto: boolean, input: DeliveryInput) {
  if (!Number.isInteger(input.units) || input.units <= 0 || input.units > remaining(order))
    return 'Revisa cuántos bultos recibe.'
  const partial = input.units < remaining(order)
  if ((partial || input.damage) && !input.note.trim())
    return 'Describe la diferencia o el daño para que conste en el justificante.'
  if (!(
    Number.isInteger(input.palletsOut) &&
    input.palletsOut >= 0 &&
    input.palletsOut <= pendingPallets(order)
  ))
    return 'Revisa la cantidad de palés entregados.'
  if (!(
    Number.isInteger(input.palletsIn) &&
    input.palletsIn >= 0 &&
    input.palletsIn <= input.palletsOut
  ))
    return 'Los palés recuperados no pueden superar los entregados en este envío.'
  if (input.barcode && !codeMatches(order, input.barcode)) return 'El código no coincide con este envío.'
  if (!input.receiver.trim()) return 'Escribe el nombre de quien recibe el envío.'
  if (!input.signature && (!preferPhoto || input.damage || partial))
    return 'Falta la firma de la persona que recibe.'
  if (!input.signature && !input.photos.length)
    return 'Añade la foto de entrega o pide la firma de quien recibe.'
  return ''
}

export function makeProof(s: State, order: Order, route: Route, input: DeliveryInput): Proof {
  const vehicle = s.vehicles.find((v) => v.id === route.vehicleId)
  const issue = deliveryProblem(order, vehicle?.type === 'van', input)
  if (issue) throw new Error(issue)
  return {
    ...input,
    date: s.today,
    at: s.now,
    position: { lat: order.destination.lat, lng: order.destination.lng },
    receiver: input.receiver.trim(),
    note: input.note.trim(),
    barcode: input.barcode.trim() ? order.id : undefined,
    driverId: route.driverId,
    vehicleId: route.vehicleId,
    routeId: route.id,
    photos: [...input.photos],
  }
}
