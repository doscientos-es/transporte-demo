import { useState, type DragEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Map as MapIcon,
  ChevronRight,
  Plus,
  Truck,
  UserRound,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, kindLabel, num, time } from '@/core/format'
import { isAway, readyVehicle, requireItem, routeLabels, routeOrders } from '@/core/planning'
import type { Order, Route } from '@/core/model'
import { Avatar, IconButton, Tabs } from '@/ui'
import './calendar.css'
import { journey, useBack } from '@/orders/shared'
import { driverName, period, plate, progress } from './routeView'
import type { Editor } from './Assign'

export function weekOf(date: string) {
  const first = addDays(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}
export type PlanProps = { rows: Route[]; date: string; edit: (draft: Editor) => void; pending: Order[] }
const canMove = (r: Route) => ['draft', 'published'].includes(r.status)
function start(e: DragEvent, id: string) {
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', id)
}
function dragOver(e: DragEvent) {
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
}
function WeekEvent({ r }: { r: Route }) {
  const { state: s, go } = useApp()
  const { detail } = useBack()
  return (
    <button
      type="button"
      className={'plan-item flow-' + r.status}
      onClick={() => go(detail('/rutas/' + r.id))}
      draggable={canMove(r)}
      onDragStart={(e) => start(e, r.id)}
    >
      <span>{period(r)}</span>
      <strong>{r.name}</strong>
      <span>{driverName(s, r)}</span>
      <span>
        {plate(s, r)} · {r.id}
      </span>
    </button>
  )
}
export function Week({
  rows,
  date,
  pending,
  edit,
  create,
  show,
}: { create: (day: string) => void; show: (day: string, view: string) => void } & PlanProps) {
  const { state: s } = useApp()
  const days = weekOf(date)
  return (
    <div className="calendar-scroll panel">
      <div className="week-heading">
        <CalendarDays size={16} />{' '}
        <strong>
          {dateLabel(days[0])} – {dateLabel(days[6], true)}
        </strong>
        <span>
          {' '}
          {rows.length} rutas · {num(rows.reduce((n, r) => n + r.km, 0))} km
        </span>
      </div>
      <nav className="week-rail" aria-label="Día de la semana">
        {days.map((day) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === date}
            aria-label={dateLabel(day, true)}
            aria-current={day === s.today ? 'date' : undefined}
            onClick={() => show(day, 'calendario')}
          >
            {new Date(day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short' })}
            <b>{Number(day.slice(-2))}</b>
          </button>
        ))}
      </nav>
      <div className="calendar-grid">
        {days.map((day) => {
          const routes = rows.filter((r) => r.date === day)
          const loose = pending.filter((o) => o.date === day)
          return (
            <div
              key={day}
              data-selected={day === date}
              data-today={day === s.today}
              className="calendar-day"
              onDragOver={dragOver}
              onDrop={(e) => {
                e.preventDefault()
                const route = rows.find((r) => r.id === e.dataTransfer.getData('text/plain'))
                if (route && canMove(route) && day >= s.today && route.date !== day)
                  edit({ route, date: day })
              }}
            >
              <div>
                <button type="button" className="day-label" onClick={() => show(day, 'mapa')}>
                  <span>
                    {new Date(day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short' })}
                  </span>
                  <b>{Number(day.slice(-2))}</b>
                  <span className="day-open">
                    <MapIcon size={16} />
                    Ver día en el mapa
                  </span>
                </button>
                {day >= s.today && (
                  <IconButton label={'Crear ruta el ' + dateLabel(day)} onClick={() => create(day)}>
                    <Plus />
                  </IconButton>
                )}
              </div>
              <div className="calendar-slots">
                {loose.length > 0 && (
                  <button type="button" className="loose-label" onClick={() => show(day, 'pendientes')}>
                    {loose.length} sin asignar
                    <ChevronRight size={14} />
                  </button>
                )}
                {routes.map((r) => (
                  <WeekEvent key={r.id} r={r} />
                ))}
                {!routes.length && !loose.length && (
                  <p className="muted text-xs py-2 text-center">Sin actividad</p>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function Timeline({ rows, date, edit, pending }: PlanProps) {
  const { state: s, go, params } = useApp()
  const { detail } = useBack()
  const [group, change] = useState(params.get('vehiculo') ? 'vehicle' : 'driver')
  const [all, setAll] = useState(false)
  const driver = group === 'driver'
  const fleet = driver
    ? s.drivers
        .filter((d) => !d.archived)
        .map((d) => ({ id: d.id, name: d.name, info: d.license, unavailable: isAway(d, date) }))
    : s.vehicles
        .filter((v) => !v.archived && v.type !== 'trailer')
        .map((v) => ({
          id: v.id,
          name: v.plate,
          info: kindLabel[v.type],
          unavailable: !readyVehicle(v, date),
        }))
  const list = fleet
    .map((f) => ({ ...f, items: rows.filter((r) => (driver ? r.driverId : r.vehicleId) === f.id) }))
    .filter((f) => all || f.items.length)
    .sort(
      (a, b) => b.items.length - a.items.length || (a.items[0]?.start ?? 0) - (b.items[0]?.start ?? 0),
    )
  const from = Math.min(6, Math.floor(Math.min(...rows.map((r) => r.start)) / 60))
  const to = Math.max(22, Math.ceil(Math.max(...rows.map((r) => r.end + r.delay)) / 60))
  const hours = Array.from({ length: Math.min(48, to - from) }, (_, i) => i + from)
  const pos = (n: number) => Math.max(0, Math.min(100, ((n / 60 - from) * 100) / hours.length))
  const today = date === s.today && pos(s.now) > 0 && pos(s.now) < 100
  return (
    <section className="panel timeline-panel">
      <div className="panel-title">
        <Tabs
          active={group}
          onChange={change}
          items={[
            [
              'driver',
              <>
                <UserRound />
                Conductores
              </>,
            ],
            [
              'vehicle',
              <>
                <Truck />
                Vehículos
              </>,
            ],
          ]}
        />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Incluir libres y bajas
        </label>
      </div>
      {pending.length > 0 && (
        <div className="timeline-loose">
          <b>Sin asignar</b>
          {pending.map((o) => (
            <button
              type="button"
              key={o.id}
              draggable
              onDragStart={(e) => start(e, o.id)}
              onClick={() => edit({ orders: [o] })}
            >
              {time(o.pickup[0])} · {o.id} · {journey(o)}
              <ArrowRight size={14} />
            </button>
          ))}
        </div>
      )}
      <div className="time-scroll">
        <div
          className="time-inner"
          style={{ minWidth: 'var(--agenda-width, ' + (hours.length * 68 + 174) + 'px)' }}
        >
          <div className="time-line time-scale">
            <span>{dateLabel(date, true)}</span>
            <div>
              {hours.map((hour) => (
                <span key={hour}>{time(hour * 60)}</span>
              ))}
            </div>
          </div>
          {list.map((f) => (
            <div key={f.id} className="time-line">
              <button
                type="button"
                onClick={() => go(detail((driver ? '/conductores/' : '/flota/') + f.id))}
              >
                {driver ? <Avatar name={f.name} size={29} /> : <Truck className="muted" size={18} />}
                <span>
                  {f.name}
                  <small>{f.unavailable ? 'No disponible' : f.info}</small>
                </span>
              </button>
              <div
                className="time-track"
                data-off={f.unavailable}
                style={{ backgroundSize: 100 / hours.length + '% 100%' }}
                onDragOver={dragOver}
                onDrop={(e) => {
                  e.preventDefault()
                  const key = e.dataTransfer.getData('text/plain')
                  const route = rows.find((r) => r.id === key && canMove(r))
                  const order = pending.find((o) => o.id === key)
                  if (!route && !order) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const start = Math.min(
                    1425,
                    Math.max(
                      0,
                      Math.round((((e.clientX - rect.x) / rect.width) * hours.length + from) * 4) * 15,
                    ),
                  )
                  edit({
                    route,
                    orders: order ? [order] : undefined,
                    driver: driver ? f.id : undefined,
                    vehicle: driver ? undefined : f.id,
                    start,
                  })
                }}
              >
                {f.items.map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    className={'plan-item flow-' + r.status}
                    style={{
                      left: pos(r.start) + '%',
                      width: Math.max(0.6, pos(r.end + r.delay) - pos(r.start)) + '%',
                    }}
                    title={r.name + ' · ' + period(r) + ' · ' + routeLabels[r.status]}
                    draggable={canMove(r)}
                    onDragStart={(e) => start(e, r.id)}
                    onClick={() => go(detail('/rutas/' + r.id))}
                  >
                    <strong>{r.name}</strong>
                    <span>
                      {period(r)} · {driver ? plate(s, r) : driverName(s, r)}
                    </span>
                    <span className="agenda-status">
                      {routeLabels[r.status]} · {r.id}
                    </span>
                  </button>
                ))}
                {!f.items.length && (
                  <span className="agenda-empty">{f.unavailable ? 'Sin servicio' : 'Sin rutas'}</span>
                )}
                {today && <i style={{ left: pos(s.now) + '%' }} />}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="agenda-instructions muted text-xs px-4 py-3">
        Arrastra una ruta sin iniciar o un servicio pendiente a una franja. Revisa los cambios antes de
        guardar.
      </p>
    </section>
  )
}

export function Board({ rows, pending, edit }: PlanProps) {
  const { state: s, go } = useApp()
  const { detail } = useBack()
  const columns = (['draft', 'published', 'active', 'blocked', 'done'] as const).filter(
    (st) => st !== 'blocked' || rows.some((r) => r.status === 'blocked'),
  )
  return (
    <div className="dispatch-board">
      <section className="board-col">
        <h2>
          Sin asignar <span>{pending.length}</span>
        </h2>
        {pending.map((o) => (
          <button type="button" key={o.id} className="panel" onClick={() => edit({ orders: [o] })}>
            <span>
              {o.id} <ArrowUpRight size={14} />
            </span>
            <strong>{journey(o)}</strong>
            <span>
              {kindLabel[o.vehicleType]} · {time(o.pickup[0])}
            </span>
          </button>
        ))}
      </section>
      {columns.map((st) => {
        const items = rows.filter((r) => r.status === st)
        return (
          <section key={st} className={'board-col flow-' + st}>
            <h2>
              {routeLabels[st]} <span>{items.length}</span>
            </h2>
            {items.map((r) => (
              <button
                type="button"
                key={r.id}
                className="panel"
                onClick={() => go(detail('/rutas/' + r.id))}
              >
                <span>
                  {r.id} · {period(r)} <ArrowUpRight size={14} />
                </span>
                <strong>{r.name}</strong>
                <span>{driverName(s, r)}</span>
                <span>
                  <Truck size={14} />
                  {requireItem(s.vehicles, r.vehicleId).plate} · {routeOrders(s, r).length} env.
                </span>
                <span>{progress(r)} paradas</span>
              </button>
            ))}
          </section>
        )
      })}
    </div>
  )
}
