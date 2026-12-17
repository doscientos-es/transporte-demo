import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Crosshair,
  MapPin,
  Send,
  Smartphone,
  TriangleAlert,
  Truck,
} from 'lucide-react'
import type { Route, State } from '@/core/model'
import { useApp } from '@/core/app'
import {
  etaOf,
  lateBy,
  nextStop,
  publishRoute,
  requireItem,
  routeLabels,
  routeOrders,
  unfinished,
} from '@/core/planning'
import { kindLabel, norm, num, place, time } from '@/core/format'
import { mapRoute } from '@/core/maps'
import { RouteMap } from '@/geo'
import { useBack } from '@/orders/shared'
import { Avatar, Button, IconButton, Row, Status } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import { utilization } from '@/core/dispatch'

const tones = {
  draft: 'neutral',
  published: 'blue',
  active: 'blue',
  blocked: 'red',
  done: 'green',
} as const
export const driverName = (s: State, r: Route) => requireItem(s.drivers, r.driverId).name
export const plate = (s: State, r: Route) => requireItem(s.vehicles, r.vehicleId).plate
export const period = (r: Route) =>
  time(r.startedAt ?? r.start) +
  ' – ' +
  time(r.endedAt ?? r.end + r.delay) +
  ((r.endedAt ?? r.end + r.delay) >= 1440 ? ' (+1)' : '')
export const progress = (r: Route) =>
  r.stops.filter((st) => !unfinished(st)).length + ' / ' + r.stops.length
export function pendingIssue(s: State, r: Route) {
  return s.incidents.find(
    (i) =>
      i.routeId === r.id && i.status !== 'resolved' && (r.status !== 'blocked' || i.type === 'Avería'),
  )
}
export function searchText(s: State, r: Route) {
  return norm(
    [
      r.id,
      r.name,
      driverName(s, r),
      plate(s, r),
      routeLabels[r.status],
      ...routeOrders(s, r).flatMap((o) => [
        o.id,
        requireItem(s.clients, o.clientId).name,
        o.origin.city,
        o.destination.city,
      ]),
    ].join(' '),
  )
}
export function RouteStatus({ route: r }: { route: Route }) {
  const { state: s } = useApp()
  const late = lateBy(s, r)
  return (
    <Status tone={r.status === 'blocked' ? 'red' : late ? 'amber' : tones[r.status]}>
      {r.status !== 'blocked' && late ? '+' + late + ' min' : routeLabels[r.status]}
    </Status>
  )
}
export function DriverLink({ route: r }: { route: Route }) {
  const { state: s, switchRole } = useApp()
  const type = requireItem(s.vehicles, r.vehicleId).type
  return (
    <Button
      onClick={() => switchRole(type === 'van' ? 'van' : 'truck', r.driverId, '/conductor?ruta=' + r.id)}
    >
      <Smartphone />
      Abrir conductor
    </Button>
  )
}

