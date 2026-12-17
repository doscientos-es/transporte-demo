import { useMemo, useState } from 'react'
import { ArrowRight, BadgeEuro, Calculator, ChevronRight, TrendingUp } from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, downloadCsv, money, num, statusLabel } from '@/core/format'
import type { Client, OrderStatus } from '@/core/model'
import { Button, Confirm, Empty, Modal, Notice, Status, type Tone } from '@/ui'
import { Records } from '@/ui/Records'
import { type Entry, rateForMargin, summarise, tariffSimulation } from './analysis'
import {
  amountTone,
  cargoRoute,
  customer,
  duration,
  MoneyCell,
  Pairs,
  percent,
  useFinanceNav,
  ValueField,
} from './common'

export function exportEntries(rows: Entry[], name = 'Rentabilidad') {
  downloadCsv(name, [
    [
      'Expedición',
      'Ruta',
      'Cliente',
      'Fecha',
      'Trayecto',
      'Estado',
      'Venta EUR',
      'Coste previsto EUR',
      'Coste imputado EUR',
      'Combustible EUR',
      'Peajes EUR',
      'Coste espera EUR',
      'Costes adicionales EUR',
      'Margen EUR',
      'Margen %',
      'Km en carga',
      'Km en vacío',
      'Espera min',
      'Facturado neto EUR',
    ],
    ...rows.map((r) => [
      r.id,
      r.route?.id ?? '',
      r.order.clientId,
      r.date,
      cargoRoute(r.order),
      statusLabel[r.order.status],
      r.revenue / 100,
      r.order.plannedCost / 100,
      r.cost / 100,
      r.fuelCost / 100,
      r.tollCost / 100,
      r.wait / 100,
      r.extras / 100,
      r.margin / 100,
      r.revenue ? Number(r.percent.toFixed(2)) : '',
      r.order.km,
      r.order.emptyKm,
      r.order.waitMin,
      r.billed / 100,
    ]),
  ])
}

const outcome = (status: OrderStatus): Tone =>
  status === 'delivered'
    ? 'green'
    : ['failed', 'returned', 'cancelled'].includes(status)
      ? 'red'
      : 'blue'
export function Services({ rows }: { rows: Entry[] }) {
  const { state: s } = useApp()
  const { detail, go } = useFinanceNav()
  return (
    <Records<Entry>
      name="Resultado por expedición"
      rows={rows}
      placeholder="Buscar referencia o trayecto"
      initialSort="margen"
      search={(r) => [r.id, cargoRoute(r.order), customer(s, r.order.clientId), r.route?.id].join(' ')}
      onRow={(r) => go(detail('/expediciones/' + r.id))}
      filters={[
        {
          key: 'resultado',
          label: 'Resultado',
          value: (r) => (r.margin < 0 ? 'Pérdida' : 'Margen positivo'),
        },
        { key: 'situacion', label: 'Estado', value: (r) => statusLabel[r.order.status] },
      ]}
      date={(r) => r.date}
      columns={[
        {
          key: 'id',
          label: 'Expedición',
          value: (r) => r.id,
          render: (r) => (
            <span className="fn-info">
              <strong>{r.id}</strong>
              <small>{cargoRoute(r.order)}</small>
            </span>
          ),
        },
        { key: 'cliente', label: 'Cliente', value: (r) => customer(s, r.order.clientId), hidden: true },
        {
          key: 'ruta',
          label: 'Ruta',
          value: (r) => r.route?.id ?? '',
          render: (r) =>
            r.route ? (
              <button
                type="button"
                className="fn-click"
                onClick={() => go(detail('/informes/ruta/' + r.route!.id))}
              >
                {r.route.id}
                <ArrowRight size={14} />
              </button>
            ) : (
              '—'
            ),
        },
        { key: 'fecha', label: 'Fecha', value: (r) => r.date, render: (r) => dateLabel(r.date) },
        {
          key: 'estado',
          label: 'Estado',
          value: (r) => statusLabel[r.order.status],
          render: (r) => <Status tone={outcome(r.order.status)}>{statusLabel[r.order.status]}</Status>,
        },
        {
          key: 'espera',
          label: 'Espera (min)',
          value: (r) => r.order.waitMin,
          render: (r) => duration(r.order.waitMin),
          right: true,
          hidden: true,
        },
        {
          key: 'venta',
          label: 'Venta (€)',
          value: (r) => r.revenue / 100,
          render: (r) => money(r.revenue),
          right: true,
        },
        {
          key: 'coste',
          label: 'Coste (€)',
          value: (r) => r.cost / 100,
          render: (r) => money(r.cost),
          right: true,
        },
        {
          key: 'margen',
          label: 'Margen (€)',
          value: (r) => r.margin / 100,
          render: (r) => <strong className={amountTone(r.margin)}>{money(r.margin)}</strong>,
          right: true,
        },
        {
          key: 'rentabilidad',
          label: 'Margen (%)',
          value: (r) => (r.revenue ? Number(r.percent.toFixed(2)) : ''),
          render: (r) => (r.revenue ? percent(r.percent) : '—'),
          right: true,
          hidden: true,
        },
      ]}
      mobile={(r) => (
        <span className="fn-stack">
          <span className="fn-wrap">
            <strong>{r.id}</strong>
            <Status tone={outcome(r.order.status)}>{statusLabel[r.order.status]}</Status>
          </span>
          <span>{cargoRoute(r.order)}</span>
          <small>
            {dateLabel(r.date)} · {r.route?.id}
          </small>
          <span className="fn-wrap">
            Margen<strong className={amountTone(r.margin)}>{money(r.margin)}</strong>
          </span>
        </span>
      )}
    />
  )
}

