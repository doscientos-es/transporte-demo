import { useState } from 'react'
import { ArrowRight, Banknote, CalendarClock, Clock3, FilePlus2, ReceiptText, X } from 'lucide-react'
import { dateLabel, dayDiff, money, statusLabel } from '@/core/format'
import { useApp } from '@/core/app'
import type { Invoice, Order } from '@/core/model'
import { Button, Empty, IconButton, Notice, PageHeader, Status } from '@/ui'
import { type Column, Records } from '@/ui/Records'
import { serviceDay } from './actions'
import { billingLists, groupedBy, invoiceState, invoiceStatuses } from './billing-status'
import {
  cargoRoute,
  clientOptions,
  customer,
  duration,
  FinanceTabs,
  Metrics,
  MoneyCell,
  useFinanceNav,
} from './common'
import { billingBlock, dockCost, invoiceBalance, invoiceNet, invoiceTotal, sale } from './costs'
import { DockReview } from './dock'
import { InvoiceTag, PrepareInvoice } from './invoice-detail'
import { canSeeInvoice, manager } from './library'
import './billing.css'

const tabs = [
  'pendientes',
  'esperas',
  'bloqueadas',
  'borradores',
  'facturas',
  'cobros',
  'vencidas',
  'abonos',
] as const
type Tab = (typeof tabs)[number]
type InvoiceTab = Exclude<Tab, 'pendientes' | 'esperas' | 'bloqueadas'>

function InvoiceRecords({ tab, rows }: { tab: InvoiceTab; rows: Invoice[] }) {
  const { state: s, session } = useApp()
  const { go, detail } = useFinanceNav()
  const office = manager(session)
  const client = (i: Invoice) => i.party?.name ?? customer(s, i.clientId)
  const refs = (i: Invoice) => [...new Set(i.lines.map((l) => l.orderId))].join(', ')
  const options = Object.entries(invoiceStatuses)
    .filter(([k]) => rows.some((i) => invoiceState(s, i) === k))
    .map(([value, label]) => ({ value, label }))
  const columns: Column<Invoice>[] = [
    {
      key: 'id',
      label: 'Documento',
      value: (i) => i.id,
      render: (i) => (
        <span className="fn-info">
          <strong>{i.id}</strong>
          <small>{refs(i).length > 35 ? i.lines[0].orderId + ' y más' : refs(i)}</small>
        </span>
      ),
    },
    ...(office ? [{ key: 'cliente', label: 'Cliente', value: client }] : []),
    {
      key: 'fecha',
      label: tab === 'borradores' ? 'Creación' : 'Emisión',
      value: (i) => i.date,
      render: (i) => dateLabel(i.date, true),
    },
    {
      key: 'vencimiento',
      label: 'Vencimiento',
      value: (i) => i.dueDate,
      render: (i) => (
        <div className="fn-info">
          <span>{dateLabel(i.dueDate, true)}</span>
          {invoiceState(s, i) === 'overdue' && (
            <small className="fn-red">{dayDiff(s.today, i.dueDate)} días de retraso</small>
          )}
        </div>
      ),
    },
    {
      key: 'estado',
      label: 'Estado',
      value: (i) => invoiceStatuses[invoiceState(s, i)],
      render: (i) => <InvoiceTag invoice={i} />,
    },
    {
      key: 'base',
      label: 'Base (€)',
      right: true,
      value: (i) => invoiceNet(i) / 100,
      render: (i) => money(invoiceNet(i)),
      hidden: true,
    },
    {
      key: 'iva',
      label: 'IVA (€)',
      right: true,
      value: (i) => (invoiceTotal(i) - invoiceNet(i)) / 100,
      render: (i) => money(invoiceTotal(i) - invoiceNet(i)),
      hidden: true,
    },
    {
      key: 'total',
      label: 'Total (€)',
      right: true,
      value: (i) => invoiceTotal(i) / 100,
      render: (i) => <MoneyCell value={invoiceTotal(i)} />,
    },
    {
      key: 'saldo',
      label: 'Saldo (€)',
      right: true,
      value: (i) => invoiceBalance(s, i) / 100,
      render: (i) => money(invoiceBalance(s, i)),
      hidden: true,
    },
    { key: 'servicios', label: 'Expediciones', value: refs, hidden: true },
    { key: 'cobro', label: 'Liquidación', value: (i) => i.paidAt ?? '', hidden: true },
  ]
  return (
    <Records<Invoice>
      name={tab === 'borradores' ? 'Borradores' : 'Facturas'}
      rows={rows}
      placeholder="Buscar factura o referencia"
      columns={columns}
      onRow={(i) => go(detail('/facturacion/' + i.id))}
      filters={[
        ...(office
          ? [
              {
                key: 'cliente',
                label: 'Cliente',
                value: (i: Invoice) => i.clientId,
                options: clientOptions(s),
              },
            ]
          : []),
        { key: 'estado', label: 'Estado', value: (i) => invoiceState(s, i), options },
      ]}
      initialSort={tab === 'cobros' || tab === 'vencidas' ? 'vencimiento' : 'fecha'}
      descending={tab !== 'cobros' && tab !== 'vencidas'}
      date={(i) => i.date}
      mobile={(i) => (
        <span className="fn-stack">
          <span className="fn-wrap">
            <strong>{i.id}</strong>
            <MoneyCell value={invoiceTotal(i)} />
          </span>
          <span>{office ? client(i) : refs(i)}</span>
          <span className="fn-wrap">
            <InvoiceTag invoice={i} />
            <small>{dateLabel(i.dueDate, true)}</small>
          </span>
        </span>
      )}
      empty={
        <Empty
          title={
            tab === 'vencidas' ? 'No hay vencimientos pendientes' : 'No hay documentos en esta vista'
          }
          description="Aquí aparecerán las facturas que correspondan a esta selección."
        />
      }
    />
  )
}

