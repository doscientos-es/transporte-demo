import { useState } from 'react'
import { ArrowRight, Check, Plus, Send, Sparkles } from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, kindLabel, num, parseTime, time } from '@/core/format'
import {
  assign,
  conflicts,
  loadOf,
  newRoute,
  requireItem,
  routeOrders,
  schedule,
  suggestion,
} from '@/core/planning'
import { applyPlan, smartPlan, utilization } from '@/core/dispatch'
import type { Order, Route } from '@/core/model'
import { Pick } from '@/orders/shared'
import { Button, Empty, Field, Modal, Notice, Status } from '@/ui'

export type Editor = {
  route?: Route
  orders?: Order[]
  vehicle?: string
  driver?: string
  date?: string
  start?: number
}
export function Load({ route: r }: { route: Route }) {
  const { state: s } = useApp()
  const load = loadOf(s, r)
  const v = s.vehicles.find((v) => v.id === (r.trailerId ?? r.vehicleId))
  return (
    <div className="load-view">
      {(
        [
          ['kg', 'kg'],
          ['m3', 'm³'],
          ['pallets', 'palés'],
        ] as const
      ).map(([field, unit]) => {
        const cap = v?.[field] ?? 0
        return (
          <div key={field}>
            <span>
              <b>{num(load[field], field === 'm3' ? 1 : 0)}</b>
              {cap ? ' / ' + num(cap) : ''} {unit}
            </span>
            <span className="track-line">
              <i
                style={{
                  width: Math.min(100, cap ? (100 * load[field]) / cap : 0) + '%',
                  background: load[field] > cap && cap ? 'var(--bad)' : 'var(--brand)',
                }}
              />
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function Assignment({ edit, onClose }: { edit: Editor; onClose: () => void }) {
  const { state: s, mutate, notify, go } = useApp()
  const [proposal, setProposal] = useState(false)
  const [r, set] = useState(() => {
    const next = edit.route ? structuredClone(edit.route) : newRoute(s, edit.orders!, edit.start)
    if (edit.date) next.date = edit.date
    if (edit.start != null) {
      next.start = edit.start
      schedule(s, next)
    }
    if (edit.vehicle) next.vehicleId = edit.vehicle
    if (edit.driver) next.driverId = edit.driver
    return next
  })
  const orders = routeOrders(s, r, true)
  const v = s.vehicles.find((v) => v.id === r.vehicleId)
  const errors = conflicts(s, r)
  const hard = errors.filter((e) => !e.warning)
  const warnings = errors.filter((e) => e.warning)
  const mixed = orders.some((o) => o.date !== orders[0].date)
  function change(p: Partial<Route>) {
    const next = { ...structuredClone(r), ...p }
    if (p.start != null) schedule(s, next)
    setProposal(false)
    set(next)
  }
  function suggest() {
    const next = suggestion(s, r)
    if (next) {
      set(next)
      setProposal(true)
    } else notify('No hay una combinación disponible. Revisa la flota, las franjas y la carga.', 'error')
  }
  function save(publish = false) {
    if (!r.name.trim() || !r.date || !Number.isFinite(r.start) || r.date < s.today) {
      notify('Revisa el nombre, la fecha y la hora de salida.', 'error')
      return
    }
    if (
      mutate(
        (d) => assign(d, r, publish),
        publish ? 'Ruta publicada al conductor' : 'Asignación guardada',
      )
    ) {
      onClose()
      go('/rutas/' + r.id)
    }
  }
  const drivers = s.drivers.filter((d) => !d.archived)
  return (
    <Modal
      title={
        edit.route
          ? 'Editar asignación · ' + r.id
          : orders.length > 1
            ? 'Crear ruta con ' + orders.length + ' servicios'
            : 'Asignar ' + orders[0]?.id
      }
      wide
      onClose={onClose}
    >
      <div className="assign-flow">
        <div className="assign-summary">
          <span>
            <strong>{r.name}</strong>
            <small>
              {num(r.km, 1)} km · {r.stops.length} paradas · Fin previsto {time(r.end + r.delay)}
              {r.end + r.delay >= 1440 ? ' (+1 día)' : ''}
            </small>
          </span>
          <Button onClick={suggest}>
            <Sparkles />
            Sugerir asignación
          </Button>
        </div>
        <div className="assign-schedule">
          <Field label="Nombre de la ruta">
            <input value={r.name} onChange={(e) => change({ name: e.target.value })} />
          </Field>
          <Field label="Fecha">
            <input
              type="date"
              min={s.today}
              value={r.date}
              onChange={(e) => change({ date: e.target.value })}
            />
          </Field>
          <Field label="Salida">
            <input
              type="time"
              value={Number.isFinite(r.start) ? time(r.start) : ''}
              onChange={(e) => change({ start: parseTime(e.target.value) })}
            />
          </Field>
        </div>
        {mixed && (
          <Notice tone="amber">
            Los servicios tienen fechas distintas. Al guardar pasarán todos al {dateLabel(r.date)}.
          </Notice>
        )}
        <div className="two-fields">
          <Pick
            label="Vehículo"
            value={r.vehicleId}
            items={s.vehicles.filter((v) => !v.archived && v.type !== 'trailer')}
            describe={(v) =>
              v.plate + ' · ' + kindLabel[v.type] + (v.status !== 'available' ? ' · Taller' : '')
            }
            onChange={(vehicle) =>
              change({
                vehicleId: vehicle.id,
                trailerId: vehicle.type === 'truck' ? r.trailerId : undefined,
                driverId: vehicle.driverId ?? r.driverId,
              })
            }
          />
          <Pick
            label="Conductor"
            value={r.driverId}
            items={drivers}
            describe={(d) => d.name + ' · ' + (d.carrier ?? d.license)}
            onChange={(driver) => change({ driverId: driver.id })}
          />
        </div>
        {v?.type === 'truck' && (
          <Pick
            label="Semirremolque"
            value={r.trailerId ?? ''}
            items={s.vehicles.filter((v) => v.type === 'trailer' && !v.archived)}
            describe={(v) => v.plate + ' · ' + v.pallets + ' palés · ' + v.equipment.join(', ')}
            onChange={(t) => change({ trailerId: t.id })}
          />
        )}
        <Load route={r} />
        {proposal && (
          <Notice tone="green">
            <b>Combinación disponible.</b> Permiso en vigor, equipo compatible y capacidad suficiente
            para {orders.length} {orders.length === 1 ? 'servicio' : 'servicios'}.{' '}
            {v?.driverId === r.driverId ? 'Conductor habitual del vehículo.' : ''}
          </Notice>
        )}
        {(r.vehicleId || r.driverId) &&
          hard.slice(0, 3).map((e, i) => (
            <Notice tone="red" key={i}>
              {e.message}
            </Notice>
          ))}
        {!!warnings.length && (
          <Notice tone="amber">
            {warnings[0].message}
            {warnings.length > 1
              ? ' Otras ' + (warnings.length - 1) + ' franjas también requieren revisión.'
              : ''}
          </Notice>
        )}
        {edit.route?.status === 'published' && (
          <Notice>
            Guardar sin publicar retirará esta ruta de la jornada hasta su nueva publicación.
          </Notice>
        )}
        <div className="actions justify-end">
          <Button onClick={onClose} variant="ghost">
            Cancelar
          </Button>
          <Button onClick={() => save()} disabled={!!hard.length}>
            <Check />
            Guardar asignación
          </Button>
          <Button variant="primary" onClick={() => save(true)} disabled={!!hard.length}>
            <Send />
            Guardar y publicar
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function Proposal({ selected, close }: { selected: Order[]; close: () => void }) {
  const { state: s, mutate, go } = useApp()
  const [result] = useState(() => smartPlan(s, selected))
  const { plans, grouped, before, after, unplaced } = result
  function save(publish: boolean) {
    if (
      mutate(
        (d) => applyPlan(d, plans, publish),
        plans.length + (publish ? ' rutas publicadas' : ' rutas asignadas'),
      )
    ) {
      close()
      go(plans.length === 1 ? '/rutas/' + plans[0].id : '/trafico?dia=' + plans[0].date)
    }
  }
  return (
    <Modal title="Propuesta de rutas" wide onClose={close}>
      <div className="assign-flow">
        <div className="proposal-delta">
          <span>
            Por separado<b>{num(before, 1)} km</b>
          </span>
          <ArrowRight size={17} />
          <span>
            En conjunto<b>{num(after, 1)} km</b>
          </span>
          <span>
            Se evitan<b>{num(Math.max(0, before - after), 1)} km</b>
          </span>
        </div>
        {plans.map((r, i) => {
          const v = requireItem(s.vehicles, r.vehicleId)
          return (
            <div key={r.id} className="proposal-item">
              <div className="flex items-center flex-wrap justify-between gap-2">
                <strong>{r.name}</strong>
                <Status tone="green">{utilization(s, r)} % de capacidad</Status>
              </div>
              <div>
                {requireItem(s.drivers, r.driverId).name} · {v.plate} · {num(r.km, 1)} km ·{' '}
                {time(r.start)} – {time(r.end)}
              </div>
              <div className="muted text-xs">{grouped[i].map((o) => o.id).join(' · ')}</div>
              <Load route={r} />
              <p>
                {grouped[i].length > 1
                  ? 'Recogidas próximas y entregas ordenadas por cercanía. '
                  : 'Servicio independiente. '}
                Permiso, peso y franjas compatibles. Sin solapes.
              </p>
            </div>
          )
        })}
        {!!unplaced.length && (
          <Notice tone="amber">
            {unplaced.map((o) => o.id).join(', ')} quedan pendientes por horario o capacidad. Se excluyen
            de la comparación.
          </Notice>
        )}
        {plans.length > 0 ? (
          <div className="actions justify-end">
            <Button onClick={() => save(false)}>Guardar sin publicar</Button>
            <Button variant="primary" onClick={() => save(true)}>
              <Send />
              Aplicar y publicar
            </Button>
          </div>
        ) : (
          <Empty
            title="Sin combinaciones compatibles"
            action={<Button onClick={close}>Revisar selección</Button>}
          />
        )}
      </div>
    </Modal>
  )
}

export function SelectOrders({
  onClose,
  submit,
  date,
}: {
  date?: string
  onClose: () => void
  submit: (orders: Order[]) => void
}) {
  const { state: s, go } = useApp()
  const [picked, pick] = useState<string[]>([])
  const [day, setDay] = useState(date ?? s.today)
  const orders = s.orders.filter(
    (o) => o.date === day && !o.archived && o.status === 'accepted' && !o.routeId,
  )
  return (
    <Modal title="Crear ruta" onClose={onClose}>
      <div className="assign-flow">
        <Field label="Día de servicio">
          <input
            type="date"
            value={day}
            min={s.today}
            onChange={(e) => {
              setDay(e.target.value)
              pick([])
            }}
          />
        </Field>
        <p className="muted">Selecciona las órdenes que recoge el mismo vehículo.</p>
        {orders.map((o) => (
          <label key={o.id} className="order-check" aria-label={'Seleccionar ' + o.id}>
            <input
              type="checkbox"
              checked={picked.includes(o.id)}
              onChange={(e) =>
                pick(e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id))
              }
            />
            <span>
              <strong>
                {o.origin.city} → {o.destination.city}
              </strong>
              <small>
                {o.id} · {time(o.pickup[0])} · {num(o.kg)} kg
              </small>
            </span>
          </label>
        ))}
        {!orders.length && <Empty title="No hay servicios sin asignar este día" />}
        <div className="actions justify-end">
          <Button onClick={() => go('/expediciones/nueva')}>
            <Plus />
            Nueva expedición
          </Button>
          <Button
            variant="primary"
            disabled={!picked.length}
            onClick={() => submit(orders.filter((o) => picked.includes(o.id)))}
          >
            Elegir equipo <ArrowRight />
          </Button>
        </div>
      </div>
    </Modal>
  )
}
