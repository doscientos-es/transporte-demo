import { useMemo, useState } from 'react'
import {
  BadgeEuro,
  CalendarDays,
  ChevronRight,
  Clock3,
  Download,
  Route as RouteIcon,
  Truck,
  X,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, dayDiff, money, num } from '@/core/format'
import { Button, Empty, Field, Notice, PageHeader, Panel, Row, Status, Tabs } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import {
  consumption,
  entries,
  filterOrders,
  groups,
  period,
  previous,
  summarise,
  type Entry,
  type Group,
  type Scope,
  type Summary,
} from './analysis'
import { CostRing, Trend } from './charts'
import {
  amountTone,
  ChangeLabel,
  customer,
  duration,
  filtersFor,
  Metrics,
  percent,
  useFinanceNav,
} from './common'
import { Drill, exportEntries, RateSimulator, Services } from './report-details'
import { RouteProfit } from './route-profit'
import './reports.css'

const groupNames = {
  clientes: 'Clientes',
  rutas: 'Rutas',
  vehiculos: 'Vehículos',
  centros: 'Destinos',
  servicios: 'Expediciones',
}
type GroupType = keyof typeof groupNames
type Inspect = (rows: Entry[], label: string) => void

function ResultsTable({ rows, scope, open }: { rows: Entry[]; scope: Scope; open: Inspect }) {
  const { state: s, params } = useApp()
  const { go, detail, update } = useFinanceNav()
  const requested = params.get('grupo')
  const group: GroupType =
    requested && Object.hasOwn(groupNames, requested)
      ? (requested as GroupType)
      : scope.client
        ? 'rutas'
        : 'clientes'
  const route = group === 'rutas',
    vehicle = group === 'vehiculos',
    client = group === 'clientes',
    dock = group === 'centros'
  const selected = params.get('mostrar')
  const visible =
    selected === 'perdidas'
      ? rows.filter((r) => r.margin < 0)
      : selected === 'demoras'
        ? rows.filter((r) => r.late)
        : selected === 'fallos'
          ? rows.filter((r) => r.failed)
          : rows
  const totals = groups(visible, (r) =>
    client
      ? r.order.clientId
      : route
        ? r.route?.id
        : vehicle
          ? r.route?.vehicleId
          : r.order.destination.city,
  )
  function switchTo(next: GroupType) {
    update({
      grupo: next,
      ordenar: undefined,
      sentido: undefined,
      q: undefined,
      pagina: undefined,
      resultado: undefined,
      situacion: undefined,
      desde: undefined,
      hasta: undefined,
    })
  }
  function choose(g: Group) {
    if (route) return go(detail('/informes/ruta/' + g.id))
    if (client)
      return go(
        detail(
          '/informes?cliente=' + g.id + '&periodo=custom&inicio=' + scope.start + '&fin=' + scope.end,
        ),
      )
    if (vehicle)
      return go(
        detail(
          '/informes?vehiculo=' + g.id + '&periodo=custom&inicio=' + scope.start + '&fin=' + scope.end,
        ),
      )
    open(g.records, g.id)
  }
  const vName = (g: Group) => s.vehicles.find((v) => v.id === g.id)?.plate ?? g.id
  const name = (g: Group) =>
    client ? customer(s, g.id) : route ? (g.records[0].route?.name ?? g.id) : vehicle ? vName(g) : g.id
  const volume = Math.max(1, ...totals.map((g) => Math.abs(g.margin)))
  const consumptions = new Map(
    vehicle
      ? totals.map((g) => [
          g.id,
          consumption(
            s.expenses.filter(
              (e) => e.vehicleId === g.id && e.date >= scope.start && e.date <= scope.end,
            ),
          ),
        ])
      : [],
  )
  const cols: Column<Group>[] = [
    {
      key: 'id',
      label: client ? 'Cliente' : route ? 'Ruta' : vehicle ? 'Vehículo' : 'Destino',
      value: name,
      render: (g) => (
        <span className="fn-info">
          <strong>{name(g)}</strong>
          <small>
            {route ? g.id + ' · ' + dateLabel(g.records[0].date) : g.count + ' expediciones'}
          </small>
        </span>
      ),
    },
    { key: 'cantidad', label: 'Servicios', value: (g) => g.count, right: true, hidden: true },
    {
      key: 'venta',
      label: 'Venta (€)',
      value: (g) => g.revenue / 100,
      render: (g) => money(g.revenue),
      right: true,
      hidden: dock,
    },
    {
      key: 'facturado',
      label: 'Facturado (€)',
      value: (g) => g.billed / 100,
      render: (g) => money(g.billed),
      right: true,
      hidden: true,
    },
    {
      key: 'coste',
      label: 'Coste (€)',
      value: (g) => g.cost / 100,
      render: (g) => money(g.cost),
      right: true,
      hidden: dock || vehicle,
    },
    {
      key: 'esperas',
      label: 'Espera (min)',
      value: (g) => g.waitMin,
      render: (g) => duration(g.waitMin),
      right: true,
      hidden: vehicle,
    },
    {
      key: 'retraso',
      label: 'Con retraso',
      value: (g) => g.late,
      render: (g) => <span className={g.late ? 'fn-amber' : ''}>{g.late}</span>,
      right: true,
      hidden: !dock,
    },
    {
      key: 'consumo',
      label: 'l/100 km',
      value: (g) => (consumptions.get(g.id) ? Number(consumptions.get(g.id)!.liters100.toFixed(2)) : ''),
      render: (g) => (consumptions.get(g.id) ? num(consumptions.get(g.id)!.liters100, 1) : '—'),
      right: true,
      hidden: !vehicle,
    },
    {
      key: 'gasoleo',
      label: 'Combustible (€)',
      value: (g) => g.fuel / 100,
      render: (g) => money(g.fuel),
      right: true,
      hidden: !vehicle,
    },
    { key: 'km', label: 'Km totales', value: (g) => Number(g.km.toFixed(1)), right: true, hidden: true },
    { key: 'vacio', label: 'Km en vacío', value: (g) => g.empty, right: true, hidden: true },
    {
      key: 'margen',
      label: 'Margen (€)',
      value: (g) => g.margin / 100,
      right: true,
      render: (g) => (
        <span className="fn-profit-cell">
          <strong className={amountTone(g.margin)}>{money(g.margin)}</strong>
          <span className="fn-bar">
            <span
              style={{
                width: (Math.abs(g.margin) / volume) * 100 + '%',
                background: g.margin < 0 ? 'var(--bad)' : 'var(--good)',
              }}
            />
          </span>
        </span>
      ),
    },
    {
      key: 'porcentaje',
      label: 'Margen (%)',
      value: (g) => (g.revenue ? Number(g.percent.toFixed(2)) : ''),
      right: true,
      render: (g) =>
        g.revenue ? (
          <Status tone={g.percent < 0 ? 'red' : g.percent < 10 ? 'amber' : 'green'}>
            {percent(g.percent)}
          </Status>
        ) : (
          '—'
        ),
    },
  ]
  const visibleCols = vehicle ? cols : cols.filter((c) => c.key !== 'consumo')
  return (
    <>
      <div className="fn-wrap">
        <Tabs
          active={group}
          onChange={switchTo}
          items={(Object.keys(groupNames) as GroupType[]).map((k) => [k, groupNames[k]] as const)}
          label="Agrupar resultados"
        />
        <select
          aria-label="Acotar expediciones"
          className="fn-select"
          value={selected ?? ''}
          onChange={(e) => update({ mostrar: e.target.value, pagina: undefined })}
        >
          <option value="">Todas las expediciones</option>
          <option value="perdidas">Solo con pérdidas</option>
          <option value="demoras">Entregas tardías</option>
          <option value="fallos">Fallidas y devueltas</option>
        </select>
      </div>
      {vehicle && (
        <p className="fn-small">
          Consumo entre llenados completos del vehículo en el periodo. Se omite si faltan dos lecturas de
          kilometraje válidas.
        </p>
      )}
      {group === 'servicios' ? (
        <Services rows={visible} />
      ) : (
        <Records<Group>
          name={'Rentabilidad · ' + groupNames[group]}
          rows={totals}
          columns={visibleCols}
          search={(g) =>
            g.records
              .map((r) => r.id + ' ' + r.route?.id + ' ' + customer(s, r.order.clientId))
              .join(' ')
          }
          initialSort={dock ? 'esperas' : client ? 'venta' : 'margen'}
          descending={dock || client}
          placeholder={'Buscar en ' + groupNames[group].toLocaleLowerCase('es')}
          onRow={choose}
          mobile={(g) => (
            <span className="fn-stack">
              <span className="fn-wrap">
                <strong>{name(g)}</strong>
                <strong className={amountTone(g.margin)}>{money(g.margin)}</strong>
              </span>
              <span className="fn-mini">
                {g.count} servicios · {duration(g.waitMin)} de espera
              </span>
              <span className="fn-wrap">
                <small>{money(g.revenue)} de venta</small>
                <span className={amountTone(g.margin)}>
                  {g.revenue ? percent(g.percent) : 'Sin venta'}
                </span>
              </span>
            </span>
          )}
        />
      )}
    </>
  )
}

