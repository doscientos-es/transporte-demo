import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeEuro,
  CalendarDays,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Clock3,
  FileCheck2,
  Gauge,
  PackageCheck,
  Plus,
  ReceiptText,
  Truck,
  UsersRound,
  Wrench,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, dayDiff, money, num, time, place } from '@/core/format'
import {
  lateBy,
  nextStop,
  occupied,
  readyDriver,
  readyVehicle,
  requireItem,
  etaOf,
} from '@/core/planning'
import { mapRoute } from '@/core/maps'
import { RouteMap } from '@/geo'
import { canBill, economics, invoiceBalance, invoiceNet, needsDockReview } from '@/finance/costs'
import { Avatar, Button, Empty, PageHeader, Panel, Row, Status } from '@/ui'
import { managesMoney } from '@/shell/access'
import type { State } from '@/core/model'
import './dashboard.css'

const sum = (values: number[]) => values.reduce((n, v) => n + v, 0)
export function expiryRows(s: State) {
  const list = [
    ...s.vehicles
      .filter((v) => !v.archived)
      .flatMap((v) => [
        { title: v.plate, name: 'ITV', date: v.itv, href: '/flota/' + v.id },
        { title: v.plate, name: 'Seguro', date: v.insurance, href: '/flota/' + v.id },
      ]),
    ...s.drivers
      .filter((d) => !d.archived)
      .flatMap((d) => [
        {
          title: d.name,
          name: 'Permiso ' + d.license,
          date: d.licenseUntil,
          href: '/conductores/' + d.id,
        },
        ...(d.capUntil
          ? [{ title: d.name, name: 'CAP', date: d.capUntil, href: '/conductores/' + d.id }]
          : []),
      ]),
  ]
  return list.sort((a, b) => a.date.localeCompare(b.date))
}
function Metric({
  label,
  value,
  detail,
  to,
  tone,
  icon: Icon,
  ratio,
}: {
  label: string
  value: string | number
  detail: string
  to: string
  tone: string
  icon: typeof Truck
  ratio?: number
}) {
  const { go } = useApp()
  return (
    <button type="button" className={'metric tone-' + tone} onClick={() => go(to)}>
      <span className="metric-label">
        <Icon size={17} strokeWidth={2} />
        {label}
        <ArrowUpRight size={14} />
      </span>
      <div>
        <strong>{value}</strong>
        {ratio != null && (
          <svg width="37" height="37" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" fill="none" stroke="var(--tone-bg)" strokeWidth="5" />
            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={Math.min(1, ratio) * 100.53 + ' 101'}
              transform="rotate(-90 20 20)"
            />
          </svg>
        )}
      </div>
      <small>{detail}</small>
    </button>
  )
}
function AdminMetrics() {
  const { state: s } = useApp()
  const pending = s.orders.filter((o) => canBill(s, o)),
    expenses = s.expenses.filter((e) => e.status === 'pending'),
    late = s.invoices.filter((i) => i.dueDate < s.today && invoiceBalance(s, i) > 0)
  return (
    <>
      <Metric
        label="Por presupuestar"
        icon={ClipboardList}
        value={s.orders.filter((o) => o.status === 'request' && !o.archived).length}
        tone="blue"
        detail="Solicitudes recibidas"
        to="/bandeja?estado=request"
      />
      <Metric
        label="Por facturar"
        icon={FileCheck2}
        value={money(sum(pending.map((o) => o.price + (o.waitFee ?? 0))))}
        tone="green"
        detail={pending.length + ' expediciones · sin IVA'}
        to="/facturacion?tab=pendientes"
      />
      <Metric
        label="Cobros vencidos"
        icon={Clock3}
        value={money(sum(late.map((i) => invoiceBalance(s, i))))}
        tone="red"
        detail={late.length + ' facturas · con IVA'}
        to="/facturacion?tab=vencidas"
      />
      <Metric
        label="Gastos por revisar"
        icon={ReceiptText}
        value={expenses.length}
        tone="amber"
        detail={money(sum(expenses.map((e) => e.amount))) + ' en gastos'}
        to="/gastos?estado=pending"
      />
    </>
  )
}
function FinanceSummary() {
  const { state: s, go } = useApp()
  const from = addDays(s.today, -6)
  const orders = s.orders.filter(
    (o) =>
      o.date >= from &&
      o.date <= s.today &&
      ['delivered', 'failed', 'partial', 'returned'].includes(o.status),
  )
  const values = orders.map((o) => economics(s, o))
  const revenue = sum(values.map((v) => v.revenue)),
    cost = sum(values.map((v) => v.cost)),
    margin = revenue - cost
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i)
    return {
      date,
      net: sum(s.invoices.filter((inv) => inv.date === date && inv.status !== 'draft').map(invoiceNet)),
    }
  })
  const total = sum(days.map((d) => d.net)),
    max = Math.max(...days.map((d) => d.net), 1)
  return (
    <Panel
      title="Resultado de los últimos 7 días"
      action={
        <button className="link" onClick={() => go('/informes?desde=' + from + '&hasta=' + s.today)}>
          Ver informe <ArrowRight size={14} />
        </button>
      }
    >
      <div className="week-content">
        <div className="week-chart">
          <button
            type="button"
            onClick={() => go('/facturacion?tab=facturas&desde=' + from + '&hasta=' + s.today)}
          >
            <span>Facturado sin IVA</span>
            <strong>{money(total)}</strong>
          </button>
          <div className="week-bars">
            {days.map((d) => (
              <button
                type="button"
                key={d.date}
                aria-label={dateLabel(d.date) + ', ' + money(d.net)}
                title={dateLabel(d.date) + ' · ' + money(d.net)}
                onClick={() => go('/facturacion?tab=facturas&desde=' + d.date + '&hasta=' + d.date)}
              >
                <span style={{ height: Math.max(1.5, (d.net / max) * 100) + '%' }} />
                <small>
                  {new Date(d.date + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short' })}
                </small>
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="week-detail"
          onClick={() => go('/informes?desde=' + from + '&hasta=' + s.today)}
        >
          <span>
            Servicios realizados<strong>{money(revenue)}</strong>
          </span>
          <span>
            Coste imputado<strong>{money(cost)}</strong>
          </span>
          <span>
            Margen <em>{num(revenue ? (100 * margin) / revenue : 0, 1)} %</em>
            <strong style={{ color: margin < 0 ? 'var(--bad)' : 'var(--good)' }}>{money(margin)}</strong>
          </span>
        </button>
      </div>
    </Panel>
  )
}
export function Dashboard() {
  const { state: s, session, go } = useApp()
  const [picked, pick] = useState('')
  const day = s.today,
    admin = session.role === 'admin',
    finance = managesMoney(session.role)
  const jobs = s.orders.filter(
    (o) => o.date === day && !['cancelled', 'quoted', 'request'].includes(o.status),
  )
  const completed = jobs.filter((o) => o.status === 'delivered')
  const ratio = completed.length / (jobs.length || 1)
  const routes = s.routes.filter((r) => r.date === day)
  const live = routes.filter((r) => ['active', 'blocked'].includes(r.status))
  const vehicles = s.vehicles.filter((v) => v.type !== 'trailer' && !v.archived)
  const free = vehicles.filter((v) => readyVehicle(v, day) && !occupied(s, v.id))
  const drivers = s.drivers.filter((d) => readyDriver(d, day, 'van') && !occupied(s, d.id))
  const incidents = s.incidents
    .filter((i) => i.status !== 'resolved')
    .sort((a, b) => Number(b.priority === 'Alta') - Number(a.priority === 'Alta') || b.at - a.at)
  const late = routes.filter((r) => lateBy(s, r) > 0)
  const todo = jobs.filter((o) => o.status === 'accepted')
  const pickups = routes.flatMap((r) =>
    r.stops.filter((st) => st.kind === 'pickup' && !st.outcome),
  ).length
  const dock = s.orders.filter(needsDockReview)
  const mapRows = live.map((r) => mapRoute(s, r))
  const selected = live.find((r) => r.id === picked)
  const stop = selected && nextStop(selected)
  const onTime = completed.filter((o) => o.proofs.at(-1)!.at <= o.delivery[1]).length
  const travelled = sum(routes.map((r) => r.km * mapRoute(s, r).progress)),
    voidKm = sum(routes.map((r) => r.emptyKm * mapRoute(s, r).progress))
  const totalKm = sum(routes.map((r) => r.km))
  const timeline = s.orders
    .flatMap((o) =>
      o.events
        .filter((e) => e.date === day && e.at <= s.now && (finance || !e.internal))
        .map((e) => ({ ...e, o })),
    )
    .sort((a, b) => b.at - a.at)
  const title = admin ? 'Administración' : 'Centro de operaciones'
  const pendingCount = jobs.filter((o) => !['delivered', 'returned', 'failed'].includes(o.status)).length
  const searchDay = 'desde=' + day + '&hasta=' + day
  const today = new Date(day + 'T12:00:00').toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return (
    <div className="page dashboard">
      <PageHeader
        title={title}
        subtitle={
          <span className="dash-date">
            <CalendarDays size={15} />
            {today[0].toUpperCase() + today.slice(1)}
            <span>·</span>
            {time(s.now)}
          </span>
        }
        actions={
          <>
            <Button onClick={() => go(admin ? '/facturacion?tab=pendientes' : '/trafico')}>
              {admin ? <BadgeEuro /> : <RouteArrow />}
              {admin ? 'Facturar' : 'Planificar'}
            </Button>
            <Button variant="primary" onClick={() => go('/expediciones/nueva')}>
              <Plus />
              Nueva expedición
            </Button>
          </>
        }
      />
      <div className="day-metrics panel">
        {admin ? (
          <AdminMetrics />
        ) : (
          <>
            <Metric
              tone="blue"
              icon={ClipboardList}
              label="Servicios de hoy"
              value={jobs.length}
              detail={todo.length + ' por asignar'}
              to={'/expediciones?grupo=hoy&' + searchDay}
            />
            <Metric
              tone="green"
              icon={PackageCheck}
              label="Entregas"
              value={completed.length + ' / ' + jobs.length}
              detail={pendingCount + ' pendientes'}
              ratio={ratio}
              to="/expediciones?grupo=pendientes"
            />
            <Metric
              tone="blue"
              icon={Truck}
              label="Vehículos en ruta"
              value={live.filter((r) => r.status === 'active').length}
              detail={free.length + ' disponibles'}
              ratio={live.length / vehicles.length}
              to="/trafico?estado=activas"
            />
            <Metric
              tone="red"
              icon={CircleAlert}
              label="Incidencias abiertas"
              value={incidents.length}
              detail={late.length + (late.length === 1 ? ' retraso previsto' : ' retrasos previstos')}
              to="/incidencias?grupo=abiertas"
            />
          </>
        )}
      </div>
      <div className="dash-main">
        <section className="panel dash-map">
          <div className="panel-title">
            <h2 className="section-title">Flota en carretera</h2>
            <button
              className="link"
              type="button"
              onClick={() => go(admin ? '/expediciones?estado=transit' : '/trafico')}
            >
              {admin ? 'Ver envíos' : 'Abrir tráfico'} <ArrowRight size={15} />
            </button>
          </div>
          <div className="dash-geo">
            {live.length ? (
              <RouteMap
                routes={mapRows}
                selectedId={picked}
                onSelect={(id) => pick(id === picked ? '' : id)}
              />
            ) : (
              <Empty
                title="Sin vehículos en ruta"
                description="Aquí aparecen los servicios cuando inician el viaje."
              />
            )}
          </div>
          {selected && stop ? (
            <button
              className="dash-route"
              type="button"
              onClick={() => go(admin ? '/expediciones/' + stop.orderId : '/rutas/' + selected.id)}
            >
              <Truck size={18} />
              <strong>{selected.id}</strong>
              <span>{selected.name}</span>
              <b>{time(etaOf(s, selected, stop))}</b>
              <ChevronRight size={15} />
            </button>
          ) : (
            <div className="map-key">
              <span>En ruta</span>
              <span>Con incidencia</span>
              <span>Tramo recorrido</span>
            </div>
          )}
        </section>
        <Panel
          title="Requiere atención"
          className="attention"
          action={
            <button className="link" type="button" onClick={() => go('/incidencias?grupo=abiertas')}>
              Ver todo <ArrowRight size={14} />
            </button>
          }
        >
          {!admin && todo.length > 0 && (
            <Row
              icon={
                <span className="dash-bullet tone-blue">
                  <ClipboardList />
                </span>
              }
              title={todo.length + ' servicios por asignar'}
              info={pickups + ' recogidas programadas pendientes'}
              onClick={() => go('/trafico?vista=pendientes')}
            />
          )}
          {finance && dock.length > 0 && (
            <Row
              icon={
                <span className="dash-bullet tone-amber">
                  <Clock3 />
                </span>
              }
              title={dock[0].waitMin + ' min de espera en muelle'}
              info={dock[0].id + ' · Revisar suplemento'}
              onClick={() => go('/facturacion?tab=esperas')}
            />
          )}
          {incidents.slice(0, admin ? 3 : finance ? 2 : 3).map((i) => {
            const order = requireItem(s.orders, i.orderId)
            return (
              <Row
                key={i.id}
                icon={
                  <span className={'dash-bullet tone-' + (i.priority === 'Alta' ? 'red' : 'amber')}>
                    <CircleAlert />
                  </span>
                }
                title={i.type}
                info={i.orderId + ' · ' + order.destination.city}
                onClick={() => go('/incidencias/' + i.id)}
              />
            )
          })}
          {!incidents.length && !todo.length && !dock.length && <Empty title="Todo al día" />}
          <div className="dash-next">
            <h3>{admin ? 'Próxima revisión' : 'Próxima parada'}</h3>
            {admin ? (
              <Row
                icon={
                  <span className="dash-bullet tone-blue">
                    <ReceiptText />
                  </span>
                }
                title="Gastos pendientes"
                info="Revisar tickets y reembolsos"
                onClick={() => go('/gastos?estado=pending')}
              />
            ) : (
              live
                .flatMap((r) => {
                  const n = nextStop(r)
                  return n ? [{ r, n, eta: etaOf(s, r, n) }] : []
                })
                .sort((a, b) => a.eta - b.eta)
                .slice(0, 1)
                .map(({ r, n, eta }) => {
                  const driver = requireItem(s.drivers, r.driverId),
                    a = place(requireItem(s.orders, n.orderId), n)
                  return (
                    <Row
                      key={r.id}
                      icon={<Avatar name={driver.name} />}
                      title={a.name}
                      info={driver.name + ' · ' + n.orderId}
                      end={<Status tone="blue">{time(eta)}</Status>}
                      onClick={() => go('/rutas/' + r.id)}
                    />
                  )
                })
            )}
          </div>
        </Panel>
      </div>
      <div className="dash-secondary">
        {finance && <FinanceSummary />}
        <Panel
          title="Rendimiento de hoy"
          action={
            <button
              type="button"
              className="link"
              onClick={() => go(finance ? '/informes' : '/trafico?vista=tabla')}
            >
              Detalle <ArrowRight size={14} />
            </button>
          }
        >
          <div className="capacity">
            <button type="button" onClick={() => go('/expediciones?grupo=entregadas')}>
              <CheckCheck />
              <span>Puntualidad</span>
              <b>{completed.length ? num((100 * onTime) / completed.length, 1) + ' %' : '—'}</b>
            </button>
            <button type="button" onClick={() => go('/flota?estado=disponible')}>
              <Truck />
              <span>Ocupación</span>
              <b>{num((100 * (vehicles.length - free.length)) / vehicles.length)} %</b>
            </button>
            <button type="button" onClick={() => go('/conductores?estado=disponible')}>
              <UsersRound />
              <span>Disponibles</span>
              <b>{drivers.length} conductores</b>
            </button>
            <button type="button" onClick={() => go(admin ? '/informes' : '/trafico?vista=tabla')}>
              <Gauge />
              <span>Recorridos</span>
              <b>{num(travelled)} km</b>
            </button>
            <button type="button" onClick={() => go(admin ? '/informes' : '/trafico?vista=retornos')}>
              <Truck />
              <span>En vacío</span>
              <b>{num(voidKm)} km</b>
            </button>
            {finance ? (
              <button type="button" onClick={() => go('/informes')}>
                <BadgeEuro />
                <span>Coste previsto</span>
                <b>
                  {money(
                    Math.round(
                      sum(jobs.filter((o) => o.routeId).map((o) => o.plannedCost)) / (totalKm || 1),
                    ),
                  )}
                  /km
                </b>
              </button>
            ) : (
              <button type="button" onClick={() => go('/trafico?estado=retrasos')}>
                <Clock3 />
                <span>Retrasos</span>
                <b>{late.length}</b>
              </button>
            )}
          </div>
        </Panel>
        <Panel title="Actividad reciente">
          {timeline.slice(0, 5).map((e, i) => (
            <Row
              key={i}
              title={e.text}
              info={e.o.id + ' · ' + e.by}
              end={<small className="muted">{time(e.at)}</small>}
              onClick={() => go('/expediciones/' + e.o.id)}
            />
          ))}
        </Panel>
        <Panel title="Próximos vencimientos">
          {expiryRows(s)
            .slice(0, 5)
            .map((e) => (
              <Row
                key={e.href + e.name}
                icon={<Wrench size={17} className="muted" />}
                title={e.title}
                info={e.name}
                end={
                  <Status tone={dayDiff(e.date, s.today) <= 7 ? 'amber' : 'neutral'}>
                    {dateLabel(e.date)}
                  </Status>
                }
                onClick={() => go(e.href)}
              />
            ))}
        </Panel>
      </div>
    </div>
  )
}
function RouteArrow() {
  return <CalendarDays />
}
