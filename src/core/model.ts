import type { Quote } from '@/finance/types'
import type { Point } from '@/geo/places'

// All monetary values are integer euro cents. Days are ISO dates in Madrid.
// Times are minutes since local midnight on the relevant day, possibly past 24:00.
export type Role = 'director' | 'traffic' | 'admin' | 'truck' | 'van' | 'client'
export type Session = { role: Role; name: string; clientId?: string; driverId?: string }
export type VehicleType = 'van' | 'rigid' | 'truck' | 'trailer'
export type Vehicle = {
  id: string
  plate: string
  model: string
  type: VehicleType
  status: 'available' | 'workshop' | 'breakdown'
  kg: number
  m3: number
  pallets: number
  mma: number
  odometer: number
  liters100: number
  costKm: number // non-fuel cost
  equipment: string[]
  driverId?: string
  base: string // Address.id
  itv: string
  insurance: string
  nextService: number
  inspections: { date: string; text: string; cost: number; odometer: number }[]
  archived?: boolean
}
export type Driver = {
  id: string
  name: string
  phone: string
  email: string
  license: 'B' | 'C' | 'C+E'
  licenseUntil: string
  capUntil?: string
  base: string
  hourly: number
  carrier?: string
  absences: { start: string; end: string; reason: string }[]
  archived?: boolean
}
export type Address = Point & {
  id: string
  name: string
  street: string
  city: string
  country: 'ES' | 'FR'
  contact: string
  phone: string
  dock: string
  access: string
  hours: string
}
export type Client = {
  id: string
  name: string
  contact: string
  phone: string
  email: string
  taxId: string
  addressIds: string[]
  rateKm: number
  paymentDays: number
  archived?: boolean
}
export type Event = { date: string; at: number; text: string; by: string; internal?: boolean }
export type Proof = {
  date: string
  at: number
  position: Point
  units: number
  receiver: string
  signature: string // PNG data URL
  photos: string[]
  note: string
  damage: boolean
  barcode?: string
  palletsOut: number
  palletsIn: number
  driverId: string
  routeId: string
  vehicleId: string
}
export type OrderStatus =
  | 'request'
  | 'quoted'
  | 'accepted'
  | 'assigned'
  | 'published'
  | 'transit'
  | 'delivered'
  | 'partial'
  | 'failed'
  | 'returned'
  | 'cancelled'
export type Order = {
  id: string
  clientId: string
  routeId?: string
  status: OrderStatus
  date: string
  channel: 'Correo' | 'WhatsApp' | 'Teléfono' | 'Portal' | 'Oficina'
  message?: string
  origin: Address
  destination: Address
  pickup: [number, number]
  delivery: [number, number]
  goods: string
  units: number
  pallets: number
  kg: number
  m3: number
  requirements: string[]
  vehicleType: Exclude<VehicleType, 'trailer'>
  urgent: boolean
  notes: string
  km: number
  emptyKm: number
  price: number // agreed net sale excluding any wait surcharge
  plannedCost: number // forecast excluding unplanned dock waiting
  fuelCost: number // part of plannedCost
  tollCost: number // part of plannedCost
  waitMin: number
  waitCause?: string
  waitFee?: number // separately agreed net surcharge
  waitReviewed?: boolean
  quote?: Quote
  proofs: Proof[]
  events: Event[]
  archived?: boolean
}
export type Stop = {
  id: string
  orderId: string
  kind: 'pickup' | 'dropoff'
  eta: number
  arrivedAt?: number
  readyAt?: number
  completedAt?: number
  outcome?: 'done' | 'partial' | 'failed' | 'rescheduled' | 'returned' | 'cancelled'
  note?: string
}
export type Route = {
  id: string
  name: string
  date: string
  status: 'draft' | 'published' | 'active' | 'blocked' | 'done'
  driverId: string
  vehicleId: string
  trailerId?: string
  start: number
  end: number
  stops: Stop[]
  km: number
  emptyKm: number
  delay: number
  startedAt?: number
  endedAt?: number
  recurrence?: string
  rescuePoint?: Address
  blockedAt?: number
  handovers?: {
    stopId: string
    previousVehicle: string
    previousDriver: string
    distance: number
    approach: number
    readyAt: number
    fraction: number
  }[]
}
export type Incident = {
  id: string
  orderId: string
  routeId?: string
  stopId?: string
  driverId?: string
  type: string
  priority: 'Alta' | 'Media' | 'Baja'
  date: string
  at: number
  owner: string
  status: 'open' | 'progress' | 'resolved'
  text: string
  photos: string[]
  events: Event[]
  blocksBilling?: boolean
}
export const categories = [
  'Combustible',
  'Peajes',
  'Aparcamiento',
  'Dietas',
  'Hotel',
  'Reparación',
  'Otros',
] as const
export type Expense = {
  id: string
  driverId: string
  vehicleId: string
  routeId: string
  orderId?: string
  date: string
  category: (typeof categories)[number]
  amount: number
  description: string
  status: 'pending' | 'approved' | 'rejected' | 'reimbursed'
  receipt?: string // image data URL
  liters?: number
  odometer?: number
  rejectionReason?: string
  fullTank?: boolean
  review?: { date: string; by: string; note: string }
}
export type Shift = {
  driverId: string
  vehicleId: string
  date: string
  start: number
  end?: number
  odometer: number
  endOdometer?: number
  checklist: string[]
  breaks: { start: number; end?: number }[]
}
export type Invoice = {
  id: string
  clientId: string
  date: string
  dueDate: string
  status: 'draft' | 'issued' | 'paid'
  paidAt?: string
  creditOf?: string
  creditReason?: string
  party?: { name: string; taxId: string; address: string }
  lines: { orderId: string; label: string; amount: number }[]
  taxRate: number // percent
}
export type State = {
  today: string
  now: number
  scenario: number
  clients: Client[]
  drivers: Driver[]
  vehicles: Vehicle[]
  addresses: Address[]
  routes: Route[]
  orders: Order[]
  incidents: Incident[]
  expenses: Expense[]
  invoices: Invoice[]
  shifts: Shift[]
  recoveries: { clientId: string; date: string; units: number; note: string }[]
  settlements: { driverId: string; date: string; routeIds: string[]; amount: number }[]
}
export type Change = (state: State) => void
export type Mutate = (change: Change, success?: string) => boolean