export function OperationsMap({ rows }: { rows: Route[] }) {
  const { state: s, go, params } = useApp()
  const { detail } = useBack()
  const [selected, select] = useState(params.get('ruta') ?? '')
  const [focus, center] = useState(false)
  const [index, point] = useState<number>()
  const current = rows.find((r) => r.id === selected)
  const highlighted = current ?? rows.find((r) => r.status === 'blocked') ?? rows[0]
  const stop = (current && index != null ? current.stops[index] : undefined) ?? nextStop(highlighted)
  const issue = pendingIssue(s, highlighted)
  const address = stop ? place(requireItem(s.orders, stop.orderId), stop) : undefined
  const maps = rows.map((r) => mapRoute(s, r))
  function pick(id: string, fromMap = false, idx?: number) {
    select(id)
    point(idx)
    if (!fromMap && window.matchMedia('(max-width: 760px)').matches)
      document.getElementById('ops-geo')?.scrollIntoView({ block: 'nearest' })
    if (fromMap && !window.matchMedia('(max-width:767px)').matches)
      document.getElementById('fleet-list-' + id)?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div className="panel dispatch-map">
      <div className="map-roster">
        <div className="roster-head">
          <span>
            {rows.length} {rows.length === 1 ? 'ruta' : 'rutas'}
          </span>
          <span>{rows.filter((r) => r.status === 'active').length} en marcha</span>
        </div>
        <div className="roster-scroll">
          {rows.map((r, i) => {
            const m = maps[i],
              incident = pendingIssue(s, r)
            return (
              <div
                key={r.id}
                id={'fleet-list-' + r.id}
                className={'roster-item color-' + m.status}
                data-active={current === r}
              >
                <button
                  type="button"
                  className="roster-pick"
                  aria-pressed={current === r}
                  onClick={() => pick(r.id)}
                >
                  <span className="flex items-center justify-between gap-2">
                    <strong>
                      <i />
                      {r.name}
                    </strong>
                    <RouteStatus route={r} />
                  </span>
                  <span className="vehicle-line">
                    <Truck size={14} />
                    {plate(s, r)}
                    <span>·</span>
                    {driverName(s, r)}
                  </span>
                  <span className="roster-progress">
                    <span className="track-line">
                      <i style={{ width: Math.max(0, 100 * m.progress) + '%' }} />
                    </span>
                    <span>{progress(r)} paradas</span>
                  </span>
                  {incident && (
                    <span className="roster-issue">
                      <TriangleAlert size={13} />
                      {incident.type}
                    </span>
                  )}
                </button>
                <IconButton label={'Abrir ruta ' + r.id} onClick={() => go(detail('/rutas/' + r.id))}>
                  <ChevronRight />
                </IconButton>
              </div>
            )
          })}
        </div>
      </div>
      <div className="map-wrap" id="ops-geo">
        <div className="map-viewport">
          <RouteMap
            routes={maps}
            selectedId={current?.id}
            selectedStop={current ? index : undefined}
            focusId={focus ? current?.id : undefined}
            onSelect={(id) => pick(id, true)}
            onStop={(id, idx) => pick(id, true, idx)}
          />
          {current && (
            <button
              type="button"
              className="fleet-clear"
              onClick={() => {
                pick('')
                center(false)
              }}
            >
              Ver toda la flota
            </button>
          )}
        </div>
        <div className="map-strip">
          <div className="strip-driver">
            <Avatar name={driverName(s, highlighted)} size={38} />
            <div>
              <strong>{driverName(s, highlighted)}</strong>
              <small>
                {plate(s, highlighted)} · {highlighted.id}
              </small>
            </div>
          </div>
          <div className="strip-place">
            <MapPin size={17} />
            <div>
              <small>
                {!stop
                  ? 'Recorrido cerrado'
                  : !unfinished(stop)
                    ? 'Parada completada'
                    : stop.kind === 'pickup'
                      ? 'Recogida'
                      : 'Entrega'}
                {stop && ' · ' + time(stop.completedAt ?? etaOf(s, highlighted, stop))}
              </small>
              <strong>{address ? address.city + ' · ' + address.name : highlighted.name}</strong>
            </div>
          </div>
          <div className="actions">
            {issue && (
              <IconButton
                label={'Abrir incidencia ' + issue.id}
                className="fleet-alert"
                onClick={() => go(detail('/incidencias/' + issue.id))}
              >
                <TriangleAlert />
              </IconButton>
            )}
            <IconButton
              label={focus ? 'Alejar' : 'Centrar ruta'}
              onClick={() => {
                select(highlighted.id)
                center(!focus)
              }}
            >
              <Crosshair />
            </IconButton>
            <Button variant="primary" onClick={() => go(detail('/rutas/' + highlighted.id))}>
              Ver ruta <ArrowRight />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
export function RouteTable({ rows }: { rows: Route[] }) {
  const { state: s, go, mutate } = useApp()
  const { detail } = useBack()
  const columns: Column<Route>[] = [
    {
      key: 'ruta',
      label: 'Ruta',
      value: (r) => r.name,
      render: (r) => (
        <div>
          <strong>{r.name}</strong>
          <small>{r.id}</small>
        </div>
      ),
    },
    {
      key: 'estado',
      label: 'Estado',
      value: (r) => routeLabels[r.status],
      render: (r) => <RouteStatus route={r} />,
    },
    { key: 'salida', label: 'Horario', value: (r) => r.start, render: (r) => period(r) },
    {
      key: 'personal',
      label: 'Conductor',
      value: (r) => driverName(s, r),
      render: (r) => (
        <div>
          {driverName(s, r)}
          <small>{plate(s, r)}</small>
        </div>
      ),
    },
    { key: 'paradas', label: 'Paradas', value: (r) => r.stops.length, render: progress, right: true },
    { key: 'distancia', label: 'Km', value: (r) => r.km, render: (r) => num(r.km, 1), right: true },
    {
      key: 'capacidad',
      label: 'Carga',
      value: (r) => utilization(s, r),
      render: (r) => utilization(s, r) + ' %',
      right: true,
    },
    {
      key: 'tipo',
      label: 'Tipo',
      value: (r) => kindLabel[requireItem(s.vehicles, r.vehicleId).type],
      hidden: true,
    },
    { key: 'matricula', label: 'Matrícula', value: (r) => plate(s, r), hidden: true },
    { key: 'vacio', label: 'Km en vacío', value: (r) => r.emptyKm, hidden: true, right: true },
  ]
  return (
    <Records
      name="Rutas"
      rows={rows}
      columns={columns}
      onRow={(r) => go(detail('/rutas/' + r.id))}
      search={(r) => searchText(s, r)}
      placeholder="Referencia, ciudad, matrícula, conductor…"
      filters={[
        { key: 'fase', label: 'Estado', value: (r) => routeLabels[r.status] },
        {
          key: 'tipo',
          label: 'Tipo',
          value: (r) => kindLabel[requireItem(s.vehicles, r.vehicleId).type],
        },
      ]}
      bulk={(selected, clear) => {
        const drafts = selected.filter((r) => r.status === 'draft')
        return (
          <Button
            disabled={!drafts.length}
            onClick={() => {
              if (
                mutate((d) => {
                  for (const r of drafts) publishRoute(d, r.id)
                }, 'Publicación completada')
              )
                clear()
            }}
          >
            <Send />
            Publicar asignadas ({drafts.length})
          </Button>
        )
      }}
      mobile={(r) => (
        <div className="route-mini">
          <div>
            <strong>{r.name}</strong>
            <RouteStatus route={r} />
          </div>
          <div>
            {r.id} · {period(r)}
          </div>
          <div>
            {plate(s, r)} · {driverName(s, r)}
            <span>
              <Check size={14} />
              {progress(r)}
            </span>
          </div>
        </div>
      )}
    />
  )
}

export function ResourceRows({ route: r }: { route: Route }) {
  const { state: s, go } = useApp()
  const { detail } = useBack()
  return (
    <>
      <Row
        title={driverName(s, r)}
        icon={<Avatar name={driverName(s, r)} />}
        info={requireItem(s.drivers, r.driverId).carrier ?? 'Conductor de plantilla'}
        onClick={() => go(detail('/conductores/' + r.driverId))}
      />
      {[r.vehicleId, ...(r.trailerId ? [r.trailerId] : [])].map((id) => {
        const v = requireItem(s.vehicles, id)
        return (
          <Row
            key={id}
            title={v.plate}
            info={v.model}
            icon={<Truck size={20} className="mx-1.5 muted" />}
            end={
              v.status !== 'available' ? (
                <Status tone="red">Fuera de servicio</Status>
              ) : (
                kindLabel[v.type]
              )
            }
            onClick={() => go(detail('/flota/' + id))}
          />
        )
      })}
    </>
  )
}
