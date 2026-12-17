import { useState } from 'react'
import {
  Clock3,
  ArrowRight,
  CalendarCheck,
  Check,
  ClipboardCheck,
  TriangleAlert,
  WalletCards,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, money, num, time } from '@/core/format'
import type { Driver, Route, Shift, Vehicle } from '@/core/model'
import { routeLabels, routeOrders, vehicleKm } from '@/core/planning'
import { duration } from '@/driver/duty'
import { consumption, entries, filterOrders, summarise } from '@/finance/analysis'
import { Button, Empty, Modal, Notice, Panel, Row, Status } from '@/ui'
import { Records } from '@/ui/Records'
import {
  breakDuration,
  isVehicle,
  roster,
  routeUses,
  shiftDuration,
  unbilledServices,
  type Resource,
} from './domain'
import { Pair, routeTime, Tiny, TripLabel, useAccess } from './parts'
import { SettlementForm } from './actions'

type Props = { item: Resource }

function distance(r: Route, item: Resource) {
  if (isVehicle(item) && item.type === 'trailer') return r.km
  return vehicleKm(r, isVehicle(item) ? item.id : r.vehicleId)
}
export function TripRow({ r }: { r: Route }) {
  const { go } = useApp()
  const access = useAccess()
  return (
    <Row
      title={r.name}
      info={r.id + ' · ' + dateLabel(r.date) + ' · ' + routeTime(r)}
      end={<TripLabel route={r} />}
      onClick={
        access.planning
          ? () => go('/rutas/' + r.id)
          : r.stops[0]
            ? () => go('/expediciones/' + r.stops[0].orderId)
            : undefined
      }
    />
  )
}

