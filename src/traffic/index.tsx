import { useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  CornerDownLeft,
  GanttChart,
  ListChecks,
  Map as MapIcon,
  Plus,
  Search,
  Table2,
  X,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, norm, time } from '@/core/format'
import { lateBy } from '@/core/planning'
import { returnOptions } from '@/core/dispatch'
import type { Route } from '@/core/model'
import { Button, Empty, IconButton, PageHeader, Tabs } from '@/ui'
import { Assignment, SelectOrders, type Editor } from './Assign'
import { Board, Timeline, Week, weekOf } from './Calendar'
import { Pending, Returns } from './Opportunities'
import { OperationsMap, pendingIssue, RouteTable, searchText } from './routeView'
import { RouteDetail } from './RouteDetail'
import './traffic.css'

const modes = ['mapa', 'tabla', 'calendario', 'linea', 'tablero', 'pendientes', 'retornos']
const priority = { blocked: 0, active: 1, published: 2, draft: 3, done: 4 }
function Planner() {
  const { state: s, params, go } = useApp()
  const view = modes.find((v) => v === params.get('vista')) ?? 'mapa'
  const incoming = params.get('dia') ?? ''
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(incoming) && Number.isFinite(Date.parse(incoming)) ? incoming : s.today
  const [creator, create] = useState('')
  const [editor, edit] = useState<Editor>()
  const direct = s.orders.find(
    (o) => !o.archived && o.status === 'accepted' && o.id === params.get('asignar') && !o.routeId,
  )
  const fromUrl: Editor | undefined = direct
    ? {
        orders: [direct],
        driver: params.get('conductor') ?? undefined,
        vehicle: params.get('vehiculo') ?? undefined,
      }
    : undefined
  const week = weekOf(date),
    weekly = view === 'calendario'
  const dayOrWeek = (day: string) => (weekly ? week.includes(day) : day === date)
  const q = params.get('q') ?? '',
    filter = params.get('estado') ?? ''
  const options = useMemo(() => returnOptions(s), [s])
  const raw = s.routes.filter((r) => dayOrWeek(r.date)).sort((a, b) => a.start - b.start)
  const loose = s.orders.filter((o) => !o.archived && o.status === 'accepted' && !o.routeId)
  const pending = loose
    .filter((o) => dayOrWeek(o.date))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.pickup[0] - b.pickup[0])
  const words = norm(q).split(/\s+/).filter(Boolean)
  const flags = (r: Route) => {
    if (filter === 'activas') return r.status === 'active' || r.status === 'blocked'
    if (filter === 'retrasos') return lateBy(s, r) > 0
    if (filter === 'avisos') return !!pendingIssue(s, r)
    return !filter || r.status === filter
  }
  const rows = raw.filter(
    (r) =>
      flags(r) &&
      (view === 'tabla' || !words.length || words.every((word) => searchText(s, r).includes(word))) &&
      (!params.get('conductor') || params.get('conductor') === r.driverId) &&
      (!params.get('vehiculo') || [r.vehicleId, r.trailerId].includes(params.get('vehiculo')!)),
  )
  function change(data: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(data))
      if (v) next.set(k, v)
      else next.delete(k)
    next.delete('pagina')
    go('/trafico' + (next.size ? '?' + next : ''), replace)
  }
  function show(day: string, mode: string) {
    const next = new URLSearchParams()
    if (mode !== 'mapa') next.set('vista', mode)
    if (day !== s.today && mode !== 'retornos') next.set('dia', day)
    if (['mapa', 'tabla', 'calendario', 'linea', 'tablero'].includes(mode) && view !== 'pendientes') {
      for (const k of ['estado', 'q', 'conductor', 'vehiculo'])
        if (params.get(k)) next.set(k, params.get(k)!)
    }
    go('/trafico' + (next.size ? '?' + next : ''))
  }
  function clear() {
    change({ q: '', estado: '', conductor: '', vehiculo: '', ruta: '' })
  }
  const scheduled = { rows, date, pending, edit }
  const filtered = !!(q || filter || params.get('conductor') || params.get('vehiculo'))
  const fleet = rows
    .slice()
    .sort(
      (a, b) =>
        priority[a.status] - priority[b.status] ||
        Number(!!pendingIssue(s, b)) - Number(!!pendingIssue(s, a)),
    )
  const tabs = [
    [
      'mapa',
      <>
        <MapIcon />
        Mapa
      </>,
    ],
    [
      'tabla',
      <>
        <Table2 />
        Tabla
      </>,
    ],
    [
      'calendario',
      <>
        <CalendarDays />
        Semana
      </>,
    ],
    [
      'linea',
      <>
        <GanttChart />
        Agenda
      </>,
    ],
    [
      'tablero',
      <>
        <Columns3 />
        Tablero
      </>,
    ],
    [
      'pendientes',
      <>
        <ListChecks />
        Sin asignar <b>{loose.filter((o) => o.date === date).length}</b>
      </>,
    ],
    [
      'retornos',
      <>
        <CornerDownLeft />
        Retornos {options.length > 0 && <b className="backhaul-count">{options.length}</b>}
      </>,
    ],
  ] as const
  const fixed = view === 'retornos'
  const step = weekly ? 7 : 1
  const assign = editor ?? fromUrl
  return (
    <div className="page traffic-page">
      <PageHeader
        title="Tráfico"
        subtitle={
          fixed ? (
            'Cargas para la vuelta · Hoy, ' + time(s.now)
          ) : (
            <span>
              <span className="dispatch-period">
                {weekly
                  ? 'Semana del ' + dateLabel(week[0]) + ' al ' + dateLabel(week[6])
                  : (date === s.today ? 'Hoy, ' : '') + dateLabel(date, false)}{' '}
                ·{' '}
              </span>
              {raw.length} {raw.length === 1 ? 'ruta' : 'rutas'} · {pending.length} sin asignar
            </span>
          )
        }
        actions={
          <>
            <Button className="traffic-new" onClick={() => go('/expediciones/nueva?dia=' + date)}>
              <Plus />
              Nueva expedición
            </Button>
            <Button variant="primary" onClick={() => create(date < s.today ? s.today : date)}>
              <Plus />
              Crear ruta
            </Button>
          </>
        }
      />
      <div className="dispatch-tools">
        <Tabs items={tabs} active={view} onChange={(mode) => show(date, mode)} label="Planificación" />
        <label className="dispatch-switch">
          <select
            aria-label="Vista de tráfico"
            value={view}
            onChange={(e) => show(date, e.target.value)}
          >
            {modes.map((k, i) => (
              <option key={k} value={k}>
                {
                  [
                    'Mapa',
                    'Tabla',
                    'Semana',
                    'Agenda',
                    'Tablero',
                    'Sin asignar (' + loose.filter((o) => o.date === date).length + ')',
                    'Retornos (' + options.length + ')',
                  ][i]
                }
              </option>
            ))}
          </select>
        </label>
        {!fixed && (
          <div className="dispatch-date">
            <IconButton
              label={weekly ? 'Semana anterior' : 'Día anterior'}
              onClick={() => show(addDays(date, -step), view)}
            >
              <ChevronLeft />
            </IconButton>
            <input
              type="date"
              aria-label="Día de planificación"
              value={date}
              onChange={(e) => {
                if (e.target.value) show(e.target.value, view)
              }}
            />
            <IconButton
              label={weekly ? 'Semana siguiente' : 'Día siguiente'}
              onClick={() => show(addDays(date, step), view)}
            >
              <ChevronRight />
            </IconButton>
            {date !== s.today && (
              <button type="button" className="link" onClick={() => show(s.today, view)}>
                Hoy
              </button>
            )}
          </div>
        )}
      </div>
      {!fixed && view !== 'pendientes' && view !== 'tabla' && (
        <div className="dispatch-filter">
          <label>
            <Search size={16} />
            <input
              aria-label="Buscar rutas"
              placeholder="Buscar rutas…"
              type="search"
              value={q}
              onChange={(e) => change({ q: e.target.value }, true)}
            />
          </label>
          <select
            value={filter}
            aria-label="Estado de las rutas"
            onChange={(e) => change({ estado: e.target.value })}
          >
            <option value="">Estados</option>
            <option value="activas">En carretera</option>
            <option value="avisos">Con incidencia</option>
            <option value="retrasos">Con retraso</option>
            <option value="draft">Asignadas</option>
            <option value="published">Publicadas</option>
            <option value="blocked">Inmovilizadas</option>
            <option value="done">Finalizadas</option>
          </select>
          {params.get('conductor') && (
            <span>{s.drivers.find((d) => d.id === params.get('conductor'))?.name}</span>
          )}
          {params.get('vehiculo') && (
            <span>{s.vehicles.find((v) => v.id === params.get('vehiculo'))?.plate}</span>
          )}
          {filtered && (
            <button type="button" className="link" onClick={clear}>
              <X size={14} />
              Limpiar
            </button>
          )}
          {view === 'mapa' && !filtered && (
            <div className="ops-totals">
              <button type="button" onClick={() => change({ estado: 'avisos' })}>
                <i />
                {raw.filter((r) => pendingIssue(s, r)).length} con incidencia
              </button>
              <button type="button" onClick={() => change({ estado: 'retrasos' })}>
                <i />
                {raw.filter((r) => lateBy(s, r)).length} con retraso
              </button>
            </div>
          )}
        </div>
      )}
      {view === 'tabla' && (filter || params.has('conductor') || params.has('vehiculo')) && (
        <button type="button" className="link justify-self-start" onClick={clear}>
          <X size={14} />
          Mostrar todas las rutas del día
        </button>
      )}
      {view === 'mapa' &&
        (rows.length ? (
          <OperationsMap rows={fleet} />
        ) : (
          <div className="panel">
            <Empty
              title={filtered ? 'Ninguna ruta coincide' : 'Día sin rutas'}
              action={
                filtered ? (
                  <Button onClick={clear}>Limpiar filtros</Button>
                ) : (
                  <Button onClick={() => show(s.today, 'mapa')}>Volver a hoy</Button>
                )
              }
            />
          </div>
        ))}
      {view === 'tabla' && <RouteTable rows={rows} />}
      {view === 'calendario' && <Week {...scheduled} show={show} create={create} />}
      {view === 'linea' && <Timeline {...scheduled} />}
      {view === 'tablero' && <Board {...scheduled} />}
      {view === 'pendientes' && <Pending orders={pending} edit={edit} />}
      {fixed && <Returns options={options} />}
      {creator && (
        <SelectOrders
          date={creator}
          onClose={() => create('')}
          submit={(orders) => {
            create('')
            edit({ orders })
          }}
        />
      )}
      {assign && (
        <Assignment
          key={assign.route?.id ?? assign.orders?.map((o) => o.id).join('-')}
          edit={assign}
          onClose={() => {
            edit(undefined)
            if (direct) change({ asignar: '' }, true)
          }}
        />
      )}
    </div>
  )
}
export function TrafficPage() {
  const { path } = useApp()
  return path.startsWith('/rutas/') ? <RouteDetail /> : <Planner />
}
