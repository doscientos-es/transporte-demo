import { useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  MapPin,
  Package,
  Send,
  WandSparkles,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, kindLabel, money, num, parseTime, time, uid } from '@/core/format'
import { estimateOrder, extract, initialOrder, orderError, saveOrder } from '@/core/orders'
import type { Address, Order } from '@/core/model'
import { distanceMinutes, requireItem } from '@/core/planning'
import { shipmentMap } from '@/core/maps'
import { RouteMap } from '@/geo'
import { Button, Field, Notice, PageHeader, Panel } from '@/ui'
import { AddressPick, ClientPick, useBack, withLocality } from './shared'
import { managesMoney } from '@/shell/access'
import { proposalText } from '@/data/seed'

function EndPoint({
  order,
  kind,
  onAddress,
  onWindow,
}: {
  order: Order
  kind: 'origin' | 'destination'
  onAddress: (a: Address) => void
  onWindow: (v: [number, number]) => void
}) {
  const { state: s } = useApp()
  const [detail, details] = useState(false)
  const origin = kind === 'origin',
    a = order[kind],
    name = origin ? 'Recogida' : 'Entrega'
  const span = origin ? order.pickup : order.delivery
  const client = requireItem(s.clients, order.clientId)
  const patch = (p: Partial<Address>) => onAddress({ ...a, ...p })
  const day = span[0] >= 1440 ? 1 : 0
  return (
    <div className="end-point">
      <h3>
        {origin ? <ArrowDown size={16} /> : <MapPin size={16} />}
        {name}
      </h3>
      <AddressPick
        label={'Centro de ' + name.toLowerCase()}
        preferred={client.addressIds}
        value={a}
        onChange={onAddress}
      />
      <div className="address-info">
        <span>
          {a.street} · {a.city}
        </span>
        <span>
          {a.contact} · {a.dock}
        </span>
      </div>
      <button className="link" type="button" onClick={() => details(!detail)}>
        {detail ? 'Ocultar' : 'Editar'} dirección y acceso
        {detail ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>
      {detail && (
        <div className="grid gap-3">
          <Field label="Nombre del centro">
            <input value={a.name} required onChange={(e) => patch({ name: e.target.value })} />
          </Field>
          <Field
            label="Localidad"
            hint="Para localizar el punto en el mapa, elige una localidad del catálogo."
          >
            <input
              value={a.city}
              list="localidades"
              required
              onChange={(e) => onAddress(withLocality(s, a, e.target.value))}
            />
          </Field>
          <Field label="Dirección">
            <input value={a.street} required onChange={(e) => patch({ street: e.target.value })} />
          </Field>
          <Field label="Persona de contacto">
            <input value={a.contact} onChange={(e) => patch({ contact: e.target.value })} />
          </Field>
          <Field label="Teléfono">
            <input type="tel" value={a.phone} onChange={(e) => patch({ phone: e.target.value })} />
          </Field>
          <Field label="Muelle">
            <input value={a.dock} onChange={(e) => patch({ dock: e.target.value })} />
          </Field>
          <Field label="Instrucciones">
            <textarea value={a.access} onChange={(e) => patch({ access: e.target.value })} />
          </Field>
        </div>
      )}
      <div className="two-fields">
        <Field label="Desde">
          <input
            aria-label={name + ' desde'}
            required
            type="time"
            value={Number.isFinite(span[0]) ? time(span[0]) : ''}
            onChange={(e) => onWindow([parseTime(e.target.value) + day * 1440, span[1]])}
          />
        </Field>
        <Field label="Hasta">
          <input
            aria-label={name + ' hasta'}
            required
            type="time"
            value={Number.isFinite(span[1]) ? time(span[1]) : ''}
            onChange={(e) => onWindow([span[0], parseTime(e.target.value) + day * 1440])}
          />
        </Field>
      </div>
      {!origin && (
        <label className="inline-check">
          <input
            type="checkbox"
            checked={!!day}
            onChange={(e) =>
              onWindow([
                (span[0] % 1440) + (e.target.checked ? 1440 : 0),
                (span[1] % 1440) + (e.target.checked ? 1440 : 0),
              ])
            }
          />
          Entrega al día siguiente
        </label>
      )}
    </div>
  )
}

export function OrderForm({
  existing,
  originalMessage,
}: {
  existing?: Order
  originalMessage?: boolean
}) {
  const { state: s, session, mutate, params, go, notify } = useApp()
  const { back } = useBack()
  const client = session.role === 'client'
  const isTraffic = session.role === 'traffic'
  const repeated = s.orders.find(
    (o) => o.id === params.get('repetir') && (!client || o.clientId === session.clientId),
  )
  const account =
    session.clientId ?? s.clients.find((c) => c.id === params.get('cliente'))?.id ?? 'CL-01'
  const example =
    client &&
    params.get('pedido') === 'TR-2801' &&
    s.scenario === 1 &&
    account === 'CL-01' &&
    !s.orders.some((o) => o.id === 'TR-2801')
  const [order, setOrder] = useState<Order>(() => {
    const initial = initialOrder(
      s,
      account,
      client ? 'Portal' : 'Oficina',
      example ? 'TR-2801' : uid('TR'),
    )
    if (existing) return structuredClone(existing)
    if (example) return extract(s, initial, proposalText).order
    if (repeated)
      return {
        ...structuredClone(repeated),
        id: initial.id,
        status: 'request',
        channel: initial.channel,
        routeId: undefined,
        date: addDays(s.today, 1),
        proofs: [],
        quote: undefined,
        waitFee: undefined,
        waitMin: 0,
        waitCause: undefined,
        waitReviewed: undefined,
        message: undefined,
        price: 0,
        archived: false,
        events: [],
      }
    const selectedDay = params.get('dia') ?? ''
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(selectedDay) &&
      selectedDay >= s.today &&
      Number.isFinite(Date.parse(selectedDay))
    )
      initial.date = selectedDay
    const origin = !client && s.addresses.find((a) => a.id === params.get('origen'))
    if (origin) {
      if (initial.destination.id === origin.id) initial.destination = initial.origin
      initial.origin = { ...origin }
      estimateOrder(s, initial)
    }
    return initial
  })
  const [message, setMessage] = useState(existing?.message ?? '')
  const [missing, setMissing] = useState<string[]>()
  const [direct, setDirect] = useState(isTraffic || existing?.status === 'accepted')
  const [error, setError] = useState('')
  const [price, setPrice] = useState(order.price ? String(order.price / 100) : '')
  const update = (patch: Partial<Order>) => {
    const next = { ...order, ...patch }
    estimateOrder(s, next)
    setOrder(next)
    setError('')
  }
  const home = client ? '/portal' : existing ? '/expediciones/' + existing.id : '/expediciones'
  const travel = distanceMinutes(order.km, order.vehicleType === 'van')
  const earliest = order.pickup[0] + travel + (order.vehicleType === 'van' ? 3 : 15)
  const canCharge = managesMoney(session.role)
  const selling = Math.round(Number(price.replace(',', '.')) * 100)
  const primary = client
    ? 'Solicitar transporte'
    : isTraffic
      ? 'Crear servicio'
      : direct
        ? 'Guardar orden'
        : existing
          ? 'Guardar y presupuestar'
          : 'Crear solicitud'
  function submit() {
    const next = { ...order }
    const suggested = estimateOrder(s, next)
    next.price = isTraffic ? suggested : selling
    if (!next.message || client)
      next.message =
        'De ' +
        next.origin.city +
        ' a ' +
        next.destination.city +
        ' ' +
        (next.date === s.today ? 'hoy' : next.date.split('-').reverse().join('/')) +
        '. Recogida ' +
        next.pickup.map(time).join('–') +
        ' y entrega ' +
        next.delivery.map(time).join('–') +
        '. Mercancía: ' +
        next.goods +
        '. ' +
        next.pallets +
        ' palés, ' +
        next.units +
        ' bultos, ' +
        next.kg +
        ' kg, ' +
        next.m3 +
        ' m³. ' +
        kindLabel[next.vehicleType] +
        (next.urgent ? ' urgente.' : '.')
    const invalid = orderError(next)
    if (invalid) {
      setError(invalid)
      return
    }
    if (
      !s.addresses.some((a) => a.city === next.origin.city) ||
      !s.addresses.some((a) => a.city === next.destination.city)
    ) {
      setError('Elige una localidad del catálogo para calcular la ruta.')
      return
    }
    if (direct && next.price <= 0) {
      setError('Introduce el precio acordado.')
      return
    }
    if (
      mutate(
        (d) => saveOrder(d, next, direct, session.name),
        client ? 'Solicitud recibida · ' + next.id : 'Datos guardados · ' + next.id,
      )
    ) {
      go(
        client
          ? '/portal/' + next.id
          : existing && !direct
            ? '/presupuestos/' + next.id
            : '/expediciones/' + next.id,
      )
    }
  }
  return (
    <form
      className={'page order-form ' + (client ? 'solo-sheet' : '')}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <PageHeader
        title={client ? 'Solicitar transporte' : existing ? 'Revisar ' + order.id : 'Nueva expedición'}
        back={back(home)}
        subtitle={
          client ? session.name : existing ? 'Confirma las condiciones antes de continuar.' : order.id
        }
      />
      {originalMessage && (
        <Panel
          title={'Solicitud por ' + existing?.channel}
          action={
            <Button
              onClick={() => {
                const result = extract(s, order, message)
                setOrder(result.order)
                setMissing(result.missing)
                notify(
                  result.missing.length
                    ? 'Comprueba los campos señalados'
                    : 'Datos interpretados. Revisa y continúa.',
                  'info',
                )
              }}
            >
              <WandSparkles />
              Extraer datos
            </Button>
          }
        >
          <div className="form-area">
            <textarea
              aria-label="Mensaje recibido"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value)
                setMissing(undefined)
                update({ message: e.target.value })
              }}
            />
            {missing &&
              (missing.length ? (
                <Notice tone="amber">
                  Revisa {missing.join(', ')}. Se han conservado los valores previos.
                </Notice>
              ) : (
                <Notice tone="green">Recogida, entrega, horarios y mercancía identificados.</Notice>
              ))}
          </div>
        </Panel>
      )}
      <div className="edit-layout">
        <div className="edit-main">
          <Panel title="Datos del servicio">
            <div className="form-area two-fields">
              {!client && (
                <ClientPick
                  value={order.clientId}
                  onChange={(clientId) => {
                    const c = initialOrder(s, clientId)
                    update({ clientId, origin: c.origin, destination: c.destination })
                  }}
                />
              )}
              <Field label="Fecha de recogida">
                <input
                  type="date"
                  min={s.today}
                  value={order.date}
                  required
                  onChange={(e) => update({ date: e.target.value })}
                />
              </Field>
              <Field label="Vehículo">
                <select
                  value={order.vehicleType}
                  onChange={(e) => update({ vehicleType: e.target.value as Order['vehicleType'] })}
                >
                  {(['van', 'rigid', 'truck'] as const).map((type) => (
                    <option key={type} value={type}>
                      {kindLabel[type]}
                    </option>
                  ))}
                </select>
              </Field>
              {!client && (
                <Field label="Canal">
                  <select
                    value={order.channel}
                    onChange={(e) => update({ channel: e.target.value as Order['channel'] })}
                  >
                    {['Oficina', 'Portal', 'Correo', 'Teléfono', 'WhatsApp'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          </Panel>
          <Panel
            title="Trayecto y franjas horarias"
            action={
              <button
                className="link"
                type="button"
                onClick={() => update({ origin: order.destination, destination: order.origin })}
              >
                <ArrowUpDown size={15} />
                Invertir
              </button>
            }
          >
            <div className="form-area points-grid">
              {(['origin', 'destination'] as const).map((k) => (
                <EndPoint
                  key={k}
                  kind={k}
                  order={order}
                  onAddress={(a) => update({ [k]: a })}
                  onWindow={(span) => update(k === 'origin' ? { pickup: span } : { delivery: span })}
                />
              ))}
            </div>
            <datalist id="localidades">
              {Array.from(new Set(s.addresses.map((a) => a.city))).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </datalist>
          </Panel>
          <Panel title="Mercancía">
            <div className="form-area">
              <Field label="Tipo de mercancía">
                <input
                  required
                  value={order.goods}
                  onChange={(e) => update({ goods: e.target.value })}
                />
              </Field>
              <div className="quantity-grid">
                {(
                  [
                    ['units', 'Bultos'],
                    ['pallets', 'Palés'],
                    ['kg', 'Peso (kg)'],
                    ['m3', 'Volumen (m³)'],
                  ] as const
                ).map(([k, label]) => (
                  <Field key={k} label={label}>
                    <input
                      required
                      type="number"
                      step={k === 'm3' || k === 'kg' ? '0.01' : '1'}
                      min={k === 'pallets' ? 0 : k === 'units' ? 1 : 0.01}
                      max="1000000"
                      inputMode="decimal"
                      value={order[k] || (k === 'pallets' ? 0 : '')}
                      onChange={(e) => update({ [k]: Number(e.target.value) })}
                    />
                  </Field>
                ))}
              </div>
              <div className="requirement-grid">
                {['Acceso urbano', 'Frío', 'Carretilla', 'Trampilla', 'Lona lateral'].map((x) => (
                  <label className="inline-check" key={x}>
                    <input
                      type="checkbox"
                      checked={order.requirements.includes(x)}
                      onChange={(e) =>
                        update({
                          requirements: e.target.checked
                            ? [...order.requirements, x]
                            : order.requirements.filter((y) => x !== y),
                        })
                      }
                    />
                    {x}
                  </label>
                ))}
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={order.urgent}
                    onChange={(e) => update({ urgent: e.target.checked })}
                  />
                  Urgente
                </label>
              </div>
              <Field label="Observaciones">
                <textarea value={order.notes} onChange={(e) => update({ notes: e.target.value })} />
              </Field>
            </div>
          </Panel>
        </div>
        <div className="order-aside">
          <section className="panel preview">
            <div className="order-preview-map">
              <RouteMap routes={[shipmentMap(s, { ...order, routeId: undefined })]} compact />
            </div>
            <div className="form-area">
              <h2 className="order-line">
                {order.origin.city}
                <ArrowRight size={17} />
                {order.destination.city}
              </h2>
              <p className="muted text-sm">
                {num(order.km)} km · {Math.floor(travel / 60)} h {travel % 60} min de viaje estimado
              </p>
              <div className="summary-load">
                <Package size={17} />
                {num(order.units)} bultos · {num(order.kg, order.kg % 1 ? 1 : 0)} kg · {num(order.m3, 1)}{' '}
                m³
              </div>
              {earliest > order.delivery[1] && (
                <Notice tone="amber">
                  La llegada más temprana sería a las {time(earliest)}.{' '}
                  <button
                    className="link"
                    type="button"
                    onClick={() => update({ delivery: [earliest, earliest + 90] })}
                  >
                    Ajustar entrega
                  </button>
                </Notice>
              )}
              {canCharge && (
                <>
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={direct}
                      onChange={(e) => setDirect(e.target.checked)}
                    />
                    Precio ya acordado
                  </label>
                  {direct && (
                    <>
                      <Field label="Precio sin IVA (€)">
                        <input
                          inputMode="decimal"
                          min="0.01"
                          step=".01"
                          type="number"
                          required
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                        />
                      </Field>
                      <p className="muted">Coste previsto · {money(order.plannedCost)}</p>
                      {selling < order.plannedCost && (
                        <Notice tone="amber">
                          El precio genera una pérdida de {money(order.plannedCost - selling)}.
                        </Notice>
                      )}
                    </>
                  )}
                </>
              )}
              {error && <Notice tone="red">{error}</Notice>}
              <Button variant="primary" type="submit">
                {client ? <Send /> : existing ? <ClipboardCheck /> : <Check />}
                {primary}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </form>
  )
}
