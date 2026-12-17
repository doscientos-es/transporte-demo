import { useState } from 'react'
import {
  Archive,
  ArrowRight,
  BadgeEuro,
  Building2,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  Copy,
  FileDown,
  FileText,
  Inbox,
  Mail,
  MessageCircle,
  Package,
  PanelRightOpen,
  Pencil,
  Phone,
  Plus,
  Route,
  Send,
  Smartphone,
  Truck,
  UserRound,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, kindLabel, money, num, remaining, statusLabel, time } from '@/core/format'
import { shipmentMap } from '@/core/maps'
import { cancelOrder } from '@/core/operations'
import { publishRoute, requireItem } from '@/core/planning'
import type { Order, OrderStatus } from '@/core/model'
import { economics, canBill, needsDockReview } from '@/finance/costs'
import { documents } from '@/finance/library'
import { RouteMap } from '@/geo'
import { managesMoney, profiles } from '@/shell/access'
import { Avatar, Button, Confirm, Empty, Notice, PageHeader, Panel, Row, Status, Tabs } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import { OrderForm } from './OrderForm'
import { journey, Stage, useBack } from './shared'
import './orders.css'

const channels = {
  Correo: Mail,
  WhatsApp: MessageCircle,
  Teléfono: Phone,
  Portal: Building2,
  Oficina: Inbox,
}
const active = (o: Order) =>
  !['cancelled', 'delivered', 'failed', 'returned', 'request', 'quoted'].includes(o.status)