export function Activity({ item }: Props) {
  const { state: s, go } = useApp()
  const { planning } = useAccess()
  const routes = roster(s, item.id).reverse()
  const [detail, choose] = useState<Route>()
  const person = (r: Route) => s.drivers.find((d) => d.id === r.driverId)?.name ?? '—'
  const vehicle = (r: Route) => s.vehicles.find((v) => v.id === r.vehicleId)?.plate ?? '—'
  return (
    <>
      <Records
        rows={routes}
        name="Servicios del recurso"
        date={(r) => r.date}
        placeholder="Buscar ruta, conductor o matrícula…"
        onRow={(r) => (planning ? go('/rutas/' + r.id) : choose(r))}
        columns={[
          {
            key: 'ruta',
            label: 'Ruta',
            value: (r) => r.name,
            render: (r) => (
              <span className="rf-lines">
                <strong>{r.name}</strong>
                <small>{r.id}</small>
              </span>
            ),
          },
          { key: 'fecha', label: 'Fecha', value: (r) => r.date, render: (r) => dateLabel(r.date, true) },
          { key: 'horario', label: 'Horario', value: routeTime },
          { key: 'conductor', label: 'Conductor', value: person, hidden: !isVehicle(item) },
          {
            key: 'vehiculo',
            label: 'Vehículo',
            value: vehicle,
            hidden: isVehicle(item) && item.type !== 'trailer',
          },
          {
            key: 'estado',
            label: 'Estado',
            value: (r) => routeLabels[r.status],
            render: (r) => <TripLabel route={r} />,
          },
          {
            key: 'km',
            label: 'Distancia',
            value: (r) => distance(r, item),
            render: (r) => num(distance(r, item)) + ' km',
            right: true,
          },
          { key: 'paradas', label: 'Paradas', value: (r) => r.stops.length, right: true, hidden: true },
        ]}
        filters={[{ key: 'estado', label: 'Estado', value: (r) => routeLabels[r.status] }]}
        mobile={(r) => (
          <span className="rf-mobile">
            <strong>{r.name}</strong>
            <span>
              {r.id} · {dateLabel(r.date)} · {routeTime(r)}
            </span>
            <span className="rf-spread">
              <TripLabel route={r} />
              {num(distance(r, item))} km
            </span>
          </span>
        )}
        empty={<Empty title="Sin servicios asignados" />}
      />
      {detail && (
        <Modal title={detail.id + ' · ' + detail.name} onClose={() => choose(undefined)}>
          <div className="rf-form">
            <p>
              {person(detail)} · {vehicle(detail)} · {routeTime(detail)}
            </p>
            <div className="panel">
              {routeOrders(s, detail).map((o) => (
                <Row
                  key={o.id}
                  title={o.id + ' · ' + o.goods}
                  info={o.origin.city + ' → ' + o.destination.city}
                  onClick={() => go('/expediciones/' + o.id)}
                />
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function Issues({ item }: Props) {
  const { state: s, go } = useApp()
  const rows = s.incidents
    .filter((i) =>
      isVehicle(item)
        ? s.routes.some((r) => r.id === i.routeId && routeUses(r, item.id))
        : i.driverId === item.id,
    )
    .sort(
      (a, b) =>
        Number(a.status === 'resolved') - Number(b.status === 'resolved') ||
        b.date.localeCompare(a.date) ||
        b.at - a.at,
    )
  return (
    <Panel title={'Incidencias · ' + rows.length}>
      {rows.length ? (
        rows.map((i) => (
          <Row
            key={i.id}
            title={i.type + ' · ' + i.orderId}
            icon={
              i.status === 'resolved' ? (
                <Check size={17} className="rf-ok" />
              ) : (
                <TriangleAlert className="rf-warn" size={17} />
              )
            }
            info={dateLabel(i.date) + ' · ' + time(i.at) + ' · ' + i.text}
            end={
              i.status === 'resolved' ? (
                <Status>Resuelta</Status>
              ) : i.status === 'progress' ? (
                <Status tone="blue">En curso</Status>
              ) : (
                <Status tone={i.priority === 'Alta' ? 'red' : 'amber'}>Abierta</Status>
              )
            }
            onClick={() => go('/incidencias/' + i.id)}
          />
        ))
      ) : (
        <Tiny>No hay incidencias asociadas.</Tiny>
      )}
    </Panel>
  )
}

export function Shifts({ item }: Props) {
  const { state: s } = useApp()
  const rows = s.shifts
    .filter((sh) => item.id === sh.vehicleId || item.id === sh.driverId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start)
  return (
    <Panel title="Registro de jornadas">
      {rows.length ? (
        rows.map((sh, i) => <ShiftCard key={sh.date + sh.driverId + i} shift={sh} />)
      ) : (
        <Tiny>No hay jornadas registradas.</Tiny>
      )}
    </Panel>
  )
}

function ShiftCard({ shift: sh }: { shift: Shift }) {
  const { state: s, go } = useApp()
  const d = s.drivers.find((d) => d.id === sh.driverId)
  const v = s.vehicles.find((v) => v.id === sh.vehicleId)
  return (
    <details className="rf-shift">
      <summary>
        <Clock3 size={17} />
        <span className="rf-lines">
          <strong>
            {dateLabel(sh.date, true)} · {time(sh.start)}–{sh.end == null ? 'en curso' : time(sh.end)}
          </strong>
          <small>
            {d?.name} · {v?.plate}
          </small>
        </span>
        <b>{duration(shiftDuration(sh, s.now))}</b>
      </summary>
      <dl className="rf-pairs">
        {d && (
          <Pair label="Conductor">
            <button type="button" className="link" onClick={() => go('/conductores/' + d.id)}>
              {d.name}
            </button>
          </Pair>
        )}
        {v && (
          <Pair label="Vehículo">
            <button type="button" className="link" onClick={() => go('/flota/' + v.id)}>
              {v.plate}
            </button>
          </Pair>
        )}
        <Pair label="Inicio">{num(sh.odometer)} km</Pair>
        <Pair label="Fin">{sh.endOdometer == null ? 'Pendiente' : num(sh.endOdometer) + ' km'}</Pair>
        <Pair label="Pausas">{duration(breakDuration(sh, s.now))}</Pair>
        {sh.breaks.map((b) => (
          <Pair key={b.start} label="Descanso">
            {time(b.start)}–{b.end == null ? 'ahora' : time(b.end)}
          </Pair>
        ))}
        <Pair label="Revisión previa">
          {sh.checklist.length ? sh.checklist.join(' · ') : 'Sin registro'}
        </Pair>
      </dl>
    </details>
  )
}

export function Stats({ item }: Props) {
  const { state: s, go } = useApp()
  const access = useAccess()
  const start = addDays(s.today, -29)
  const scope = {
    start,
    end: s.today,
    ...(isVehicle(item) ? { vehicle: item.id } : { driver: item.id }),
  }
  const orders = filterOrders(s, scope)
  const total = summarise(entries(s, orders))
  const key = (isVehicle(item) ? 'vehiculo=' : 'conductor=') + item.id
  const routes = roster(s, item.id).filter(
    (r) => r.status === 'done' && r.date >= start && r.date <= s.today,
  )
  const ticket = s.expenses.filter((e) =>
    isVehicle(item) ? e.vehicleId === item.id : e.driverId === item.id,
  )
  const measured = consumption(ticket)
  const rest = s.shifts.filter(
    (sh) =>
      (sh.driverId === item.id || sh.vehicleId === item.id) && sh.date >= start && sh.date <= s.today,
  )
  const hours = rest.reduce((n, sh) => n + shiftDuration(sh, s.now), 0)
  return (
    <Panel
      title="Últimos 30 días"
      action={
        access.money ? (
          <button className="link" type="button" onClick={() => go('/informes?' + key)}>
            Ver informe <ArrowRight size={14} />
          </button>
        ) : undefined
      }
    >
      <dl className="rf-metrics">
        <Pair label="Rutas terminadas">{routes.length}</Pair>
        <Pair label="Entregas">{total.delivered}</Pair>
        <Pair label="A tiempo">{total.onTime == null ? '—' : num(total.onTime) + ' %'}</Pair>
        <Pair label={isVehicle(item) ? 'Km en ruta' : 'Horas de trabajo'}>
          {isVehicle(item) ? num(routes.reduce((n, r) => n + distance(r, item), 0)) : duration(hours)}
        </Pair>
      </dl>
      {access.money && (
        <dl className="rf-pairs rf-separate">
          <Pair label="Ingresos">{money(total.revenue)}</Pair>
          <Pair label="Coste de los servicios">{money(total.cost)}</Pair>
          <Pair label="Margen">
            <strong className={total.margin < 0 ? 'rf-bad' : 'rf-ok'}>
              {money(total.margin)}
              {total.revenue > 0 ? ' · ' + num(total.percent, 1) + ' %' : ''}
            </strong>
          </Pair>
        </dl>
      )}
      {isVehicle(item) && item.type !== 'trailer' && (
        <dl className="rf-pairs rf-separate">
          <Pair label="Consumo de referencia">{num(item.liters100, 1)} L/100 km</Pair>
          <Pair label="Entre depósitos llenos">
            {measured
              ? num(measured.liters100, 1) + ' L/100 km · ' + num(measured.km) + ' km'
              : 'Sin lecturas suficientes'}
          </Pair>
        </dl>
      )}
    </Panel>
  )
}

export function Expenses({ item }: Props) {
  const { state: s, go } = useApp()
  const rows = s.expenses
    .filter((e) => (isVehicle(item) ? e.vehicleId === item.id : e.driverId === item.id))
    .sort((a, b) => b.date.localeCompare(a.date))
  const status = {
    pending: 'En revisión',
    approved: 'Aprobado',
    rejected: 'Rechazado',
    reimbursed: 'Reembolsado',
  }
  return (
    <Panel
      title={'Gastos · ' + rows.length}
      action={
        <button
          type="button"
          className="link"
          onClick={() => go('/gastos?' + (isVehicle(item) ? 'vehiculo=' : 'conductor=') + item.id)}
        >
          Ver todos <ArrowRight size={14} />
        </button>
      }
    >
      {rows.length ? (
        rows
          .slice(0, 8)
          .map((e) => (
            <Row
              key={e.id}
              icon={<WalletCards size={16} />}
              title={e.category + ' · ' + e.routeId}
              info={dateLabel(e.date) + ' · ' + status[e.status]}
              end={<strong>{money(e.amount)}</strong>}
              onClick={() => go('/gastos?gasto=' + e.id)}
            />
          ))
      ) : (
        <Tiny>No hay gastos imputados.</Tiny>
      )}
    </Panel>
  )
}

export function Settlements({ driver: d }: { driver: Driver }) {
  const { state: s } = useApp()
  const [adding, show] = useState(false)
  const outstanding = unbilledServices(s, d)
  const rows = s.settlements.filter((x) => x.driverId === d.id)
  return (
    <Panel
      title="Liquidaciones"
      action={
        !!outstanding.length && (
          <Button variant="primary" onClick={() => show(true)}>
            <CalendarCheck />
            Liquidar servicios
          </Button>
        )
      }
    >
      {outstanding.length ? (
        <div className="rf-pad">
          <Notice>
            {outstanding.length} {outstanding.length === 1 ? 'ruta pendiente' : 'rutas pendientes'} ·{' '}
            {money(outstanding.reduce((n, line) => n + line.amount, 0))}
          </Notice>
        </div>
      ) : (
        <Tiny>No hay servicios pendientes de liquidar.</Tiny>
      )}
      {rows.map((x, i) => (
        <Row
          key={i}
          title={dateLabel(x.date, true)}
          info={x.routeIds.join(', ')}
          end={<strong>{money(x.amount)}</strong>}
        />
      ))}
      {adding && <SettlementForm driver={d} close={() => show(false)} />}
    </Panel>
  )
}

export function Maintenance({ vehicle: v, add }: { vehicle: Vehicle; add: () => void }) {
  const access = useAccess()
  return (
    <Panel
      title="Historial de mantenimiento"
      action={
        <Button onClick={add}>
          <ClipboardCheck />
          Registrar intervención
        </Button>
      }
    >
      {v.inspections.length ? (
        v.inspections.map((entry, i) => (
          <Row
            key={i}
            title={entry.text}
            info={dateLabel(entry.date, true) + ' · ' + num(entry.odometer) + ' km'}
            end={access.money && entry.cost > 0 ? <strong>{money(entry.cost)}</strong> : undefined}
          />
        ))
      ) : (
        <Tiny>Aún no se ha registrado ninguna intervención.</Tiny>
      )}
    </Panel>
  )
}
