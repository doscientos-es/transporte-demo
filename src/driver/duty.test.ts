import { describe, expect, it } from 'vitest'
import type { Address, Order, Route, State, Vehicle } from '@/core/model'
import {
  breakMinutes,
  currentShift,
  currentStop,
  drivingEstimate,
  duration,
  endDuty,
  finishBreak,
  inspectionItems,
  markDockReady,
  routeStats,
  routesForDriver,
  selectRoute,
  showDrivingTime,
  startBreak,
  startDuty,
} from './duty'
import { asLiters, cents, recordExpense, type ExpenseInput } from './expenses'
import { codeMatches, deliveryProblem, enoughInk, makeProof, pendingPallets } from './proof'

function fixture() {
  const today = '2026-07-14'
  const origin: Address = {
    id: 'A1',
    lat: 41.33,
    lng: 2.13,
    city: 'Barcelona',
    street: 'Vial 1',
    name: 'Centro de carga',
    country: 'ES',
    dock: '3',
    contact: 'Equipo',
    phone: '',
    access: 'Ronda interior',
    hours: '07-21',
  }
  const destination: Address = { ...origin, id: 'A2', lat: 40.45, lng: -3.67, city: 'Madrid' }
  const vehicle: Vehicle = {
    id: 'V1',
    plate: '8401 DTR',
    model: 'T',
    type: 'truck',
    status: 'available',
    kg: 23000,
    m3: 72,
    pallets: 22,
    mma: 18000,
    odometer: 41000,
    liters100: 24,
    costKm: 38,
    equipment: [],
    base: 'A1',
    itv: '',
    insurance: '',
    nextService: 50000,
    inspections: [],
  }
  const route: Route = {
    id: 'R1',
    date: today,
    name: 'Línea centro',
    driverId: 'D1',
    vehicleId: 'V1',
    status: 'published',
    start: 440,
    end: 1100,
    km: 623,
    emptyKm: 20,
    delay: 0,
    stops: [
      { id: 'P1', kind: 'pickup', orderId: 'E1', eta: 450 },
      { id: 'P2', kind: 'dropoff', orderId: 'E1', eta: 980 },
    ],
  }
  const order: Order = {
    id: 'E1',
    clientId: 'C1',
    routeId: 'R1',
    status: 'published',
    date: today,
    channel: 'Correo',
    origin,
    destination,
    pickup: [420, 470],
    delivery: [950, 1200],
    goods: 'Papel',
    units: 3,
    pallets: 2,
    kg: 450,
    m3: 2,
    requirements: [],
    vehicleType: 'truck',
    urgent: false,
    notes: '',
    km: 623,
    emptyKm: 20,
    price: 90000,
    plannedCost: 62000,
    fuelCost: 31000,
    tollCost: 0,
    waitMin: 0,
    proofs: [],
    events: [],
  }
  const state: State = {
    today,
    now: 430,
    scenario: 0,
    drivers: [],
    orders: [order],
    vehicles: [vehicle],
    routes: [route],
    addresses: [origin, destination],
    clients: [],
    incidents: [],
    expenses: [],
    invoices: [],
    shifts: [],
    recoveries: [],
    settlements: [],
  }
  const start = () => startDuty(state, 'D1', 'R1', 41010, [...inspectionItems])
  return { state, route, order, vehicle, start }
}