function OrdersList({ inbox }: { inbox: boolean }) {
  const { state: s, session, go, params, path, mutate } = useApp()
  const { detail } = useBack()
  const [confirm, setConfirm] = useState<Order[]>([])
  const [batchClear, batch] = useState<() => void>(() => () => {})
  const group = params.get('grupo') ?? (inbox ? 'bandeja' : 'todas')
  const finance = managesMoney(session.role),
    planner = session.role !== 'admin'
  const all = s.orders.filter(
    (o) =>
      (finance || !['request', 'quoted'].includes(o.status)) &&
      (inbox ? ['request', 'quoted'].includes(o.status) : true),
  )
  const groups = inbox
    ? [
        ['bandeja', 'Recibidas'],
        ['solicitudes', 'Por revisar'],
        ['ofertas', 'Con oferta'],
        ['archivadas', 'Archivadas'],
      ]
    : [
        ['todas', 'Todas'],
        ['hoy', 'Hoy'],
        ['pendientes', 'Pendientes'],
        ['ruta', 'En ruta'],
        ['entregadas', 'Entregadas'],
        ['archivadas', 'Archivadas'],
      ]
  const rows = all.filter((o) => {
    if (group === 'archivadas') return o.archived
    if (o.archived) return false
    switch (group) {
      case 'hoy':
        return o.date === s.today && !['cancelled', 'quoted', 'request'].includes(o.status)
      case 'pendientes':
        return o.date === s.today && active(o)
      case 'ruta':
        return o.status === 'transit'
      case 'entregadas':
        return o.date === s.today && o.status === 'delivered'
      case 'solicitudes':
        return o.status === 'request'
      case 'ofertas':
        return o.status === 'quoted'
      default:
        return true
    }
  })
  const client = (o: Order) => requireItem(s.clients, o.clientId).name
  const driver = (o: Order) => s.routes.find((r) => r.id === o.routeId)?.driverId ?? ''
  const cols: Column<Order>[] = [
    {
      key: 'id',
      label: inbox ? 'Solicitud' : 'Expedición',
      value: (o) => o.id,
      render: (o) => {
        const Icon = channels[o.channel]
        return (
          <span className="id-line">
            {inbox && <Icon size={16} />}
            <span>
              {o.id}
              <small>{inbox ? o.channel : dateLabel(o.date)}</small>
            </span>
          </span>
        )
      },
    },
    { key: 'cliente', label: 'Cliente', value: client },
    {
      key: 'trayecto',
      label: 'Trayecto',
      value: journey,
      render: (o) => (
        <span className="record-journey">
          {journey(o)}
          <small>
            {time(o.pickup[0])} – {time(o.delivery[1])}
          </small>
        </span>
      ),
    },
    {
      key: 'estado',
      label: 'Estado',
      value: (o) => statusLabel[o.status],
      render: (o) => <Stage order={o} />,
    },
    {
      key: 'carga',
      label: 'Carga',
      value: (o) => o.kg,
      right: true,
      render: (o) => (
        <>
          {o.m3 > 0 ? num(o.kg) + ' kg' : 'Revisar'}
          <small>{o.units} bultos</small>
        </>
      ),
    },
    {
      key: 'fecha',
      label: 'Fecha del servicio',
      value: (o) => o.date,
      hidden: !inbox,
      render: (o) => dateLabel(o.date, true),
    },
    { key: 'tipo', label: 'Vehículo', hidden: true, value: (o) => kindLabel[o.vehicleType] },
    {
      key: 'origen',
      label: 'Recogida',
      hidden: true,
      value: (o) => o.origin.street + ', ' + o.origin.city,
    },
    {
      key: 'destino',
      label: 'Entrega',
      hidden: true,
      value: (o) => o.destination.street + ', ' + o.destination.city,
    },
    { key: 'ruta', label: 'Ruta', value: (o) => o.routeId ?? '—', hidden: true },
    {
      key: 'conductor',
      label: 'Conductor',
      hidden: true,
      value: (o) => s.drivers.find((d) => d.id === driver(o))?.name ?? '—',
    },
    { key: 'mercancia', label: 'Mercancía', hidden: true, value: (o) => o.goods },
  ]
  if (finance)
    cols.push({
      key: 'precio',
      label: 'Venta (€)',
      value: (o) => (o.price + (o.waitFee ?? 0)) / 100,
      right: true,
      render: (o) => (o.price ? money(o.price + (o.waitFee ?? 0)) : '—'),
    })
  const archiveSelected = (selected: Order[], clear: () => void) => {
    setConfirm(selected)
    batch(() => clear)
  }
  return (
    <div className="page">
      <PageHeader
        title={inbox ? 'Solicitudes' : 'Expediciones'}
        subtitle={
          inbox
            ? 'Pedidos recibidos por correo, teléfono, WhatsApp y portal.'
            : 'Desde la recogida hasta la prueba de entrega.'
        }
        actions={
          <Button variant="primary" onClick={() => go(detail('/expediciones/nueva'))}>
            <Plus />
            {inbox ? 'Nueva solicitud' : 'Nueva expedición'}
          </Button>
        }
      />
      <Tabs
        active={group}
        onChange={(k) => go(path + '?grupo=' + k)}
        items={groups.map(([k, label]) => [k, label] as const)}
      />
      {(group === 'pendientes' || group === 'entregadas') && (
        <p className="muted text-sm">Servicios de hoy · {dateLabel(s.today, true)}</p>
      )}
      <Records
        name={inbox ? 'Solicitudes' : 'Expediciones'}
        rows={rows}
        columns={cols}
        search={(o) => o.channel + ' ' + o.notes + ' ' + o.message}
        placeholder="Referencia, cliente, dirección…"
        onRow={(o) => go(detail('/expediciones/' + o.id))}
        date={(o) => o.date}
        filters={[
          {
            key: 'estado',
            label: 'Estado',
            value: (o) => o.status,
            options: Object.keys(statusLabel)
              .filter((k) => rows.some((o) => o.status === k))
              .map((k) => ({ value: k, label: statusLabel[k as OrderStatus] })),
          },
          {
            key: 'cliente',
            label: 'Cliente',
            value: (o) => o.clientId,
            options: s.clients.map((c) => ({ value: c.id, label: c.name })),
          },
          { key: 'canal', label: 'Canal', value: (o) => o.channel },
          {
            key: 'conductor',
            label: 'Conductor',
            value: driver,
            options: s.drivers.map((d) => ({ value: d.id, label: d.name })),
          },
          {
            key: 'vehiculo',
            label: 'Matrícula',
            value: (o) => s.routes.find((r) => r.id === o.routeId)?.vehicleId ?? '',
            options: s.vehicles
              .filter((v) => v.type !== 'trailer')
              .map((v) => ({ value: v.id, label: v.plate })),
          },
          { key: 'tipo', label: 'Tipo de vehículo', value: (o) => kindLabel[o.vehicleType] },
        ]}
        mobile={(o) => (
          <span className="order-mini">
            <span>
              <strong>
                {o.id} · {dateLabel(o.date)}
              </strong>
              <Stage order={o} />
            </span>
            <b>{journey(o)}</b>
            <small>
              {client(o)} · {o.units} bultos
            </small>
          </span>
        )}
        bulk={(chosen, clear) => (
          <>
            {planner && chosen.every((o) => o.status === 'accepted' && !o.archived) && (
              <Button
                variant="primary"
                onClick={() =>
                  go('/trafico?vista=pendientes&seleccion=' + chosen.map((o) => o.id).join(','))
                }
              >
                <Route />
                Planificar selección
              </Button>
            )}
            {chosen.every((o) =>
              ['delivered', 'returned', 'cancelled', 'failed', 'request'].includes(o.status),
            ) && (
              <Button onClick={() => archiveSelected(chosen, clear)}>
                <Archive />
                {group === 'archivadas' ? 'Recuperar' : 'Archivar'}
              </Button>
            )}
          </>
        )}
        empty={
          <Empty
            title={inbox ? 'Bandeja al día' : 'Sin expediciones en esta vista'}
            action={<Button onClick={() => go('/expediciones/nueva')}>Nueva expedición</Button>}
          />
        }
      />
      {!!confirm.length && (
        <Confirm
          title={group === 'archivadas' ? 'Recuperar selección' : 'Archivar selección'}
          action={group === 'archivadas' ? 'Recuperar' : 'Archivar'}
          description={
            confirm.length + ' registros cambiarán de vista. Conservarán sus documentos e historial.'
          }
          onClose={() => setConfirm([])}
          onConfirm={() => {
            if (
              mutate((d) => {
                for (const o of confirm) requireItem(d.orders, o.id).archived = group !== 'archivadas'
              }, 'Selección actualizada')
            ) {
              batchClear()
              setConfirm([])
            }
          }}
        />
      )}
    </div>
  )
}

