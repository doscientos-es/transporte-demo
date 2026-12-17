import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, UserRoundMinus } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, dayDiff, norm } from '@/core/format'
import type { Driver, State } from '@/core/model'
import { readyDriver, readyVehicle } from '@/core/planning'
import { Button, Empty, Field, IconButton, Modal, Notice, Panel, Row } from '@/ui'
import {
  absenceBlock,
  addAbsence,
  baseName,
  isVehicle,
  rangeLabel,
  recordPath,
  resourceName,
  routeUses,
  type Resource,
} from './domain'
import { Footer } from './editor'
import { AssetLabel, PersonLabel, TripLabel, planningPath, routeTime, useAccess } from './parts'

type DaySelection = { item: Resource; date: string }
export function AbsenceForm({ driver, day, close }: { driver: Driver; day: string; close: () => void }) {
  const { mutate, state: s, go } = useApp()
  const access = useAccess()
  const [reason, setReason] = useState('Vacaciones')
  const [detail, describe] = useState('')
  const [start, from] = useState(day)
  const [end, until] = useState(day)
  const absence = { start, end, reason: reason === 'Otra ausencia' ? detail : reason }
  const error = absenceBlock(s, driver, absence)
  const conflicts = s.routes.filter(
    (r) => r.driverId === driver.id && r.status !== 'done' && r.date >= start && r.date <= end,
  )
  function save(e: FormEvent) {
    e.preventDefault()
    if (mutate((draft) => addAbsence(draft, driver.id, absence), 'Ausencia registrada · ' + driver.name))
      close()
  }
  return (
    <Modal title="Registrar ausencia" onClose={close}>
      <form className="rf-form" onSubmit={save}>
        <PersonLabel item={driver} />
        <Field label="Motivo">
          <select value={reason} onChange={(e) => setReason(e.currentTarget.value)}>
            <option>Vacaciones</option>
            <option>Descanso</option>
            <option>Permiso</option>
            <option>Baja</option>
            <option>Formación</option>
            <option>Otra ausencia</option>
          </select>
        </Field>
        {reason === 'Otra ausencia' && (
          <Field label="Describe el motivo">
            <input
              value={detail}
              required
              maxLength={70}
              onChange={(e) => describe(e.currentTarget.value)}
            />
          </Field>
        )}
        <div className="rf-columns">
          <Field label="Desde">
            <input
              type="date"
              min={s.today}
              value={start}
              onChange={(e) => {
                from(e.currentTarget.value)
                if (end < e.currentTarget.value) until(e.currentTarget.value)
              }}
              required
            />
          </Field>
          <Field label="Hasta">
            <input
              type="date"
              min={start}
              value={end}
              onChange={(e) => until(e.currentTarget.value)}
              required
            />
          </Field>
        </div>
        {error ? (
          <Notice tone="amber">
            {error}
            {access.planning &&
              conflicts.map((r) => (
                <button
                  type="button"
                  className="link ml-2"
                  key={r.id}
                  onClick={() => go('/rutas/' + r.id)}
                >
                  Ver {r.id}
                </button>
              ))}
          </Notice>
        ) : (
          <p className="muted">
            {dayDiff(end, start) + 1 === 1
              ? 'Un día sin disponibilidad'
              : dayDiff(end, start) + 1 + ' días sin disponibilidad'}{' '}
            · Vuelve el {dateLabel(addDays(end, 1), true)}
          </p>
        )}
        <Footer close={close} action="Guardar ausencia" disabled={!!error} />
      </form>
    </Modal>
  )
}

function perDay(s: State, item: Resource, date: string) {
  const routes = s.routes
    .filter((r) => r.date === date && routeUses(r, item.id))
    .sort((a, b) => a.start - b.start)
  const absence = !isVehicle(item) && item.absences.find((a) => a.start <= date && a.end >= date)
  const available = isVehicle(item) ? readyVehicle(item, date) : readyDriver(item, date, 'van')
  const state =
    isVehicle(item) && item.status !== 'available'
      ? item.status === 'workshop'
        ? 'Taller'
        : 'Avería'
      : 'Doc. vencida'
  if (absence) return { routes, absence, text: absence.reason, tone: 'away' }
  if (routes.length)
    return {
      routes,
      absence: false as const,
      text: routes[0].id + (routes.length > 1 ? ' +' + (routes.length - 1) : ''),
      tone: routes[0].status,
    }
  if (date < s.today) return { routes, absence: false as const, text: '—', tone: 'old' }
  return {
    routes,
    absence: false as const,
    text: available ? 'Libre' : state,
    tone: available ? 'free' : 'blocked',
  }
}