function OrdersToBill({
  tab,
  rows,
  open,
}: {
  tab: 'pendientes' | 'esperas' | 'bloqueadas'
  rows: Order[]
  open: (orders: Order[]) => void
}) {
  const { state: s } = useApp()
  const dock = tab === 'esperas',
    pending = tab === 'pendientes'
  const columns: Column<Order>[] = [
    {
      key: 'id',
      label: 'Expedición',
      value: (o) => o.id,
      render: (o) => (
        <span className="fn-info">
          <strong>{o.id}</strong>
          <small>{cargoRoute(o)}</small>
        </span>
      ),
    },
    { key: 'cliente', label: 'Cliente', value: (o) => customer(s, o.clientId) },
    {
      key: 'fecha',
      label: tab === 'bloqueadas' ? 'Fecha' : 'Entrega',
      value: serviceDay,
      render: (o) => dateLabel(serviceDay(o), true),
    },
    { key: 'trayecto', label: 'Trayecto', value: cargoRoute, hidden: true },
    { key: 'ruta', label: 'Ruta', value: (o) => o.routeId ?? '', hidden: true },
    {
      key: 'muelle',
      label: 'Espera (min)',
      value: (o) => o.waitMin,
      render: (o) => (o.waitMin ? <Status tone="amber">{duration(o.waitMin)}</Status> : '—'),
      hidden: !dock,
    },
    {
      key: 'coste',
      label: 'Coste de espera (€)',
      value: (o) => dockCost(s, o) / 100,
      right: true,
      render: (o) => <span className="fn-amber">{money(dockCost(s, o))}</span>,
      hidden: !dock,
    },
    {
      key: 'total',
      label: 'Base (€)',
      value: (o) => sale(o) / 100,
      right: true,
      render: (o) => <MoneyCell value={sale(o)} />,
      hidden: dock,
    },
    {
      key: 'motivo',
      label: 'Revisión',
      value: (o) => billingBlock(s, o) ?? 'Verificada',
      render: (o) => <Status tone="amber">{billingBlock(s, o)}</Status>,
      hidden: dock || pending,
    },
    {
      key: 'accion',
      label: 'Acción',
      value: () => (dock ? 'Revisar espera' : pending ? 'Preparar factura' : 'Ver incidencia'),
      render: (o) => (
        <button type="button" className="fn-click" onClick={() => open([o])}>
          {dock ? 'Revisar espera' : pending ? 'Preparar factura' : 'Ver detalle'}
          <ArrowRight size={14} />
        </button>
      ),
      right: true,
    },
  ]
  return (
    <Records
      name={dock ? 'Esperas en muelle' : pending ? 'Pendientes de facturar' : 'Retenidas'}
      rows={rows}
      columns={columns}
      onRow={(o) => open([o])}
      search={(o) => o.goods + ' ' + o.destination.name + ' ' + (o.waitCause ?? '')}
      placeholder="Buscar referencia, cliente o ruta"
      date={serviceDay}
      initialSort={dock ? 'muelle' : 'fecha'}
      descending
      filters={[
        { key: 'cliente', label: 'Cliente', value: (o) => o.clientId, options: clientOptions(s) },
        { key: 'ruta', label: 'Ruta', value: (o) => o.routeId ?? '' },
      ]}
      bulk={
        pending
          ? (orders) => (
              <Button variant="primary" onClick={() => open(orders)}>
                <FilePlus2 size={16} />
                Preparar{' '}
                {groupedBy(orders).length > 1
                  ? groupedBy(orders).length + ' facturas'
                  : 'factura agrupada'}
              </Button>
            )
          : undefined
      }
      mobile={(o) => (
        <span className="fn-stack">
          <span className="fn-wrap">
            <strong>{o.id}</strong>
            <MoneyCell value={sale(o)} />
          </span>
          <span>{customer(s, o.clientId)}</span>
          <small className="muted">
            {cargoRoute(o)} · {dateLabel(serviceDay(o))}
          </small>
          <span className={pending ? 'fn-blue' : 'fn-amber'}>
            {dock
              ? duration(o.waitMin) + ' · Revisar espera'
              : pending
                ? 'Preparar factura'
                : billingBlock(s, o)}
          </span>
        </span>
      )}
      empty={
        <Empty
          title={
            dock
              ? 'Sin esperas por revisar'
              : pending
                ? 'Sin entregas pendientes de facturar'
                : 'Sin servicios retenidos'
          }
          description={
            pending
              ? 'Las entregas con justificante y sin bloqueos aparecerán aquí.'
              : 'Revisa las otras vistas para continuar.'
          }
        />
      }
    />
  )
}

