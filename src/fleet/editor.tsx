import { useState, type FormEvent } from 'react'
import { useApp } from '@/core/app'
import { kindLabel, uid } from '@/core/format'
import type { Driver, Vehicle, VehicleType } from '@/core/model'
import { canDrive } from '@/core/planning'
import { Button, Field, Modal, Notice } from '@/ui'
import { resourceName, type Resource, isVehicle } from './domain'
import { saveDriver, saveVehicle } from './registry'

type EditProps = { close: () => void; onSaved: (id: string) => void }
type RegistryProps = EditProps & {
  item?: Resource
  fleet: boolean
  external?: boolean
  trailer?: boolean
}

const get = (data: FormData, key: string) => String(data.get(key) ?? '').trim()
const decimal = (data: FormData, key: string) => Number(get(data, key).replace(',', '.'))
const cents = (data: FormData, key: string) => Math.round(decimal(data, key) * 100)

export function Footer({
  close,
  action,
  disabled,
  danger = false,
}: {
  close: () => void
  action: string
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <div className="rf-footer">
      <Button onClick={close}>Cancelar</Button>
      <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={disabled}>
        {action}
      </Button>
    </div>
  )
}

function Base({ base }: { base?: string }) {
  const { state: s } = useApp()
  const ids = new Set([...s.drivers.map((d) => d.base), ...s.vehicles.map((v) => v.base)])
  return (
    <Field label="Base operativa">
      <select name="base" required defaultValue={base ?? ''}>
        <option value="" disabled>
          Elige una base
        </option>
        {s.addresses
          .filter((a) => ids.has(a.id))
          .sort((a, b) => a.city.localeCompare(b.city))
          .map((a) => (
            <option key={a.id} value={a.id}>
              {a.city} · {a.name}
            </option>
          ))}
      </select>
    </Field>
  )
}

function DriverEditor({
  driver: d,
  external,
  close,
  onSaved,
}: EditProps & { driver?: Driver; external: boolean }) {
  const { session, mutate } = useApp()
  const [licensed, license] = useState<Driver['license']>(d?.license ?? 'C+E')
  const [carrier, setCarrier] = useState(external)
  const pricing = session.role !== 'traffic'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const id = d?.id ?? uid('D')
    const profile = {
      id,
      name: get(data, 'name'),
      phone: get(data, 'phone'),
      email: get(data, 'email'),
      license: licensed,
      licenseUntil: get(data, 'permit'),
      capUntil: licensed === 'B' ? undefined : get(data, 'cap'),
      base: get(data, 'base'),
      carrier: carrier ? get(data, 'carrier') : undefined,
      hourly: pricing
        ? cents(data, 'hourly')
        : (d?.hourly ?? (carrier ? 3100 : licensed === 'B' ? 1930 : 2430)),
    }
    if (
      mutate(
        (s) => saveDriver(s, profile, !!d),
        d ? 'Ficha actualizada' : 'Conductor añadido al directorio',
      )
    )
      onSaved(id)
  }
  return (
    <form className="rf-form" onSubmit={submit}>
      <div className="rf-columns">
        <Field label="Nombre completo">
          <input name="name" required maxLength={70} autoComplete="off" defaultValue={d?.name} />
        </Field>
        <Base base={d?.base} />
        <Field label="Correo electrónico">
          <input name="email" required type="email" maxLength={100} defaultValue={d?.email} />
        </Field>
        <Field label="Teléfono">
          <input name="phone" type="tel" required maxLength={25} minLength={8} defaultValue={d?.phone} />
        </Field>
        <Field label="Vinculación">
          <select
            value={carrier ? 'external' : 'internal'}
            disabled={!!d}
            onChange={(e) => setCarrier(e.currentTarget.value === 'external')}
          >
            <option value="internal">Plantilla</option>
            <option value="external">Colaborador externo</option>
          </select>
        </Field>
        {carrier && (
          <Field label="Transportista">
            <input
              name="carrier"
              required
              maxLength={68}
              defaultValue={d?.carrier}
              placeholder="Empresa o autónomo"
            />
          </Field>
        )}
        {pricing && (
          <Field label={carrier ? 'Tarifa por hora (€)' : 'Coste por hora (€)'}>
            <input
              type="number"
              step=".01"
              name="hourly"
              min=".01"
              max="9999"
              required
              defaultValue={d ? d.hourly / 100 : undefined}
            />
          </Field>
        )}
      </div>
      <div className="rf-columns">
        <Field label="Permiso de conducción">
          <select value={licensed} onChange={(e) => license(e.currentTarget.value as Driver['license'])}>
            <option>B</option>
            <option>C</option>
            <option>C+E</option>
          </select>
        </Field>
        <Field label="Vencimiento del permiso">
          <input type="date" name="permit" required defaultValue={d?.licenseUntil} />
        </Field>
        {licensed !== 'B' && (
          <Field label="Vencimiento del CAP">
            <input type="date" name="cap" required defaultValue={d?.capUntil} />
          </Field>
        )}
      </div>
      <Footer close={close} action={d ? 'Guardar cambios' : 'Crear conductor'} />
    </form>
  )
}

