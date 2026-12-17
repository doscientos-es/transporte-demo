import { useState } from 'react'
import {
  CalendarClock,
  Check,
  ChevronRight,
  CircleAlert,
  Clock,
  ListChecks,
  MapPin,
  Search,
  Truck,
  Van,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, norm, num, time } from '@/core/format'
import { mapRoute } from '@/core/maps'
import type { Route, Stop } from '@/core/model'
import { nextStop, routeLabels, vehicleKm } from '@/core/planning'
import { RouteMap } from '@/geo'
import { Button, Empty, Status, type Tone } from '@/ui'
import { pending, routeStats, stopData } from './duty'
import { linkTo } from './navigation'

const routeTones: Record<Route['status'], Tone> = {
  draft: 'neutral',
  published: 'blue',
  active: 'green',
  blocked: 'red',
  done: 'neutral',
}
export const outcomeText = {
  done: 'Completada',
  failed: 'Fallida',
  partial: 'Parcial',
  rescheduled: 'Reprogramada',
  returned: 'Devuelta',
  cancelled: 'Cancelada',
}

export function dayOf(day: string, today: string) {
  return day === today
    ? 'Hoy'
    : day === addDays(today, 1)
      ? 'Mañana'
      : day === addDays(today, -1)
        ? 'Ayer'
        : dateLabel(day)
}

export function RunStatus({ route }: { route: Route }) {
  return <Status tone={routeTones[route.status]}>{routeLabels[route.status]}</Status>
}

export function DriverMap({
  route,
  stop,
  select,
}: {
  route: Route
  stop?: Stop
  select: (stop: Stop) => void
}) {
  const { state } = useApp()
  const run = mapRoute(state, route)
  return (
    <div className="dr-map">
      <RouteMap
        routes={[run]}
        focusId={route.id}
        selectedId={route.id}
        compact
        selectedStop={stop ? route.stops.findIndex((st) => st.id === stop.id) : undefined}
        onStop={(_, index) => {
          if (route.stops[index]) select(route.stops[index])
        }}
      />
    </div>
  )
}

export function Shipments({ routes, route }: { routes: Route[]; route?: Route }) {
  const { state, go, params } = useApp()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(15)
  const [period, setPeriod] = useState(params.get('ver') === 'historial' ? 'done' : 'open')
  const visible = routes.filter(
    (r) =>
      (period === 'all' || (period === 'done' ? r.status === 'done' : r.status !== 'done')) &&
      (!query ||
        norm(
          [
            r.id,
            r.name,
            r.date,
            ...r.stops.map((st) => {
              const { address } = stopData(state, r, st)
              return [st.orderId, address.street, address.name, address.city].join(' ')
            }),
          ].join(' '),
        ).includes(norm(query))),
  )
  if (period === 'done') visible.reverse()
  return (
    <div className="dr-page">
      <section className="dr-section">
        <div className="dr-search">
          <Search />
          <input
            placeholder="Ruta, envío, ciudad o dirección"
            aria-label="Buscar servicio"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </div>
        <div className="dr-filter-line">
          <strong>
            {num(visible.length)} {visible.length === 1 ? 'ruta' : 'rutas'}
          </strong>
          <select
            aria-label="Estado de la ruta"
            value={period}
            onChange={(e) => {
              setPeriod(e.currentTarget.value)
              setLimit(15)
            }}
          >
            <option value="open">Próximas y en curso</option>
            <option value="done">Historial</option>
            <option value="all">Todas las rutas</option>
          </select>
        </div>
        <div className="dr-list">
          {visible.slice(0, limit).map((r) => {
            const v = state.vehicles.find((v) => v.id === r.vehicleId)
            const Icon = v?.type === 'van' ? Van : Truck
            return (
              <button
                type="button"
                className="dr-row"
                key={r.id}
                onClick={() => go(linkTo(r.status === 'done' ? 'ruta' : 'inicio', r))}
              >
                <span className="dr-icon">
                  <Icon />
                </span>
                <span className="dr-row-main">
                  <strong>{r.name}</strong>
                  <small>
                    {r.id} · {v?.plate}
                  </small>
                  <small>
                    {dayOf(r.date, state.today)} · {time(r.start)}–{time(r.end + r.delay)} ·{' '}
                    {num(vehicleKm(r, r.vehicleId))} km
                  </small>
                </span>
                <span className="dr-row-end">
                  <RunStatus route={r} />
                  {r.id === route?.id && <small>Seleccionada</small>}
                </span>
                <ChevronRight className="dr-chevron" />
              </button>
            )
          })}
        </div>
        {visible.length > limit && (
          <Button onClick={() => setLimit((n) => n + 15)}>Ver más rutas</Button>
        )}
        {!visible.length && (
          <Empty
            title={query ? 'Sin coincidencias' : 'No hay rutas para esta vista'}
            action={
              <Button
                onClick={() => {
                  setPeriod('all')
                  setQuery('')
                }}
              >
                Ver todas
              </Button>
            }
          />
        )}
      </section>
    </div>
  )
}

