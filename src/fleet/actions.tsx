import { useState, type FormEvent } from 'react'
import { Check, Truck } from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, money, num } from '@/core/format'
import type { Driver, Vehicle } from '@/core/model'
import { duration } from '@/driver/duty'
import { Button, Field, Modal, Notice, Row } from '@/ui'
import {
  checkList,
  intervention,
  pendingRoutes,
  setService,
  settle,
  unbilledServices,
  vehicleStatus,
  type Intervention,
} from './domain'
import { Footer } from './editor'
import { AssetLabel, PersonLabel, TripLabel, routeTime, useAccess } from './parts'

type VehicleProps = { vehicle: Vehicle; close: () => void }
export function ServiceForm({ vehicle: v, close }: VehicleProps) {
  const { state: s, mutate } = useApp()
  const [status, setStatus] = useState<Vehicle['status']>(
    v.status === 'available' ? 'workshop' : 'available',
  )
  const [note, write] = useState('')
  const live = pendingRoutes(s, v.id)
  const restoring = status === 'available'
  const change = restoring ? 'Poner en servicio' : 'Dejar fuera de servicio'
  const invalid = restoring && (v.itv < s.today || v.insurance < s.today)
  function save(e: FormEvent) {
    e.preventDefault()
    if (
      mutate((draft) => setService(draft, v.id, status, note), v.plate + ' · ' + vehicleStatus[status])
    )
      close()
  }
  return (
    <Modal title={change} onClose={close}>
      <form className="rf-form" onSubmit={save}>
        <AssetLabel item={v} />
        <Field label="Nuevo estado">
          <select value={status} onChange={(e) => setStatus(e.currentTarget.value as Vehicle['status'])}>
            {Object.entries(vehicleStatus)
              .filter(([id]) => id !== v.status)
              .map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Motivo">
          <textarea
            value={note}
            rows={2}
            placeholder={
              restoring ? 'Describe el trabajo realizado' : 'Qué ha pasado y cuándo se prevé la vuelta…'
            }
            onChange={(e) => write(e.currentTarget.value)}
            maxLength={400}
            required
          />
        </Field>
        {invalid ? (
          <Notice tone="red">
            Renueva la ITV o el seguro desde la ficha antes de reincorporar el vehículo.
          </Notice>
        ) : live.length ? (
          <div className="rf-tight">
            <Notice tone={restoring ? 'blue' : 'amber'}>
              {restoring
                ? 'Las rutas inmovilizadas volverán a activarse si todo el conjunto está disponible.'
                : 'Las rutas publicadas y en marcha quedarán inmovilizadas. Tráfico recibirá una incidencia por cada ruta afectada.'}
            </Notice>
            <div className="panel">
              {live.map((r) => (
                <Row
                  key={r.id}
                  title={r.id + ' · ' + r.name}
                  info={dateLabel(r.date) + ' · ' + routeTime(r)}
                  end={<TripLabel route={r} />}
                />
              ))}
            </div>
          </div>
        ) : (
          <p className="muted">
            {restoring
              ? 'Volverá a aparecer en la lista de recursos disponibles.'
              : 'No podrá asignarse a nuevas rutas hasta su reincorporación.'}
          </p>
        )}
        <Footer close={close} action={change} danger={!restoring} disabled={invalid || !note.trim()} />
      </form>
    </Modal>
  )
}

const getNum = (f: FormData, key: string) => Number(String(f.get(key) ?? '').replace(',', '.'))
export function WorkshopForm({ vehicle: v, close }: VehicleProps) {
  const { mutate } = useApp()
  const access = useAccess()
  const [type, choose] = useState<Intervention['type']>('Inspección')
  const [checks, tick] = useState<string[]>([])
  const [odometer, km] = useState(String(v.odometer))
  const [next, change] = useState(String(v.nextService))
  const enough = type !== 'Inspección' || checkList.every((item) => checks.includes(item))
  const renew = type === 'Revisión' && Number(odometer) >= Number(next)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const cost = access.money ? Math.round(getNum(fd, 'cost') * 100) : 0
    const details = {
      type,
      odometer: Number(odometer),
      nextService: Number(next),
      cost,
      checks,
      note: String(fd.get('note')),
    }
    if (mutate((draft) => intervention(draft, v.id, details), type + ' registrada · ' + v.plate)) close()
  }
  return (
    <Modal title="Registrar intervención" onClose={close}>
      <form className="rf-form" onSubmit={submit}>
        <AssetLabel item={v} />
        <Field label="Trabajo realizado">
          <select value={type} onChange={(e) => choose(e.currentTarget.value as Intervention['type'])}>
            <option>Inspección</option>
            <option>Revisión</option>
            <option>Reparación</option>
          </select>
        </Field>
        {type === 'Inspección' && (
          <fieldset className="rf-checklist">
            <legend>
              Comprobaciones · {checks.length}/{checkList.length}
            </legend>
            {checkList.map((item) => (
              <label key={item}>
                <input
                  type="checkbox"
                  checked={checks.includes(item)}
                  onChange={(e) =>
                    tick(e.currentTarget.checked ? [...checks, item] : checks.filter((i) => i !== item))
                  }
                />
                {item}
              </label>
            ))}
          </fieldset>
        )}
        <div className="rf-columns">
          <Field label="Lectura actual (km)">
            <input
              type="number"
              value={odometer}
              max={9999999}
              min={v.odometer}
              required
              onChange={(e) => km(e.currentTarget.value)}
            />
          </Field>
          <Field
            label="Próxima revisión (km)"
            error={renew ? 'Debe ser posterior a la lectura.' : undefined}
          >
            <input
              type="number"
              value={next}
              required
              max={9999999}
              min={1}
              onChange={(e) => change(e.currentTarget.value)}
            />
          </Field>
        </div>
        {access.money && (
          <Field label="Coste (€)" hint="Sin incluir los gastos imputados a una ruta">
            <input
              type="number"
              min={0}
              step=".01"
              name="cost"
              required
              defaultValue="0"
              max={1000000}
            />
          </Field>
        )}
        <Field label="Resultado">
          <textarea
            name="note"
            rows={2}
            required
            maxLength={300}
            placeholder="Operaciones, piezas o incidencias detectadas…"
          />
        </Field>
        {v.status !== 'available' && (
          <Notice>
            La intervención se añadirá al historial. Para reactivar la planificación, usa «Poner en
            servicio» en la ficha.
          </Notice>
        )}
        <Footer close={close} disabled={!enough || renew} action="Guardar intervención" />
      </form>
    </Modal>
  )
}

