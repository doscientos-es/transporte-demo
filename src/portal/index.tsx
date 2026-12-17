import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { SearchField } from '@doscientos/ui/search-field'
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, norm, time } from '@/core/format'
import type { Order } from '@/core/model'
import { Button, Empty, IconButton } from '@/ui'
import { Invoices, Proofs, Quotes } from './Documents'
import { PortalHeader, portalView } from './PortalHeader'
import { Recipient } from './Recipient'
import { RouteTitle, ShipmentDetail } from './ShipmentDetail'
import {
  clientOrders,
  inHistory,
  incidentLabel,
  recipientTracking,
  shipment,
  type Shipment,
} from './tracking'
import './portal.css'
export { PortalHeader }

const titles = {
  envios: 'Mis envíos',
  presupuestos: 'Presupuestos',
  justificantes: 'Justificantes de entrega',
  facturas: 'Facturas',
}
const media = '(max-width: 760px)'
function listen(callback: () => void) {
  const match = window.matchMedia(media)
  match.addEventListener('change', callback)
  return () => match.removeEventListener('change', callback)
}
const narrow = () => window.matchMedia(media).matches
const perPage = 8

function sortPriority(order: Order, summary: Shipment) {
  if (summary.issue) return 0
  if (order.status === 'transit' && order.origin.city !== order.destination.city) return 1
  if (order.status === 'quoted') return 2
  if (order.status === 'request') return 3
  if (order.status === 'transit') return 4
  return 5
}

