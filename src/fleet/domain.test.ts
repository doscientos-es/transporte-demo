import { describe, expect, it } from 'vitest'
import { addDays } from '@/core/format'
import { occupied, readyDriver, readyVehicle, requireItem } from '@/core/planning'
import { seed } from '@/data/seed'
import {
  absenceBlock,
  addAbsence,
  archiveResource,
  cancelAbsence,
  checkList,
  intervention,
  renewal,
  resourceState,
  setService,
  settle,
  unbilledServices,
  workMinutes,
} from './domain'

const today = '2026-12-17'
describe('Disponibilidad y revisiones', () => {
  it('coincide con los contadores de inicio y conserva las ausencias anteriores', () => {
    const s = seed(today)
    for (const v of s.vehicles)
      expect(resourceState(s, v) === 'disponible').toBe(readyVehicle(v, today) && !occupied(s, v.id))
    for (const d of s.drivers)
      expect(resourceState(s, d) === 'disponible').toBe(
        readyDriver(d, today, 'van') && !occupied(s, d.id),
      )
    const d = requireItem(s.drivers, 'D-28')
    expect(resourceState(s, d)).toBe('ausencia')
    cancelAbsence(s, d.id, d.absences[0].start)
    expect(d.absences[0].end).toBe(addDays(today, -1))
    expect(resourceState(s, d)).toBe('disponible')
    const vacation = { start: today, end: addDays(today, 1), reason: 'Vacaciones' }
    addAbsence(s, d.id, vacation)
    expect(resourceState(s, d)).toBe('ausencia')
    expect(() => addAbsence(s, d.id, vacation)).toThrow('Ya existe')
    expect(absenceBlock(s, requireItem(s.drivers, 'D-11'), vacation)).toContain('R-211')
    expect(renewal(today, today).label).toBe('Vence hoy')
    expect(renewal(addDays(today, -1), today).label).toBe('Vencido')
  })
  it('inmoviliza un conjunto en marcha y exige reparar ambos vehículos antes de continuar', () => {
    const s = seed(today)
    const r = requireItem(s.routes, 'R-201')
    const tractor = requireItem(s.vehicles, r.vehicleId)
    const trailer = requireItem(s.vehicles, r.trailerId)
    expect(() => archiveResource(s, tractor.id, true)).toThrow('Reasigna')
    setService(s, trailer.id, 'workshop', 'Reparar luces de posición')
    expect(r.status).toBe('blocked')
    expect(resourceState(s, trailer)).toBe('taller')
    setService(s, tractor.id, 'breakdown', 'Compresor de aire')
    setService(s, trailer.id, 'available', 'Luces reparadas')
    expect(r.status).toBe('blocked')
    setService(s, tractor.id, 'available', 'Compresor reparado')
    expect(r.status).toBe('active')
    expect(
      s.incidents.filter((i) => i.type === 'Avería' && i.routeId === r.id && i.status !== 'resolved'),
    ).toHaveLength(0)
  })
  it('no acepta una revisión incompleta ni olvida la próxima lectura', () => {
    const s = seed(today)
    const v = s.vehicles[0]
    const inputs = {
      type: 'Inspección' as const,
      note: 'Todo correcto',
      cost: 3280,
      odometer: v.odometer,
      nextService: v.nextService + 50,
      checks: checkList,
    }
    expect(() => intervention(s, v.id, { ...inputs, checks: checkList.slice(1) })).toThrow('Falta')
    expect(() => intervention(s, v.id, { ...inputs, odometer: v.odometer - 1 })).toThrow('lectura')
    intervention(s, v.id, inputs)
    expect(v.inspections[0].cost).toBe(3280)
    expect(v.inspections[0].text).toContain('Neumáticos')
    expect(v.nextService).toBe(inputs.nextService)
  })
})
describe('Colaboradores', () => {
  it('descuenta las pausas de cada ruta y evita duplicar una liquidación', () => {
    const s = seed(today)
    const d = requireItem(s.drivers, 'D-31')
    const services = unbilledServices(s, d)
    expect(services.length).toBeGreaterThan(0)
    const { route, minutes, amount } = services[0]
    expect(minutes).toBe(workMinutes(s, route))
    expect(amount).toBe(Math.round((minutes * d.hourly) / 60))
    expect(() => settle(s, d.id, [route.id, route.id], amount)).toThrow('selección')
    expect(() => settle(s, d.id, [route.id], amount - 1)).toThrow('selección')
    settle(s, d.id, [route.id], amount)
    expect(s.settlements[0]).toMatchObject({ amount, routeIds: [route.id] })
    expect(unbilledServices(s, d)).toHaveLength(services.length - 1)
    expect(() => settle(s, d.id, [route.id], amount)).toThrow('selección')
    const start = route.startedAt ?? route.start
    s.shifts = [
      {
        driverId: d.id,
        vehicleId: route.vehicleId,
        date: route.date,
        start: start - 20,
        odometer: 0,
        checklist: [],
        breaks: [{ start: start - 10, end: start + 8 }],
      },
    ]
    expect(workMinutes(s, route)).toBe((route.endedAt ?? route.end + route.delay) - start - 8)
  })
})