describe('Jornada local', () => {
  it('solo expone las rutas publicadas del perfil, prioriza la de hoy y no deja actuar en una ajena', () => {
    const { state, route } = fixture()
    state.routes.push(
      { ...route, id: 'oculta', status: 'draft' },
      { ...route, id: 'ajena', driverId: 'D2' },
      { ...route, id: 'futura', date: '2026-07-15' },
    )
    const rows = routesForDriver(state, 'D1')
    expect(rows.map((r) => r.id)).toEqual(['R1', 'futura'])
    expect(selectRoute(rows, state.today, 'ajena')).toEqual(route)
    expect(selectRoute(rows, state.today, 'futura')?.id).toBe('futura')
    expect(() => startDuty(state, 'D1', 'ajena', 42000, inspectionItems)).toThrow('agenda')
    expect(() => startDuty(state, 'D1', 'futura', 42000, inspectionItems)).toThrow('hoy')
  })
  it('protege lecturas, comprueba los cuatro puntos y registra una sola inspección', () => {
    const { state, vehicle, start } = fixture()
    expect(() => startDuty(state, 'D1', 'R1', 41000, [])).toThrow('revisar')
    expect(() => startDuty(state, 'D1', 'R1', 32, inspectionItems)).toThrow('kilometraje')
    vehicle.status = 'workshop'
    expect(start).toThrow('fuera de servicio')
    vehicle.status = 'available'
    start()
    expect(start).toThrow('ya ha empezado')
    expect(vehicle.inspections).toHaveLength(1)
    expect(vehicle.odometer).toBe(41010)
    expect(currentShift(state, 'D1')?.start).toBe(state.now)
    expect(() => endDuty(state, 'D1', 41000)).toThrow('kilometraje')
    endDuty(state, 'D1', 41300)
    expect(currentShift(state, 'D1')).toBeUndefined()
    expect(state.shifts[0].endOdometer).toBe(41300)
  })
  it('registra una espera en muelle sin considerarla descanso ni conducción', () => {
    const { state, route, start } = fixture()
    start()
    route.status = 'active'
    route.startedAt = 440
    route.stops[0].arrivedAt = 450
    state.now = 460
    expect(() => markDockReady(state, 'D1', 'R1', 'P1', 5)).toThrow('tiempo')
    markDockReady(state, 'D1', 'R1', 'P1', 80)
    expect(state.now).toBe(530)
    expect(route.stops[0].readyAt).toBe(530)
    expect(state.orders[0].events[0].text).toContain('1 h 20 min')
    expect(breakMinutes(state.shifts[0], state.now)).toBe(0)
    expect(drivingEstimate(state, state.shifts[0]).travelled).toBe(10)
    expect(() => markDockReady(state, 'D1', 'R1', 'P1', 80)).toThrow('llegada')
  })
  it('la pausa en curso detiene la operativa y la fraccionada se completa en orden', () => {
    const { state, route, start } = fixture()
    start()
    route.status = 'active'
    route.startedAt = 440
    state.now = 560
    startBreak(state, 'D1')
    expect(() => endDuty(state, 'D1', 41100)).toThrow('pausa')
    expect(() => currentStop(state, 'D1', 'R1', 'P1')).toThrow('pausa')
    expect(() => startBreak(state, 'D1')).toThrow('curso')
    finishBreak(state, 'D1', 15)
    state.now += 80
    expect(drivingEstimate(state, state.shifts[0])).toEqual({ travelled: 200, left: 70, pause: 30 })
    startBreak(state, 'D1')
    state.now += 20
    expect(() => finishBreak(state, 'D1', 15)).toThrow('duración')
    finishBreak(state, 'D1', 30)
    expect(drivingEstimate(state, state.shifts[0])).toEqual({ travelled: 0, left: 270, pause: 45 })
    expect(breakMinutes(state.shifts[0], state.now)).toBe(45)
    expect(() => endDuty(state, 'D1', 41100)).toThrow('pendientes')
  })
  it('separa reparto ligero nacional, internacional y tráiler', () => {
    const { state, route, vehicle, order } = fixture()
    expect(showDrivingTime(state, route, vehicle)).toBe(true)
    vehicle.mma = 3500
    expect(showDrivingTime(state, route, vehicle)).toBe(false)
    order.destination.country = 'FR'
    expect(showDrivingTime(state, route, vehicle)).toBe(true)
    vehicle.mma = 2500
    expect(showDrivingTime(state, route, vehicle)).toBe(false)
  })
  it('un reintento no añade otra entrega al total', () => {
    const { route } = fixture()
    route.stops.push({ ...route.stops[1], id: 'P3' })
    route.stops[1].outcome = 'failed'
    expect(routeStats(route)).toMatchObject({ total: 1, pending: 1, incidents: 0 })
    route.stops[2].outcome = 'done'
    expect(routeStats(route)).toMatchObject({ total: 1, delivered: 1, pending: 0, incidents: 0 })
    expect([0, 5, 60, 78].map(duration)).toEqual(['0 min', '5 min', '1 h', '1 h 18 min'])
  })
})

