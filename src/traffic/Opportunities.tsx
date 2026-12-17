import { useState } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  ChevronRight,
  Clock3,
  PackageCheck,
  Sparkles,
  Truck,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { applyReturn, returnOptions } from '@/core/dispatch'
import { kindLabel, money, num, time, dateLabel } from '@/core/format'
import { mapRoute } from '@/core/maps'
import { requireItem } from '@/core/planning'
import type { Order } from '@/core/model'
import { RouteMap } from '@/geo'
import { journey, useBack } from '@/orders/shared'
import { Button, Confirm, Empty, IconButton, Notice, Panel, Row, Status } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import { Proposal, type Editor } from './Assign'

export function Pending({ orders, edit }: { orders: Order[]; edit: (draft: Editor) => void }) {
  const { state: s, params, go } = useApp()
  const { detail } = useBack()
  const [selected, select] = useState<Order[] | undefined>(() => {
    const keys = (params.get('seleccion') ?? '').split(',')
    const rows = s.orders.filter(
      (o) => keys.includes(o.id) && o.status === 'accepted' && !o.routeId && !o.archived,
    )
    return rows.length ? rows : undefined
  })
  const vehicle = params.get('vehiculo') ?? undefined
  const driver = params.get('conductor') ?? undefined
  const team = { vehicle, driver }
  function assign(o: Order) {
    edit({ orders: [o], ...team })
  }
  const customer = (o: Order) => requireItem(s.clients, o.clientId).name
  const columns: Column<Order>[] = [
    {
      key: 'id',
      label: 'Expedición',
      value: (o) => o.id,
      render: (o) => (
        <div>
          <strong>{o.id}</strong>
          <small>{customer(o)}</small>
        </div>
      ),
    },
    {
      key: 'trayecto',
      label: 'Trayecto',
      value: journey,
      render: (o) => (
        <div>
          <strong>{journey(o)}</strong>
          <small>{o.goods}</small>
        </div>
      ),
    },
    {
      key: 'inicio',
      label: 'Recogida',
      value: (o) => o.pickup[0],
      render: (o) => (
        <div>
          {time(o.pickup[0])} – {time(o.pickup[1])}
          {o.urgent && <small>Urgente</small>}
        </div>
      ),
    },
    {
      key: 'entrega',
      label: 'Entrega',
      value: (o) => o.delivery[0],
      render: (o) => time(o.delivery[0]) + ' – ' + time(o.delivery[1]),
    },
    {
      key: 'tipo',
      label: 'Vehículo',
      value: (o) => kindLabel[o.vehicleType],
      render: (o) => (
        <div>
          {kindLabel[o.vehicleType]}
          <small>
            {num(o.kg)} kg · {num(o.m3, 1)} m³
          </small>
        </div>
      ),
    },
    {
      key: 'precio',
      label: 'Distancia',
      value: (o) => o.km,
      render: (o) => num(o.km) + ' km',
      right: true,
      hidden: true,
    },
    { key: 'unidades', label: 'Bultos', value: (o) => o.units, hidden: true },
    { key: 'palets', label: 'Palés', value: (o) => o.pallets, hidden: true },
  ]
  return (
    <>
      <div className="pending-head panel">
        <div>
          <strong>
            {orders.length} {orders.length === 1 ? 'servicio sin asignar' : 'servicios sin asignar'}
          </strong>
          <div className="muted text-sm">
            {num(orders.reduce((v, o) => v + o.kg, 0))} kg ·{' '}
            {num(
              orders.reduce((v, o) => v + o.m3, 0),
              1,
            )}{' '}
            m³ · {num(orders.reduce((v, o) => v + o.pallets, 0))} palés
          </div>
        </div>
        {orders.length > 0 && (
          <Button onClick={() => select(orders)}>
            <Sparkles />
            Proponer rutas
          </Button>
        )}
      </div>
      {(vehicle || driver) && (
        <Notice>
          Se propone asignar a{' '}
          {[
            s.vehicles.find((v) => v.id === vehicle)?.plate,
            s.drivers.find((d) => d.id === driver)?.name,
          ]
            .filter(Boolean)
            .join(' · ')}
          .{' '}
          <button
            className="link"
            type="button"
            onClick={() => go('/trafico?vista=pendientes&dia=' + (params.get('dia') ?? s.today))}
          >
            Quitar preferencia
          </button>
        </Notice>
      )}
      <Records
        name="Servicios pendientes"
        rows={orders}
        columns={columns}
        onRow={assign}
        search={(o) => [customer(o), o.goods, o.notes].join(' ')}
        placeholder="Buscar referencia, mercancía, destino…"
        filters={[
          { key: 'cliente', label: 'Cliente', value: customer },
          { key: 'equipo', label: 'Vehículo', value: (o) => kindLabel[o.vehicleType] },
        ]}
        bulk={(chosen) => (
          <>
            <Button onClick={() => edit({ orders: chosen, ...team })}>
              <Boxes />
              Agrupar en una ruta
            </Button>
            <Button onClick={() => select(chosen)}>
              <Sparkles />
              Proponer rutas
            </Button>
          </>
        )}
        mobile={(o) => (
          <div className="route-mini">
            <div>
              <strong>{journey(o)}</strong>
              <span>{time(o.pickup[0])}</span>
            </div>
            <div>
              {o.id} · {customer(o)}
            </div>
            <div>
              {kindLabel[o.vehicleType]} · {num(o.kg)} kg{' '}
              <span className="link">
                Asignar <ChevronRight size={14} />
              </span>
            </div>
          </div>
        )}
        empty={
          <Empty
            title="Sin entregas pendientes"
            description="Cambia de fecha o añade una expedición."
            action={<Button onClick={() => go(detail('/expediciones/nueva'))}>Nueva expedición</Button>}
          />
        }
      />
      {selected && (
        <Proposal
          selected={selected}
          close={() => {
            select(undefined)
            if (params.has('seleccion')) go('/trafico?vista=pendientes&dia=' + selected[0].date, true)
          }}
        />
      )}
    </>
  )
}

