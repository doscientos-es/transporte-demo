/** All unit rates are euro cents. Kilometer prices exclude tax. */
export type Tariff = 'km' | 'fixed' | 'stop' | 'pallet' | 'weight' | 'volume'
export type Quote = {
  basis: Tariff
  rates: Record<Tariff, number>
  km: number
  emptyKm: number
  stops: number
  hours: number
  manualHours?: boolean
  waitMin: number
  hourly: number
  vehicleKm: number
  liters100: number
  fuelLiter: number
  tolls: number
  supplement: number
  urgencyPercent: number
  target: number
  notes: string
  proposedAt?: string
  acceptedAt?: string
}
