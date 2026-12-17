import { useState } from 'react'
import {
  CalendarDays,
  ChevronRight,
  Clock3,
  Coffee,
  FileCheck2,
  FileText,
  Flag,
  History,
  IdCard,
  Presentation,
  ReceiptText,
  Search,
  Truck,
  UsersRound,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { documentAllowed } from '@/finance/library'
import { dateLabel, money, norm, num, time } from '@/core/format'
import type { Route } from '@/core/model'
import { Avatar, Button, Empty, Status } from '@/ui'
import { breakMinutes, currentShift, duration, ongoingBreak, routesForDriver } from './duty'
import { docLink, linkTo } from './navigation'
import { EndShift, PauseDialog } from './shift-dialogs'

export function Account({ route }: { route?: Route }) {
  const { session, state, go, profiles, present } = useApp()
  const [dialog, setDialog] = useState<'pause' | 'end'>()
  const [count, setCount] = useState(5)
  const driver = state.drivers.find((d) => d.id === session.driverId)
  const shift = currentShift(state, session.driverId ?? '')
  const history = state.shifts
    .filter((s) => s.driverId === session.driverId && s.end != null)
    .sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start)
  const close = () => setDialog(undefined)
  return (
    <div className="dr-page">
      <section className="dr-section">
        <div className="dr-line">
          <Avatar name={session.name} size={48} />
          <div>
            <h2>{session.name}</h2>
            <p className="muted">
              {driver?.carrier ?? 'Tramo Logística'} · Permiso {driver?.license}
            </p>
          </div>
        </div>
        {shift ? (
          <>
            <div className="dr-between">
              <Status tone={ongoingBreak(shift) ? 'amber' : 'green'}>
                {ongoingBreak(shift) ? 'En pausa' : 'Jornada iniciada'}
              </Status>
              <strong>Desde las {time(shift.start)}</strong>
            </div>
            <dl className="dr-info">
              <div>
                <dt>Vehículo</dt>
                <dd>{state.vehicles.find((v) => v.id === shift.vehicleId)?.plate}</dd>
              </div>
              <div>
                <dt>Lectura inicial</dt>
                <dd>{num(shift.odometer)} km</dd>
              </div>
              <div>
                <dt>Pausas</dt>
                <dd>{duration(breakMinutes(shift, state.now))}</dd>
              </div>
            </dl>
            <details className="dr-disclosure">
              <summary>Revisión de salida</summary>
              {shift.checklist.map((item) => (
                <p key={item}>{item}</p>
              ))}
            </details>
            <Button onClick={() => setDialog('pause')}>
              <Coffee />
              {ongoingBreak(shift) ? 'Finalizar pausa' : 'Hacer una pausa'}
            </Button>
            {!ongoingBreak(shift) && (
              <Button onClick={() => setDialog('end')}>
                <Flag />
                Finalizar jornada
              </Button>
            )}
          </>
        ) : (
          <p className="muted">Sin jornada abierta</p>
        )}
      </section>
      <div className="dr-section dr-account-links">
        <button type="button" className="dr-row" onClick={() => go(linkTo('servicios', route))}>
          <CalendarDays />
          Mis servicios
          <ChevronRight className="dr-push" />
        </button>
        <button
          type="button"
          className="dr-row"
          onClick={() => go(linkTo('servicios', route, undefined, { ver: 'historial' }))}
        >
          <History />
          Historial de rutas
          <ChevronRight className="dr-push" />
        </button>
        <button type="button" className="dr-row" onClick={profiles}>
          <UsersRound />
          Cambiar perfil
          <ChevronRight className="dr-push" />
        </button>
        <button type="button" className="dr-row" onClick={present}>
          <Presentation />
          Presentación
          <ChevronRight className="dr-push" />
        </button>
      </div>
      {!!history.length && (
        <section className="dr-section">
          <h2>Jornadas anteriores</h2>
          <div className="dr-list">
            {history.slice(0, count).map((s, i) => (
              <div className="dr-row" key={s.date + '-' + i}>
                <Clock3 />
                <span className="dr-row-main">
                  <strong>{dateLabel(s.date, true)}</strong>
                  <small>
                    {time(s.start)}–{time(s.end ?? s.start)}
                  </small>
                </span>
                <span className="dr-row-end">
                  <strong>
                    {s.endOdometer != null
                      ? num(s.endOdometer - s.odometer) + ' km'
                      : duration((s.end ?? s.start) - s.start)}
                  </strong>
                  <small>{state.vehicles.find((v) => v.id === s.vehicleId)?.plate}</small>
                </span>
              </div>
            ))}
          </div>
          {count < history.length && (
            <Button onClick={() => setCount((n) => n + 10)}>Ver más jornadas</Button>
          )}
        </section>
      )}
      {dialog === 'pause' && shift && <PauseDialog shift={shift} close={close} />}
      {dialog === 'end' && shift && <EndShift shift={shift} close={close} />}
    </div>
  )
}

