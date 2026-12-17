import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleParking,
  FileScan,
  Fuel,
  Hotel,
  Info,
  Plus,
  ReceiptText,
  Route as RouteIcon,
  Search,
  Utensils,
  Wrench,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useApp } from '@/core/app'
import { dateLabel, money, norm, num } from '@/core/format'
import { categories, type Expense, type Route } from '@/core/model'
import { Button, Empty, Field, Modal, Notice, Status } from '@/ui'
import { Photos } from './attachments'
import { validOdometer } from './duty'
import { asLiters, cents, expenseStates, recordExpense, type ExpenseInput } from './expenses'
import { CheckLine, FormAction } from './fields'
import { ticketImage, tickets, type Ticket } from './media'
import { docLink, linkTo } from './navigation'

const glyphs = {
  Combustible: Fuel,
  Aparcamiento: CircleParking,
  Hotel,
  Peajes: RouteIcon,
  Dietas: Utensils,
  Reparación: Wrench,
  Otros: ReceiptText,
}

function TicketList({ date, plate, read }: { date: string; plate: string; read: (t: Ticket) => void }) {
  const options = useMemo(
    () => tickets.map((t) => ({ ...t, image: ticketImage(t, date, plate) })),
    [date, plate],
  )
  return (
    <div className="dr-stack">
      <p className="muted">Selecciona el ticket que quieres leer.</p>
      <div className="dr-samples">
        {options.map((t) => (
          <button
            type="button"
            key={t.reference}
            onClick={() => read(t)}
            aria-label={'Leer ticket de ' + t.category.toLowerCase()}
          >
            <img src={t.image} alt={'Ticket de ' + t.description} />
            <strong>{t.category}</strong>
          </button>
        ))}
      </div>
    </div>
  )
}