function OrderDetail({ o }: { o: Order }) {
  const { state: s, session, go, mutate, switchRole, params } = useApp()
  const [confirm, setConfirm] = useState<'cancel' | 'archive'>()
  const { detail, back } = useBack()
  const [tab, setTab] = useState('datos')
  const client = requireItem(s.clients, o.clientId)
  const r = s.routes.find((t) => t.id === o.routeId)
  const driver = r && requireItem(s.drivers, r.driverId)
  const issues = s.incidents.filter((i) => i.orderId === o.id)
  const docs = documents(s, session).filter((d) => d.orderIds.includes(o.id))
  const finance = managesMoney(session.role),
    planner = session.role !== 'admin'
  const invoice = s.invoices.find((i) => !i.creditOf && i.lines.some((l) => l.orderId === o.id))
  const financial = economics(s, o)
  const base = '/expediciones/' + o.id
  const edit = '?editar=1&volver=' + encodeURIComponent(base)
  if (
    params.get('editar') === '1' &&
    !o.routeId &&
    !o.proofs.length &&
    ['request', 'accepted', 'quoted'].includes(o.status) &&
    finance
  )
    return <OrderForm existing={o} originalMessage={!!o.message} />
  const next = () => {
    if (o.archived) return <Button onClick={() => setConfirm('archive')}>Recuperar expedición</Button>
    if (o.status === 'request' && finance)
      return (
        <Button variant="primary" onClick={() => go(base + edit)}>
          <ClipboardCheck />
          Revisar solicitud
        </Button>
      )
    if (o.status === 'quoted' && finance)
      return (
        <Button
          variant="primary"
          onClick={() => switchRole('client', o.clientId, '/presupuestos/' + o.id)}
        >
          <Send />
          Ver como cliente
        </Button>
      )
    if (o.status === 'accepted')
      return (
        <Button
          variant="primary"
          onClick={() => {
            const to = '/trafico?vista=pendientes&asignar=' + o.id + '&dia=' + o.date
            if (planner) go(to)
            else switchRole('traffic', undefined, to)
          }}
        >
          <Truck />
          Asignar en tráfico
        </Button>
      )
    if (r?.status === 'draft' && planner && o.status === 'assigned')
      return (
        <Button
          variant="primary"
          onClick={() => mutate((d) => publishRoute(d, r.id), 'Publicada para ' + driver?.name)}
        >
          <Send />
          Publicar al conductor
        </Button>
      )
    if (r && ['published', 'active'].includes(r.status) && planner && active(o))
      return (
        <Button
          variant="primary"
          onClick={() =>
            switchRole(o.vehicleType === 'van' ? 'van' : 'truck', r.driverId, '/conductor?ruta=' + r.id)
          }
        >
          <Smartphone />
          Abrir conductor
        </Button>
      )
    if (invoice && finance)
      return (
        <Button variant="primary" onClick={() => go(detail('/facturacion/' + invoice.id))}>
          <BadgeEuro />
          Ver factura
        </Button>
      )
    if (finance && needsDockReview(o))
      return (
        <Button variant="primary" onClick={() => go('/facturacion?tab=esperas&orden=' + o.id)}>
          Revisar espera
        </Button>
      )
    if (finance && canBill(s, o))
      return (
        <Button variant="primary" onClick={() => go('/facturacion?tab=pendientes&orden=' + o.id)}>
          <BadgeEuro />
          Preparar factura
        </Button>
      )
    if (o.proofs.length)
      return (
        <Button variant="primary" onClick={() => go(detail('/documentos/pod/' + o.id))}>
          <FileDown />
          Ver justificante
        </Button>
      )
    return null
  }
  return (
    <div className="page">
      <PageHeader
        title={o.id}
        subtitle={
          <span className="actions">
            <Stage order={o} />
            {client.name} · {dateLabel(o.date, true)}
          </span>
        }
        back={back('/expediciones')}
        actions={
          <>
            <Button onClick={() => go(detail('/expediciones/nueva?repetir=' + o.id))}>
              <Copy />
              Duplicar
            </Button>
            {finance && !o.routeId && !o.proofs.length && ['quoted', 'accepted'].includes(o.status) && (
              <Button onClick={() => go(base + edit)}>
                <Pencil />
                Editar
              </Button>
            )}
            {next()}
          </>
        }
      />
      {issues
        .filter((i) => i.status !== 'resolved')
        .map((i) => (
          <Notice key={i.id} tone="amber">
            <b>{i.type}.</b> {i.text}{' '}
            <button type="button" className="link" onClick={() => go(detail('/incidencias/' + i.id))}>
              Revisar incidencia <ArrowRight size={14} />
            </button>
          </Notice>
        ))}
      {o.status === 'request' && o.message && (
        <Panel
          title={'Mensaje · ' + o.channel}
          action={
            <Status tone={o.m3 === 0 ? 'amber' : 'blue'}>
              {o.m3 === 0 ? 'Falta volumen' : 'Por revisar'}
            </Status>
          }
        >
          <p className="form-area">{o.message}</p>
        </Panel>
      )}
      <div className="edit-layout">
        <div className="edit-main">
          <section className="panel trip-overview">
            <div className="panel-title">
              <h2 className="section-title">{journey(o)}</h2>
              <span className="muted">
                {num(o.km)} km · {kindLabel[o.vehicleType]}
              </span>
            </div>
            <div className="trip-visual">
              <RouteMap routes={[shipmentMap(s, o)]} selectedId={o.id} compact />
            </div>
            <div className="trip-endpoints">
              {[o.origin, o.destination].map((a, i) => (
                <div key={i}>
                  <div className="endpoint-dot" />
                  <span className="muted text-xs">
                    {i ? 'Entrega' : 'Recogida'} · {(i ? o.delivery : o.pickup).map(time).join(' – ')}
                  </span>
                  <strong>{a.name}</strong>
                  <span>
                    {a.street} · {a.city}
                  </span>
                  <small>
                    {a.dock} · {a.contact}
                  </small>
                  <small>{a.phone}</small>
                  <p>{a.access}</p>
                </div>
              ))}
            </div>
          </section>
          <Tabs
            active={tab}
            onChange={setTab}
            items={
              [
                ['datos', 'Mercancía'],
                ['docs', 'Documentos · ' + docs.length],
                ['actividad', 'Historial'],
                ['issues', 'Incidencias · ' + issues.length],
              ] as const
            }
          />
          {tab === 'datos' && (
            <Panel title={o.goods}>
              <div className="form-area">
                <dl className="qty-view">
                  {[
                    ['Bultos', o.units],
                    ['Palés', o.pallets],
                    ['Peso', num(o.kg) + ' kg'],
                    ['Volumen', num(o.m3, 1) + ' m³'],
                  ].map(([label, v]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <p>{o.notes || 'Sin observaciones'}</p>
                <div className="actions">
                  {o.requirements.map((x) => (
                    <Status key={x}>{x}</Status>
                  ))}
                  {o.urgent && <Status tone="amber">Urgente</Status>}
                </div>
                {o.proofs.length > 0 && (
                  <Notice tone={remaining(o) ? 'amber' : 'green'}>
                    {o.units - remaining(o)} de {o.units} bultos entregados · {o.proofs.at(-1)?.receiver}
                    .{' '}
                    <button
                      type="button"
                      className="link"
                      onClick={() => go(detail('/documentos/pod/' + o.id))}
                    >
                      Ver justificante
                    </button>
                  </Notice>
                )}
              </div>
            </Panel>
          )}
          {tab === 'docs' && (
            <Panel title="Documentos">
              {docs.map((doc) => (
                <Row
                  key={doc.id}
                  icon={<FileText size={17} />}
                  title={doc.title}
                  info={doc.ref + ' · ' + dateLabel(doc.date)}
                  onClick={() => go(detail('/documentos/' + doc.id))}
                />
              ))}
              {!docs.length && <Empty title="Sin documentos todavía" />}
            </Panel>
          )}
          {tab === 'actividad' && (
            <Panel title="Historial">
              {o.events.toReversed().map((e, i) => (
                <Row
                  key={i}
                  title={e.text}
                  info={e.by + ' · ' + dateLabel(e.date) + ' · ' + time(e.at)}
                />
              ))}
            </Panel>
          )}
          {tab === 'issues' && (
            <Panel
              title="Incidencias"
              action={<Button onClick={() => go('/incidencias/nueva?orden=' + o.id)}>Registrar</Button>}
            >
              {issues.map((i) => (
                <Row
                  key={i.id}
                  title={i.type}
                  info={i.text}
                  onClick={() => go(detail('/incidencias/' + i.id))}
                />
              ))}
              {!issues.length && <Empty title="Sin incidencias" />}
            </Panel>
          )}
        </div>
        <div className="edit-main">
          <Panel title="Servicio">
            <Row
              icon={<Avatar name={client.name} />}
              title={client.name}
              info={client.contact}
              onClick={() => go(detail('/clientes/' + client.id))}
            />
            {r && driver && (
              <Row
                icon={<Truck size={19} />}
                title={r.id + ' · ' + requireItem(s.vehicles, r.vehicleId).plate}
                info={driver.name}
                onClick={planner ? () => go(detail('/rutas/' + r.id)) : undefined}
              />
            )}
            {finance && (
              <Row
                icon={<PanelRightOpen size={18} />}
                title="Abrir portal del cliente"
                onClick={() => switchRole('client', o.clientId, '/portal/' + o.id)}
              />
            )}
            {o.proofs.length > 0 && (
              <Row
                icon={<CircleCheck size={18} />}
                title="Justificante de entrega"
                info={o.proofs.at(-1)?.receiver}
                onClick={() => go(detail('/documentos/pod/' + o.id))}
              />
            )}
            {!['request', 'quoted', 'cancelled'].includes(o.status) && (
              <Row
                icon={<Package size={18} />}
                title="Vista del destinatario"
                onClick={() => go(detail('/seguimiento/' + o.id))}
              />
            )}
          </Panel>
          {finance && (
            <Panel title={o.price ? 'Resultado del servicio' : 'Coste estimado'}>
              <div className="order-result">
                {o.price > 0 && (
                  <span>
                    Venta sin IVA <b>{money(financial.revenue)}</b>
                  </span>
                )}
                <span>
                  Coste previsto <b>{money(o.plannedCost)}</b>
                </span>
                <span>
                  Coste imputado <b>{money(financial.cost)}</b>
                </span>
                {!!o.price && (
                  <span>
                    Margen{' '}
                    <Status tone={financial.margin < 0 ? 'red' : 'green'}>
                      {num(financial.percent, 1)} %
                    </Status>
                    <b>{money(financial.margin)}</b>
                  </span>
                )}
                {r && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => go(detail('/informes/ruta/' + r.id))}
                  >
                    Rentabilidad de la ruta <ArrowRight size={14} />
                  </button>
                )}
                {o.status === 'quoted' && (
                  <Button onClick={() => go(detail('/presupuestos/' + o.id))}>Ver presupuesto</Button>
                )}
              </div>
            </Panel>
          )}
          {o.status !== 'cancelled' &&
            !o.archived &&
            !o.proofs.length &&
            ['request', 'quoted', 'accepted', 'assigned', 'published'].includes(o.status) && (
              <Button variant="ghost" onClick={() => setConfirm('cancel')}>
                <CircleX />
                Cancelar expedición
              </Button>
            )}
          {['delivered', 'cancelled', 'returned', 'failed'].includes(o.status) && !o.archived && (
            <Button variant="ghost" onClick={() => setConfirm('archive')}>
              <Archive />
              Archivar expedición
            </Button>
          )}
          {!planner && r && active(o) && (
            <Button onClick={() => switchRole('traffic', undefined, '/rutas/' + r.id)}>
              <UserRound />
              Abrir como {profiles.traffic.label.toLowerCase()}
            </Button>
          )}
        </div>
      </div>
      {confirm && (
        <Confirm
          title={confirm === 'cancel' ? 'Cancelar ' + o.id : 'Cambiar archivo de ' + o.id}
          description={
            confirm === 'cancel'
              ? 'Se retirarán las paradas pendientes y quedará constancia en el historial.'
              : 'La ficha y los documentos seguirán disponibles.'
          }
          action={confirm === 'cancel' ? 'Sí, cancelar' : o.archived ? 'Recuperar' : 'Archivar'}
          danger={confirm === 'cancel'}
          onClose={() => setConfirm(undefined)}
          onConfirm={() => {
            if (
              mutate((d) => {
                if (confirm === 'cancel') cancelOrder(d, o.id)
                else requireItem(d.orders, o.id).archived = !o.archived
              }, 'Expedición actualizada')
            )
              setConfirm(undefined)
          }}
        />
      )}
    </div>
  )
}
export function OrdersPage() {
  const { state: s, path, go } = useApp()
  const [, part, id] = path.split('/')
  const item = s.orders.find((o) => o.id === id)
  return id === 'nueva' ? (
    <OrderForm />
  ) : id ? (
    item ? (
      <OrderDetail o={item} />
    ) : (
      <Empty
        title="No se encuentra la expedición"
        action={<Button onClick={() => go('/expediciones')}>Volver</Button>}
      />
    )
  ) : (
    <OrdersList inbox={part === 'bandeja'} />
  )
}