export function RouteHeader({ route, van }: { route: Route; van: boolean }) {
  const { go, state } = useApp()
  const stats = routeStats(route)
  const progress = van && stats.total > 0 ? stats.total - stats.pending : stats.visited
  const total = van && stats.total > 0 ? stats.total : route.stops.length
  const active = nextStop(route)
  const index = active ? route.stops.indexOf(active) : -1
  const pickupsBefore = route.stops.slice(0, index).filter((st) => st.kind === 'pickup').length
  const number = active?.kind === 'dropoff' && van ? index - pickupsBefore + 1 : index + 1
  const unit = active?.kind === 'pickup' ? 'Recogida' : van ? 'Entrega' : 'Etapa'
  return (
    <div className="dr-heading">
      <div className="dr-run">
        <button
          type="button"
          className="dr-run-switch"
          aria-label={'Cambiar de ruta · ' + route.name}
          onClick={() => go(linkTo('servicios', route))}
        >
          <strong>{route.name}</strong>
          <ChevronRight />
        </button>
        {route.date !== state.today ? (
          <span className="dr-day">{dayOf(route.date, state.today)}</span>
        ) : (
          <RunStatus route={route} />
        )}
      </div>
      <div className="dr-progress-line">
        <span>
          {active
            ? unit + ' ' + number + (number <= total ? ' de ' + total : ' · Reintento')
            : 'Ruta terminada'}
        </span>
        <div className="dr-progress">
          <span style={{ width: Math.min(100, (progress * 100) / Math.max(1, total)) + '%' }} />
        </div>
        <span>
          {van ? stats.delivered + ' entregadas' : num(vehicleKm(route, route.vehicleId)) + ' km'}
        </span>
      </div>
    </div>
  )
}

function StopRow({
  route,
  stop,
  index,
  selected,
  open,
}: {
  route: Route
  stop: Stop
  index: number
  selected: boolean
  open: () => void
}) {
  const { state } = useApp()
  const { order, address, eta, window } = stopData(state, route, stop)
  const exception = !!stop.outcome && stop.outcome !== 'done'
  const late = pending(stop) && eta > window[1]
  const number =
    route.stops.filter((st) => st.kind === 'dropoff').length > 1
      ? route.stops.slice(0, index + 1).filter((st) => st.kind === 'dropoff').length
      : index + 1
  return (
    <button type="button" className={'dr-stop' + (selected ? ' dr-selected' : '')} onClick={open}>
      <span className={'dr-number' + (exception ? ' is-alert' : !pending(stop) ? ' is-ok' : '')}>
        {exception ? (
          <CircleAlert />
        ) : stop.outcome === 'done' ? (
          <Check />
        ) : stop.kind === 'pickup' && number === 0 ? (
          <MapPin />
        ) : (
          number
        )}
      </span>
      <span className="dr-row-main">
        <strong>{address.name}</strong>
        <small>
          {address.street} · {address.city}
        </small>
        <small>
          {stop.kind === 'pickup' ? 'Recogida' : 'Entrega'} · {order.id}
        </small>
      </span>
      <span className="dr-row-end">
        <strong>{time(stop.completedAt ?? eta)}</strong>
        <small className={exception || late ? 'dr-red' : ''}>
          {stop.outcome
            ? outcomeText[stop.outcome]
            : stop.arrivedAt != null
              ? 'En destino'
              : late
                ? 'Con retraso'
                : selected
                  ? 'Siguiente'
                  : 'Prevista'}
        </small>
      </span>
      <ChevronRight className="dr-chevron" />
    </button>
  )
}

