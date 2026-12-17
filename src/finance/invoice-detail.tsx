import { useState } from 'react'
import {
  ArrowRight,
  Banknote,
  FileCheck2,
  FilePlus2,
  FileX2,
  ReceiptText,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, dayDiff, money } from '@/core/format'
import type { Invoice, Order } from '@/core/model'
import { Button, Confirm, Field, Modal, Notice, PageHeader, Panel, Row, Status, type Tone } from '@/ui'
import {
  creditInvoice,
  discardDraft,
  draftInvoice,
  invoiceOrders,
  issueInvoice,
  payInvoice,
  relatedCredit,
  serviceDay,
} from './actions'
import { groupedBy, invoiceState, invoiceStatuses } from './billing-status'
import { cargoRoute, customer, NotAvailable, Pairs, useFinanceNav } from './common'
import { invoiceBalance, invoiceNet, invoiceTotal, sale, vat } from './costs'
import { PaperActions, PaperView } from './documents'
import { canSeeInvoice, manager } from './library'
import { buildPaper } from './paper'

export function InvoiceTag({ invoice }: { invoice: Invoice }) {
  const { state: s, session } = useApp()
  const status = invoiceState(s, invoice)
  const tones: Record<keyof typeof invoiceStatuses, Tone> = {
    draft: 'neutral',
    paid: 'green',
    overdue: 'red',
    due: 'blue',
    credited: 'neutral',
    offset: 'neutral',
    refund: 'amber',
    refunded: 'green',
  }
  const customerLabels = {
    ...invoiceStatuses,
    paid: 'Pagada',
    due: 'Pendiente de pago',
    refund: 'Reembolso pendiente',
    refunded: 'Reembolsada',
  }
  return (
    <Status tone={tones[status]}>
      {session.role === 'client' ? customerLabels[status] : invoiceStatuses[status]}
    </Status>
  )
}