export function Billing() {
  const { state: s, session, params } = useApp()
  const { update, go, back } = useFinanceNav()
  const [selected, setSelected] = useState<Order[]>([])
  const close = () => setSelected([])
  const accessible = s.invoices.filter((i) => canSeeInvoice(session, i))
  const office = manager(session)
  if (!office)
    return (
      <div className="page fn-page">
        <PageHeader
          title="Mis facturas"
          subtitle="Consulta los importes, el vencimiento y el estado de cada factura."
          back={back('/portal')}
        />
        <InvoiceRecords tab="facturas" rows={accessible} />
      </div>
    )
  const clientId = params.get('cliente')
  const lists = billingLists(s, clientId)
  const orderId = params.get('orden')
  const filterOrder = (o: Order) => !orderId || o.id === orderId
  const linked = accessible.filter((i) => !orderId || i.lines.some((l) => l.orderId === orderId))
  const drafts = accessible.filter((i) => i.status === 'draft' && (!clientId || i.clientId === clientId))
  const selectedOrder = s.orders.find((o) => o.id === orderId)
  const autoTab: Tab =
    orderId && linked.length
      ? linked.some((i) => i.status === 'draft')
        ? 'borradores'
        : 'facturas'
      : orderId && lists.waits.some(filterOrder)
        ? 'esperas'
        : orderId && lists.blocked.some(filterOrder)
          ? 'bloqueadas'
          : 'pendientes'
  const query = params.get('tab')
  const tab = tabs.find((k) => k === query) ?? autoTab
  const invoiceFilter: Record<InvoiceTab, (i: Invoice) => boolean> = {
    borradores: (i) => i.status === 'draft',
    facturas: (i) => i.status !== 'draft',
    cobros: (i) => invoiceBalance(s, i) > 0,
    vencidas: (i) => invoiceState(s, i) === 'overdue',
    abonos: (i) => !!i.creditOf,
  }
  function choose(k: Tab) {
    close()
    update({
      tab: k,
      orden: undefined,
      estado: undefined,
      ruta: undefined,
      desde: undefined,
      hasta: undefined,
      pagina: undefined,
      ordenar: undefined,
      sentido: undefined,
      q: undefined,
    })
  }
  function openOrders(orders: Order[]) {
    const o = orders[0]
    if (tab === 'bloqueadas') {
      const incident = s.incidents.find(
        (i) => i.orderId === o.id && i.blocksBilling && i.status !== 'resolved',
      )
      go(incident ? '/incidencias/' + incident.id : '/expediciones/' + o.id)
      return
    }
    setSelected(orders)
  }
  const sum = (rows: Invoice[]) => money(rows.reduce((n, i) => n + invoiceBalance(s, i), 0))
  const prepared = lists.pending.reduce((n, o) => n + sale(o), 0)
  const ready = lists.waits.reduce((n, o) => n + o.waitMin, 0)
  const orderRows = { pendientes: lists.pending, esperas: lists.waits, bloqueadas: lists.blocked }
  const focusPending =
    tab === 'pendientes' && orderId && selectedOrder && lists.pending.some(filterOrder)
  return (
    <div className="page fn-page">
      <PageHeader
        title="Facturación"
        back={clientId ? back('/clientes/' + clientId) : undefined}
        subtitle={clientId ? customer(s, clientId) : 'Desde el justificante de entrega hasta el cobro.'}
        actions={
          focusPending ? (
            <Button variant="primary" onClick={() => setSelected([selectedOrder])}>
              <FilePlus2 size={16} />
              Preparar factura
            </Button>
          ) : (
            <Button onClick={() => go('/documentos?tipo=factura')}>
              <ReceiptText size={16} />
              Documentos
            </Button>
          )
        }
      />
      <Metrics
        items={[
          {
            title: 'Por facturar',
            icon: <ReceiptText size={16} />,
            value: money(prepared),
            info: lists.pending.length + ' expediciones · Sin IVA',
            active: tab === 'pendientes',
            onClick: () => choose('pendientes'),
          },
          {
            title: 'Esperas en muelle',
            icon: <Clock3 size={16} />,
            value: duration(ready),
            info: lists.waits.length + ' por revisar',
            tone: ready ? 'amber' : undefined,
            active: tab === 'esperas',
            onClick: () => choose('esperas'),
          },
          {
            title: 'Por cobrar',
            icon: <Banknote size={16} />,
            value: sum(lists.due),
            info: lists.due.length + ' facturas · Con IVA',
            active: tab === 'cobros',
            onClick: () => choose('cobros'),
          },
          {
            title: 'Saldo vencido',
            icon: <CalendarClock size={16} />,
            value: sum(lists.expired),
            info: lists.expired.length + ' facturas',
            tone: lists.expired.length ? 'red' : undefined,
            active: tab === 'vencidas',
            onClick: () => choose('vencidas'),
          },
        ]}
      />
      <FinanceTabs
        label="Vista de facturación"
        active={tab}
        onChange={choose}
        items={[
          ['pendientes', 'Por facturar', lists.pending.length],
          ['esperas', 'Esperas', lists.waits.length],
          ['bloqueadas', 'Retenidas', lists.blocked.length],
          ['borradores', 'Borradores', drafts.length],
          ['facturas', 'Facturas'],
          ['cobros', 'Por cobrar'],
          ['vencidas', 'Vencidas'],
          ['abonos', 'Abonos'],
        ]}
      />
      {orderId && (
        <div className="fn-wrap">
          <div className="fn-heading">
            <Status tone="blue">{orderId}</Status>
            <IconButton label="Ver todas las expediciones" onClick={() => update({ orden: undefined })}>
              <X size={15} />
            </IconButton>
            {selectedOrder && (
              <span className="fn-small">
                {statusLabel[selectedOrder.status]} · {customer(s, selectedOrder.clientId)}
              </span>
            )}
          </div>
          {selectedOrder && (
            <button type="button" className="fn-click" onClick={() => go('/expediciones/' + orderId)}>
              Ver expedición <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
      {orderId &&
        selectedOrder &&
        !linked.length &&
        !Object.values(orderRows).some((rows) => rows.some(filterOrder)) && (
          <Notice tone="amber">{billingBlock(s, selectedOrder)}</Notice>
        )}
      {tab === 'esperas' && lists.waits.length > 0 && (
        <Notice tone="amber">
          Comprueba qué esperas tienen un suplemento acordado. Cada importe confirmado se desglosa en la
          factura.
        </Notice>
      )}
      {tab === 'bloqueadas' && lists.blocked.length > 0 && (
        <Notice>
          Abre cada servicio para revisar las incidencias, unidades o justificantes que impiden facturar.
        </Notice>
      )}
      {tab === 'pendientes' && !orderId && lists.pending.length > 1 && (
        <div className="fn-hint">Selecciona varias entregas para agruparlas por cliente y mes.</div>
      )}
      {tab === 'pendientes' || tab === 'esperas' || tab === 'bloqueadas' ? (
        <OrdersToBill tab={tab} rows={orderRows[tab].filter(filterOrder)} open={openOrders} />
      ) : (
        <InvoiceRecords tab={tab} rows={linked.filter(invoiceFilter[tab])} />
      )}
      {selected.length > 0 &&
        (tab === 'esperas' ? (
          <DockReview order={selected[0]} close={close} />
        ) : (
          <PrepareInvoice orders={selected} close={close} />
        ))}
    </div>
  )
}
