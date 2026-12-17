import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, ArrowRight, ChevronRight, FileSearch } from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, money, num } from '@/core/format'
import type { Order, Session, State } from '@/core/model'
import { Button, Empty, Field, Tabs, type Tone } from '@/ui'
import { isDriver } from './library'
import './common.css'

export function customer(s: State, id: string) {
  return s.clients.find((c) => c.id === id)?.name ?? id
}
export function cargoRoute(o: Order) {
  return o.origin.city + ' → ' + o.destination.city
}
export function percent(n: number) {
  return num(n, 1) + ' %'
}
export function duration(minutes: number) {
  return (
    [
      Math.floor(minutes / 60) ? Math.floor(minutes / 60) + ' h' : null,
      minutes % 60 ? Math.round(minutes % 60) + ' min' : null,
    ]
      .filter(Boolean)
      .join(' ') || '0 min'
  )
}
export function amountTone(value: number) {
  return value < 0 ? 'fn-red' : value > 0 ? 'fn-green' : ''
}

/** On small displays a native selector keeps every choice accessible, including the active one. */
export function FinanceTabs<K extends string>({
  items,
  active,
  onChange,
  label,
}: {
  items: readonly (readonly [K, string, number?])[]
  active: K
  onChange: (key: K) => void
  label: string
}) {
  return (
    <div className={'fn-tabs' + (items.length > 5 ? ' fn-tabs-wide' : '')}>
      <Tabs
        active={active}
        onChange={onChange}
        label={label}
        items={items.map(
          ([id, text, count]) =>
            [
              id,
              <>
                {text}
                {count !== undefined && <span className="fn-tab-count">{count}</span>}
              </>,
            ] as const,
        )}
      />
      <select aria-label={label} value={active} onChange={(e) => onChange(e.target.value as K)}>
        {items.map(([id, text, count]) => (
          <option key={id} value={id}>
            {text}
            {count !== undefined ? ' · ' + count : ''}
          </option>
        ))}
      </select>
    </div>
  )
}
export function clientOptions(s: State) {
  return s.clients
    .map((c) => ({ value: c.id, label: c.name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))
}
export function filtersFor(s: State) {
  return {
    cliente: clientOptions(s),
    vehiculo: s.vehicles.map((v) => ({ value: v.id, label: v.plate + ' · ' + v.model })),
    conductor: s.drivers
      .map((d) => ({ value: d.id, label: d.name }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ruta: s.routes.map((r) => ({ value: r.id, label: r.id + ' · ' + r.name })),
  }
}

export function home(session: Session) {
  return isDriver(session) ? '/conductor' : session.role === 'client' ? '/portal' : '/'
}
export function pathWith(path: string, params: URLSearchParams) {
  return path + (params.size ? '?' + params.toString() : '')
}
export function queryPath(
  path: string,
  params: URLSearchParams,
  changes: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  return pathWith(path, next)
}

export function useFinanceNav() {
  const { path, params, session, go } = useApp()
  const ref = params.get('volver')
  const fallback = isDriver(session) ? '/conductor' : session.role === 'client' ? '/portal' : '/'
  function back(other = fallback) {
    if (!ref || !/^\/[a-z][a-z0-9-]*(?:\/|\?|$)/i.test(ref) || ref.includes('\\')) return other
    if (isDriver(session) && !/^\/(?:conductor|documentos)(?:\/|\?|$)/.test(ref)) return other
    if (
      session.role === 'client' &&
      !/^\/(?:portal|documentos|facturacion|presupuestos)(?:\/|\?|$)/.test(ref)
    )
      return other
    if (ref.split('?')[0] === path) return other
    return ref
  }
  function detail(to: string) {
    return to + (to.includes('?') ? '&' : '?') + 'volver=' + encodeURIComponent(pathWith(path, params))
  }
  const update = (changes: Record<string, string | undefined>) =>
    go(queryPath(path, params, changes), true)
  return { back, detail, update, go }
}

export function NotAvailable({
  message = 'Este registro no está disponible para tu perfil.',
}: {
  message?: string
}) {
  const { session, go } = useApp()
  return (
    <section className="panel">
      <Empty
        title="Registro no disponible"
        description={message}
        action={<Button onClick={() => go(home(session))}>Volver al inicio</Button>}
      />
    </section>
  )
}

export type Metric = {
  title: string
  value: ReactNode
  info?: ReactNode
  onClick?: () => void
  active?: boolean
  tone?: Tone
  icon?: ReactNode
}
export function Metrics({ items }: { items: Metric[] }) {
  return (
    <div className="panel fn-metrics">
      {items.map((m) => {
        const cn = 'fn-metric' + (m.active ? ' fn-current' : '')
        const body = (
          <>
            <span>
              {m.icon}
              {m.title}
              {m.onClick ? <ChevronRight size={14} /> : null}
            </span>
            <strong className={m.tone ? 'tone-' + m.tone : ''}>{m.value}</strong>
            {m.info !== undefined ? <small>{m.info}</small> : null}
          </>
        )
        return m.onClick ? (
          <button type="button" className={cn} key={m.title} onClick={m.onClick} aria-pressed={m.active}>
            {body}
          </button>
        ) : (
          <div className={cn} key={m.title}>
            {body}
          </div>
        )
      })}
    </div>
  )
}

export function ChangeLabel({
  value,
  suffix = '%',
  reverse = false,
}: {
  value: number
  suffix?: string
  reverse?: boolean
}) {
  const Arrow = value < 0 ? ArrowDownRight : value > 0 ? ArrowUpRight : ArrowRight
  return (
    <span className={'fn-change ' + amountTone(reverse ? -value : value)}>
      <Arrow size={14} />
      {num(Math.abs(value), 1)} {suffix}
    </span>
  )
}

export function Pairs({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="fn-pairs">
      {rows.map(([label, value], i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function RouteSummary({ order: o }: { order: Order }) {
  const { state: s } = useApp()
  return (
    <div className="fn-summary">
      <div>
        <strong>{customer(s, o.clientId)}</strong>
        <small>
          {o.id} · {dateLabel(o.date, true)}
        </small>
      </div>
      <div>
        <strong>{cargoRoute(o)}</strong>
        <small>
          {o.goods} · {num(o.units)} bultos · {num(o.kg)} kg
        </small>
      </div>
    </div>
  )
}
export function ValueField({
  label,
  value,
  onChange,
  euros = false,
  max = 999999,
  min = 0,
  step,
  hint,
  unit,
  required = true,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  euros?: boolean
  max?: number
  min?: number
  step?: number
  hint?: string
  unit?: string
  required?: boolean
}) {
  const shown = euros ? value / 100 : value
  return (
    <Field label={label} hint={hint}>
      <span className="fn-input">
        <input
          type="number"
          step={step ?? (euros ? 0.01 : 1)}
          min={min}
          max={max}
          required={required}
          value={Number.isFinite(shown) ? shown : ''}
          inputMode={euros || (step ?? 1) < 1 ? 'decimal' : 'numeric'}
          onChange={(e) => {
            const n = e.currentTarget.valueAsNumber
            onChange(euros ? Math.round(n * 100) : n)
          }}
        />
        {(unit || euros) && <span>{unit ?? '€'}</span>}
      </span>
    </Field>
  )
}

export function DocLink({ type, id, label }: { type: string; id: string; label: string }) {
  const { go, detail } = useFinanceNav()
  return (
    <Button onClick={() => go(detail('/documentos/' + type + '/' + id))}>
      <FileSearch size={16} />
      {label}
    </Button>
  )
}
export function MoneyCell({ value }: { value: number }) {
  return <strong className="fn-num">{money(value)}</strong>
}
