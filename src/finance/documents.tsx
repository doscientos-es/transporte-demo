import { useState } from 'react'
import {
  BadgeEuro,
  ChevronRight,
  ClipboardList,
  Download,
  FileCheck2,
  FileText,
  IdCard,
  Printer,
  ReceiptText,
  Truck,
  X,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, money } from '@/core/format'
import { Brand, Button, IconButton, PageHeader, Status } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import { customer, filtersFor, home, NotAvailable, useFinanceNav } from './common'
import { type DocumentRef, documentKinds, documents, isDriver, manager } from './library'
import { buildPaper, issuer, type Paper, type Section } from './paper'
import './documents.css'

const imageKinds = {
  pod: FileCheck2,
  orden: ClipboardList,
  albaran: ClipboardList,
  carta: FileText,
  cmr: FileText,
  ticket: ReceiptText,
  presupuesto: BadgeEuro,
  factura: ReceiptText,
  conductor: IdCard,
  vehiculo: Truck,
}

function DocIdentity({ doc }: { doc: DocumentRef }) {
  const Icon = imageKinds[doc.type]
  return (
    <div className="fn-row">
      <span className={'fn-file fn-file-' + doc.type}>
        <Icon size={18} />
      </span>
      <span className="fn-info">
        <strong>{doc.title}</strong>
        <small>{doc.ref}</small>
      </span>
    </div>
  )
}

export function DocumentList() {
  const { state: s, session, params } = useApp()
  const { back, detail, go, update } = useFinanceNav()
  const own = session.role === 'client' || isDriver(session)
  const related = ['ruta', 'vehiculo', 'conductor', 'orden'] as const
  const refs = {
    ruta: 'routeIds',
    vehiculo: 'vehicleIds',
    conductor: 'driverIds',
    orden: 'orderIds',
  } as const
  const active = related.filter((key) => params.has(key))
  const rows = documents(s, session).filter((r) =>
    active.every((k) => r[refs[k]].includes(params.get(k)!)),
  )
  const kinds = Object.entries(documentKinds)
    .filter(([key]) => rows.some((r) => r.type === key))
    .map(([value, label]) => ({ value, label }))
  const cols: Column<DocumentRef>[] = [
    {
      key: 'tipo',
      label: 'Documento',
      value: (d) => d.title,
      render: (d) => <DocIdentity doc={d} />,
      fixed: true,
    },
    { key: 'referencia', label: 'Referencia', value: (d) => d.ref, hidden: true },
    {
      key: 'detalle',
      label: 'Detalle',
      value: (d) => d.subtitle,
      render: (d) => <div className="fn-doc-sub">{d.subtitle}</div>,
    },
    {
      key: 'fecha',
      label: 'Fecha o vigencia',
      value: (d) => d.date,
      render: (d) => dateLabel(d.date, true),
      right: true,
    },
  ]
  if (!own)
    cols.push({
      key: 'cliente',
      label: 'Cliente',
      value: (d) => (d.clientId ? customer(s, d.clientId) : ''),
      hidden: true,
    })
  const filters = filtersFor(s)
  const scope = rows.reduce((total, row) => total + Number(row.type === 'pod'), 0)
  return (
    <div className="page fn-page">
      <PageHeader
        title="Documentos"
        subtitle={rows.length + ' registros · ' + scope + ' justificantes de entrega'}
        back={own ? back(home(session)) : undefined}
      />
      {active.length > 0 && (
        <div className="actions">
          {active.map((k) => (
            <div key={k} className="fn-heading">
              <Status tone="blue">{params.get(k)}</Status>
              <IconButton label={'Quitar filtro de ' + k} onClick={() => update({ [k]: undefined })}>
                <X size={14} />
              </IconButton>
            </div>
          ))}
        </div>
      )}
      <Records<DocumentRef>
        name="Documentos"
        rows={rows}
        columns={cols}
        placeholder="Buscar documento, cliente o referencia"
        search={(d) => [d.ref, d.title, d.subtitle, ...d.orderIds, ...d.routeIds].join(' ')}
        date={(d) => d.date}
        filters={[
          { key: 'tipo', label: 'Tipo de documento', value: (d) => d.type, options: kinds },
          ...(!own
            ? [
                {
                  key: 'cliente',
                  label: 'Cliente',
                  value: (d: DocumentRef) => d.clientId ?? '',
                  options: filters.cliente,
                },
              ]
            : []),
        ]}
        mobile={(d) => (
          <div className="fn-rows">
            <div className="fn-wrap">
              <DocIdentity doc={d} />
              <small>{dateLabel(d.date)}</small>
            </div>
            <div className="fn-doc-sub">{d.subtitle}</div>
          </div>
        )}
        onRow={(d) => go(detail('/documentos/' + d.id))}
      />
    </div>
  )
}