type Doc = { type: string; id: string; text: string; info: string; icon: typeof FileText }

export function Documents({ route }: { route?: Route }) {
  const { state, session, go } = useApp()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const runs = routesForDriver(state, session.driverId ?? '')
  const selected = runs.find((r) => r.id === route?.id)
  const options: Doc[] = []
  if (session.driverId)
    options.push({
      type: 'conductor',
      id: session.driverId,
      text: 'Mi documentación',
      info: session.name,
      icon: IdCard,
    })
  for (const id of [selected?.vehicleId, selected?.trailerId]) {
    const v = state.vehicles.find((item) => item.id === id)
    if (v) options.push({ type: 'vehiculo', id: v.id, text: v.plate, info: v.model, icon: Truck })
  }
  if (selected) {
    for (const id of new Set(selected.stops.map((st) => st.orderId))) {
      const order = state.orders.find((o) => o.id === id)
      if (!order || !documentAllowed(state, session, 'orden', id)) continue
      const info = id + ' · ' + order.destination.name
      const foreign = order.origin.country !== order.destination.country
      if (order.proofs.some((p) => p.driverId === session.driverId && p.routeId === selected.id))
        options.push({ type: 'pod', id, text: 'Justificante de entrega', info, icon: FileCheck2 })
      options.push(
        { type: 'albaran', id, text: 'Albarán', info, icon: FileText },
        {
          type: foreign ? 'cmr' : 'carta',
          id,
          text: foreign ? 'CMR' : 'Carta de porte',
          info,
          icon: FileText,
        },
        { type: 'orden', id, text: 'Orden de transporte', info, icon: FileText },
      )
    }
    for (const expense of state.expenses.filter(
      (e) => e.driverId === session.driverId && e.routeId === selected.id,
    ))
      options.push({
        type: 'ticket',
        id: expense.id,
        text: 'Ticket · ' + expense.category,
        info: expense.description + ' · ' + money(expense.amount),
        icon: ReceiptText,
      })
  }
  const visible = options.filter(
    (d) => (!kind || d.type === kind) && norm([d.id, d.text, d.info].join(' ')).includes(norm(query)),
  )
  return (
    <div className="dr-page">
      <div className="dr-section">
        {selected && (
          <label className="dr-stack">
            Ruta
            <select
              value={selected.id}
              onChange={(e) => {
                const next = runs.find((r) => r.id === e.currentTarget.value)
                if (next) go(linkTo('documentos', next))
              }}
            >
              {runs
                .slice()
                .reverse()
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {r.name} · {dateLabel(r.date)}
                  </option>
                ))}
            </select>
          </label>
        )}
        <div className="dr-search">
          <Search />
          <input
            placeholder="Buscar documento o envío"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            aria-label="Buscar documentos"
          />
        </div>
        <div className="dr-filter-line">
          <strong>
            {visible.length} {visible.length === 1 ? 'documento' : 'documentos'}
          </strong>
          <select
            aria-label="Tipo de documento"
            value={kind}
            onChange={(e) => setKind(e.currentTarget.value)}
          >
            <option value="">Todos los tipos</option>
            {[
              ['pod', 'Justificantes'],
              ['albaran', 'Albaranes'],
              ['orden', 'Órdenes'],
              ['carta', 'Cartas de porte'],
              ['cmr', 'CMR'],
              ['vehiculo', 'Vehículo'],
              ['conductor', 'Conductor'],
              ['ticket', 'Tickets'],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="dr-list">
          {visible.map(({ type, id, text, info, icon: Icon }) => (
            <button
              type="button"
              key={type + id}
              className="dr-row"
              onClick={() => go(docLink(type, id, linkTo('documentos', selected)))}
            >
              <span className="dr-icon">
                <Icon />
              </span>
              <span className="dr-row-main">
                <strong>{text}</strong>
                <small>{info}</small>
              </span>
              <ChevronRight className="dr-chevron" />
            </button>
          ))}
        </div>
        {!visible.length && (
          <Empty
            title="Sin documentos para este filtro"
            action={
              <Button
                onClick={() => {
                  setKind('')
                  setQuery('')
                }}
              >
                Ver todos
              </Button>
            }
          />
        )}
      </div>
    </div>
  )
}
