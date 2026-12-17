import { useState } from 'react'
import {
  ArrowRight,
  BadgeEuro,
  Calculator,
  CheckCheck,
  CircleCheckBig,
  FileClock,
  FileText,
  Plus,
  Send,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, kindLabel, money, num, time } from '@/core/format'
import { orderError } from '@/core/orders'
import type { Order } from '@/core/model'
import { Button, Confirm, Field, Notice, PageHeader, Status } from '@/ui'
import { Records } from '@/ui/Records'
import { acceptQuote, saveQuote } from './actions'
import {
  amountTone,
  cargoRoute,
  clientOptions,
  customer,
  DocLink,
  Metrics,
  NotAvailable,
  Pairs,
  percent,
  RouteSummary,
  useFinanceNav,
  ValueField,
} from './common'
import { PaperActions, PaperView } from './documents'
import { canSeeQuote, manager } from './library'
import { buildPaper } from './paper'
import {
  adjustDistance,
  estimatedHours,
  priceQuote,
  quoteFor,
  tariffs,
  unitsFor,
  withGoal,
} from './pricing'
import type { Quote, Tariff } from './types'
import './quotes.css'

function status(o: Order) {
  return o.status === 'request'
    ? o.quote
      ? 'Borrador'
      : 'Por preparar'
    : o.status === 'quoted'
      ? 'Por aceptar'
      : 'Aceptado'
}
function QuoteTag({ o }: { o: Order }) {
  return (
    <Status tone={o.status === 'request' ? 'amber' : o.status === 'quoted' ? 'blue' : 'green'}>
      {status(o)}
    </Status>
  )
}
export function QuoteList() {
  const { state: s, session, params } = useApp()
  const { go, detail, update, back } = useFinanceNav()
  const office = manager(session)
  const clientId = params.get('cliente')
  const rows = s.orders.filter(
    (o) =>
      !o.archived &&
      o.status !== 'cancelled' &&
      canSeeQuote(session, o) &&
      (o.quote || o.status === 'request' || o.status === 'quoted' || o.status === 'accepted'),
  )
  const sets = [
    ['Solicitudes', rows.filter((o) => o.status === 'request')],
    ['Por aceptar', rows.filter((o) => o.status === 'quoted')],
    ['Aceptados', rows.filter((o) => !['request', 'quoted'].includes(o.status))],
  ] as const
  const icons = [FileClock, Send, CheckCheck]
  function choose(tab: string) {
    update({
      vista: params.get('vista') === tab ? undefined : tab,
      pagina: undefined,
      estado: undefined,
    })
  }
  const shown = sets.find(([key]) => key === params.get('vista'))?.[1] ?? rows
  const value = (o: Order) =>
    o.quote || o.status !== 'request' ? o.price : priceQuote(o, quoteFor(s, o)).revenue
  return (
    <div className="page fn-page">
      <PageHeader
        title={office ? 'Presupuestos' : 'Mis presupuestos'}
        back={office ? (clientId ? back('/clientes/' + clientId) : undefined) : back('/portal')}
        subtitle={
          office
            ? 'Compara tarifas y prepara una oferta a partir de cada solicitud.'
            : 'Revisa el importe y confirma la recogida.'
        }
        actions={
          office ? (
            <Button
              variant="primary"
              onClick={() => go('/expediciones/nueva' + (clientId ? '?cliente=' + clientId : ''))}
            >
              <Plus size={16} />
              Nueva solicitud
            </Button>
          ) : undefined
        }
      />
      {office && (
        <Metrics
          items={sets.map(([key, group], i) => {
            const list = group.filter(
              (o) =>
                (!clientId || o.clientId === clientId) &&
                (!params.get('vehiculo') || kindLabel[o.vehicleType] === params.get('vehiculo')) &&
                o.date >= (params.get('desde') || '') &&
                o.date <= (params.get('hasta') || '9999-12-31'),
            )
            const Icon = icons[i]
            return {
              title: key,
              value: list.length,
              info:
                money(list.reduce((a, o) => a + value(o), 0)) + (i === 0 ? ' estimados' : ' sin IVA'),
              icon: <Icon size={16} />,
              active: params.get('vista') === key,
              onClick: () => choose(key),
            }
          })}
        />
      )}
      <Records<Order>
        name="Presupuestos"
        rows={shown}
        onRow={(o) => go(detail('/presupuestos/' + o.id))}
        search={(o) => o.goods + ' ' + o.channel + ' ' + o.origin.name + ' ' + o.destination.name}
        placeholder="Buscar referencia o trayecto"
        date={(o) => o.date}
        filters={[
          ...(office
            ? [
                {
                  key: 'cliente',
                  label: 'Cliente',
                  value: (o: Order) => o.clientId,
                  options: clientOptions(s),
                },
              ]
            : []),
          { key: 'estado', label: 'Estado', value: status },
          { key: 'vehiculo', label: 'Tipo de vehículo', value: (o) => kindLabel[o.vehicleType] },
        ]}
        columns={[
          {
            key: 'id',
            label: 'Referencia',
            value: (o) => o.id,
            render: (o) => (
              <span className="fn-info">
                <strong>{o.id}</strong>
                <small>{o.channel}</small>
              </span>
            ),
          },
          ...(office
            ? [{ key: 'cliente', label: 'Cliente', value: (o: Order) => customer(s, o.clientId) }]
            : []),
          {
            key: 'ruta',
            label: 'Trayecto',
            value: cargoRoute,
            render: (o) => (
              <div className="fn-info">
                <strong>{cargoRoute(o)}</strong>
                <small>
                  {kindLabel[o.vehicleType]} · {num(o.km)} km
                </small>
              </div>
            ),
          },
          {
            key: 'dia',
            label: 'Servicio',
            value: (o) => o.date,
            render: (o) => dateLabel(o.date, true),
          },
          { key: 'estado', label: 'Estado', value: status, render: (o) => <QuoteTag o={o} /> },
          {
            key: 'importe',
            label: 'Base (€)',
            value: (o) => value(o) / 100,
            right: true,
            render: (o) => (
              <span className="fn-info">
                <strong className="fn-num">{money(value(o))}</strong>
                {o.status === 'request' && <small>Estimación</small>}
              </span>
            ),
          },
        ]}
        mobile={(o) => (
          <span className="fn-stack">
            <span className="fn-wrap">
              <strong>{o.id}</strong>
              <QuoteTag o={o} />
            </span>
            <strong>{cargoRoute(o)}</strong>
            <small>
              {office ? customer(s, o.clientId) + ' · ' : ''}
              {dateLabel(o.date)}
            </small>
            <span className="fn-wrap">
              <span>{kindLabel[o.vehicleType]}</span>
              <strong>{money(value(o))}</strong>
            </span>
          </span>
        )}
      />
    </div>
  )
}

