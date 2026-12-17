import { useMemo, useState } from 'react'
import {
  BadgeEuro,
  Banknote,
  Check,
  ChevronRight,
  CircleCheckBig,
  CircleX,
  FileScan,
  Fuel,
  Hotel,
  ParkingCircle,
  Plus,
  ReceiptText,
  Route as RouteIcon,
  Utensils,
  Wrench,
  X,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, money, num } from '@/core/format'
import { categories, type Expense, type Route } from '@/core/model'
import { expenseStates, type ExpenseInput, recordExpense } from '@/driver/expenses'
import { photoCanvas, ticketImage, tickets, type Ticket } from '@/driver/media'
import { Button, Field, Modal, Notice, PageHeader, Status } from '@/ui'
import { Records, type FilterDef } from '@/ui/Records'
import { reviewExpenses } from './actions'
import { DocLink, filtersFor, Metrics, MoneyCell, Pairs, useFinanceNav } from './common'
import './expenses.css'

const glyphs = {
  Combustible: Fuel,
  Aparcamiento: ParkingCircle,
  Hotel,
  Peajes: RouteIcon,
  Dietas: Utensils,
  Reparación: Wrench,
  Otros: ReceiptText,
}
type ReviewAction = Exclude<Expense['status'], 'pending'>
const labels = { approved: 'Aprobar', reimbursed: 'Registrar reembolso', rejected: 'Rechazar' }
const keys = Object.keys(expenseStates) as Expense['status'][]
const sum = (rows: Expense[]) => rows.reduce((n, e) => n + e.amount, 0)