export function StopList({ route, open }: { route: Route; open: (stop: Stop) => void }) {
  const { state } = useApp()
  const [filter, setFilter] = useState(route.status === 'active' ? 'pending' : 'all')
  const [query, setQuery] = useState('')
  const included = route.stops.flatMap((stop, index) => {
    if ((filter === 'pending' && !pending(stop)) || (filter === 'visited' && pending(stop))) return []
    const { order, address } = stopData(state, route, stop)
    return norm(
      [order.id, order.goods, address.name, address.city, address.street, address.contact].join(' '),
    ).includes(norm(query))
      ? [{ stop, index }]
      : []
  })
  const next = nextStop(route)
  return (
    <section className="dr-stops">
      {route.stops.length > 5 ? (
        <div className="dr-controls">
          <div className="dr-search">
            <Search />
            <input
              aria-label="Buscar parada"
              placeholder="Dirección, envío o destinatario"
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
          </div>
          <div className="dr-filter-line">
            <strong>
              {included.length} {included.length === 1 ? 'parada' : 'paradas'}
            </strong>
            <select
              value={filter}
              aria-label="Estado de las paradas"
              onChange={(e) => setFilter(e.currentTarget.value)}
            >
              <option value="pending">Pendientes</option>
              <option value="visited">Visitadas</option>
              <option value="all">Todas</option>
            </select>
          </div>
        </div>
      ) : (
        <h2 className="dr-list-title">
          <ListChecks />
          Paradas
        </h2>
      )}
      {included.map(({ stop, index }) => (
        <StopRow
          key={stop.id}
          route={route}
          stop={stop}
          index={index}
          selected={next === stop}
          open={() => open(stop)}
        />
      ))}
      {!included.length && (
        <Empty
          title="Sin paradas para este filtro"
          action={
            <Button
              onClick={() => {
                setFilter('all')
                setQuery('')
              }}
            >
              Ver todas
            </Button>
          }
        />
      )}
    </section>
  )
}

export function RoutePage({
  route,
  van,
  open,
}: {
  route: Route
  van: boolean
  open: (stop: Stop) => void
}) {
  const { state, go } = useApp()
  const vehicle = state.vehicles.find((v) => v.id === route.vehicleId)
  const trailer = state.vehicles.find((v) => v.id === route.trailerId)
  return (
    <div className="dr-route-page">
      <div className="dr-route-overview">
        <RouteHeader route={route} van={van} />
        <DriverMap route={route} stop={nextStop(route)} select={open} />
        <div className="dr-route-metadata">
          <div className="dr-line">
            <CalendarClock />
            {dateLabel(route.date)} · {time(route.start)}–{time(route.end + route.delay)}
          </div>
          <div className="dr-line">
            <Truck />
            {vehicle?.plate}
            {trailer && ' · ' + trailer.plate}
          </div>
          <div className="dr-line">
            <Clock />
            {num(vehicleKm(route, route.vehicleId))} km · Llegada final{' '}
            {time(route.endedAt ?? route.end + route.delay)}
          </div>
          {nextStop(route) && route.date === state.today && (
            <Button onClick={() => go(linkTo('inicio', route))}>Ir a la próxima parada</Button>
          )}
        </div>
      </div>
      <StopList route={route} open={open} />
    </div>
  )
}