function SharedQuote({ o }: { o: Order }) {
  const { state: s, session, mutate } = useApp()
  const { go, back } = useFinanceNav()
  const [confirm, setConfirm] = useState(false)
  const paper = buildPaper(s, session, 'presupuesto', o.id)
  if (!paper) return <NotAvailable />
  const office = manager(session)
  const accept = () => {
    if (
      mutate(
        (state) => acceptQuote(state, o.id),
        office ? 'Presupuesto aceptado. Tráfico ya tiene la orden.' : 'Transporte confirmado',
      )
    ) {
      setConfirm(false)
      go(office ? '/expediciones/' + o.id : '/portal/' + o.id)
    }
  }
  return (
    <div className="page fn-page fn-document-page">
      <div className="no-print">
        <PageHeader
          title={'Presupuesto ' + o.id}
          back={back(office ? '/presupuestos' : '/portal')}
          subtitle={<QuoteTag o={o} />}
          actions={
            o.status === 'quoted' ? (
              <Button variant="primary" onClick={() => setConfirm(true)}>
                <CircleCheckBig size={16} />
                Aceptar presupuesto
              </Button>
            ) : (
              <Button onClick={() => go((office ? '/expediciones/' : '/portal/') + o.id)}>
                Ver expedición <ArrowRight size={16} />
              </Button>
            )
          }
        />
      </div>
      <div className="fn-wrap no-print">
        <strong>{cargoRoute(o)}</strong>
        <div className="actions">
          <PaperActions paper={paper} />
        </div>
      </div>
      <PaperView paper={paper} />
      {confirm && (
        <Confirm
          title="Aceptar presupuesto"
          description={
            'Confirmas el transporte de ' +
            o.origin.city +
            ' a ' +
            o.destination.city +
            ' por ' +
            money(o.price) +
            ' más IVA. Se mantendrá la referencia ' +
            o.id +
            '.'
          }
          action="Confirmar transporte"
          onClose={() => setConfirm(false)}
          onConfirm={accept}
        />
      )}
    </div>
  )
}
function Editor({ o }: { o: Order }) {
  const { state: s, mutate, switchRole } = useApp()
  const { go, back } = useFinanceNav()
  const [q, setQuote] = useState(() => quoteFor(s, o))
  const [accepting, setAccepting] = useState(false)
  const [more, setMore] = useState(false)
  function patch(data: Partial<Quote>) {
    setQuote((v) => ({ ...v, ...data }))
  }
  const modify = (key: keyof Quote) => (n: number) => patch({ [key]: n })
  const calc = priceQuote(o, q)
  const old = o.status === 'quoted'
  const saved = old && JSON.stringify(o.quote ?? quoteFor(s, o)) === JSON.stringify(q)
  const valid =
    Number.isFinite(calc.revenue + calc.cost) &&
    calc.revenue > 0 &&
    calc.cost > 0 &&
    Number.isFinite(q.target)
  const insufficient = valid && calc.margin < 0
  const placeToFix = orderError({ ...o, km: q.km, emptyKm: q.emptyKm })
  const fixed = valid ? money(calc.revenue) : '—'
  const unit = tariffs[q.basis]
  const selectBasis = (basis: Tariff) => patch({ basis })
  function save(share: boolean) {
    if (
      mutate(
        (state) => saveQuote(state, o.id, q, share),
        share ? 'Oferta disponible en el portal del cliente' : 'Borrador guardado',
      )
    ) {
      if (share) setMore(false)
    }
  }
  function accept() {
    if (mutate((state) => acceptQuote(state, o.id), 'Oferta aceptada. Ya puedes asignar el servicio.')) {
      setAccepting(false)
      go('/expediciones/' + o.id)
    }
  }
  const apply = () => setQuote(withGoal(o, q))
  const viewClient = () => switchRole('client', o.clientId, '/presupuestos/' + o.id)
  const canShare = valid && !insufficient && !placeToFix
  return (
    <div className="page fn-page">
      <PageHeader
        title={'Presupuesto ' + o.id}
        back={back('/presupuestos')}
        subtitle={
          <span className="fn-heading">
            <QuoteTag o={o} />
            {kindLabel[o.vehicleType]} · {dateLabel(o.date, true)} · {time(o.pickup[0])} –{' '}
            {time(o.delivery[1])}
          </span>
        }
        actions={
          <>
            <Button onClick={() => go('/expediciones/' + o.id)}>Ver solicitud</Button>
            {saved && <DocLink type="presupuesto" id={o.id} label="Ver documento" />}
          </>
        }
      />
      {saved && (
        <Notice tone="green">
          <div className="fn-wrap">
            <div>
              <strong>Presupuesto compartido</strong>
              <br />
              El cliente ya puede aceptarlo en su portal.
            </div>
            <div className="actions">
              <Button onClick={() => setAccepting(true)}>Registrar aceptación</Button>
              <Button variant="primary" onClick={viewClient}>
                <UserRound size={16} />
                Ver como cliente
              </Button>
            </div>
          </div>
        </Notice>
      )}
      {placeToFix && (
        <Notice tone="amber">
          {placeToFix}{' '}
          <button className="link" type="button" onClick={() => go('/expediciones/' + o.id)}>
            Completar solicitud
          </button>
        </Notice>
      )}
      <form
        className="fn-detail"
        onSubmit={(e) => {
          e.preventDefault()
          if (canShare && !saved) save(true)
        }}
      >
        <div className="panel">
          <div className="fn-section">
            <RouteSummary order={o} />
          </div>
          <section className="fn-section">
            <h2>Tarifa de venta</h2>
            <div className="fn-grid-2">
              <Field label="Unidad de tarifa">
                <select value={q.basis} onChange={(e) => selectBasis(e.target.value as Tariff)}>
                  {(Object.keys(tariffs) as Tariff[]).map((key) => (
                    <option
                      key={key}
                      value={key}
                      disabled={
                        (key === 'pallet' && !o.pallets) ||
                        (key === 'weight' && !o.kg) ||
                        (key === 'volume' && !o.m3)
                      }
                    >
                      {tariffs[key].label}
                    </option>
                  ))}
                </select>
              </Field>
              <ValueField
                label={
                  q.basis === 'fixed'
                    ? 'Importe por servicio'
                    : 'Precio por ' +
                      { km: 'km', stop: 'parada', pallet: 'palé', weight: 'tonelada', volume: 'm³' }[
                        q.basis
                      ]
                }
                euros
                value={q.rates[q.basis]}
                min={0.01}
                onChange={(n) => patch({ rates: { ...q.rates, [q.basis]: n } })}
              />
              <ValueField
                label="Kilómetros en carga"
                min={1}
                max={25000}
                value={q.km}
                onChange={(n) => setQuote((current) => adjustDistance(o, current, 'km', n))}
                unit="km"
              />
              <ValueField
                label="Retorno en vacío"
                max={25000}
                value={q.emptyKm}
                onChange={(n) => setQuote((current) => adjustDistance(o, current, 'emptyKm', n))}
                unit="km"
              />
              {q.basis === 'stop' && (
                <ValueField
                  label="Paradas facturables"
                  min={1}
                  max={500}
                  value={q.stops}
                  onChange={modify('stops')}
                />
              )}
              <ValueField label="Peajes repercutidos" euros value={q.tolls} onChange={modify('tolls')} />
              <ValueField
                label="Otros suplementos"
                euros
                value={q.supplement}
                onChange={modify('supplement')}
              />
              <ValueField
                label="Espera prevista"
                max={1440}
                value={q.waitMin}
                onChange={modify('waitMin')}
                unit="min"
              />
              <ValueField
                label="Recargo de urgencia"
                value={q.urgencyPercent}
                max={100}
                onChange={modify('urgencyPercent')}
                unit="%"
              />
            </div>
            {valid && (
              <div className="fn-price-calc">
                <span>
                  {num(calc.units, Number.isInteger(calc.units) ? 0 : 3)} {unit.unit} ×{' '}
                  {money(q.rates[q.basis])}
                </span>
                <strong>{money(calc.base)}</strong>
              </div>
            )}
          </section>
          <section className="fn-section">
            <button
              type="button"
              className="fn-wrap"
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              <span className="fn-heading">
                <SlidersHorizontal size={17} />
                <strong>Costes del trayecto</strong>
              </span>
              <span className="fn-blue">{more ? 'Ocultar' : 'Ajustar'}</span>
            </button>
            {more && (
              <div className="fn-grid-2">
                <ValueField
                  label="Horas de trabajo"
                  value={q.hours}
                  min={0.25}
                  max={1000}
                  step={0.25}
                  onChange={(hours) => patch({ hours, manualHours: true })}
                  hint={q.manualHours ? 'Ajuste manual' : 'Estimación según la distancia'}
                  unit="h"
                />
                <ValueField
                  label="Coste por hora"
                  value={q.hourly}
                  min={0.01}
                  euros
                  onChange={modify('hourly')}
                />
                <ValueField
                  label="Vehículo por km"
                  hint="Sin carburante"
                  value={q.vehicleKm}
                  min={0.01}
                  euros
                  onChange={modify('vehicleKm')}
                />
                <ValueField
                  label="Consumo en l/100 km"
                  value={q.liters100}
                  max={150}
                  step={0.1}
                  onChange={modify('liters100')}
                />
                <ValueField
                  label="Precio por litro"
                  value={q.fuelLiter}
                  min={0.01}
                  euros
                  onChange={modify('fuelLiter')}
                />
                {q.manualHours && (
                  <Button
                    disabled={!Number.isFinite(q.km + q.emptyKm)}
                    onClick={() =>
                      patch({ manualHours: false, hours: estimatedHours(o, q.km, q.emptyKm) })
                    }
                  >
                    Recalcular horas según km
                  </Button>
                )}
              </div>
            )}
            {valid && (
              <Pairs
                rows={[
                  [num(calc.totalKm) + ' km · Vehículo', money(calc.running)],
                  ['Combustible', money(calc.fuel)],
                  ['Conductor · ' + num(q.hours, 2) + ' h', money(calc.labor)],
                  ['Peajes y espera', money(q.tolls + calc.waiting)],
                ]}
              />
            )}
            <Field label="Condiciones para el cliente" hint="Se incluirán en el presupuesto">
              <textarea
                rows={2}
                maxLength={420}
                placeholder="Accesos, condiciones de carga o plazo de validez"
                value={q.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </Field>
          </section>
        </div>
        <div className="fn-rows fn-price-sticky">
          <section className="panel">
            <div className="fn-section">
              <div className="fn-wrap">
                <h2>Resultado previsto</h2>
                <Calculator size={19} className="muted" />
              </div>
              <div className="fn-stack" aria-live="polite">
                <strong className="fn-large">{fixed}</strong>
                <span className="fn-small">Precio al cliente sin IVA</span>
              </div>
              {valid && (
                <>
                  <div className="fn-split">
                    <span style={{ width: Math.min(100, (calc.cost / calc.revenue) * 100) + '%' }} />
                    <span style={{ flex: 1 }} />
                  </div>
                  <Pairs
                    rows={[
                      [
                        <span key="cost" className="fn-heading">
                          <i className="fn-dot" style={{ background: 'var(--brand)' }} />
                          Coste estimado
                        </span>,
                        money(calc.cost),
                      ],
                      [
                        <span key="margin" className="fn-heading">
                          <i className="fn-dot" style={{ background: 'var(--good)' }} />
                          Margen
                        </span>,
                        <strong key="gain" className={amountTone(calc.margin)}>
                          {money(calc.margin)} · {percent(calc.percent)}
                        </strong>,
                      ],
                    ]}
                  />
                </>
              )}
              {insufficient && (
                <Notice tone="red">
                  Faltan {money(-calc.margin)} para cubrir costes. Ajusta la tarifa antes de compartir.
                </Notice>
              )}
              {valid && q.emptyKm > 0 && (
                <p className="fn-small">
                  El retorno añade {money(calc.emptyCost)} de vehículo y combustible.
                </p>
              )}
            </div>
            <div className="fn-section">
              <ValueField
                label="Margen objetivo"
                value={q.target}
                max={99}
                step={0.1}
                unit="%"
                onChange={modify('target')}
              />
              <Button onClick={apply} disabled={!valid}>
                <BadgeEuro size={16} />
                Aplicar precio objetivo {valid ? money(calc.target) : ''}
              </Button>
            </div>
            <div className="fn-section">
              {saved ? (
                <Button variant="primary" onClick={viewClient}>
                  <UserRound size={16} />
                  Abrir portal del cliente
                </Button>
              ) : (
                <Button type="submit" variant="primary" disabled={!canShare}>
                  <Send size={16} />
                  {old ? 'Actualizar y compartir' : 'Guardar y compartir'}
                </Button>
              )}
              {!old && (
                <Button disabled={!valid} onClick={() => save(false)}>
                  <FileText size={16} />
                  Guardar borrador
                </Button>
              )}
            </div>
          </section>
          <section className="panel fn-section">
            <h2>Comparar tarifas</h2>
            <div className="fn-compare">
              {(Object.keys(tariffs) as Tariff[])
                .filter((key) => unitsFor(o, q, key) > 0)
                .map((key) => {
                  const alt = priceQuote(o, q, key)
                  return (
                    <button
                      type="button"
                      key={key}
                      onClick={() => selectBasis(key)}
                      aria-pressed={q.basis === key}
                    >
                      <span className="fn-stack">
                        {tariffs[key].label}
                        <small className="fn-unit">
                          {Number.isFinite(q.rates[key]) ? money(q.rates[key]) : '—'} ×{' '}
                          {num(alt.units, Number.isInteger(alt.units) ? 0 : 3)}
                        </small>
                      </span>
                      <strong>{Number.isFinite(alt.revenue) ? money(alt.revenue) : '—'}</strong>
                      <small className={amountTone(alt.margin)}>
                        {Number.isFinite(alt.percent) ? percent(alt.percent) : '—'}
                      </small>
                    </button>
                  )
                })}
            </div>
            <p className="fn-small">
              Los importes parten de la tarifa por km. Elige otra unidad y ajusta su precio para comparar
              el margen.
            </p>
          </section>
        </div>
      </form>
      {accepting && (
        <Confirm
          title="Registrar aceptación"
          description={
            'Confirma la aceptación de ' +
            customer(s, o.clientId) +
            ' por ' +
            money(o.price) +
            ' sin IVA. La expedición pasará a tráfico.'
          }
          action="Confirmar aceptación"
          onClose={() => setAccepting(false)}
          onConfirm={accept}
        />
      )}
    </div>
  )
}
export function QuoteDetail({ id }: { id: string }) {
  const { state: s, session } = useApp()
  const o = s.orders.find((row) => row.id === id)
  if (!o || !canSeeQuote(session, o)) return <NotAvailable />
  return manager(session) && !o.archived && (o.status === 'request' || o.status === 'quoted') ? (
    <Editor key={o.id + '-' + o.status + '-' + o.events.length} o={o} />
  ) : (
    <SharedQuote o={o} />
  )
}
