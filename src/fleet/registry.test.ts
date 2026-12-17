import { describe, expect, it } from 'vitest'
import { addDays } from '@/core/format'
import { requireItem } from '@/core/planning'
import { seed } from '@/data/seed'
import { archiveResource, resourceState } from './domain'
import { saveDriver, saveVehicle } from './registry'

const today = '2026-12-17'
describe('Fichas del directorio', () => {
  it('no inventa un segundo vehículo para una matrícula equivalente y conserva el historial al editar', () => {
    const s = seed(today)
    const v = requireItem(s.vehicles, 'V-01')
    expect(() =>
      saveVehicle(s, { ...v, id: 'V-test', plate: v.plate.replace(' ', '-').toLowerCase() }, false),
    ).toThrow('matrícula')
    expect(() => saveVehicle(s, { ...v, odometer: v.odometer - 10 }, true)).toThrow('kilometraje')
    expect(() => saveVehicle(s, { ...v, kg: 1 }, true)).toThrow('R-201')
    expect(() => saveVehicle(s, { ...v, insurance: addDays(today, -1) }, true)).toThrow('R-201')
    const before = v.inspections.length
    const itv = addDays(today, 400)
    saveVehicle(s, { ...v, itv }, true)
    expect(v.inspections).toHaveLength(before + 1)
    expect(v.itv).toBe(itv)
    expect(v.inspections[0].text).toContain('ITV')
  })
  it('conserva los datos de una ficha archivada al recuperarla', () => {
    const s = seed(today)
    const d = requireItem(s.drivers, 'D-31')
    expect(() => saveDriver(s, { ...d, id: 'extra', email: d.email.toUpperCase() }, false)).toThrow(
      'correo electrónico',
    )
    expect(() => saveDriver(s, { ...d, licenseUntil: '2030-02-31' }, true)).toThrow('validez')
    const count = s.routes.filter((r) => r.driverId === d.id).length
    archiveResource(s, d.id, true)
    expect(resourceState(s, d)).toBe('archivado')
    archiveResource(s, d.id, false)
    expect(resourceState(s, d)).toBe('disponible')
    expect(s.routes.filter((r) => r.driverId === d.id)).toHaveLength(count)
  })
  it('impide retirar un permiso que necesita una ruta activa', () => {
    const s = seed(today)
    const d = requireItem(s.drivers, 'D-01')
    expect(() => saveDriver(s, { ...d, license: 'B', capUntil: undefined }, true)).toThrow('R-201')
    expect(d.license).toBe('C+E')
  })
})