function Details({ s }: { s: Section }) {
  return (
    <section>
      <h3>{s.title}</h3>
      <dl>
        {s.rows.map(([key, value], i) => (
          <div key={key + i}>
            <dt>{key}</dt>
            <dd>{value || '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function PaperView({ paper: p }: { paper: Paper }) {
  return (
    <article className="fn-paper" aria-label={p.title + ' ' + p.id}>
      <header>
        <Brand />
        <div>
          <h2>{p.title}</h2>
          <strong>{p.id}</strong>
        </div>
      </header>
      <div className="fn-paper-summary">
        <time>{dateLabel(p.date, true)}</time>
        <strong>{p.reference}</strong>
      </div>
      {p.parties && (
        <div className="fn-parties">
          {p.parties.map((s, i) => (
            <Details key={i} s={s} />
          ))}
        </div>
      )}
      {p.sections.map((s, i) => (
        <Details s={s} key={i} />
      ))}
      {p.lines?.length ? (
        <div className="fn-line-items">
          <div className="fn-line-title">
            <span>Concepto</span>
            <span>{p.totals ? 'Importe' : 'Cantidad'}</span>
          </div>
          {p.lines.map((l, i) => (
            <div key={i}>
              <div>
                <strong>{l.title}</strong>
                <p>{l.detail}</p>
              </div>
              <strong>{l.amount === undefined ? l.units : money(l.amount)}</strong>
            </div>
          ))}
        </div>
      ) : null}
      {p.totals && (
        <dl className="fn-totals">
          {p.totals.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {p.signatureFields && (
        <div className="fn-sign-fields">
          {p.signatureFields.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      )}
      {p.notes.length > 0 && (
        <div className="fn-paper-notes">
          {p.notes.map((note, i) => (
            <p key={i}>{note}</p>
          ))}
        </div>
      )}
      {p.evidence.length > 0 && (
        <div className="fn-evidence">
          {p.evidence.map((e, i) => (
            <figure key={i}>
              <figcaption>{e.title}</figcaption>
              <img className={e.signature ? 'fn-signature' : ''} src={e.url} alt={e.title} />
            </figure>
          ))}
        </div>
      )}
      <footer>
        <span>
          {issuer.name} · {issuer.email}
        </span>
        <span>{p.footer || p.id}</span>
      </footer>
    </article>
  )
}

export function PaperActions({ paper }: { paper: Paper }) {
  const { notify } = useApp()
  const [loading, setLoading] = useState(false)
  const download = async () => {
    setLoading(true)
    try {
      const { savePdf } = await import('./pdf')
      savePdf(paper)
      notify('PDF preparado')
    } catch (error) {
      notify(
        error instanceof Error && error.message.startsWith('No se pudo incorporar')
          ? error.message
          : 'No se pudo preparar el PDF. Prueba con Imprimir.',
        'error',
      )
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <Button onClick={() => window.print()}>
        <Printer size={16} /> Imprimir
      </Button>
      <Button disabled={loading} onClick={() => void download()} variant="primary">
        <Download size={16} />
        {loading ? 'Preparando…' : 'Descargar PDF'}
      </Button>
    </>
  )
}

export function DocumentPage({ type, id }: { type: string; id: string }) {
  const { state: s, session } = useApp()
  const { back, go } = useFinanceNav()
  const p = buildPaper(s, session, type, id)
  if (!p) return <NotAvailable />
  const route = s.orders.find((o) => o.id === id)?.routeId
  const driver = isDriver(session)
  const related =
    type === 'factura'
      ? '/facturacion/' + id
      : type === 'ticket'
        ? '/gastos?gasto=' + id
        : type === 'vehiculo'
          ? '/flota/' + id
          : type === 'conductor'
            ? '/conductores/' + id
            : type === 'presupuesto'
              ? '/presupuestos/' + id
              : session.role === 'client'
                ? '/portal/' + id
                : '/expediciones/' + id
  const label =
    type === 'factura'
      ? 'Ver factura'
      : type === 'ticket'
        ? 'Revisar gasto'
        : type === 'vehiculo'
          ? 'Ver vehículo'
          : type === 'conductor'
            ? 'Ver conductor'
            : type === 'presupuesto'
              ? 'Ver presupuesto'
              : 'Ver expedición'
  const fallback = driver ? '/conductor' + (route ? '?ruta=' + route : '') : '/documentos'
  return (
    <div className={'page fn-page fn-document-page' + (driver ? ' fn-driver-doc' : '')}>
      <div className="no-print">
        <PageHeader
          title={p.title}
          subtitle={p.id}
          back={back(fallback)}
          actions={<PaperActions paper={p} />}
        />
      </div>
      {!driver && (
        <div className="fn-wrap no-print">
          <button className="fn-click" type="button" onClick={() => go(related)}>
            {label}
            <ChevronRight size={14} />
          </button>
          {manager(session) && type === 'pod' && (
            <Button onClick={() => go('/facturacion?orden=' + id)}>Ver en facturación</Button>
          )}
        </div>
      )}
      <PaperView paper={p} />
    </div>
  )
}