export function PrepareInvoice({ orders, close }: { orders: Order[]; close: () => void }) {
  const { state: s, mutate } = useApp()
  const { go, detail } = useFinanceNav()
  const [ids, setIds] = useState(orders.map((o) => o.id))
  const chosen = orders.filter((o) => ids.includes(o.id))
  const groups = groupedBy(chosen)
  const net = chosen.reduce((n, o) => n + sale(o), 0)
  const tax = groups.reduce(
    (n, group) =>
      n +
      vat(
        group.reduce((sum, o) => sum + sale(o), 0),
        21,
      ),
    0,
  )
  const multiple = groups.length > 1
  function prepare() {
    const drafts: string[] = []
    if (
      mutate(
        (state) => {
          if (!groups.length) throw new Error('Selecciona al menos una expedición.')
          for (const rows of groups)
            drafts.push(
              draftInvoice(
                state,
                rows.map((o) => o.id),
              ),
            )
        },
        multiple ? groups.length + ' borradores preparados' : 'Borrador preparado',
      )
    ) {
      close()
      go(multiple ? '/facturacion?tab=borradores' : detail('/facturacion/' + drafts[0]))
    }
  }
  return (
    <Modal title={multiple ? 'Preparar facturas' : 'Preparar factura'} onClose={close} wide>
      <div className="fn-rows">
        {multiple ? (
          <Notice>Se crearán {groups.length} borradores, uno por cada cliente y mes de entrega.</Notice>
        ) : (
          <p className="fn-small">
            Verifica los servicios y el importe antes de reservarlos en el borrador.
          </p>
        )}
        <div className="fn-invoice-choices">
          {orders.map((o) => (
            <div key={o.id} className="fn-invoice-line">
              <label className="fn-row">
                {orders.length > 1 && (
                  <input
                    type="checkbox"
                    checked={ids.includes(o.id)}
                    onChange={(e) =>
                      setIds(e.target.checked ? [...ids, o.id] : ids.filter((id) => id !== o.id))
                    }
                  />
                )}
                <span className="fn-info">
                  <strong>
                    {customer(s, o.clientId)} · {o.id}
                  </strong>
                  <small>
                    {cargoRoute(o)} · {dateLabel(serviceDay(o), true)}
                  </small>
                  {!!o.waitFee && <small>Incluye {money(o.waitFee)} de espera en muelle</small>}
                </span>
                <strong className="fn-num">{money(sale(o))}</strong>
              </label>
              <button
                type="button"
                onClick={() => go(detail('/documentos/pod/' + o.id))}
                className="fn-click"
              >
                <FileCheck2 size={14} />
                Ver justificante
              </button>
            </div>
          ))}
        </div>
        <Pairs
          rows={[
            [
              chosen.length === 1 ? 'Base imponible' : chosen.length + ' expediciones · Base imponible',
              money(net),
            ],
            ['IVA 21 %', money(tax)],
            [
              'Total',
              <strong key="total" className="fn-blue text-lg">
                {money(net + tax)}
              </strong>,
            ],
          ]}
        />
        <div className="fn-footer">
          <Button onClick={close}>Cancelar</Button>
          <Button variant="primary" disabled={!chosen.length} onClick={prepare}>
            <FilePlus2 size={16} />
            {multiple ? 'Crear ' + groups.length + ' borradores' : 'Crear borrador'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function InvoiceDetail({ id }: { id: string }) {
  const { state: s, session, mutate } = useApp()
  const { go, back, detail } = useFinanceNav()
  const [dialog, setDialog] = useState<'issue' | 'pay' | 'credit' | 'discard'>()
  const [reason, setReason] = useState('')
  const invoice = s.invoices.find((i) => i.id === id)
  const paper = buildPaper(s, session, 'factura', id)
  if (!invoice || !canSeeInvoice(session, invoice) || !paper) return <NotAvailable />
  const office = manager(session)
  const outstanding = invoiceBalance(s, invoice)
  const rows = invoiceOrders(s, invoice)
  const credit = relatedCredit(s, invoice)
  const total = invoiceTotal(invoice)
  const draft = invoice.status === 'draft'
  const link = credit?.id || invoice.creditOf
  const daysLate = dayDiff(s.today, invoice.dueDate)
  const close = () => setDialog(undefined)
  const fallback = office ? '/facturacion?tab=facturas' : '/portal'
  function issue() {
    let number = ''
    if (
      mutate((state) => {
        number = issueInvoice(state, id)
      }, 'Factura emitida')
    ) {
      close()
      go('/facturacion/' + number + '?volver=' + encodeURIComponent('/facturacion?tab=facturas'), true)
    }
  }
  function pay() {
    if (
      mutate(
        (state) => payInvoice(state, id),
        outstanding < 0 ? 'Devolución registrada' : 'Cobro registrado',
      )
    )
      close()
  }
  function discard() {
    if (mutate((state) => discardDraft(state, id), 'Expediciones disponibles para facturar')) {
      close()
      go('/facturacion?tab=pendientes', true)
    }
  }
  function creditAll() {
    let number = ''
    if (
      mutate((state) => {
        number = creditInvoice(state, id, reason)
      }, 'Abono emitido')
    ) {
      close()
      go(detail('/facturacion/' + number))
    }
  }
  return (
    <div className="page fn-page">
      <div className="no-print">
        <PageHeader
          title={paper.title + ' ' + id}
          back={back(fallback)}
          subtitle={
            <span className="fn-heading">
              {invoice.party?.name || customer(s, invoice.clientId)}
              <InvoiceTag invoice={invoice} />
            </span>
          }
          actions={
            office &&
            (draft ? (
              <Button variant="primary" onClick={() => setDialog('issue')}>
                <FileCheck2 size={16} />
                Emitir factura
              </Button>
            ) : outstanding !== 0 ? (
              <Button variant="primary" onClick={() => setDialog('pay')}>
                <Banknote size={16} />
                {outstanding < 0 ? 'Registrar devolución' : 'Registrar cobro'}
              </Button>
            ) : undefined)
          }
        />
      </div>
      <div className="fn-bill-detail">
        <div className="fn-rows fn-bill-side no-print">
          <Panel title={draft ? 'Resumen del borrador' : 'Estado del pago'}>
            <div className="fn-rows fn-pad fn-divider">
              <div className="fn-stack">
                <strong className="fn-large">{money(total)}</strong>
                <small className="muted">
                  {draft
                    ? 'Pendiente de emisión'
                    : outstanding > 0 && daysLate > 0
                      ? 'Vencida hace ' + daysLate + (daysLate === 1 ? ' día' : ' días')
                      : outstanding < 0
                        ? office
                          ? 'Por devolver'
                          : 'Reembolso pendiente'
                        : credit
                          ? 'Importe abonado'
                          : invoice.paidAt
                            ? 'Liquidada el ' + dateLabel(invoice.paidAt, true)
                            : 'Vence el ' + dateLabel(invoice.dueDate, true)}
                </small>
              </div>
              <Pairs
                rows={[
                  [draft ? 'Preparación' : 'Emisión', dateLabel(invoice.date, true)],
                  ['Vencimiento', dateLabel(invoice.dueDate, true)],
                  ['Base imponible', money(invoiceNet(invoice))],
                  ['IVA ' + invoice.taxRate + ' %', money(total - invoiceNet(invoice))],
                  ...(!draft ? [['Saldo pendiente', money(outstanding)] as [string, string]] : []),
                ]}
              />
              {link && (
                <Button onClick={() => go('/facturacion/' + link)}>
                  <ReceiptText size={15} />
                  Abrir {link}
                  <ArrowRight size={14} />
                </Button>
              )}
              {office && draft && (
                <Button onClick={() => setDialog('discard')}>
                  <Trash2 size={15} />
                  Descartar borrador
                </Button>
              )}
              {office && !draft && !link && (
                <Button onClick={() => setDialog('credit')}>
                  <RotateCcw size={15} />
                  Crear abono
                </Button>
              )}
            </div>
          </Panel>
          <Panel title={'Expediciones · ' + rows.length}>
            {rows.map((o) => (
              <Row
                key={o.id}
                title={o.id}
                info={cargoRoute(o) + ' · ' + dateLabel(serviceDay(o))}
                icon={<FileCheck2 size={17} className="fn-green" />}
                onClick={() => go(detail(office ? '/expediciones/' + o.id : '/portal/' + o.id))}
              />
            ))}
          </Panel>
        </div>
        <div className="fn-rows">
          <div className="fn-wrap no-print">
            <h2 className="section-title">Documento</h2>
            <div className="actions">
              <PaperActions paper={paper} />
            </div>
          </div>
          <PaperView paper={paper} />
        </div>
      </div>
      {dialog === 'issue' && (
        <Confirm
          title="Emitir factura"
          description={
            'Se asignará el número definitivo a ' +
            (rows.length === 1 ? 'un servicio' : rows.length + ' servicios') +
            ' por ' +
            money(total) +
            '. Después podrás registrar el cobro o emitir un abono.'
          }
          action="Confirmar emisión"
          onClose={close}
          onConfirm={issue}
        />
      )}
      {dialog === 'pay' && (
        <Confirm
          title={outstanding < 0 ? 'Registrar devolución' : 'Registrar cobro'}
          description={
            'Se registrará el importe íntegro de ' +
            money(Math.abs(total)) +
            ' por transferencia el ' +
            dateLabel(s.today, true) +
            '.'
          }
          action={outstanding < 0 ? 'Confirmar devolución' : 'Confirmar cobro'}
          onClose={close}
          onConfirm={pay}
        />
      )}
      {dialog === 'discard' && (
        <Confirm
          title="Descartar borrador"
          description="Los servicios volverán a estar disponibles para facturar."
          action="Descartar y liberar servicios"
          onClose={close}
          onConfirm={discard}
          danger
        />
      )}
      {dialog === 'credit' && (
        <Modal title={'Abonar ' + id} onClose={close}>
          <form
            className="fn-rows"
            onSubmit={(e) => {
              e.preventDefault()
              creditAll()
            }}
          >
            <Notice tone="amber">
              Se emitirá una rectificativa por {money(-total)}.{' '}
              {invoice.status === 'paid'
                ? 'Quedará pendiente la devolución al cliente.'
                : 'Se compensará el saldo pendiente.'}{' '}
              Los servicios conservarán su vínculo con la factura original.
            </Notice>
            <Field label="Motivo del abono">
              <textarea
                required
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <div className="fn-footer">
              <Button onClick={close}>Cancelar</Button>
              <Button type="submit" variant="danger" disabled={!reason.trim()}>
                <FileX2 size={16} />
                Emitir abono
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