function ShippingBoard({ id }: { id?: string }) {
  const { state, session, go, params, path } = useApp()
  const mobile = useSyncExternalStore(listen, narrow)
  const filterBox = useRef<HTMLDivElement>(null)
  const orders = clientOrders(state, session)
  const direct = id ? orders.find((o) => o.id === id) : undefined
  const list = orders.map((order) => {
    const issue = state.incidents.find((i) => i.orderId === order.id)
    return { order, summary: shipment(state, order), incident: issue ? incidentLabel(issue) : '' }
  })
  const active = list.filter(({ order }) => !inHistory(order))
  const history = list.filter(({ order }) => inHistory(order))
  const issues = list.filter(({ incident }) => incident)
  const sets = [
    ['activos', 'Activos', active],
    ['historial', 'Historial', history],
    ['incidencias', 'Incidencias', issues],
  ] as const
  const fallback = direct
    ? inHistory(direct)
      ? 'historial'
      : 'activos'
    : !active.length && history.length
      ? 'historial'
      : 'activos'
  const current =
    sets.find(([key]) => key === params.get('grupo')) ?? sets.find(([key]) => key === fallback)!
  const [group, , rows] = current
  const term = params.get('q') ?? ''
  const words = norm(term).split(/\s+/).filter(Boolean)
  const results = rows.filter(({ order: o, summary, incident }) => {
    if (!words.length) return true
    const text = norm(
      [
        o.id,
        o.goods,
        o.origin.city,
        o.origin.street,
        o.origin.name,
        o.destination.city,
        o.destination.name,
        o.destination.street,
        summary.label,
        summary.issue,
        incident,
      ].join(' '),
    )
    return words.every((w) => text.includes(w))
  })
  results.sort((a, b) => {
    if (group === 'activos') {
      const byStatus = sortPriority(a.order, a.summary) - sortPriority(b.order, b.summary)
      return (
        byStatus || a.order.date.localeCompare(b.order.date) || a.order.delivery[0] - b.order.delivery[0]
      )
    }
    const outstanding = Number(!!b.summary.issue) - Number(!!a.summary.issue)
    return (
      (group === 'incidencias' ? outstanding : 0) ||
      b.order.date.localeCompare(a.order.date) ||
      b.order.delivery[0] - a.order.delivery[0]
    )
  })
  const pages = Math.max(1, Math.ceil(results.length / perPage))
  const selectedPage = Math.floor(results.findIndex((item) => item.order.id === id) / perPage) + 1
  const page = Math.max(
    1,
    Math.min(pages, selectedPage || Number.parseInt(params.get('pagina') ?? '1', 10) || 1),
  )
  const begin = (page - 1) * perPage
  const displayed = results.slice(begin, begin + perPage)
  const selected = direct ?? displayed[0]?.order
  const url = (filters: Record<string, string>, order?: string) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(filters)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    return '/portal' + (order ? '/' + order : '') + (next.size ? '?' + next.toString() : '')
  }
  const open = (order: Order) => go(url({}, order.id))
  const updateQuery = (q: string) => go(url({ grupo: group, q, pagina: '' }), true)
  useLayoutEffect(() => {
    if (path === '/portal' && term && !mobile)
      filterBox.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [path, mobile, term])
  if (id && !direct)
    return (
      <Empty
        title="Envío no disponible"
        action={<Button onClick={() => go('/portal')}>Mis envíos</Button>}
      />
    )
  if (mobile && direct)
    return (
      <div className="pt-mobile-detail">
        <h1 className="sr-only">Envío {direct.id}</h1>
        <button
          className="pt-back"
          type="button"
          onClick={() => go(url({ grupo: group, pagina: page > 1 ? String(page) : '' }))}
        >
          <ArrowLeft size={17} /> Mis envíos
        </button>
        <ShipmentDetail order={direct} />
      </div>
    )
  const changePage = (target: number) => {
    go(url({ grupo: group, pagina: target > 1 ? String(target) : '' }))
    if (mobile) window.scrollTo(0, 0)
  }
  return (
    <div className={`pt-board${selected ? '' : ' is-empty'}`}>
      <section className="pt-browser" aria-label="Listado de envíos">
        <div className="pt-filter" ref={filterBox}>
          <fieldset className="pt-groups" aria-label="Filtrar envíos">
            {sets.map(([key, title, values]) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === group}
                onClick={() => go(url({ grupo: key, pagina: '' }))}
              >
                {title} <span>{values.length}</span>
              </button>
            ))}
          </fieldset>
          <SearchField
            value={term}
            aria-label="Buscar envíos"
            className="records-search"
            placeholder="Referencia, ciudad o dirección"
            clearLabel="Borrar búsqueda"
            onChange={updateQuery}
          />
        </div>
        {displayed.length > 0 ? (
          <>
            {displayed.map(({ order, summary, incident }, i) => {
              if (
                mobile &&
                !i &&
                page === 1 &&
                group === 'activos' &&
                !term &&
                order.status === 'transit'
              ) {
                return <ShipmentDetail key={order.id} order={order} preview onOpen={() => open(order)} />
              }
              return (
                <button
                  type="button"
                  key={order.id}
                  className="pt-item"
                  aria-current={!mobile && selected?.id === order.id ? 'true' : undefined}
                  onClick={() => open(order)}
                >
                  <span>
                    <strong>
                      <RouteTitle order={order} />
                    </strong>
                    <span>
                      {order.id} ·{' '}
                      {group === 'incidencias'
                        ? (summary.issue ?? incident)
                        : order.origin.city === order.destination.city
                          ? order.destination.street
                          : order.goods}
                    </span>
                  </span>
                  <span>
                    <span
                      className={
                        'pt-state tone-' +
                        (summary.issue ? 'amber' : group === 'incidencias' ? 'green' : summary.tone)
                      }
                    >
                      {group === 'incidencias'
                        ? summary.issue
                          ? 'En revisión'
                          : 'Resuelta'
                        : summary.issue
                          ? 'Incidencia'
                          : summary.label}
                    </span>
                    <span>
                      {summary.estimate != null ? time(summary.estimate) : dateLabel(order.date)}
                    </span>
                  </span>
                  {mobile && <ChevronRight className="muted" size={15} />}
                </button>
              )
            })}
            <footer className="pt-pagination">
              <span aria-live="polite">
                {begin + 1}–{begin + displayed.length} de {results.length}{' '}
                {results.length === 1 ? 'envío' : 'envíos'}
              </span>
              <div>
                <IconButton
                  label="Página anterior"
                  onClick={() => changePage(page - 1)}
                  disabled={page <= 1}
                >
                  <ChevronLeft />
                </IconButton>
                <IconButton
                  label="Página siguiente"
                  onClick={() => changePage(page + 1)}
                  disabled={page >= pages}
                >
                  <ChevronRight />
                </IconButton>
              </div>
            </footer>
          </>
        ) : (
          <Empty
            title={
              term
                ? 'Sin coincidencias'
                : group === 'incidencias'
                  ? 'Sin incidencias'
                  : group === 'historial'
                    ? 'Aún no hay envíos cerrados'
                    : 'Sin envíos activos'
            }
            description={term ? 'Prueba con otra referencia o dirección.' : undefined}
            action={term ? <Button onClick={() => updateQuery('')}>Limpiar búsqueda</Button> : undefined}
          />
        )}
      </section>
      {!mobile && selected && <ShipmentDetail key={selected.id} order={selected} />}
    </div>
  )
}

export function PortalPage() {
  const { state, session, path, params, go } = useApp()
  const [, screen, id] = path.split('/')
  if (screen === 'seguimiento') return <Recipient tracking={recipientTracking(state, id)} />
  if (session.role !== 'client') return <Empty title="Este espacio pertenece al cliente" />
  const view = portalView(path, params)
  return (
    <div className="pt-portal">
      <PortalHeader />
      <main className="pt-main">
        <div className={'pt-heading' + (id ? ' pt-with-ref' : '')}>
          <h1>{titles[view]}</h1>
          <Button variant="primary" onClick={() => go('/portal/nueva')}>
            <Plus size={17} /> Solicitar envío
          </Button>
        </div>
        {view === 'presupuestos' ? (
          <Quotes />
        ) : view === 'justificantes' ? (
          <Proofs />
        ) : view === 'facturas' ? (
          <Invoices />
        ) : (
          <ShippingBoard id={id} />
        )}
      </main>
    </div>
  )
}
