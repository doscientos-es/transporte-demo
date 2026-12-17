import { useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  FileText,
  GripVertical,
  LocateFixed,
  PackagePlus,
  Pencil,
  Send,
  Split,
  TriangleAlert,
  Wrench,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, money, num, place, time } from '@/core/format'
import { mapRoute } from '@/core/maps'
import type { Route, Stop } from '@/core/model'
import {
  conflicts,
  duplicateRoute,
  etaOf,
  lateBy,
  nextStop,
  publishRoute,
  requireItem,
  routeOrders,
  unfinished,
  windowOf,
} from '@/core/planning'
import { addToRoute, reorder, splitRoute, utilization } from '@/core/dispatch'
import { report } from '@/core/operations'
import { economics } from '@/finance/costs'
import { RouteMap } from '@/geo'
import { journey, Stage, useBack } from '@/orders/shared'
import {
  Button,
  Confirm,
  Empty,
  Field,
  IconButton,
  Modal,
  Notice,
  PageHeader,
  Panel,
  Row,
  Status,
  Tabs,
} from '@/ui'
import { Assignment, Load, type Editor } from './Assign'
import { DriverLink, period, progress, ResourceRows, RouteStatus } from './routeView'
import './detail.css'

type Action = 'duplicate' | 'repeat' | 'split' | 'pickup' | 'breakdown' | 'edit'
const actionText = {
  duplicate: 'Duplicar ruta',
  repeat: 'Repetir ruta',
  split: 'Dividir ruta',
  pickup: 'Añadir recogida',
}
function Tools({ route: r, mode, close }: { route: Route; mode: Action; close: () => void }) {
  const { state: s, go, mutate } = useApp()
  const [date, setDate] = useState(
    addDays(r.date > s.today ? r.date : s.today, mode === 'repeat' ? 7 : 1),
  )
  const [count, repeat] = useState('3')
  const [interval, setInterval] = useState('7')
  const [chosen, select] = useState<string[]>([])
  const [editor] = useState<Editor>(() => ({ route: r }))
  const next = nextStop(r)
  const orders =
    mode === 'pickup'
      ? s.orders.filter((o) => !o.archived && o.status === 'accepted' && !o.routeId && o.date === r.date)
      : routeOrders(s, r, true)
  const duplicate = mode === 'duplicate' || mode === 'repeat'
  const forecast = (() => {
    if (mode !== 'pickup' || !chosen.length) return null
    const draft = { ...s, routes: [structuredClone(r)], orders: s.orders.slice() }
    draft.routes.push(...s.routes.filter((t) => t.id !== r.id))
    const idx = draft.orders.findIndex((o) => o.id === chosen[0])
    if (idx === -1) return null
    draft.orders[idx] = structuredClone(draft.orders[idx])
    try {
      addToRoute(draft, r.id, chosen[0])
      return { route: draft.routes[0], problems: conflicts(draft, draft.routes[0]) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'No se puede incluir esta recogida.' }
    }
  })()
  if (mode === 'edit') return <Assignment edit={editor} onClose={close} />
  if (mode === 'breakdown')
    return (
      <Confirm
        title="Registrar avería"
        description="Se inmovilizará el vehículo y se abrirá una incidencia urgente. Tráfico buscará otro equipo para las paradas pendientes."
        action="Inmovilizar y buscar relevo"
        danger
        onClose={close}
        onConfirm={() => {
          let id = ''
          if (
            next &&
            mutate((d) => {
              id = report(d, {
                orderId: next.orderId,
                stopId: next.id,
                type: 'Avería',
                text: 'Fallo mecánico. Vehículo detenido en zona segura y pendiente de asistencia.',
                action: 'breakdown',
              }).id
            }, 'Vehículo inmovilizado')
          ) {
            close()
            go('/incidencias/' + id)
          }
        }}
      />
    )
  function save() {
    let target = ''
    if (
      mutate(
        (d) => {
          const route = requireItem(d.routes, r.id)
          if (duplicate) {
            const result = duplicateRoute(
              d,
              route,
              date,
              mode === 'repeat' ? Number(count) : 1,
              Number(interval),
            )
            target =
              result.length > 1 ? '/trafico?vista=calendario&dia=' + date : '/rutas/' + result[0].id
          } else if (mode === 'split') target = '/rutas/' + splitRoute(d, r.id, chosen)
          else addToRoute(d, r.id, chosen[0])
        },
        duplicate
          ? 'Planificación guardada sin publicar'
          : mode === 'split'
            ? 'Se ha creado una segunda ruta'
            : 'Recogida incorporada',
      )
    ) {
      close()
      if (target) go(target)
    }
  }
  return (
    <Modal title={actionText[mode]} onClose={close}>
      <div className="assign-flow">
        {duplicate ? (
          <>
            <p>
              Se copiarán las expediciones de <strong>{r.name}</strong> con referencias nuevas y el mismo
              horario. Si el equipo está ocupado, se buscará otro disponible.
            </p>
            <Field label={mode === 'repeat' ? 'Primera salida' : 'Día de salida'}>
              <input
                type="date"
                min={addDays(s.today, 1)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            {mode === 'repeat' && (
              <div className="two-fields">
                <Field label="Frecuencia">
                  <select value={interval} onChange={(e) => setInterval(e.target.value)}>
                    <option value="1">Cada día</option>
                    <option value="7">Cada semana</option>
                    <option value="14">Cada dos semanas</option>
                  </select>
                </Field>
                <Field label="Número de rutas" hint="De 1 a 15">
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={count}
                    onChange={(e) => repeat(e.target.value)}
                  />
                </Field>
              </div>
            )}
            <Notice>Las rutas quedarán asignadas y pendientes de publicar.</Notice>
          </>
        ) : (
          <>
            <p>
              {mode === 'split'
                ? 'Selecciona las expediciones que quieres trasladar a otro vehículo. Se propondrá un equipo disponible.'
                : 'Elige un servicio del ' + dateLabel(r.date) + ' para añadir al final del recorrido.'}
            </p>
            {orders.map((o) => (
              <label key={o.id} aria-label={'Seleccionar ' + o.id} className="order-check">
                <input
                  type={mode === 'split' ? 'checkbox' : 'radio'}
                  name="servicios"
                  checked={chosen.includes(o.id)}
                  onChange={(e) =>
                    select(
                      mode === 'split'
                        ? e.target.checked
                          ? [...chosen, o.id]
                          : chosen.filter((id) => id !== o.id)
                        : [o.id],
                    )
                  }
                />
                <span>
                  <strong>{journey(o)}</strong>
                  <small>
                    {o.id} · {time(o.pickup[0])} – {time(o.delivery[1])} · {num(o.kg)} kg
                  </small>
                </span>
              </label>
            ))}
            {!orders.length && (
              <Empty
                title="Sin servicios de ese día"
                action={
                  <Button onClick={() => go('/expediciones/nueva?dia=' + r.date)}>
                    Nueva expedición
                  </Button>
                }
              />
            )}
            {forecast?.error && <Notice tone="red">{forecast.error}</Notice>}
            {forecast?.route && (
              <Notice tone={forecast.problems.length ? 'amber' : 'green'}>
                {num(forecast.route.km - r.km, 1)} km adicionales · Final previsto a las{' '}
                {time(forecast.route.end + r.delay)}. {forecast.problems[0]?.message}
              </Notice>
            )}
          </>
        )}
        <div className="actions justify-end">
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={save}
            disabled={
              duplicate
                ? !date
                : !chosen.length ||
                  !!forecast?.error ||
                  (mode === 'split' && chosen.length === orders.length)
            }
          >
            {actionText[mode]}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

const outcomes = {
  done: 'Completada',
  failed: 'Fallida',
  partial: 'Parcial',
  rescheduled: 'Reprogramada',
  returned: 'Devuelta',
  cancelled: 'Cancelada',
}
function Stops({
  route: r,
  selected,
  focus,
}: {
  route: Route
  selected?: number
  focus: (n: number) => void
}) {
  const { state: s, go, mutate } = useApp()
  const { detail } = useBack()
  const [drag, dragging] = useState<number>()
  const first = r.stops.findIndex(unfinished)
  function move(a: number, b: number) {
    dragging(undefined)
    if (a !== b && mutate((d) => reorder(d, r.id, a, b), 'Paradas y previsiones actualizadas')) focus(b)
  }
  const fixed = (st: Stop) => !unfinished(st) || st.arrivedAt != null || r.status === 'blocked'
  return (
    <ol className="road-list">
      {r.stops.map((st, i) => {
        const o = requireItem(s.orders, st.orderId)
        const a = place(o, st)
        const window = windowOf(o, st)
        const issue = s.incidents.find(
          (n) => n.orderId === o.id && n.status !== 'resolved' && (!n.stopId || n.stopId === st.id),
        )
        const late = unfinished(st) && lateBy(s, r, st)
        const moveUp = i > first && !fixed(r.stops[i - 1])
        const moveDown = i + 1 < r.stops.length && !fixed(r.stops[i + 1])
        const movable = !fixed(st) && (moveUp || moveDown) && first >= 0
        return (
          <li key={st.id}>
            <div
              className="road-stop"
              draggable={movable}
              data-current={i === first}
              data-done={st.outcome === 'done'}
              data-selected={selected === i}
              data-drag={drag === i}
              onDragStart={(e) => {
                dragging(i)
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', st.id)
              }}
              onDragOver={(e) => {
                if (movable && drag != null) e.preventDefault()
              }}
              onDragEnd={() => dragging(undefined)}
              onDrop={(e) => {
                e.preventDefault()
                if (drag != null && movable) move(drag, i)
              }}
            >
              <button
                type="button"
                className="stop-index"
                aria-label={'Localizar parada ' + (i + 1)}
                onClick={() => focus(i)}
              >
                {st.outcome === 'done' ? <Check size={15} /> : i + 1}
              </button>
              <button
                type="button"
                className="road-stop-open"
                onClick={() => go(detail('/expediciones/' + o.id))}
              >
                <span>
                  {st.kind === 'pickup' ? 'Recogida' : 'Entrega'} · {o.id}{' '}
                  {st.outcome && ' · ' + outcomes[st.outcome]}
                </span>
                <strong>
                  {a.name} · {a.city}
                </strong>
                <span>
                  {a.street} · {a.dock}
                </span>
                {issue && (
                  <span className="roster-issue">
                    <CircleAlert size={13} />
                    {issue.type}
                  </span>
                )}
              </button>
              <div className="road-stop-end">
                <strong className={late ? 'stop-late' : ''}>
                  {time(st.arrivedAt ?? st.completedAt ?? etaOf(s, r, st))}
                </strong>
                <small>
                  {time(window[0])} – {time(window[1])}
                </small>
              </div>
              <div className="road-tools">
                <IconButton label={'Ver parada ' + (i + 1) + ' en el mapa'} onClick={() => focus(i)}>
                  <LocateFixed />
                </IconButton>
                {movable && (
                  <>
                    <IconButton
                      label={'Subir parada ' + (i + 1)}
                      onClick={() => move(i, i - 1)}
                      disabled={!moveUp}
                    >
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      label={'Bajar parada ' + (i + 1)}
                      onClick={() => move(i, i + 1)}
                      disabled={!moveDown}
                    >
                      <ArrowDown />
                    </IconButton>
                    <GripVertical className="muted" size={16} />
                  </>
                )}
                <IconButton
                  label={'Abrir expedición ' + o.id + ' en la parada ' + (i + 1)}
                  onClick={() => go(detail('/expediciones/' + o.id))}
                >
                  <ChevronRight />
                </IconButton>
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function RouteContent({ route: r }: { route: Route }) {
  const { state: s, session, go, mutate, params } = useApp()
  const { detail, back } = useBack()
  const [action, open] = useState<Action | undefined>(
    params.has('editar') && ['published', 'draft'].includes(r.status) ? 'edit' : undefined,
  )
  const [selected, select] = useState<number>()
  const [tab, view] = useState('stops')
  const active = r.status === 'active',
    blocked = r.status === 'blocked',
    done = r.status === 'done',
    editable = r.status === 'draft' || (r.status === 'published' && !r.startedAt)
  const orders = routeOrders(s, r)
  const issues = s.incidents
    .filter((i) => i.routeId === r.id && i.status !== 'resolved')
    .sort((a, b) => Number(b.type === 'Avería') - Number(a.type === 'Avería'))
  const first = nextStop(r)
  const problems = editable || active ? conflicts(s, r) : []
  const balance = orders
    .filter((o) => o.routeId === r.id && o.status !== 'cancelled')
    .reduce((n, o) => n + economics(s, o).margin, 0)
  const map = mapRoute(s, r)
  function focus(i: number) {
    select(i)
    if (matchMedia('(max-width:980px)').matches)
      document.getElementById('detail-map')?.scrollIntoView({ block: 'center' })
  }
  return (
    <div className="page route-detail">
      <PageHeader
        title={r.name}
        subtitle={
          <span className="actions">
            <RouteStatus route={r} />
            {r.id} · {dateLabel(r.date, true)} · {period(r)}
            {r.recurrence ? ' · Recurrente' : ''}
          </span>
        }
        back={back('/trafico?dia=' + r.date)}
        actions={
          <>
            {editable && (
              <Button onClick={() => open('edit')}>
                <Pencil />
                Editar asignación
              </Button>
            )}
            {!done && !blocked && r.status !== 'draft' && <DriverLink route={r} />}
            {r.status === 'draft' && (
              <Button
                variant="primary"
                onClick={() => mutate((d) => publishRoute(d, r.id), 'Ruta publicada al conductor')}
              >
                <Send />
                Publicar ruta
              </Button>
            )}
            {blocked && issues.length > 0 && (
              <Button variant="primary" onClick={() => go(detail('/incidencias/' + issues[0].id))}>
                Buscar relevo <ArrowRight />
              </Button>
            )}
            {done && (
              <Button onClick={() => open('duplicate')}>
                <Copy />
                Duplicar ruta
              </Button>
            )}
            {session.role === 'director' && (
              <Button
                variant={done ? 'primary' : 'secondary'}
                onClick={() => go(detail('/informes/ruta/' + r.id))}
              >
                <BarChart3 />
                Rentabilidad
              </Button>
            )}
          </>
        }
      />
      {issues.map((i) => (
        <Notice key={i.id} tone={i.priority === 'Alta' ? 'red' : 'amber'}>
          <div className="route-attention">
            <span>
              <strong>{i.type}</strong> · {i.text}
            </span>
            <button type="button" className="link" onClick={() => go(detail('/incidencias/' + i.id))}>
              Ver incidencia <ArrowRight size={14} />
            </button>
          </div>
        </Notice>
      ))}
      {problems.length > 0 && (
        <Notice tone={problems.every((p) => p.warning) ? 'amber' : 'red'}>
          {(problems.find((p) => !p.warning) ?? problems[0]).message}
        </Notice>
      )}
      <div className="road-layout">
        <div className="road-main">
          <section className="panel overflow-hidden">
            <div className="road-map" id="detail-map">
              <RouteMap
                routes={[map]}
                selectedStop={selected}
                onStop={(_, i) => {
                  select(i)
                  view('stops')
                  document
                    .getElementById('route-steps')
                    ?.querySelectorAll('li')
                    [i]?.scrollIntoView({ block: 'nearest' })
                }}
              />
            </div>
            <div className="road-stats">
              <span>
                Paradas<b>{progress(r)}</b>
              </span>
              <span>
                Distancia<b>{num(r.km, 1)} km</b>
              </span>
              <span>
                En vacío<b>{num(r.emptyKm, 1)} km</b>
              </span>
              <span>
                {done ? 'Final' : 'Fin previsto'}
                <b>{time(r.endedAt ?? r.end + r.delay)}</b>
              </span>
            </div>
          </section>
          <div className="road-stops" id="route-steps">
            <Tabs
              items={[
                ['stops', 'Paradas · ' + r.stops.length],
                ['orders', 'Expediciones · ' + orders.length],
              ]}
              active={tab}
              onChange={view}
            />
            <section className="panel">
              {tab === 'stops' ? (
                <Stops route={r} selected={selected} focus={focus} />
              ) : (
                orders.map((o) => (
                  <Row
                    key={o.id}
                    title={o.id + ' · ' + journey(o)}
                    info={o.goods + ' · ' + num(o.kg) + ' kg'}
                    end={<Stage order={o} />}
                    onClick={() => go(detail('/expediciones/' + o.id))}
                  />
                ))
              )}
            </section>
          </div>
        </div>
        <div className="road-side">
          <Panel
            title="Equipo y carga"
            action={
              <Status tone={utilization(s, r) > 100 ? 'red' : 'blue'}>
                {utilization(s, r)} % ocupado
              </Status>
            }
          >
            <ResourceRows route={r} />
            <div className="road-load">
              <Load route={r} />
            </div>
            {session.role === 'director' && (
              <Row
                icon={<BarChart3 size={17} />}
                title={done ? 'Margen de la ruta' : 'Margen previsto'}
                end={<b className={balance >= 0 ? 'road-gain' : 'stop-late'}>{money(balance)}</b>}
                onClick={() => go(detail('/informes/ruta/' + r.id))}
              />
            )}
          </Panel>
          <Panel title="Acciones de ruta">
            {(active || editable) && (
              <Row
                icon={<PackagePlus size={17} />}
                title="Añadir recogida"
                onClick={() => open('pickup')}
              />
            )}
            {editable && orders.length > 1 && (
              <Row icon={<Split size={17} />} title="Dividir ruta" onClick={() => open('split')} />
            )}
            {!done && (
              <Row icon={<Copy size={17} />} title="Duplicar ruta" onClick={() => open('duplicate')} />
            )}
            <Row icon={<CalendarPlus size={17} />} title="Repetir ruta" onClick={() => open('repeat')} />
            <Row
              icon={<FileText size={17} />}
              title="Documentos"
              onClick={() => go(detail('/documentos?ruta=' + r.id))}
            />
            {first && (
              <Row
                icon={<TriangleAlert size={17} />}
                title="Registrar incidencia"
                onClick={() => go(detail('/incidencias/nueva?orden=' + first.orderId))}
              />
            )}
            {active && (
              <Row
                icon={<Wrench size={17} />}
                title="Registrar avería"
                onClick={() => open('breakdown')}
              />
            )}
            {done && r.date === s.today && (
              <Row
                icon={<CalendarClock size={17} />}
                title="Ver cargas de retorno"
                onClick={() => go('/trafico?vista=retornos')}
              />
            )}
          </Panel>
        </div>
      </div>
      {action && (
        <Tools
          route={r}
          mode={action}
          close={() => {
            open(undefined)
            if (params.has('editar')) go('/rutas/' + r.id, true)
          }}
        />
      )}
    </div>
  )
}
export function RouteDetail() {
  const { state: s, go, path } = useApp()
  const r = s.routes.find((t) => t.id === path.split('/')[2])
  return r ? (
    <RouteContent route={r} />
  ) : (
    <Empty
      title="Ruta no disponible"
      action={<Button onClick={() => go('/trafico')}>Volver a tráfico</Button>}
    />
  )
}
