import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react'
import { dateLabel, money, num } from '@/core/format'
import { Tabs } from '@/ui'
import { costParts, type Entry, type Scope, type Summary, timeline } from './analysis'
import { amountTone, percent } from './common'

export function CostRing({ total, action }: { total: Summary; action?: (label: string) => void }) {
  const parts = costParts(total)
  const segments = parts.map((part, index) => {
    const start = total.cost
      ? (parts.slice(0, index).reduce((a, p) => a + p.value, 0) * 100) / total.cost
      : 0
    const share = total.cost ? (part.value / total.cost) * 100 : 0
    return { ...part, share, start }
  })
  return (
    <div className="fn-cost-chart">
      <div className="fn-ring" aria-hidden="true">
        <svg viewBox="0 0 128 128">
          <circle cx="64" cy="64" r="52" stroke="var(--line)" strokeWidth="15" fill="none" />
          {segments.map((seg) => (
            <circle
              key={seg.label}
              cx="64"
              cy="64"
              r="52"
              pathLength="100"
              stroke={seg.color}
              strokeWidth="15"
              fill="none"
              strokeDasharray={
                Math.max(0, seg.share - (seg.share === 100 ? 0 : Math.min(0.7, seg.share * 0.12))) +
                ' 100'
              }
              strokeDashoffset={-seg.start}
              transform="rotate(-90 64 64)"
            />
          ))}
        </svg>
        <div>
          <small>Coste por km</small>
          <strong>{total.costKm === undefined ? '—' : money(total.costKm)}</strong>
        </div>
      </div>
      <div className="fn-cost-key">
        {segments.map((seg) => {
          const contents = (
            <>
              <span className="fn-dot" style={{ background: seg.color }} />
              <span>{seg.label}</span>
              <strong>{money(seg.value)}</strong>
              {action && <ChevronRight size={13} />}
            </>
          )
          return action && seg.value ? (
            <button type="button" key={seg.label} onClick={() => action(seg.label)}>
              {contents}
            </button>
          ) : (
            <div key={seg.label}>{contents}</div>
          )
        })}
      </div>
    </div>
  )
}

export function Trend({
  rows,
  scope,
  open,
}: {
  rows: Entry[]
  scope: Scope
  open: (rows: Entry[], label: string) => void
}) {
  const [mode, setMode] = useState<'ventas' | 'facturas'>('ventas')
  const [hover, setHover] = useState<string>()
  const series = timeline(rows, scope)
  const largest = Math.max(100, ...series.flatMap((d) => [d.revenue, d.cost, Math.abs(d.billed)]))
  const value = series.find((d) => d.start === hover) ?? series.findLast((d) => d.count > 0)
  const label = (d: (typeof series)[number]) =>
    dateLabel(d.start) + (d.end !== d.start ? ' – ' + dateLabel(d.end) : '')
  const billing = mode === 'facturas'
  return (
    <section className="panel fn-trend">
      <div className="panel-title">
        <h2 className="section-title">Evolución</h2>
        <Tabs
          active={mode}
          onChange={setMode}
          items={[
            ['ventas', 'Ventas y costes'],
            ['facturas', 'Facturación'],
          ]}
          label="Serie temporal"
        />
      </div>
      <div className="fn-chart-legend">
        <span>
          <i className="fn-dot" style={{ background: 'var(--brand)' }} />
          {billing ? 'Facturado' : 'Ventas'}{' '}
          <strong>{value ? money(billing ? value.billed : value.revenue) : '—'}</strong>
        </span>
        {!billing && (
          <span>
            <i className="fn-dot" style={{ background: 'var(--fn-reserve)' }} /> Costes{' '}
            <strong>{value ? money(value.cost) : '—'}</strong>
          </span>
        )}
        {value && <small>{label(value)}</small>}
      </div>
      <div className="fn-trend-bars">
        <div className="fn-scale">
          {[1, 0.5, 0].map((r) => (
            <span key={r}>
              {largest >= 100000 && r > 0
                ? num((largest * r) / 100000, 1) + ' mil'
                : num((largest * r) / 100)}{' '}
              €
            </span>
          ))}
        </div>
        <div className="fn-chart-columns">
          {series.map((d, i) => (
            <button
              type="button"
              key={d.start}
              className={d === value ? 'is-highlight' : ''}
              aria-label={
                label(d) +
                ' · ' +
                (billing
                  ? 'Facturado ' + money(d.billed)
                  : 'Ventas ' + money(d.revenue) + ' y costes ' + money(d.cost))
              }
              disabled={!d.count}
              onClick={() => open(d.rows, label(d))}
              onFocus={() => setHover(d.start)}
              onMouseEnter={() => setHover(d.start)}
            >
              <span
                className="fn-bar-value"
                style={{ height: (Math.abs(billing ? d.billed : d.revenue) / largest) * 100 + '%' }}
              />
              {!billing && (
                <span
                  className="fn-bar-value fn-bar-cost"
                  style={{ height: (d.cost / largest) * 100 + '%' }}
                />
              )}
              <small className={i % 2 ? 'fn-odd' : ''}>
                {d.start.slice(8) + '/' + d.start.slice(5, 7)}
              </small>
            </button>
          ))}
        </div>
      </div>
      <p className="fn-chart-caption">
        {billing
          ? 'Bases emitidas menos abonos, agrupadas por fecha del servicio.'
          : 'Abre una columna para consultar sus expediciones.'}
      </p>
    </section>
  )
}