function change(now: number, then: number, reverse = false) {
  if (!then) return 'Sin base anterior'
  return (
    <>
      <ChangeLabel value={(100 * (now - then)) / Math.abs(then)} reverse={reverse} /> vs. anterior
    </>
  )
}

function Filters({ scope }: { scope: Scope }) {
  const { state: s, params } = useApp()
  const { update } = useFinanceNav()
  const options = filtersFor(s)
  const range = params.get('periodo') ?? '30'
  const selected = scope.driver || scope.vehicle || scope.client || scope.order || scope.route
  const select = (key: string, value: string) =>
    update({ [key]: value, pagina: undefined, ordenar: undefined, q: undefined, grupo: undefined })
  return (
    <div className="fn-report-filters">
      <Tabs
        label="Periodo"
        active={range}
        onChange={(periodo) => update({ periodo, pagina: undefined, inicio: undefined, fin: undefined })}
        items={[
          ['7', '7 días'],
          ['30', '30 días'],
          ['90', '90 días'],
          [
            'custom',
            <>
              <CalendarDays size={15} />
              Fechas
            </>,
          ],
        ]}
      />
      <div className="actions">
        <select
          aria-label="Filtrar por cliente"
          value={scope.client ?? ''}
          onChange={(e) => select('cliente', e.target.value)}
        >
          <option value="">Todos los clientes</option>
          {options.cliente.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrar por vehículo"
          value={scope.vehicle ?? ''}
          onChange={(e) => select('vehiculo', e.target.value)}
        >
          <option value="">Todos los vehículos</option>
          {options.vehiculo.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {selected && (
          <button
            type="button"
            className="fn-click"
            onClick={() =>
              update({
                cliente: undefined,
                vehiculo: undefined,
                conductor: undefined,
                ruta: undefined,
                orden: undefined,
                grupo: undefined,
                pagina: undefined,
                q: undefined,
              })
            }
          >
            <X size={15} />
            Quitar filtros
          </button>
        )}
      </div>
      {range === 'custom' && (
        <div className="fn-date-fields">
          <Field label="Desde">
            <input
              type="date"
              value={scope.start}
              max={scope.end}
              onChange={(e) => select('inicio', e.target.value)}
            />
          </Field>
          <Field label="Hasta">
            <input
              type="date"
              value={scope.end}
              min={scope.start}
              max={s.today}
              onChange={(e) => select('fin', e.target.value)}
            />
          </Field>
        </div>
      )}
    </div>
  )
}

function Insights({ rows, total: t, open }: { rows: Entry[]; total: Summary; open: Inspect }) {
  const waits = rows.filter((r) => r.wait > 0).sort((a, b) => b.wait - a.wait)
  const lost = rows.filter((r) => r.failed)
  const delays = rows.filter((r) => r.late > 0)
  const worst = groups(delays, (r) => r.order.destination.city).sort((a, b) => b.late - a.late)[0]
  const empty = rows.filter((r) => r.order.emptyKm > 0).sort((a, b) => b.order.emptyKm - a.order.emptyKm)
  return (
    <Panel title="Dónde se va el margen">
      <Row
        icon={<Clock3 size={18} className="fn-amber" />}
        title="Espera en muelles"
        info={duration(t.waitMin) + ' · ' + money(t.fee) + ' repercutidos'}
        end={<strong>{money(t.wait)}</strong>}
        onClick={() => open(waits, 'Coste de las esperas')}
      />
      <Row
        icon={<PackageReturn />}
        title="Fallos y devoluciones"
        info={t.failed + ' expediciones sin venta'}
        end={<strong className={t.lost ? 'fn-red' : ''}>{money(t.lost)}</strong>}
        onClick={() => open(lost, 'Fallidas y devueltas')}
      />
      <Row
        icon={<RouteIcon size={18} className="fn-blue" />}
        title="Kilómetros en vacío"
        info={num(t.empty) + ' de ' + num(t.km) + ' km'}
        end={<strong>{t.emptyPct === undefined ? '—' : percent(t.emptyPct)}</strong>}
        onClick={() => open(empty, 'Retornos y km en vacío')}
      />
      <Row
        icon={<Truck size={18} className="fn-green" />}
        title="Puntualidad"
        info={
          worst
            ? worst.id + ' concentra ' + worst.late + ' retrasos'
            : t.delivered + ' entregas sin retraso'
        }
        end={<strong>{t.onTime === undefined ? '—' : percent(t.onTime)}</strong>}
        onClick={() => open(delays, 'Entregas fuera de plazo')}
      />
    </Panel>
  )
}
function PackageReturn() {
  return <BadgeEuro size={18} className="fn-red" />
}

function Overview() {
  const { state: s, params } = useApp()
  const { back, go, detail } = useFinanceNav()
  const [drill, setDrill] = useState<{ rows: Entry[]; title: string }>()
  const scope = useMemo(() => period(s, params), [s, params])
  const days = dayDiff(scope.end, scope.start)
  const invalid = days < 0 || days > 365 || scope.end > s.today
  const [rows, before] = useMemo(
    () =>
      invalid
        ? [[], []]
        : [entries(s, filterOrders(s, scope)), entries(s, filterOrders(s, previous(scope)))],
    [s, scope, invalid],
  )
  const t = summarise(rows),
    prior = summarise(before)
  const client = s.clients.find((c) => c.id === scope.client)
  const vehicle = s.vehicles.find((v) => v.id === scope.vehicle)
  const driver = s.drivers.find((d) => d.id === scope.driver)
  const open: Inspect = (records, title) => setDrill({ rows: records, title })
  const subtitle = [
    dateLabel(scope.start) + ' – ' + dateLabel(scope.end, true),
    rows.length + ' expediciones cerradas',
    vehicle?.plate,
    driver?.name,
    scope.order,
    scope.route,
  ]
    .filter(Boolean)
    .join(' · ')
  const available = s.vehicles.filter(
    (v) =>
      !v.archived &&
      v.type !== 'trailer' &&
      v.status === 'available' &&
      !s.routes.some(
        (r) =>
          r.date === s.today &&
          r.vehicleId === v.id &&
          ['active', 'blocked', 'published'].includes(r.status),
      ),
  )
  const focus = client || vehicle || driver || scope.order || scope.route
  return (
    <div className="page fn-page">
      <PageHeader
        title={client ? 'Rentabilidad de ' + client.name : 'Rentabilidad'}
        subtitle={subtitle}
        back={focus ? back('/informes') : undefined}
        actions={
          <Button disabled={!rows.length} onClick={() => exportEntries(rows)}>
            <Download size={15} />
            Exportar CSV
          </Button>
        }
      />
      <Filters scope={scope} />
      {invalid ? (
        <Notice tone="amber">Selecciona un intervalo de hasta 366 días que termine hoy o antes.</Notice>
      ) : !rows.length ? (
        <div className="panel">
          <Empty
            title="Sin expediciones cerradas"
            description="No hay entregas, devoluciones ni intentos fallidos en esta selección."
            action={<Button onClick={() => go('/informes')}>Ver los últimos 30 días</Button>}
          />
        </div>
      ) : (
        <>
          <Metrics
            items={[
              {
                title: 'Ventas sin IVA',
                value: money(t.revenue),
                info: change(t.revenue, prior.revenue),
                onClick: () =>
                  open(
                    rows.filter((r) => r.revenue > 0),
                    'Ventas por servicio',
                  ),
              },
              {
                title: 'Costes imputados',
                value: money(t.cost),
                info: change(t.cost, prior.cost, true),
                onClick: () => open(rows, 'Costes por servicio'),
              },
              {
                title: 'Beneficio',
                value: money(t.margin),
                info: change(t.margin, prior.margin),
                tone: t.margin < 0 ? 'red' : 'green',
                onClick: () =>
                  open(
                    [...rows].sort((a, b) => a.margin - b.margin),
                    'Beneficio por expedición',
                  ),
              },
              {
                title: 'Margen',
                value: t.revenue ? percent(t.percent) : '—',
                info:
                  prior.revenue && t.revenue ? (
                    <>
                      <ChangeLabel value={t.percent - prior.percent} suffix="pt" /> vs. anterior
                    </>
                  ) : (
                    'Sin base anterior'
                  ),
                tone: t.percent < 0 ? 'red' : t.percent < 10 ? 'amber' : 'green',
                onClick: () =>
                  open(
                    rows.filter((r) => r.margin < 0),
                    'Servicios con pérdidas',
                  ),
              },
            ]}
          />
          <div className="fn-charts">
            <div className="fn-rows">
              <Trend rows={rows} scope={scope} open={open} />
              {client && <Insights rows={rows} total={t} open={open} />}
            </div>
            <div className="fn-rows">
              {client && (
                <RateSimulator key={client.id + '-' + client.rateKm} client={client} rows={rows} />
              )}
              <Panel title="Distribución de costes" action={<strong>{money(t.cost)}</strong>}>
                <CostRing total={t} />
              </Panel>
            </div>
          </div>
          {!client && (
            <div className="fn-chart-pair">
              <Insights rows={rows} total={t} open={open} />
              <Panel title="Rutas con menor margen">
                {groups(rows, (r) => r.route?.id)
                  .sort((a, b) => a.margin - b.margin)
                  .slice(0, 4)
                  .map((g) => (
                    <Row
                      key={g.id}
                      title={g.records[0].route?.name ?? g.id}
                      info={
                        g.id +
                        ' · ' +
                        dateLabel(g.records[0].date) +
                        ' · ' +
                        customer(s, g.records[0].order.clientId)
                      }
                      end={<strong className={amountTone(g.margin)}>{money(g.margin)}</strong>}
                      onClick={() => go(detail('/informes/ruta/' + g.id))}
                    />
                  ))}
              </Panel>
            </div>
          )}
          <div className="fn-wrap">
            <h2 className="section-title">Resultados por actividad</h2>
            <button className="fn-click" type="button" onClick={() => go('/flota')}>
              <Truck size={16} />
              Hoy, {available.length} vehículos libres · {num(available.reduce((n, v) => n + v.kg, 0))}{' '}
              kg <ChevronRight size={14} />
            </button>
          </div>
          <ResultsTable rows={rows} scope={scope} open={open} />
          <p className="fn-small">
            Comparación con los {days + 1} días anteriores. Los costes incluyen gastos pendientes de
            revisar y previsiones de combustible o peajes cuando faltan tickets. La venta recoge el
            importe del servicio menos abonos, sin IVA.
          </p>
        </>
      )}
      {drill && <Drill title={drill.title} rows={drill.rows} close={() => setDrill(undefined)} />}
    </div>
  )
}
export function Reports({ routeId }: { routeId?: string }) {
  return routeId ? <RouteProfit id={routeId} /> : <Overview />
}