export function ExpenseForm({ route, routes }: { route: Route; routes: Route[] }) {
  const { state, mutate, go } = useApp()
  const [values, setValues] = useState<ExpenseInput>({
    routeId: route.id,
    date: route.date,
    category: 'Combustible',
    description: '',
    liters: '',
    amount: '',
    odometer: '',
    fullTank: false,
  })
  const [tray, setTray] = useState(false)
  const [sample, setSample] = useState<Ticket>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = routes.find((r) => r.id === values.routeId) ?? route
  const vehicle = state.vehicles.find((v) => v.id === selected.vehicleId)
  const orderIds = [...new Set(selected.stops.map((stop) => stop.orderId))]
  const orders = orderIds.flatMap((id) => state.orders.filter((order) => order.id === id))
  const fuel = values.category === 'Combustible'
  const previous = vehicle?.odometer ?? 0
  const today = selected.date === state.today
  const receipt = values.receipt

  function change(patch: Partial<ExpenseInput>) {
    setError('')
    setValues((current) => ({ ...current, ...patch }))
  }

  function read(ticket: Ticket) {
    setSample(ticket)
    change({
      category: ticket.category,
      description: ticket.description,
      amount: (ticket.amount / 100).toFixed(2).replace('.', ','),
      liters: ticket.liters ? String(ticket.liters) : '',
      fullTank: false,
      receipt: ticketImage(ticket, values.date, vehicle?.plate ?? ''),
    })
    setTray(false)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!cents(values.amount))
      return setError('Indica el importe en euros, con un máximo de dos decimales.')
    if (!values.description.trim()) return setError('Completa el concepto del gasto.')
    if (fuel && !asLiters(values.liters)) return setError('Escribe la cantidad de litros repostados.')
    if (
      fuel &&
      (values.fullTank || values.odometer) &&
      (!values.odometer || !validOdometer(Number(values.odometer), today ? previous : 0))
    )
      return setError('Revisa la lectura del cuentakilómetros.')
    if (
      mutate(
        (s) =>
          recordExpense(s, route.driverId, {
            ...values,
            receipt,
            orderId: orderIds.length === 1 ? orderIds[0] : values.orderId,
          }),
        'Gasto registrado · En revisión',
      )
    )
      go(linkTo('gastos', selected), true)
  }

  const unitPrice = asLiters(values.liters)
    ? money(Math.round(cents(values.amount) / asLiters(values.liters)))
    : ''
  return (
    <form className="dr-form" onSubmit={save} noValidate>
      <div className="dr-form-section">
        <Field label="Ruta">
          <select
            value={selected.id}
            onChange={(e) => {
              const next = routes.find((r) => r.id === e.currentTarget.value)
              if (next)
                change({
                  routeId: next.id,
                  orderId: undefined,
                  date: next.date,
                  odometer: '',
                  fullTank: false,
                })
            }}
          >
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} · {r.name} · {dateLabel(r.date)}
              </option>
            ))}
          </select>
        </Field>
        {orderIds.length > 1 && (
          <Field label="Imputar a">
            <select
              value={values.orderId ?? ''}
              onChange={(e) => change({ orderId: e.currentTarget.value })}
            >
              <option value="">Toda la ruta</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id} · {o.destination.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Photos
          label="Ticket"
          max={1}
          value={receipt ? [receipt] : []}
          onChange={(list) => {
            setSample(undefined)
            change({ receipt: list[0] })
          }}
          onBusy={setBusy}
        />
        {!receipt && (
          <Button aria-expanded={tray} onClick={() => setTray(!tray)} disabled={busy}>
            <FileScan />
            Leer ticket disponible
            <ChevronDown className="dr-push" />
          </Button>
        )}
        {tray && !receipt && <TicketList date={values.date} plate={vehicle?.plate ?? ''} read={read} />}
        {sample && <Notice>Ticket leído. Comprueba los importes antes de guardar.</Notice>}
      </div>
      <div className="dr-form-section">
        <Field label="Categoría">
          <select
            value={values.category}
            onChange={(e) => change({ category: e.currentTarget.value as Expense['category'] })}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <div className="dr-money-date">
          <Field label="Importe (€)">
            <input
              inputMode="decimal"
              maxLength={10}
              value={values.amount}
              onChange={(e) => change({ amount: e.currentTarget.value })}
              placeholder="0,00"
            />
          </Field>
          <Field label="Fecha">
            <input
              type="date"
              min={selected.date}
              max={state.today}
              value={values.date}
              onChange={(e) => change({ date: e.currentTarget.value })}
            />
          </Field>
        </div>
        <Field label="Concepto">
          <input
            value={values.description}
            maxLength={180}
            placeholder="Establecimiento o motivo"
            onChange={(e) => change({ description: e.currentTarget.value })}
          />
        </Field>
        {fuel && (
          <>
            <div className="dr-two">
              <Field
                label="Litros"
                hint={cents(values.amount) && unitPrice ? unitPrice + ' / L' : undefined}
              >
                <input
                  inputMode="decimal"
                  value={values.liters}
                  placeholder="0,00"
                  maxLength={8}
                  onChange={(e) => change({ liters: e.currentTarget.value })}
                />
              </Field>
              <Field label="Odómetro (km)" hint={'Última lectura · ' + num(previous)}>
                <input
                  inputMode="numeric"
                  value={values.odometer}
                  maxLength={7}
                  placeholder={String(previous)}
                  onChange={(e) => change({ odometer: e.currentTarget.value })}
                />
              </Field>
            </div>
            <CheckLine value={values.fullTank} onChange={(v) => change({ fullTank: v })}>
              Depósito lleno
            </CheckLine>
            {values.fullTank && (
              <p className="muted">Indica el kilometraje para calcular el consumo entre llenados.</p>
            )}
          </>
        )}
      </div>
      <FormAction error={error}>
        <Button type="submit" variant="primary" disabled={busy}>
          <Check />
          Guardar gasto{cents(values.amount) > 0 ? ' · ' + money(cents(values.amount)) : ''}
        </Button>
      </FormAction>
    </form>
  )
}

function ExpenseDetail({
  expense: e,
  route,
  close,
}: {
  expense: Expense
  route?: Route
  close: () => void
}) {
  const { state, go } = useApp()
  const item = expenseStates[e.status]
  return (
    <Modal title={e.category} onClose={close}>
      <div className="dr-dialog">
        <div className="dr-between">
          <h2>{money(e.amount)}</h2>
          <Status tone={item.tone}>{item.label}</Status>
        </div>
        <p>{e.description}</p>
        <dl className="dr-info">
          <div>
            <dt>Fecha</dt>
            <dd>{dateLabel(e.date, true)}</dd>
          </div>
          <div>
            <dt>Ruta</dt>
            <dd>{e.routeId}</dd>
          </div>
          {e.orderId && (
            <div>
              <dt>Envío</dt>
              <dd>{e.orderId}</dd>
            </div>
          )}
          <div>
            <dt>Vehículo</dt>
            <dd>{state.vehicles.find((v) => v.id === e.vehicleId)?.plate}</dd>
          </div>
          {e.liters != null && (
            <div>
              <dt>Repostaje</dt>
              <dd>
                {num(e.liters, 2)} L {e.fullTank ? ' · Lleno' : ''}
              </dd>
            </div>
          )}
          {e.odometer != null && (
            <div>
              <dt>Odómetro</dt>
              <dd>{num(e.odometer)} km</dd>
            </div>
          )}
        </dl>
        {e.rejectionReason && <Notice tone="red">{e.rejectionReason}</Notice>}
        {e.review?.note && e.review.note !== e.rejectionReason && <Notice>{e.review.note}</Notice>}
        {e.receipt && (
          <Button onClick={() => go(docLink('ticket', e.id, linkTo('gastos', route)))}>
            <ReceiptText />
            Abrir ticket
            <ArrowRight />
          </Button>
        )}
      </div>
    </Modal>
  )
}

