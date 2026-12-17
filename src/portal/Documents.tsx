import type { Invoice, Order } from '@/core/model'
import { useApp } from '@/core/app'
import { dateLabel, money, num, remaining, time } from '@/core/format'
import { invoiceState } from '@/finance/billing-status'
import { invoiceTotal } from '@/finance/costs'
import { canSeeInvoice, canSeeQuote, documentAllowed } from '@/finance/library'
import { Empty, Status, type Tone } from '@/ui'
import { Records } from '@/ui/Records'
import { clientOrders } from './tracking'

export function usePortalLinks() {
  const { go, path, params } = useApp()
  return (url: string) =>
    go(url + '?volver=' + encodeURIComponent(path + (params.size ? '?' + params : '')))
}

const itinerary = (o: Order) =>
  o.origin.city === o.destination.city
    ? o.destination.name + ' · ' + o.destination.city
    : o.origin.city + ' → ' + o.destination.city
const searchOrder = (o: Order) =>
  [o.goods, o.origin.street, o.origin.name, o.destination.street, o.destination.name].join(' ')

export function Quotes() {
  const { state, session } = useApp()
  const follow = usePortalLinks()
  const rows = clientOrders(state, session)
    .filter(
      (o) =>
        canSeeQuote(session, o) && (o.quote?.proposedAt || o.quote?.acceptedAt || o.status === 'quoted'),
    )
    .sort(
      (a, b) =>
        Number(b.status === 'quoted') - Number(a.status === 'quoted') || b.date.localeCompare(a.date),
    )
  const status = (o: Order) => (o.status === 'quoted' ? 'Por aceptar' : 'Aceptado')
  const tag = (o: Order) => <Status tone={o.status === 'quoted' ? 'amber' : 'green'}>{status(o)}</Status>
  return (
    <Records
      name="Presupuestos"
      rows={rows}
      placeholder="Referencia, ciudad o mercancía"
      search={searchOrder}
      onRow={(o) => follow('/presupuestos/' + o.id)}
      date={(o) => o.date}
      filters={[
        { key: 'estado', label: 'Estado', value: status },
        { key: 'destino', label: 'Destino', value: (o) => o.destination.city },
      ]}
      columns={[
        { key: 'ref', label: 'Envío', value: (o) => o.id },
        { key: 'trayecto', label: 'Trayecto', value: itinerary },
        {
          key: 'fecha',
          label: 'Fecha de servicio',
          value: (o) => o.date,
          render: (o) => dateLabel(o.date, true),
        },
        { key: 'mercancia', label: 'Mercancía', value: (o) => o.goods },
        { key: 'estado', label: 'Estado', value: status, render: tag },
        {
          key: 'precio',
          label: 'Sin IVA',
          value: (o) => o.price / 100,
          render: (o) => <strong>{money(o.price)}</strong>,
          right: true,
        },
      ]}
      mobile={(o) => (
        <span className="pt-document-row">
          <span>
            <strong>{o.id}</strong>
            {tag(o)}
          </span>
          <span>{itinerary(o)}</span>
          <span>
            <small>{dateLabel(o.date, true)}</small>
            <b>{money(o.price)} + IVA</b>
          </span>
        </span>
      )}
      empty={
        <Empty
          title="Sin presupuestos"
          description="Aquí podrás consultar y aceptar las ofertas que recibas."
        />
      }
    />
  )
}

