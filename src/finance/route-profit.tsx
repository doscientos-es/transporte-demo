import { useMemo, useState } from 'react'
import { ArrowRight, Download, ReceiptText, Truck, UserRound } from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, kindLabel, money, num, time } from '@/core/format'
import { mapRoute } from '@/core/maps'
import { Button, Empty, Notice, PageHeader, Panel, Row, Status } from '@/ui'
import { RouteMap } from '@/geo'
import { entries, summarise, type Entry } from './analysis'
import { CostRing, MarginBridge } from './charts'
import { amountTone, duration, Metrics, NotAvailable, Pairs, percent, useFinanceNav } from './common'
import { needsDockReview } from './costs'
import { Drill, exportEntries, Services } from './report-details'

export function RouteProfit({ id }: { id: string }) {
  const { state: s, session } = useApp()
  const { go, detail, back } = useFinanceNav()
  const [show, setShow] = useState<{ title: string; rows: Entry[] }>()
  const route = s.routes.find((r) => r.id === id)
  const map = useMemo(() => (route ? [mapRoute(s, route)] : []), [s, route])
  if (!route) return <NotAvailable />
  const orders = s.orders.filter((o) => o.routeId === id && o.status !== 'cancelled')
  const rows = entries(s, orders)
  const total = summarise(rows)
  const v = s.vehicles.find((v) => v.id === route.vehicleId)
  const d = s.drivers.find((d) => d.id === route.driverId)
  const charges = rows.filter((r) => needsDockReview(r.order))
  const tickets = s.expenses.filter((e) => e.routeId === id)
  const open = (title: string, rowsToOpen = rows) => setShow({ title, rows: rowsToOpen })
  const done = route.status === 'done'
  const delta = total.cost - total.planned
  const costKm = route.km ? Math.round(total.cost / route.km) : 0
  const waiting = total.waitMin
  const view = () => go('/gastos?ruta=' + id)
  const labels = {
    draft: 'En preparación',
    published: 'Publicada',
    active: 'En ruta',
    blocked: 'Detenida',
    done: 'Finalizada',
  }
  return (
    <div className="page fn-page">
      <PageHeader
        title={'Rentabilidad de la ruta ' + route.id}
        back={back('/informes?grupo=rutas')}
        subtitle={
          <span className="fn-heading">
            {dateLabel(route.date, true)} · {time(route.start)} – {time(route.endedAt ?? route.end)}{' '}
            <Status tone={done ? 'green' : route.status === 'blocked' ? 'red' : 'blue'}>
              {labels[route.status]}
            </Status>
          </span>
        }
        actions={
          <>
            <Button onClick={() => exportEntries(rows, route.id)} disabled={!rows.length}>
              <Download size={15} />
              Exportar CSV
            </Button>
            <Button
              variant="primary"
              onClick={() => go(session.role === 'director' ? '/rutas/' + id : '/gastos?ruta=' + id)}
            >
              {session.role === 'director' ? 'Ver ruta' : 'Ver gastos'}
              <ArrowRight size={15} />
            </Button>
          </>
        }
      />
      <section className="panel fn-profit-hero">
        <div className="fn-profit-intro">
          <h2>{route.name}</h2>
          <div className="fn-profit-value">
            <strong className={amountTone(total.margin)}>{money(total.margin)}</strong>
            <span>
              {total.revenue ? percent(total.percent) : 'Sin venta'} · Margen{' '}
              {done ? 'de la ruta' : 'previsto'}
            </span>
          </div>
          <div className="fn-profit-strip">
            <span>
              Venta sin IVA<strong>{money(total.revenue)}</strong>
            </span>
            <span>
              Coste imputado<strong>{money(total.cost)}</strong>
            </span>
          </div>
          <div className="fn-profit-team">
            <button type="button" onClick={() => go('/conductores/' + route.driverId)}>
              <UserRound size={15} />
              {d?.name}
            </button>
            <button type="button" onClick={() => go('/flota/' + route.vehicleId)}>
              <Truck size={16} />
              {v?.plate} · {v && kindLabel[v.type]}
            </button>
          </div>
        </div>
        <div className="fn-profit-map">
          <RouteMap
            routes={map}
            selectedId={id}
            focusId={id}
            compact
            onStop={(routeId, index) => {
              const stop = s.routes.find((r) => r.id === routeId)?.stops[index]
              if (stop) go('/expediciones/' + stop.orderId)
            }}
          />
        </div>
      </section>
      {charges.length > 0 && (
        <Notice tone="amber">
          <div className="fn-wrap">
            <span>
              {duration(charges[0].order.waitMin)} de espera sin revisar · El coste ya está incluido en
              el margen.
            </span>
            <button
              type="button"
              className="link"
              onClick={() => go('/facturacion?tab=esperas&orden=' + charges[0].id)}
            >
              Revisar espera
              <ArrowRight size={15} />
            </button>
          </div>
        </Notice>
      )}
      <Metrics
        items={[
          {
            title: 'Recorrido',
            value: num(route.km, Number.isInteger(route.km) ? 0 : 1) + ' km',
            info: num(route.emptyKm) + ' km en vacío',
            onClick: () => open('Expediciones del recorrido'),
          },
          {
            title: 'Coste por km',
            value: route.km ? money(costKm) : '—',
            info: 'Con combustible y peajes',
            onClick: view,
          },
          {
            title: 'Esperas',
            value: duration(waiting),
            info: money(total.wait) + ' de coste horario',
            onClick: () =>
              open(
                'Esperas en muelle',
                rows.filter((r) => r.wait > 0),
              ),
          },
          {
            title: 'Entregas',
            value: total.delivered + ' / ' + rows.length,
            info: total.failed
              ? total.failed + ' intentos fallidos'
              : total.onTime === undefined
                ? 'Sin confirmar'
                : percent(total.onTime) + ' puntuales',
            onClick: () => open('Resultado de las entregas'),
          },
        ]}
      />
      {rows.length ? (
        <>
          <div className="fn-charts">
            <MarginBridge total={total} />
            <Panel title="Desglose de costes">
              <CostRing total={{ ...total, costKm: route.km ? costKm : undefined }} />
            </Panel>
          </div>
          <div className="fn-chart-pair">
            <Panel title="Presupuesto y ejecución">
              <div className="fn-section fn-divider">
                <Pairs
                  rows={[
                    ['Coste previsto', money(total.planned)],
                    ['Coste imputado', money(total.cost)],
                    [
                      'Desviación',
                      <strong key="delta" className={amountTone(-delta)}>
                        {delta > 0 ? '+' : ''}
                        {money(delta)}
                      </strong>,
                    ],
                    ['Suplementos de espera', money(total.fee)],
                    ['Facturado sin IVA', money(total.billed)],
                  ]}
                />
                <p className="fn-small">
                  El combustible y los peajes previstos se sustituyen por tickets, incluidos los que
                  están en revisión. Las esperas y el resto de gastos se añaden al coste.
                </p>
                {total.pending > 0 && (
                  <Notice tone="amber">
                    {money(total.pending)} en gastos pendientes de aprobación.
                  </Notice>
                )}
              </div>
            </Panel>
            <Panel
              title={'Gastos de ruta · ' + tickets.length}
              action={
                <button type="button" className="fn-click" onClick={view}>
                  Ver gastos <ArrowRight size={15} />
                </button>
              }
            >
              {tickets.length ? (
                tickets
                  .slice(0, 5)
                  .map((e) => (
                    <Row
                      key={e.id}
                      icon={<ReceiptText size={17} />}
                      title={e.category}
                      info={
                        e.description +
                        ' · ' +
                        (e.status === 'pending'
                          ? 'En revisión'
                          : e.status === 'rejected'
                            ? 'Rechazado'
                            : e.status === 'reimbursed'
                              ? 'Reembolsado'
                              : 'Aprobado')
                      }
                      end={<strong>{money(e.amount)}</strong>}
                      onClick={() => go(detail('/gastos?gasto=' + e.id))}
                    />
                  ))
              ) : (
                <Empty
                  title="No hay tickets asociados"
                  description="El coste incluye las previsiones de combustible y peajes."
                  action={<Button onClick={view}>Abrir gastos</Button>}
                />
              )}
            </Panel>
          </div>
          <h2 className="section-title">Resultado de las expediciones</h2>
          <Services rows={rows} />
        </>
      ) : (
        <Empty
          title="Sin expediciones vinculadas"
          description="Las entregas pendientes pueden estar en una ruta de relevo."
        />
      )}
      {show && <Drill title={show.title} rows={show.rows} close={() => setShow(undefined)} />}
    </div>
  )
}