export function myExpenseRoutes(routes: Route[], today: string) {
  return routes.filter((r) => r.date <= today).reverse()
}

export function Expenses({ route, routes }: { route?: Route; routes: Route[] }) {
  const { state, session, go } = useApp()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(12)
  const [selected, setSelected] = useState<Expense>()
  const available = myExpenseRoutes(routes, state.today)
  const initial = available.find((r) => r.id === route?.id) ?? available[0]
  const all = state.expenses
    .filter((e) => e.driverId === session.driverId)
    .sort((a, b) => b.date.localeCompare(a.date))
  const rows = all.filter(
    (e) =>
      (!status || status === e.status) &&
      norm(
        [e.routeId, e.orderId, e.description, e.category, e.date, e.id, money(e.amount)].join(' '),
      ).includes(norm(query)),
  )
  const sum = (entries: Expense[]) => money(entries.reduce((count, e) => count + e.amount, 0))
  const create = initial ? (
    <Button variant="primary" onClick={() => go(linkTo('gasto', initial))}>
      <Plus />
      Registrar gasto
    </Button>
  ) : undefined

  return (
    <div className="dr-page">
      <div className="dr-section">
        <div className="dr-facts">
          <div>
            <strong>{sum(all.filter((e) => e.date === state.today && e.status !== 'rejected'))}</strong>
            <span>Hoy</span>
          </div>
          <div>
            <strong>{sum(all.filter((e) => e.status === 'pending'))}</strong>
            <span>En revisión</span>
          </div>
        </div>
        {create ?? (
          <div className="dr-line">
            <Info />
            Cuando tengas una ruta podrás añadir tus gastos.
          </div>
        )}
      </div>
      {all.length > 0 ? (
        <div className="dr-section">
          <div className="dr-search">
            <Search />
            <input
              placeholder="Buscar por gasto o ruta"
              aria-label="Buscar gasto"
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
          </div>
          <div className="dr-filter-line">
            <strong>
              {rows.length} {rows.length === 1 ? 'gasto' : 'gastos'}
            </strong>
            <select
              aria-label="Estado del gasto"
              value={status}
              onChange={(e) => setStatus(e.currentTarget.value)}
            >
              <option value="">Todos los estados</option>
              {Object.entries(expenseStates).map(([id, s]) => (
                <option value={id} key={id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="dr-list">
            {rows.slice(0, limit).map((e) => {
              const Icon = glyphs[e.category],
                item = expenseStates[e.status]
              return (
                <button type="button" key={e.id} className="dr-row" onClick={() => setSelected(e)}>
                  <span className="dr-icon">
                    <Icon />
                  </span>
                  <span className="dr-row-main">
                    <strong>{e.description || e.category}</strong>
                    <small>
                      {dateLabel(e.date)} · {e.routeId}
                    </small>
                  </span>
                  <span className="dr-row-end">
                    <strong>{money(e.amount)}</strong>
                    <Status tone={item.tone}>{item.label}</Status>
                  </span>
                </button>
              )
            })}
          </div>
          {rows.length > limit && (
            <Button onClick={() => setLimit((n) => n + 12)}>Ver más gastos</Button>
          )}
          {!rows.length && (
            <Empty
              title="Sin gastos para este filtro"
              action={
                <Button
                  onClick={() => {
                    setStatus('')
                    setQuery('')
                  }}
                >
                  Limpiar filtros
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <Empty
          title="Sin gastos registrados"
          description="Los gastos que añadas aquí quedarán asociados a tu ruta."
        />
      )}
      {selected && (
        <ExpenseDetail expense={selected} route={route} close={() => setSelected(undefined)} />
      )}
    </div>
  )
}