type Option = ReturnType<typeof returnOptions>[number]
export function Returns({ options }: { options: Option[] }) {
  const { state: s, go, mutate } = useApp()
  const { detail } = useBack()
  const [selected, pick] = useState('')
  const [confirm, show] = useState(false)
  const item = options.find((x) => x.r.id + x.order.id === selected) ?? options[0]
  if (!item)
    return (
      <div className="panel">
        <Empty
          title="Sin retornos compatibles por ahora"
          description="Se revisan los vehículos que terminan lejos de su base y las cargas de hoy que encajan por capacidad, coste y horario."
          action={
            <Button onClick={() => go('/trafico?vista=pendientes')}>Ver servicios pendientes</Button>
          }
        />
      </div>
    )
  const {
    r,
    v,
    d,
    end,
    base,
    original,
    order: o,
    approach,
    back,
    empty,
    avoided,
    candidate,
    costEmpty,
    costLoaded,
    benefit,
  } = item
  const map = mapRoute(s, candidate)
  map.id = 'vuelta-' + o.id
  function save() {
    let id = ''
    if (
      mutate((draft) => {
        id = applyReturn(draft, r.id, o.id)
      }, 'Retorno asignado y publicado')
    )
      go('/rutas/' + id)
    show(false)
  }
  return (
    <div className="return-grid">
      <div className="return-main">
        {options.length > 1 && (
          <div className="return-pick">
            {options.map((x) => (
              <button
                type="button"
                className="panel"
                key={x.r.id + x.order.id}
                aria-pressed={x === item}
                onClick={() => pick(x.r.id + x.order.id)}
              >
                {x.v.plate} · {journey(x.order)}
                <strong>+{money(x.benefit)}</strong>
              </button>
            ))}
          </div>
        )}
        <section className="panel overflow-hidden">
          <div className="panel-title">
            <h2 className="section-title">{journey(o)}</h2>
            <Status tone="green">Retorno compatible</Status>
          </div>
          <div className="return-map">
            <RouteMap routes={[map]} />
          </div>
          <Row
            icon={<Truck size={20} />}
            title={v.plate + ' · ' + d.name}
            info={'Terminó ' + r.id + ' en ' + end.city + ' a las ' + time(r.endedAt ?? r.end)}
            onClick={() => go(detail('/rutas/' + r.id))}
          />
          <Row
            icon={<PackageCheck size={20} />}
            title={o.id + ' · ' + requireItem(s.clients, o.clientId).name}
            info={o.goods + ' · ' + num(o.kg) + ' kg · ' + o.pallets + ' palés'}
            onClick={() => go(detail('/expediciones/' + o.id))}
          />
          <Row
            icon={<Clock3 size={20} />}
            title={
              dateLabel(s.today) +
              ' · Recogida ' +
              time(candidate.start) +
              ' · Entrega ' +
              time(candidate.stops.at(-1)!.eta)
            }
            info={
              num(approach, 1) +
              ' km hasta la recogida · ' +
              num(back, 1) +
              ' km desde la entrega hasta la base de ' +
              base.city
            }
          />
        </section>
      </div>
      <Panel
        title="Resultado de la vuelta"
        className="return-calc"
        action={
          <IconButton label="Ver expedición" onClick={() => go(detail('/expediciones/' + o.id))}>
            <ArrowUpRight />
          </IconButton>
        }
      >
        <div className="return-body">
          <div className="return-gain">
            <strong>+{money(benefit)}</strong>
            <span>Mejora estimada frente a volver vacío</span>
          </div>
          <div className="return-bars">
            {(
              [
                ['Sin carga', original],
                ['Con retorno', empty],
              ] as const
            ).map(([label, n]) => (
              <div key={label}>
                <span>
                  {label}
                  <b>{num(n, 1)} km vacíos</b>
                </span>
                <span className="track-line">
                  <i style={{ width: (100 * n) / original + '%' }} />
                </span>
              </div>
            ))}
          </div>
          <div className="return-saved">
            <ArrowDownRight size={18} />
            {num(avoided, 1)} km en vacío evitados
          </div>
          <div className="return-values">
            <span>
              Ingreso de la carga<b>{money(o.price)}</b>
            </span>
            <span>
              Coste con carga<b>−{money(costLoaded)}</b>
            </span>
            <span>
              Coste de volver vacío<b>+{money(costEmpty)}</b>
            </span>
            <span>
              Mejora del resultado<b>{money(benefit)}</b>
            </span>
          </div>
          <p className="muted text-xs leading-relaxed">
            Incluye combustible, desgaste, horas de conducción y peajes previstos. Revisa los descansos
            antes de publicar.
          </p>
          <Button variant="primary" onClick={() => show(true)}>
            Incorporar retorno <ArrowRight />
          </Button>
        </div>
      </Panel>
      {confirm && (
        <Confirm
          title="Publicar el retorno"
          description={
            o.id +
            ' se asignará a ' +
            d.name +
            ' con ' +
            v.plate +
            '. La nueva ruta aparecerá en su jornada a las ' +
            time(candidate.start) +
            '.'
          }
          action="Asignar y publicar"
          onClose={() => show(false)}
          onConfirm={save}
        />
      )}
    </div>
  )
}