describe('Justificante y gastos', () => {
  const base = {
    receiver: 'Recepción 1',
    units: 3,
    photos: [],
    signature: 'tinta',
    barcode: 'E1',
    damage: false,
    note: '',
    palletsOut: 2,
    palletsIn: 1,
  }
  it('comprueba trazos, lectura, cantidad, incidencia y saldo entre intentos', () => {
    const { order, state, route } = fixture()
    expect(enoughInk({ version: 1, strokes: [[{ x: 0, y: 0 }]] })).toBe(false)
    expect(
      enoughInk({
        version: 1,
        strokes: [
          [
            { x: 0, y: 0 },
            { x: 41, y: 4 },
          ],
        ],
      }),
    ).toBe(true)
    expect(codeMatches(order, ' e1 ')).toBe(true)
    expect(deliveryProblem(order, false, { ...base, barcode: 'E2' })).toContain('código')
    expect(deliveryProblem(order, false, { ...base, units: 2 })).toContain('diferencia')
    expect(deliveryProblem(order, true, { ...base, damage: true })).toContain('daño')
    expect(deliveryProblem(order, false, { ...base, palletsIn: 3 })).toContain('palés')
    order.proofs.push(
      makeProof(state, order, route, {
        ...base,
        units: 1,
        palletsOut: 1,
        note: 'Falta una caja y un palé',
      }),
    )
    expect(pendingPallets(order)).toBe(1)
    expect(deliveryProblem(order, false, base)).toContain('bultos')
    expect(order.proofs[0].position.lat).toBe(order.destination.lat)
  })
  it('solo admite foto sin firma en reparto completo y sin reservas', () => {
    const { order, state, route, vehicle } = fixture()
    const byPhoto = { ...base, signature: '', photos: ['jpeg'] }
    expect(() => makeProof(state, order, route, byPhoto)).toThrow('firma')
    vehicle.type = 'van'
    expect(() => makeProof(state, order, route, byPhoto)).not.toThrow()
    expect(() => makeProof(state, order, route, { ...byPhoto, damage: true, note: 'Golpe' })).toThrow(
      'firma',
    )
    expect(() => makeProof(state, order, route, { ...byPhoto, photos: [] })).toThrow('foto')
  })
  it('valida importes decimales, combustible y lecturas sin alterar otros vehículos', () => {
    const { state, vehicle } = fixture()
    expect(['1', '2,07', '0.59', '-3', '1.000,00', '12,539', '4e1'].map(cents)).toEqual([
      100, 207, 59, 0, 0, 0, 0,
    ])
    expect(['5,30', '49.005', '-5', '1e3'].map(asLiters)).toEqual([5.3, 49.005, 0, 0])
    const input: ExpenseInput = {
      routeId: 'R1',
      category: 'Combustible',
      date: state.today,
      description: 'Estación de servicio',
      amount: '88,99',
      liters: '59,2',
      odometer: '41281',
      fullTank: true,
    }
    expect(() => recordExpense(state, 'D1', { ...input, odometer: '' })).toThrow('kilometraje')
    expect(() => recordExpense(state, 'D1', { ...input, orderId: 'X2' })).toThrow('otro envío')
    expect(() => recordExpense(state, 'D1', { ...input, amount: '0,00' })).toThrow('importe')
    recordExpense(state, 'D1', input)
    expect(vehicle.odometer).toBe(41281)
    expect(state.expenses[0]).toMatchObject({
      amount: 8899,
      liters: 59.2,
      status: 'pending',
      driverId: 'D1',
      vehicleId: 'V1',
      fullTank: true,
    })
  })
})