export function Drill({ title, rows, close }: { title: string; rows: Entry[]; close: () => void }) {
  const { go, detail } = useFinanceNav()
  const t = summarise(rows)
  const [count, setCount] = useState(12)
  return (
    <Modal title={title} onClose={close} wide>
      <div className="fn-rows">
        <div className="fn-wrap">
          <strong>{rows.length} expediciones</strong>
          <Button disabled={!rows.length} onClick={() => exportEntries(rows)}>
            Descargar CSV
          </Button>
        </div>
        <Pairs
          rows={[
            ['Venta sin IVA', money(t.revenue)],
            ['Coste imputado', money(t.cost)],
            ['Margen', money(t.margin) + (t.revenue ? ' · ' + percent(t.percent) : '')],
          ]}
        />
        {!rows.length ? (
          <Empty title="Sin expediciones" description="Amplía el periodo o cambia de cliente." />
        ) : (
          <div>
            {rows.slice(0, count).map((r) => (
              <div key={r.id} className="fn-invoice-line">
                <div className="fn-wrap">
                  <button
                    type="button"
                    className="fn-click"
                    onClick={() => go(detail('/expediciones/' + r.id))}
                  >
                    {r.id} · {cargoRoute(r.order)} <ChevronRight size={13} />
                  </button>
                  <span className={amountTone(r.margin)}>
                    <MoneyCell value={r.margin} />
                  </span>
                </div>
                <div className="fn-wrap">
                  <small className="muted">
                    {dateLabel(r.date)} · {statusLabel[r.order.status]}
                    {r.order.waitMin ? ' · ' + duration(r.order.waitMin) + ' de espera' : ''}
                  </small>
                  {r.route && (
                    <button
                      className="fn-click"
                      type="button"
                      onClick={() => go(detail('/informes/ruta/' + r.route!.id))}
                    >
                      Ruta {r.route.id}
                      <ChevronRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {count < rows.length && (
              <Button onClick={() => setCount((c) => c + 12)}>Ver más expediciones</Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

export function RateSimulator({ client, rows }: { client: Client; rows: Entry[] }) {
  const { mutate } = useApp()
  const floor = useMemo(() => rateForMargin(rows, client.rateKm), [rows, client.rateKm])
  const [next, setNext] = useState(() =>
    Math.min(
      5000,
      Math.max(
        Math.round(client.rateKm * 1.12),
        (floor ?? 0) > client.rateKm ? (rateForMargin(rows, client.rateKm, 5) ?? floor ?? 1) : 1,
      ),
    ),
  )
  const [confirm, setConfirm] = useState(false)
  const [saved, setSaved] = useState<number>()
  const current = summarise(rows)
  const valid = Number.isInteger(next) && next > 0 && next <= 5000
  const sim = tariffSimulation(rows, client.rateKm, valid ? next : client.rateKm)
  const gain = sim.margin - current.margin
  const change = client.rateKm ? (next / client.rateKm - 1) * 100 : 0
  const lower = Math.max(1, Math.min(Math.floor(client.rateKm * 0.85), valid ? next : client.rateKm))
  const upper = Math.min(
    5000,
    Math.max(lower + 100, Math.ceil(client.rateKm * 1.7), valid ? next : client.rateKm),
  )
  const applied = saved === next && next === client.rateKm
  function save() {
    if (
      mutate((s) => {
        const c = s.clients.find((c) => c.id === client.id)
        if (!c || !valid || client.rateKm !== c.rateKm)
          throw new Error('La tarifa ha cambiado. Revisa el importe antes de guardar.')
        c.rateKm = next
      }, 'Tarifa actualizada para nuevas solicitudes')
    ) {
      setSaved(next)
      setConfirm(false)
    }
  }
  return (
    <section className="panel fn-rate">
      <div className="panel-title">
        <h2 className="section-title">Simular nueva tarifa</h2>
        <Calculator size={19} className="muted" />
      </div>
      <div className="fn-pad fn-rows">
        <div className="fn-grid-2">
          <div className="fn-stack">
            <span className="fn-small">Tarifa actual por km</span>
            <strong className="fn-large">{money(client.rateKm)}</strong>
          </div>
          <ValueField
            label="Nuevo precio por km"
            value={next}
            min={0.01}
            max={50}
            onChange={setNext}
            euros
          />
        </div>
        <div className="fn-stack">
          <input
            aria-label="Simular precio por kilómetro"
            type="range"
            min={lower}
            max={upper}
            step={1}
            value={valid ? next : client.rateKm}
            onChange={(e) => setNext(e.target.valueAsNumber)}
          />
          <small className="fn-wrap fn-small">
            <span>{money(lower)}</span>
            <strong>
              {valid && change > 0 ? '+' : ''}
              {valid ? percent(change) : 'Revisa el importe'}
            </strong>
            <span>{money(upper)}</span>
          </small>
        </div>
        {applied ? (
          <Notice tone="green">
            Tarifa de {money(next)} por km aplicada a nuevas solicitudes. Se mantienen los importes
            anteriores.
          </Notice>
        ) : (
          <div className="fn-rate-impact">
            <span>
              <TrendingUp size={16} />
              Cambio en el beneficio
            </span>
            <strong className={amountTone(gain)}>
              {gain > 0 ? '+' : ''}
              {money(gain)}
            </strong>
            <span>
              Margen de {current.revenue ? percent(current.percent) : '—'} a{' '}
              {sim.eligible && sim.revenue > 0 ? percent(sim.percent) : '—'}
            </span>
            {floor && floor > client.rateKm && (
              <button className="fn-click" type="button" onClick={() => setNext(floor)}>
                Cubrir costes a {money(floor)}/km
              </button>
            )}
          </div>
        )}
        {!applied && (
          <p className="fn-small">
            Se aplica la diferencia por km a {num(sim.km)} km en carga de {sim.eligible} entregas con
            ingresos. Se conservan costes, devoluciones y suplementos.
          </p>
        )}
        {!valid && <Notice tone="red">Elige un importe entre 0,01 € y 50 € por kilómetro.</Notice>}
        {valid && sim.eligible > 0 && sim.revenue <= 0 && (
          <Notice tone="red">
            El importe simulado dejaría la venta por debajo de un mínimo positivo.
          </Notice>
        )}
        <Button
          variant="primary"
          disabled={!valid || !sim.eligible || sim.revenue <= 0 || client.rateKm === next}
          onClick={() => setConfirm(true)}
        >
          <BadgeEuro size={16} />
          {applied ? 'Tarifa aplicada' : 'Aplicar a nuevas solicitudes'}
        </Button>
      </div>
      {confirm && (
        <Confirm
          title="Actualizar tarifa por kilómetro"
          description={
            client.name +
            ' pasará de ' +
            money(client.rateKm) +
            ' a ' +
            money(next) +
            ' por kilómetro. Los presupuestos guardados, servicios y facturas se conservan.'
          }
          action="Actualizar tarifa"
          onClose={() => setConfirm(false)}
          onConfirm={save}
        />
      )}
    </section>
  )
}