export function SettlementForm({ driver, close }: { driver: Driver; close: () => void }) {
  const { state: s, mutate } = useApp()
  const services = unbilledServices(s, driver)
  const [ids, select] = useState(services.map((line) => line.route.id))
  const [confirm, review] = useState(false)
  const checked = services.filter((line) => ids.includes(line.route.id))
  const total = checked.reduce((sum, line) => sum + line.amount, 0)
  const minutes = checked.reduce((sum, line) => sum + line.minutes, 0)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!confirm) return review(true)
    if (
      mutate((draft) => settle(draft, driver.id, ids, total), 'Liquidación registrada · ' + money(total))
    )
      close()
  }
  return (
    <Modal title={confirm ? 'Confirmar liquidación' : 'Liquidar servicios'} onClose={close}>
      <form className="rf-form" onSubmit={submit}>
        <PersonLabel item={driver} />
        {confirm ? (
          <Notice>
            Se registrará esta liquidación el {dateLabel(s.today, true)}. No se realizará ninguna
            transferencia bancaria.
          </Notice>
        ) : (
          <p className="muted">
            Solo rutas finalizadas. El cálculo descuenta las pausas de cada servicio. Los gastos se
            revisan aparte.
          </p>
        )}
        <div className="rf-checklist">
          {(confirm ? checked : services).map(({ route: r, minutes, amount }) => (
            <label key={r.id} className="rf-service">
              {confirm ? (
                <Truck size={16} />
              ) : (
                <input
                  type="checkbox"
                  checked={ids.includes(r.id)}
                  onChange={(e) =>
                    select(e.currentTarget.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id))
                  }
                />
              )}
              <span>
                <strong>
                  {r.id} · {r.name}
                </strong>
                <small>
                  {dateLabel(r.date)} · {duration(minutes)}
                </small>
              </span>
              <b>{money(amount)}</b>
            </label>
          ))}
        </div>
        <div className="rf-spread">
          <span className="muted">
            {num(checked.length)} rutas · {duration(minutes)} a {money(driver.hourly)}/h
          </span>
          <strong>{money(total)}</strong>
        </div>
        <div className="rf-footer">
          <Button onClick={() => (confirm ? review(false) : close())}>
            {confirm ? 'Volver' : 'Cancelar'}
          </Button>
          <Button type="submit" variant="primary" disabled={!total}>
            {confirm ? (
              <>
                <Check />
                Confirmar liquidación
              </>
            ) : (
              'Revisar liquidación'
            )}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