function VehicleEditor({
  vehicle: v,
  trailer,
  close,
  onSaved,
}: EditProps & { vehicle?: Vehicle; trailer: boolean }) {
  const { session, mutate, state: s } = useApp()
  const [kind, setKind] = useState<VehicleType>(v?.type ?? (trailer ? 'trailer' : 'truck'))
  const pricing = session.role !== 'traffic'
  const isTrailer = kind === 'trailer'
  const drivers = s.drivers
    .filter((d) => (!d.archived || d.id === v?.driverId) && canDrive(d, kind))
    .sort((a, b) => a.name.localeCompare(b.name))
  const rates = { truck: 43, rigid: 32, van: 17, trailer: 7 }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const id = v?.id ?? uid('V')
    const profile = {
      id,
      plate: get(data, 'plate').toUpperCase(),
      type: kind,
      model: get(data, 'model'),
      kg: decimal(data, 'kg'),
      m3: decimal(data, 'm3'),
      pallets: decimal(data, 'pallets'),
      mma: decimal(data, 'mma'),
      odometer: decimal(data, 'odometer'),
      nextService: decimal(data, 'nextService'),
      itv: get(data, 'itv'),
      insurance: get(data, 'insurance'),
      liters100: isTrailer ? 0 : decimal(data, 'liters100'),
      costKm: pricing ? cents(data, 'cost') : (v?.costKm ?? rates[kind]),
      base: get(data, 'base'),
      driverId: (!isTrailer && get(data, 'driver')) || undefined,
      equipment: [
        ...new Set(
          get(data, 'equipment')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        ),
      ],
    }
    if (
      mutate(
        (draft) => saveVehicle(draft, profile, !!v),
        v ? 'Ficha actualizada' : 'Vehículo registrado',
      )
    )
      onSaved(id)
  }
  return (
    <form className="rf-form" onSubmit={submit}>
      <div className="rf-columns">
        <Field label="Matrícula">
          <input
            name="plate"
            required
            minLength={4}
            maxLength={16}
            className="uppercase"
            defaultValue={v?.plate}
          />
        </Field>
        <Field label="Marca y modelo">
          <input name="model" required maxLength={65} defaultValue={v?.model} />
        </Field>
        <Field label="Tipo">
          <select
            value={kind}
            disabled={!!v}
            onChange={(e) => setKind(e.currentTarget.value as VehicleType)}
          >
            {Object.entries(kindLabel).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Base base={v?.base} />
        {!isTrailer && (
          <Field label="Conductor habitual">
            <select key={kind} name="driver" defaultValue={v?.driverId ?? ''}>
              <option value="">Sin asignar</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.license}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Equipamiento" hint="Separa los equipos con comas">
          <input
            name="equipment"
            placeholder="Carretilla, Frío…"
            maxLength={150}
            defaultValue={v?.equipment.join(', ')}
          />
        </Field>
      </div>
      <fieldset className="rf-columns">
        <legend>Capacidad y kilometraje</legend>
        <Field label="Carga útil (kg)">
          <input name="kg" type="number" min={1} max={120000} required defaultValue={v?.kg} />
        </Field>
        <Field label="MMA (kg)">
          <input name="mma" type="number" min={1} max={120000} required defaultValue={v?.mma} />
        </Field>
        <Field label="Volumen útil (m³)">
          <input name="m3" type="number" step=".1" min=".1" max={400} required defaultValue={v?.m3} />
        </Field>
        <Field label="Palés">
          <input name="pallets" type="number" min={0} max={150} required defaultValue={v?.pallets} />
        </Field>
        <Field label="Kilometraje (km)">
          <input
            name="odometer"
            type="number"
            min={v?.odometer ?? 0}
            max={9999999}
            required
            defaultValue={v?.odometer}
          />
        </Field>
        <Field label="Próxima revisión (km)">
          <input
            name="nextService"
            type="number"
            min={1}
            max={9999999}
            required
            defaultValue={v?.nextService}
          />
        </Field>
        {!isTrailer && (
          <Field label="Consumo (L/100 km)">
            <input
              name="liters100"
              type="number"
              step=".1"
              min=".1"
              max={200}
              required
              defaultValue={v?.liters100}
            />
          </Field>
        )}
        {pricing && (
          <Field label="Coste sin carburante (€/km)">
            <input
              name="cost"
              type="number"
              step=".01"
              min={0}
              max={9999}
              required
              defaultValue={v ? v.costKm / 100 : undefined}
            />
          </Field>
        )}
      </fieldset>
      <div className="rf-columns">
        <Field label="Vencimiento de la ITV">
          <input name="itv" type="date" required defaultValue={v?.itv} />
        </Field>
        <Field label="Vencimiento del seguro">
          <input name="insurance" type="date" required defaultValue={v?.insurance} />
        </Field>
      </div>
      {!v && <Notice>La disponibilidad se comprobará al asignar la primera ruta.</Notice>}
      <Footer close={close} action={v ? 'Guardar cambios' : 'Crear vehículo'} />
    </form>
  )
}

export function ProfileEditor({ item, fleet, trailer, external, ...rest }: RegistryProps) {
  return (
    <Modal
      title={item ? 'Editar · ' + resourceName(item) : fleet ? 'Nuevo vehículo' : 'Nuevo conductor'}
      onClose={rest.close}
      wide
    >
      {fleet ? (
        <VehicleEditor
          {...rest}
          vehicle={item && isVehicle(item) ? item : undefined}
          trailer={!!trailer}
        />
      ) : (
        <DriverEditor
          {...rest}
          driver={item && !isVehicle(item) ? item : undefined}
          external={item && !isVehicle(item) ? !!item.carrier : !!external}
        />
      )}
    </Modal>
  )
}
