import { norm } from '@/core/format'
import type { Driver, State, Vehicle } from '@/core/model'
import { canDrive, readyDriver, requireItem } from '@/core/planning'
import { dateOk, pendingRoutes } from './domain'

export type DriverProfile = Omit<Driver, 'absences' | 'archived'>
export type VehicleProfile = Omit<Vehicle, 'inspections' | 'archived' | 'status'>
const numberPlate = (plate: string) => norm(plate).replace(/[\s-]/gu, '')
export function saveDriver(s: State, profile: DriverProfile, editing: boolean) {
  if (profile.carrier !== undefined && !profile.carrier.trim())
    throw new Error('Indica el nombre del transportista.')
  if (!profile.name.trim() || !profile.phone.trim() || !profile.email.trim())
    throw new Error('Faltan datos de contacto.')
  if (!dateOk(profile.licenseUntil) || (profile.license !== 'B' && !dateOk(profile.capUntil ?? '')))
    throw new Error('Revisa la fecha de validez de los documentos.')
  if (!Number.isSafeInteger(profile.hourly) || profile.hourly <= 0)
    throw new Error('El importe por hora debe superar los 0 €.')
  if (s.drivers.some((d) => d.id !== profile.id && norm(d.email) === norm(profile.email)))
    throw new Error('Ya hay una ficha con ese correo electrónico.')
  requireItem(s.addresses, profile.base)
  if (!editing) {
    if (s.drivers.some((d) => d.id === profile.id))
      throw new Error('Este conductor ya figura en el directorio.')
    s.drivers.unshift({ ...profile, absences: [] })
    return
  }
  const d = requireItem(s.drivers, profile.id)
  if (!!profile.carrier !== !!d.carrier)
    throw new Error('Mantén el régimen de los servicios existentes.')
  for (const r of pendingRoutes(s, d.id)) {
    const v = s.vehicles.find((v) => v.id === r.vehicleId)
    if (v && !readyDriver({ ...d, ...profile }, r.date, v.type) && readyDriver(d, r.date, v.type))
      throw new Error(
        'Estos permisos no permiten realizar la ruta ' + r.id + '. Reasígnala antes de guardar.',
      )
  }
  const incompatible = s.vehicles.find(
    (v) => v.driverId === d.id && !canDrive({ ...d, ...profile }, v.type),
  )
  if (incompatible)
    throw new Error('Primero cambia el conductor habitual de ' + incompatible.plate + '.')
  Object.assign(d, profile)
}

export function saveVehicle(s: State, profile: VehicleProfile, editing: boolean) {
  if (!numberPlate(profile.plate) || !profile.model.trim())
    throw new Error('Completa la matrícula y el modelo.')
  if (s.vehicles.some((v) => v.id !== profile.id && numberPlate(v.plate) === numberPlate(profile.plate)))
    throw new Error('Esta matrícula ya figura en la flota.')
  if (!dateOk(profile.itv) || !dateOk(profile.insurance))
    throw new Error('Revisa los vencimientos de ITV y seguro.')
  if (
    ![profile.kg, profile.m3, profile.mma, profile.pallets, profile.liters100].every(Number.isFinite) ||
    profile.kg <= 0 ||
    profile.m3 <= 0 ||
    profile.mma <= 0 ||
    profile.pallets < 0 ||
    profile.kg > profile.mma
  )
    throw new Error('Revisa la capacidad. La carga útil no puede superar la masa máxima autorizada.')
  if (!Number.isSafeInteger(profile.odometer) || profile.odometer < 0 || profile.odometer > 9999999)
    throw new Error('Revisa el kilometraje.')
  if (!Number.isSafeInteger(profile.nextService) || profile.nextService <= 0)
    throw new Error('Falta el kilometraje de la próxima revisión.')
  if (profile.type !== 'trailer' && profile.liters100 <= 0)
    throw new Error('Indica el consumo de referencia.')
  if (!Number.isSafeInteger(profile.costKm) || profile.costKm < 0)
    throw new Error('El coste por kilómetro no puede ser negativo.')
  requireItem(s.addresses, profile.base)
  if (profile.driverId && !canDrive(requireItem(s.drivers, profile.driverId), profile.type))
    throw new Error('El conductor habitual necesita otro permiso.')
  if (!editing) {
    if (s.vehicles.some((v) => v.id === profile.id)) throw new Error('Este vehículo ya está registrado.')
    s.vehicles.unshift({ ...profile, status: 'available', inspections: [] })
    return
  }
  const v = requireItem(s.vehicles, profile.id)
  if (profile.odometer < v.odometer) throw new Error('El kilometraje no puede ser inferior al actual.')
  if (profile.type !== v.type) throw new Error('No se puede cambiar el tipo de vehículo.')
  for (const r of pendingRoutes(s, v.id)) {
    const expires =
      (profile.itv < r.date && v.itv >= r.date) || (profile.insurance < r.date && v.insurance >= r.date)
    const capacity =
      profile.kg < v.kg ||
      profile.m3 < v.m3 ||
      profile.pallets < v.pallets ||
      v.equipment.some((x) => !profile.equipment.includes(x))
    if (expires || capacity)
      throw new Error(
        'La ruta ' +
          r.id +
          ' está asignada. Revisa la asignación antes de reducir la capacidad o la vigencia de los documentos.',
      )
  }
  const updates = []
  if (v.itv !== profile.itv) updates.push('ITV')
  if (v.insurance !== profile.insurance) updates.push('Seguro')
  if (v.odometer !== profile.odometer) updates.push('Kilometraje')
  if (updates.length)
    v.inspections.unshift({
      date: s.today,
      text: 'Ficha actualizada · ' + updates.join(', '),
      odometer: profile.odometer,
      cost: 0,
    })
  Object.assign(v, profile)
}