function DayDialog({
  selection,
  close,
  absence,
  detail,
}: {
  selection: DaySelection
  close: () => void
  absence: () => void
  detail: boolean
}) {
  const { item, date } = selection
  const { state: s, go } = useApp()
  const access = useAccess()
  const info = perDay(s, item, date)
  return (
    <Modal title={dateLabel(date, true) + ' · ' + resourceName(item)} onClose={close}>
      <div className="rf-form">
        {info.absence && (
          <Notice tone="amber">
            {info.absence.reason} · {rangeLabel(info.absence)}
          </Notice>
        )}
        {info.routes.length > 0 ? (
          <div className="panel">
            {info.routes.map((r) => (
              <Row
                key={r.id}
                title={r.id + ' · ' + r.name}
                info={routeTime(r)}
                end={<TripLabel route={r} />}
                icon={<Clock3 size={16} />}
                onClick={
                  access.planning
                    ? () => go('/rutas/' + r.id)
                    : r.stops[0]
                      ? () => go('/expediciones/' + r.stops[0].orderId)
                      : undefined
                }
              />
            ))}
          </div>
        ) : (
          !info.absence && (
            <Notice tone={info.tone === 'blocked' ? 'amber' : 'blue'}>
              {info.tone === 'blocked' ? info.text : 'Sin rutas asignadas para este día.'}
            </Notice>
          )
        )}
        <div className="actions">
          {!detail && <Button onClick={() => go(recordPath(item))}>Abrir ficha</Button>}
          {access.planning && info.tone === 'free' && !isVehicle(item) && (
            <Button onClick={absence}>
              <UserRoundMinus />
              Registrar ausencia
            </Button>
          )}
          {date === s.today &&
            info.tone === 'free' &&
            access.planning &&
            !(isVehicle(item) && item.type === 'trailer') && (
              <Button variant="primary" onClick={() => go(planningPath(item))}>
                <Plus />
                Asignar servicio
              </Button>
            )}
        </div>
      </div>
    </Modal>
  )
}

const week = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
export function Agenda({
  items,
  fleet,
  detail = false,
}: {
  items: Resource[]
  fleet: boolean
  detail?: boolean
}) {
  const { state: s, go } = useApp()
  const [date, setDate] = useState(s.today)
  const [query, search] = useState('')
  const [view, choose] = useState<DaySelection>()
  const [absence, request] = useState(false)
  const visible = items.filter((item) =>
    norm(
      [resourceName(item), baseName(s, item.base), isVehicle(item) ? item.model : item.carrier].join(
        ' ',
      ),
    ).includes(norm(query)),
  )
  const start = addDays(date, -((new Date(date).getUTCDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const scroller = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const area = scroller.current
    if (!area) return
    const current = area.querySelector<HTMLElement>('th[aria-current="date"]')
    if (!current) {
      area.scrollLeft = 0
      return
    }
    const fixed = area.querySelector<HTMLElement>('th[scope="row"]')?.offsetWidth ?? 0
    const relative =
      current.getBoundingClientRect().left - area.getBoundingClientRect().left + area.scrollLeft
    area.scrollLeft = Math.max(0, relative - fixed)
  }, [start, s.today, visible.length])
  const close = () => {
    choose(undefined)
    request(false)
  }
  return (
    <>
      <Panel
        title={
          <span className="rf-row">
            <CalendarDays size={17} />
            {dateLabel(start)} – {dateLabel(days[6], true)}
          </span>
        }
        action={
          <div className="actions rf-dates">
            <IconButton label="Semana anterior" onClick={() => setDate(addDays(start, -7))}>
              <ChevronLeft />
            </IconButton>
            <Button onClick={() => setDate(s.today)}>Hoy</Button>
            <IconButton label="Semana siguiente" onClick={() => setDate(addDays(start, 7))}>
              <ChevronRight />
            </IconButton>
          </div>
        }
        className="rf-week"
      >
        {!detail && (
          <div className="rf-pad">
            <input
              type="search"
              aria-label="Buscar en el calendario"
              placeholder={fleet ? 'Matrícula, modelo o base…' : 'Nombre, transportista o base…'}
              value={query}
              onChange={(e) => search(e.currentTarget.value)}
            />
          </div>
        )}
        {visible.length ? (
          <section className="rf-schedule" aria-label="Calendario semanal" ref={scroller}>
            <table className={detail ? 'rf-days rf-mini' : 'rf-days'}>
              <thead>
                <tr>
                  {!detail && <th scope="col">{fleet ? 'Vehículo' : 'Conductor'}</th>}
                  {days.map((day, i) => (
                    <th
                      key={day}
                      scope="col"
                      aria-current={day === s.today ? 'date' : undefined}
                      className={day === s.today ? 'rf-today' : ''}
                    >
                      {week[(i + 1) % 7]} {Number(day.slice(-2))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id}>
                    {!detail && (
                      <th scope="row">
                        <button type="button" onClick={() => go(recordPath(item))}>
                          {isVehicle(item) ? <AssetLabel item={item} /> : <PersonLabel item={item} />}
                        </button>
                      </th>
                    )}
                    {days.map((date) => {
                      const info = perDay(s, item, date)
                      return (
                        <td key={date} className={date === s.today ? 'rf-today' : ''}>
                          <button
                            type="button"
                            className={'rf-day rf-day-' + info.tone}
                            aria-label={[resourceName(item), dateLabel(date), info.text].join(' · ')}
                            onClick={() => choose({ item, date })}
                          >
                            <span>{info.text}</span>
                            {info.routes[0] && <small>{routeTime(info.routes[0])}</small>}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <Empty
            title="Sin coincidencias"
            action={<Button onClick={() => search('')}>Quitar búsqueda</Button>}
          />
        )}
      </Panel>
      {view &&
        (absence && !isVehicle(view.item) ? (
          <AbsenceForm driver={view.item} day={view.date} close={close} />
        ) : (
          <DayDialog selection={view} close={close} detail={detail} absence={() => request(true)} />
        ))}
    </>
  )
}
