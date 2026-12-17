import { useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Package,
  ReceiptText,
  Repeat2,
  TriangleAlert,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, kindLabel, money, num, remaining, time } from '@/core/format'
import type { Order } from '@/core/model'
import { invoiceTotal } from '@/finance/costs'
import { canSeeInvoice, documentAllowed } from '@/finance/library'
import { RouteMap } from '@/geo'
import { Button, Modal, Row, Status } from '@/ui'
import { usePortalLinks } from './Documents'
import {
  clientHistory,
  customerMap,
  day,
  incidentLabel,
  shipment,
  trackable,
  windowText,
  type Shipment,
} from './tracking'

export function RouteTitle({ order }: { order: Order }) {
  if (order.origin.city === order.destination.city) return <>{order.destination.name}</>
  return (
    <>
      {order.origin.city} <ArrowRight size={19} aria-label="a" /> {order.destination.city}
    </>
  )
}

function Share({ order, close }: { order: Order; close: () => void }) {
  const { notify } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const url = new URL('/seguimiento/' + encodeURIComponent(order.id), window.location.origin).href
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      input.current?.focus()
      input.current?.select()
      notify('Selecciona Copiar en el enlace para compartirlo.', 'info')
    }
  }
  return (
    <Modal title="Compartir seguimiento" onClose={close}>
      <div className="pt-share">
        <p>
          El destinatario verá el estado del envío {order.id}, la previsión de entrega y el trayecto
          entre localidades.
        </p>
        <input
          aria-label="Enlace de seguimiento"
          value={url}
          readOnly
          ref={input}
          onFocus={(e) => e.currentTarget.select()}
        />
        <div>
          <a className="link" href={url} rel="noreferrer" target="_blank">
            Ver como destinatario <ExternalLink size={15} />
          </a>
          <Button variant="primary" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {copied ? 'Enlace copiado' : 'Copiar enlace'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function Stages({ summary }: { summary: Shipment }) {
  const steps = ['Solicitud', 'Confirmación', summary.step === 2 ? summary.label : 'En ruta', 'Entrega']
  return (
    <ol className="pt-progress" aria-label="Estado del envío">
      {steps.map((label, i) => {
        const done = i < summary.step || (i === 3 && i === summary.step)
        return (
          <li
            key={label}
            aria-current={i === summary.step ? 'step' : undefined}
            data-state={done ? 'done' : i === summary.step ? 'now' : 'next'}
          >
            <span>{done ? <Check size={12} strokeWidth={3} /> : null}</span>
            {label}
          </li>
        )
      })}
    </ol>
  )
}

function Details({
  order,
  stop,
  onStop,
}: {
  order: Order
  stop?: number
  onStop: (index: number) => void
}) {
  const { state, session } = useApp()
  const items = clientHistory(order)
  const issues = state.incidents.filter((i) => i.orderId === order.id)
  const follow = usePortalLinks()
  const invoices = state.invoices.filter(
    (i) => canSeeInvoice(session, i) && i.lines.some((line) => line.orderId === order.id),
  )
  const showQuote =
    order.quote?.proposedAt &&
    order.status !== 'request' &&
    order.status !== 'cancelled' &&
    order.status !== 'quoted'
  const [all, setAll] = useState(false)
  return (
    <div className="pt-info">
      <section>
        <h3>Datos del envío</h3>
        <div className="pt-cargo">
          <Package size={18} />
          <div>
            <strong>{order.goods}</strong>
            <span>
              {num(order.units)} {order.units === 1 ? 'bulto' : 'bultos'}
              {order.pallets > 0
                ? ' · ' + num(order.pallets) + (order.pallets === 1 ? ' palé' : ' palés')
                : ''}{' '}
              · {num(order.kg)} kg
            </span>
            <span>
              {kindLabel[order.vehicleType]}
              {order.m3 ? ' · ' + num(order.m3, Number.isInteger(order.m3) ? 0 : 1) + ' m³' : ''}
            </span>
          </div>
        </div>
        <div className="pt-locations">
          {[order.origin, order.destination].map((addr, i) => (
            <button type="button" key={i} aria-pressed={i === stop} onClick={() => onStop(i)}>
              <span>{i + 1}</span>
              <span>
                <span>
                  {i ? 'Entrega' : 'Recogida'} · {windowText(i ? order.delivery : order.pickup)}
                </span>
                <strong>{addr.name}</strong>
                <span>
                  {addr.street}, {addr.city}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section>
        {!!issues.length && (
          <div className="pt-incidents">
            <h3>Incidencias</h3>
            {issues.map((i) => (
              <div key={i.id}>
                <span>
                  <strong>{incidentLabel(i)}</strong>
                  <small>
                    {dateLabel(i.date)} · {time(i.at)}
                  </small>
                </span>
                <Status tone={i.status === 'resolved' ? 'green' : 'amber'}>
                  {i.status === 'resolved' ? 'Resuelta' : 'En revisión'}
                </Status>
              </div>
            ))}
          </div>
        )}
        <h3>Historial de estados</h3>
        <ol className="pt-history">
          {(all ? items : items.slice(0, 5)).map((item, i) => (
            <li key={i}>
              <strong>{item.label}</strong>
              <span>
                {day(item.date, state.today)} · {time(item.at)}
              </span>
            </li>
          ))}
          {!items.length && (
            <li>
              <strong>Solicitud registrada</strong>
              <span>{dateLabel(order.date, true)}</span>
            </li>
          )}
        </ol>
        {items.length > 5 && (
          <button className="link" type="button" onClick={() => setAll(!all)}>
            {all ? 'Ver menos' : 'Ver todo el historial (' + items.length + ')'}
          </button>
        )}
        {(showQuote || !!invoices.length) && (
          <div className="pt-links">
            {showQuote && (
              <Row
                icon={<FileText size={17} />}
                title="Presupuesto"
                info={money(order.price) + ' + IVA'}
                onClick={() => follow('/presupuestos/' + order.id)}
              />
            )}
            {invoices.map((i) => (
              <Row
                key={i.id}
                icon={<ReceiptText size={17} />}
                title={(i.creditOf ? 'Abono ' : 'Factura ') + i.id}
                info={money(invoiceTotal(i))}
                onClick={() => follow('/facturacion/' + i.id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export function ShipmentDetail({
  order,
  preview,
  onOpen,
}: {
  order: Order
  preview?: boolean
  onOpen?: () => void
}) {
  const { state, session, go } = useApp()
  const follow = usePortalLinks()
  const [stop, setStop] = useState<number>()
  const [share, setShare] = useState(false)
  const summary = shipment(state, order)
  const map = customerMap(state, order, summary)
  const quoted = order.status === 'quoted'
  const request = order.status === 'request'
  const pod = documentAllowed(state, session, 'pod', order.id)
  const repeat = () => go('/portal/nueva?repetir=' + order.id)
  return (
    <article className={`pt-detail${preview ? ' pt-preview' : ''}`} aria-label={'Envío ' + order.id}>
      <header className="pt-detail-top">
        <div>
          <h2>
            <RouteTitle order={order} />
          </h2>
          <div>
            <strong>{order.id}</strong>
            <Status tone={summary.tone}>{summary.label}</Status>
          </div>
        </div>
        <div className="pt-when">
          <span>{summary.caption}</span>
          <strong aria-live="polite">{summary.when}</strong>
        </div>
      </header>
      {summary.issue && (
        <div className="pt-alert">
          <TriangleAlert size={17} />
          {summary.issue} · En revisión
        </div>
      )}
      <div className="pt-map">
        <RouteMap routes={[map]} selectedStop={stop} onStop={(_, i) => setStop(i)} />
      </div>
      {preview ? (
        <button type="button" className="pt-open" onClick={onOpen}>
          Ver seguimiento <ChevronRight size={17} />
        </button>
      ) : (
        <>
          {!['cancelled', 'returned', 'failed'].includes(order.status) && <Stages summary={summary} />}
          <div className="pt-actions">
            {request ? (
              <p>Podrás revisar el presupuesto aquí cuando esté listo.</p>
            ) : quoted ? (
              <>
                <div>
                  <span>Presupuesto</span>
                  <strong>{money(order.price)} + IVA</strong>
                </div>
                <Button variant="primary" onClick={() => follow('/presupuestos/' + order.id)}>
                  <FileText /> Ver presupuesto
                </Button>
              </>
            ) : (
              <>
                {pod ? (
                  <Button variant="primary" onClick={() => follow('/documentos/pod/' + order.id)}>
                    <ClipboardCheck /> Justificante de entrega
                  </Button>
                ) : (
                  trackable(order) && (
                    <Button onClick={() => setShare(true)}>
                      <Link2 /> Compartir seguimiento
                    </Button>
                  )
                )}
                {pod && order.status === 'partial' ? (
                  <p>{num(remaining(order))} bultos pendientes</p>
                ) : null}
                <Button variant="ghost" onClick={repeat}>
                  <Repeat2 /> Repetir envío
                </Button>
              </>
            )}
          </div>
          <Details order={order} stop={stop} onStop={(i) => setStop(stop === i ? undefined : i)} />
          {share && <Share order={order} close={() => setShare(false)} />}
        </>
      )}
    </article>
  )
}