function AddExpense({ routes, close }: { routes: Route[]; close: () => void }) {
  const { state: s, mutate, params, notify } = useApp()
  const initial = routes.find((r) => r.id === params.get('ruta')) ?? routes[0]
  const [value, setValue] = useState<ExpenseInput>({
    category: 'Combustible',
    amount: '',
    liters: '',
    date: initial.date,
    routeId: initial.id,
    description: '',
    fullTank: false,
    odometer: '',
  })
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState<Ticket>()
  const update = (patch: Partial<ExpenseInput>) => setValue((v) => ({ ...v, ...patch }))
  const route = routes.find((r) => r.id === value.routeId) ?? initial
  const vehicle = s.vehicles.find((v) => v.id === route.vehicleId)
  const refs = [...new Set(route.stops.map((st) => st.orderId))]
  const driver = s.drivers.find((d) => d.id === route.driverId)
  const fuel = value.category === 'Combustible'
  function read(t: Ticket) {
    setReading(t)
    update({
      description: t.description,
      category: t.category,
      amount: (t.amount / 100).toFixed(2).replace('.', ','),
      liters: t.liters ? String(t.liters) : '',
      receipt: undefined,
    })
  }
  async function file(image: File) {
    setBusy(true)
    try {
      const canvas = await photoCanvas(image)
      setReading(undefined)
      update({ receipt: canvas.toDataURL('image/jpeg', 0.84) })
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo leer la imagen', 'error')
    } finally {
      setBusy(false)
    }
  }
  const receipt = useMemo(
    () => (reading ? ticketImage(reading, value.date, vehicle?.plate ?? '') : value.receipt),
    [reading, value.date, value.receipt, vehicle?.plate],
  )
  return (
    <Modal title="Registrar gasto" wide onClose={close}>
      <form
        className="fn-rows"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            !busy &&
            mutate(
              (state) =>
                recordExpense(state, route.driverId, {
                  ...value,
                  orderId: refs.length === 1 ? refs[0] : value.orderId,
                  receipt,
                }),
              'Gasto registrado en revisión',
            )
          )
            close()
        }}
      >
        <Field label="Ruta" hint={driver?.name + ' · ' + vehicle?.plate}>
          <select
            value={route.id}
            onChange={(e) => {
              const r = routes.find((r) => r.id === e.target.value)!
              update({ routeId: r.id, date: r.date, orderId: undefined })
            }}
          >
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} · {r.name} · {dateLabel(r.date)}
              </option>
            ))}
          </select>
        </Field>
        {refs.length > 1 && (
          <Field label="Imputar a">
            <select
              value={value.orderId ?? ''}
              onChange={(e) => update({ orderId: e.target.value || undefined })}
            >
              <option value="">Toda la ruta</option>
              {refs.map((id) => (
                <option value={id} key={id}>
                  {id}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="fn-stack">
          <div className="fn-heading">
            <FileScan size={16} />
            <strong>Leer un ticket</strong>
          </div>
          <div className="actions">
            {tickets.map((t) => (
              <Button
                key={t.reference}
                variant={reading?.reference === t.reference ? 'primary' : 'secondary'}
                onClick={() => read(t)}
              >
                {t.category} · {money(t.amount)}
              </Button>
            ))}
          </div>
        </div>
        {receipt ? (
          <div className="fn-ticket-read">
            <img src={receipt} alt="Justificante del gasto" />
            <div className="fn-stack">
              <strong>{reading ? 'Datos extraídos' : 'Imagen adjunta'}</strong>
              <span>Comprueba el concepto y el importe antes de guardar.</span>
              <button
                type="button"
                className="fn-click"
                onClick={() => {
                  setReading(undefined)
                  update({ receipt: undefined })
                }}
              >
                Quitar adjunto
              </button>
            </div>
          </div>
        ) : (
          <Field label="O adjuntar una foto">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/heic,image/avif"
              disabled={busy}
              onChange={(e) => {
                if (e.target.files?.[0]) void file(e.target.files[0])
              }}
            />
          </Field>
        )}
        <div className="fn-grid-2">
          <Field label="Categoría">
            <select
              value={value.category}
              onChange={(e) => update({ category: e.target.value as Expense['category'] })}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Fecha">
            <input
              required
              type="date"
              min={route.date}
              max={s.today}
              value={value.date}
              onChange={(e) => update({ date: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Concepto">
          <input
            required
            value={value.description}
            maxLength={140}
            onChange={(e) => update({ description: e.target.value })}
            placeholder="Establecimiento y motivo"
          />
        </Field>
        <div className="fn-grid-2">
          <Field label="Importe en euros">
            <input
              required
              inputMode="decimal"
              value={value.amount}
              onChange={(e) => update({ amount: e.target.value })}
              placeholder="0,00"
            />
          </Field>
          {fuel && (
            <>
              <Field label="Litros">
                <input
                  required
                  inputMode="decimal"
                  value={value.liters}
                  onChange={(e) => update({ liters: e.target.value })}
                />
              </Field>
              <Field label="Kilometraje" hint={'Vehículo · ' + num(vehicle?.odometer ?? 0) + ' km'}>
                <input
                  inputMode="numeric"
                  required={value.fullTank}
                  value={value.odometer}
                  onChange={(e) => update({ odometer: e.target.value })}
                />
              </Field>
              <label className="fn-consent self-center">
                <input
                  type="checkbox"
                  checked={value.fullTank}
                  onChange={(e) => update({ fullTank: e.target.checked })}
                />
                Depósito lleno
              </label>
            </>
          )}
        </div>
        <div className="fn-footer">
          <Button onClick={close}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Procesando…' : 'Registrar gasto'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Tag({ e }: { e: Expense }) {
  return <Status tone={expenseStates[e.status].tone}>{expenseStates[e.status].label}</Status>
}

function Review({
  expenses,
  action,
  close,
}: {
  expenses: Expense[]
  action?: ReviewAction
  close: () => void
}) {
  const { state: s, session, mutate } = useApp()
  const { go, detail } = useFinanceNav()
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(action)
  const e = expenses[0]
  const single = expenses.length === 1
  const total = sum(expenses)
  const Icon = glyphs[e.category]
  const vehicle = s.vehicles.find((v) => v.id === e.vehicleId)
  function commit(status: ReviewAction) {
    if (
      mutate(
        (state) =>
          reviewExpenses(
            state,
            expenses.map((row) => row.id),
            status,
            session.name,
            note,
          ),
        status === 'approved'
          ? 'Aprobación registrada'
          : status === 'reimbursed'
            ? 'Reembolso registrado'
            : 'Rechazo comunicado al conductor',
      )
    )
      close()
  }
  return (
    <Modal title={single ? 'Gasto ' + e.id : 'Revisión conjunta'} onClose={close}>
      <div className="fn-rows">
        {single ? (
          <>
            <div className="fn-wrap">
              <span className="fn-heading">
                <Icon size={20} />
                <strong>{e.category}</strong>
                <Tag e={e} />
              </span>
              <strong className="text-xl">{money(total)}</strong>
            </div>
            {e.receipt && <img className="fn-receipt" src={e.receipt} alt={'Justificante ' + e.id} />}
            <Pairs
              rows={[
                ['Concepto', e.description],
                ['Fecha', dateLabel(e.date, true)],
                ['Conductor', s.drivers.find((d) => d.id === e.driverId)?.name ?? e.driverId],
                ['Vehículo', vehicle?.plate ?? e.vehicleId],
                ['Ruta', e.routeId],
                ['Imputación', e.orderId || 'Compartida entre expediciones'],
                ...(e.liters
                  ? ([
                      ['Litros', num(e.liters, 2) + ' l'],
                      ['Precio por litro', money(Math.round(e.amount / e.liters))],
                    ] as [string, string][])
                  : []),
                ...(e.odometer
                  ? ([['Kilometraje', num(e.odometer) + ' km']] as [string, string][])
                  : []),
                ...(e.review
                  ? ([['Revisado por', e.review.by + ' · ' + dateLabel(e.review.date)]] as [
                      string,
                      string,
                    ][])
                  : []),
              ]}
            />
            {e.rejectionReason && <Notice tone="red">{e.rejectionReason}</Notice>}
            <div className="actions">
              <DocLink type="ticket" id={e.id} label="Ver justificante" />
              <Button onClick={() => go(detail('/informes/ruta/' + e.routeId))}>
                Ver margen de ruta <ChevronRight size={14} />
              </Button>
            </div>
          </>
        ) : (
          <>
            <strong>
              {expenses.length} gastos por {money(total)}
            </strong>
            <div className="fn-invoice-choices">
              {expenses.map((ex) => (
                <div key={ex.id} className="fn-invoice-line fn-wrap">
                  <span>
                    {ex.id} · {ex.category}
                  </span>
                  <strong>{money(ex.amount)}</strong>
                </div>
              ))}
            </div>
          </>
        )}
        {confirm ? (
          <form
            className="fn-rows"
            onSubmit={(event) => {
              event.preventDefault()
              commit(confirm)
            }}
          >
            {confirm === 'rejected' ? (
              <Field label="Motivo del rechazo">
                <textarea
                  required
                  maxLength={300}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Qué debe corregir el conductor"
                />
              </Field>
            ) : (
              <Notice>
                Se registrará {confirm === 'approved' ? 'la aprobación' : 'el reembolso'} de{' '}
                {money(total)} con fecha {dateLabel(s.today, true)}.
              </Notice>
            )}
            <div className="fn-footer">
              <Button onClick={close}>Cancelar</Button>
              <Button variant={confirm === 'rejected' ? 'danger' : 'primary'} type="submit">
                {confirm === 'reimbursed'
                  ? 'Confirmar reembolso'
                  : confirm === 'rejected'
                    ? 'Confirmar rechazo'
                    : 'Confirmar aprobación'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="fn-footer">
            {e.status === 'pending' && (
              <>
                <Button onClick={() => setConfirm('rejected')}>
                  <X size={15} />
                  Rechazar
                </Button>
                <Button variant="primary" onClick={() => commit('approved')}>
                  <Check size={16} />
                  Aprobar gasto
                </Button>
              </>
            )}
            {e.status === 'approved' && (
              <Button variant="primary" onClick={() => setConfirm('reimbursed')}>
                <Banknote size={16} />
                Registrar reembolso
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

export function ExpensesPage() {
  const { state: s, params } = useApp()
  const { update } = useFinanceNav()
  const [create, setCreate] = useState(false)
  const [batch, setBatch] = useState<{ rows: Expense[]; action: ReviewAction; clear: () => void }>()
  const active = params.get('estado')
  const selected = s.expenses.find((e) => e.id === params.get('gasto'))
  const filters = filtersFor(s)
  const routes = s.routes
    .filter((r) => r.status !== 'draft' && r.date <= s.today)
    .sort((a, b) => b.date.localeCompare(a.date))
  const driver = (e: Expense) => s.drivers.find((d) => d.id === e.driverId)?.name ?? e.driverId
  const plate = (e: Expense) => s.vehicles.find((v) => v.id === e.vehicleId)?.plate ?? e.vehicleId
  const constraints: FilterDef<Expense>[] = [
    { key: 'categoria', label: 'Categoría', value: (e) => e.category },
    { key: 'conductor', label: 'Conductor', value: (e) => e.driverId, options: filters.conductor },
    { key: 'vehiculo', label: 'Vehículo', value: (e) => e.vehicleId, options: filters.vehiculo },
    { key: 'ruta', label: 'Ruta', value: (e) => e.routeId, options: filters.ruta },
    { key: 'orden', label: 'Expedición', value: (e) => e.orderId ?? '' },
  ]
  const scoped = s.expenses.filter(
    (e) =>
      constraints.every((c) => !params.get(c.key) || params.get(c.key) === c.value(e)) &&
      e.date >= (params.get('desde') || '') &&
      e.date <= (params.get('hasta') || '9999-12-31'),
  )
  const icons = {
    pending: ReceiptText,
    approved: CircleCheckBig,
    rejected: CircleX,
    reimbursed: BadgeEuro,
  }
  function close() {
    if (batch) {
      batch.clear()
      setBatch(undefined)
    } else update({ gasto: undefined })
  }
  function batchActions(rows: Expense[], clear: () => void) {
    const actions: ReviewAction[] = rows.every((e) => e.status === 'pending')
      ? ['approved', 'rejected']
      : rows.every((e) => e.status === 'approved')
        ? ['reimbursed']
        : []
    return (
      <>
        <strong>{money(sum(rows))}</strong>
        {actions.length ? (
          actions.map((action) => (
            <Button key={action} onClick={() => setBatch({ rows, action, clear })}>
              {labels[action]}
            </Button>
          ))
        ) : (
          <small>
            Selecciona gastos en revisión o aprobados del mismo estado para gestionarlos juntos.
          </small>
        )}
      </>
    )
  }
  return (
    <div className="page fn-page">
      <PageHeader
        title="Gastos y combustible"
        subtitle="Valida tickets, revisa su imputación y liquida los anticipos del conductor."
        actions={
          <Button variant="primary" disabled={!routes.length} onClick={() => setCreate(true)}>
            <Plus size={16} />
            Registrar gasto
          </Button>
        }
      />
      <Metrics
        items={keys.map((k) => {
          const rows = scoped.filter((e) => e.status === k)
          const Icon = icons[k]
          return {
            title: k === 'approved' ? 'Por reembolsar' : expenseStates[k].label,
            value: money(sum(rows)),
            tone: expenseStates[k].tone,
            icon: <Icon size={16} />,
            info: rows.length === 1 ? '1 registro' : rows.length + ' registros',
            onClick: () => update({ estado: active === k ? undefined : k, pagina: undefined }),
            active: active === k,
          }
        })}
      />
      <Records<Expense>
        name="Gastos"
        rows={s.expenses}
        date={(e) => e.date}
        initialSort="fecha"
        descending
        onRow={(e) => update({ gasto: e.id })}
        bulk={batchActions}
        filters={[
          {
            key: 'estado',
            label: 'Estado',
            value: (e) => e.status,
            options: keys.map((k) => ({ value: k, label: expenseStates[k].label })),
          },
          ...constraints,
        ]}
        search={(e) => e.description + ' ' + e.id + ' ' + (e.rejectionReason ?? '')}
        placeholder="Buscar ticket, matrícula o conductor"
        columns={[
          {
            key: 'concepto',
            label: 'Concepto',
            value: (e) => e.description,
            render: (e) => {
              const Icon = glyphs[e.category]
              return (
                <span className="fn-row">
                  {e.receipt ? (
                    <img className="fn-mini-receipt" src={e.receipt} alt="Ticket" />
                  ) : (
                    <span
                      className={
                        'fn-file ' + (e.category === 'Combustible' ? 'fn-file-pod' : 'fn-file-ticket')
                      }
                    >
                      <Icon size={17} />
                    </span>
                  )}
                  <span className="fn-info">
                    <strong>{e.category}</strong>
                    <small>{e.description}</small>
                  </span>
                </span>
              )
            },
          },
          { key: 'id', label: 'Gasto', value: (e) => e.id, hidden: true },
          { key: 'categoria', label: 'Categoría', value: (e) => e.category, hidden: true },
          { key: 'fecha', label: 'Fecha', value: (e) => e.date, render: (e) => dateLabel(e.date, true) },
          {
            key: 'conductor',
            label: 'Conductor',
            value: driver,
            render: (e) => (
              <div className="fn-info">
                <strong>{driver(e)}</strong>
                <small>{plate(e)}</small>
              </div>
            ),
          },
          { key: 'vehiculo', label: 'Matrícula', value: plate, hidden: true },
          { key: 'ruta', label: 'Ruta', value: (e) => e.routeId },
          { key: 'orden', label: 'Expedición', value: (e) => e.orderId || '', hidden: true },
          { key: 'litros', label: 'Litros', value: (e) => e.liters ?? '', hidden: true, right: true },
          {
            key: 'precio',
            label: '€/l',
            value: (e) => (e.liters ? Number((e.amount / 100 / e.liters).toFixed(3)) : ''),
            hidden: true,
            right: true,
          },
          {
            key: 'estado',
            label: 'Estado',
            value: (e) => expenseStates[e.status].label,
            render: (e) => <Tag e={e} />,
          },
          {
            key: 'importe',
            label: 'Importe (€)',
            value: (e) => e.amount / 100,
            render: (e) => <MoneyCell value={e.amount} />,
            right: true,
          },
        ]}
        mobile={(e) => (
          <span className="fn-stack">
            <span className="fn-wrap">
              <strong>{e.category}</strong>
              <MoneyCell value={e.amount} />
            </span>
            <span>{e.description}</span>
            <small className="muted">
              {driver(e)} · {plate(e)}
            </small>
            <span className="fn-wrap">
              <Tag e={e} />
              <small>{dateLabel(e.date)}</small>
            </span>
          </span>
        )}
      />
      {params.get('gasto') && !selected && (
        <Notice tone="amber" onClose={() => update({ gasto: undefined })}>
          Este gasto no está disponible.
        </Notice>
      )}
      {create && <AddExpense routes={routes} close={() => setCreate(false)} />}
      {(selected || batch) && (
        <Review expenses={batch?.rows ?? [selected!]} action={batch?.action} close={close} />
      )}
    </div>
  )
}