export function Proofs() {
  const { state, session } = useApp()
  const follow = usePortalLinks()
  const proof = (o: Order) => o.proofs.at(-1)!
  const rows = clientOrders(state, session)
    .filter((o) => o.proofs.length && documentAllowed(state, session, 'pod', o.id))
    .sort((a, b) => proof(b).date.localeCompare(proof(a).date) || proof(b).at - proof(a).at)
  const status = (o: Order) => (remaining(o) > 0 ? 'Entrega parcial' : 'Entregado')
  const tag = (o: Order) => <Status tone={remaining(o) > 0 ? 'amber' : 'green'}>{status(o)}</Status>
  const date = (o: Order) => dateLabel(proof(o).date, true) + ' · ' + time(proof(o).at)
  const quantity = (o: Order) => num(o.units - remaining(o)) + ' de ' + num(o.units)
  return (
    <Records
      name="Justificantes"
      rows={rows}
      placeholder="Referencia, centro o dirección"
      search={searchOrder}
      onRow={(o) => follow('/documentos/pod/' + o.id)}
      date={(o) => proof(o).date}
      filters={[
        { key: 'estado', label: 'Estado', value: status },
        { key: 'destino', label: 'Destino', value: (o) => o.destination.city },
      ]}
      columns={[
        { key: 'ref', label: 'Envío', value: (o) => o.id },
        {
          key: 'fecha',
          label: 'Fecha de entrega',
          value: (o) => proof(o).date + ' ' + time(proof(o).at),
          render: date,
        },
        { key: 'centro', label: 'Centro de entrega', value: (o) => o.destination.name },
        { key: 'direccion', label: 'Dirección', value: (o) => o.destination.street, hidden: true },
        { key: 'destino', label: 'Localidad', value: (o) => o.destination.city },
        { key: 'bultos', label: 'Bultos', value: quantity },
        { key: 'estado', label: 'Estado', value: status, render: tag },
      ]}
      mobile={(o) => (
        <span className="pt-document-row">
          <span>
            <strong>{o.id}</strong>
            {tag(o)}
          </span>
          <span>{o.destination.name}</span>
          <span>
            <small>{date(o)}</small>
            <b>{quantity(o)} bultos</b>
          </span>
        </span>
      )}
      empty={
        <Empty
          title="Sin justificantes"
          description="Cuando se registre la primera entrega podrás consultar y descargar su justificante."
        />
      }
    />
  )
}

const statuses: Record<ReturnType<typeof invoiceState>, [string, Tone]> = {
  draft: ['Borrador', 'neutral'],
  paid: ['Pagada', 'green'],
  due: ['Pendiente', 'blue'],
  overdue: ['Vencida', 'red'],
  credited: ['Abonada', 'neutral'],
  offset: ['Compensada', 'neutral'],
  refund: ['Reembolso pendiente', 'amber'],
  refunded: ['Reembolsada', 'green'],
}
export function Invoices() {
  const { state, session } = useApp()
  const follow = usePortalLinks()
  const rows = state.invoices
    .filter((i) => i.clientId === session.clientId && canSeeInvoice(session, i))
    .sort((a, b) => b.date.localeCompare(a.date))
  const invoiceStatus = (i: Invoice) => statuses[invoiceState(state, i)]
  const tag = (i: Invoice) => <Status tone={invoiceStatus(i)[1]}>{invoiceStatus(i)[0]}</Status>
  const orders = (i: Invoice) => Array.from(new Set(i.lines.map((l) => l.orderId)))
  const refs = (i: Invoice) => orders(i).join(', ')
  const label = (i: Invoice) => (orders(i).length > 2 ? orders(i).length + ' envíos' : refs(i))
  return (
    <Records
      name="Facturas"
      rows={rows}
      placeholder="Factura o referencia de envío"
      onRow={(i) => follow('/facturacion/' + i.id)}
      date={(i) => i.date}
      filters={[{ key: 'estado', label: 'Estado', value: (i) => invoiceStatus(i)[0] }]}
      columns={[
        { key: 'ref', label: 'Factura', value: (i) => i.id },
        { key: 'fecha', label: 'Emisión', value: (i) => i.date, render: (i) => dateLabel(i.date, true) },
        { key: 'envios', label: 'Envíos', value: refs, render: label },
        {
          key: 'vence',
          label: 'Vencimiento',
          value: (i) => i.dueDate,
          render: (i) => dateLabel(i.dueDate, true),
        },
        { key: 'estado', label: 'Estado', value: (i) => invoiceStatus(i)[0], render: tag },
        {
          key: 'importe',
          label: 'Total con IVA',
          value: (i) => invoiceTotal(i) / 100,
          render: (i) => <strong>{money(invoiceTotal(i))}</strong>,
          right: true,
        },
      ]}
      mobile={(i) => (
        <span className="pt-document-row">
          <span>
            <strong>{i.id}</strong>
            {tag(i)}
          </span>
          <span>{label(i)}</span>
          <span>
            <small>{dateLabel(i.date, true)}</small>
            <b>{money(invoiceTotal(i))}</b>
          </span>
        </span>
      )}
      empty={
        <Empty
          title="Sin facturas"
          description="Aquí aparecerán las facturas emitidas a nombre de tu empresa."
        />
      }
    />
  )
}