export function MarginBridge({ total: t }: { total: Summary }) {
  const direction = t.margin >= 0
  const Icon = direction ? ArrowUpRight : ArrowDownRight
  const parts = costParts(t).filter((p) => p.value > 0)
  const top = Math.max(t.revenue, 0),
    bottom = Math.min(t.margin, 0)
  const span = top - bottom || 1
  const steps = [
    { label: 'Venta', value: t.revenue, start: 0, end: t.revenue, color: 'var(--brand)' },
    ...parts.map((p, i) => {
      const start = t.revenue - parts.slice(0, i).reduce((a, p) => a + p.value, 0)
      return {
        ...p,
        label: p.label
          .replace('Vehículo y conductor', 'Operación')
          .replace(' en muelle', '')
          .replace(' gastos', ''),
        start,
        end: start - p.value,
        value: -p.value,
      }
    }),
    {
      label: 'Margen',
      value: t.margin,
      start: 0,
      end: t.margin,
      color: direction ? 'var(--good)' : 'var(--bad)',
    },
  ]
  return (
    <section className="panel fn-bridge">
      <div className="panel-title">
        <h2 className="section-title">De la venta al margen</h2>
        <span className={'fn-change ' + amountTone(t.margin)}>
          <Icon size={16} />
          {t.revenue ? percent(t.percent) : 'Sin ingresos'}
        </span>
      </div>
      <div className="fn-bridge-bars">
        <i style={{ bottom: (-bottom / span) * 100 + '%' }} />
        {steps.map((step, i) => (
          <div
            key={step.label}
            className={'fn-bridge-step' + (i === 0 || i === steps.length - 1 ? ' is-end' : '')}
          >
            <div
              style={{
                bottom: ((Math.min(step.start, step.end) - bottom) / span) * 100 + '%',
                height: Math.max(0.7, (Math.abs(step.end - step.start) / span) * 100) + '%',
                background: step.color,
              }}
            >
              <strong>{money(step.value)}</strong>
            </div>
            <span>{step.label}</span>
          </div>
        ))}
      </div>
      <div className="fn-bridge-mini">
        {steps.map((p) => (
          <div key={p.label}>
            <span>{p.label}</span>
            <span className="fn-bar">
              <span style={{ width: (Math.abs(p.value) / span) * 100 + '%', background: p.color }} />
            </span>
            <strong>{money(p.value)}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}
