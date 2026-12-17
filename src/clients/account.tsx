import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BadgeEuro,
  Banknote,
  Boxes,
  ChevronRight,
  ClipboardList,
  Copy,
  Files,
  MapPin,
  Pencil,
  Plus,
  TrendingUp,
  UserRound,
  Warehouse,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, money, num } from '@/core/format'
import type { Address } from '@/core/model'
import { FinanceTabs, Metrics, percent } from '@/finance/common'
import { invoiceNet, invoiceTotal } from '@/finance/costs'
import { InvoiceTag } from '@/finance/invoice-detail'
import { invoiceState, invoiceStatuses } from '@/finance/billing-status'
import { Stage, journey } from '@/orders/shared'
import { managesMoney } from '@/shell/access'
import { Avatar, Button, Confirm, Empty, IconButton, Notice, PageHeader, Panel, Row, Status } from '@/ui'
import { Records } from '@/ui/Records'
import { CenterEditor, ClientEditor, LinkCenter, Recovery } from './forms'
import { accountRows, changeCenter, setArchived, type Account } from './model'
import { CopyValue, Definition, Jump, Missing, useLinks } from './shared'

type View = 'actividad' | 'centros' | 'incidencias' | 'pales' | 'facturas'
type ModalKind = 'editar' | 'duplicar' | 'archivar' | 'vincular' | 'nuevo' | 'recuperar'

function AccountContact({ account: a, open }: { account: Account; open: (key: ModalKind) => void }) {
  const { session } = useApp()
  const office = managesMoney(session.role)
  const c = a.client
  return (
    <Panel
      title="Datos del cliente"
      action={
        office ? (
          <IconButton label="Editar cliente" onClick={() => open('editar')}>
            <Pencil size={16} />
          </IconButton>
        ) : null
      }
    >
      <div className="crm-pad crm-grid">
        <div className="crm-name">
          <Avatar name={c.contact} size={42} />
          <span className="crm-stack">
            <strong>{c.contact}</strong>
            <small>Contacto principal</small>
          </span>
        </div>
        <div>
          <CopyValue label="teléfono" value={c.phone} />
          <CopyValue label="correo" value={c.email} />
        </div>
        {office && (
          <>
            <Definition
              rows={[
                ['Tarifa pactada', money(c.rateKm) + '/km'],
                [
                  'Plazo de pago',
                  c.paymentDays === 0
                    ? 'Al contado'
                    : num(c.paymentDays) + (c.paymentDays === 1 ? ' día' : ' días'),
                ],
                ['Centro principal', a.centers[0]?.name ?? '—'],
              ]}
            />
            {!c.archived && a.result && (
              <Jump to={'/informes?cliente=' + c.id}>Simular otra tarifa</Jump>
            )}
            <div className="crm-row crm-divider">
              <button type="button" className="crm-link" onClick={() => open('duplicar')}>
                <Copy size={14} />
                Duplicar cliente
              </button>
              <button type="button" className="crm-link crm-dim" onClick={() => open('archivar')}>
                {c.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                {c.archived ? 'Reactivar' : 'Archivar'}
              </button>
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}

function AccountActivity({ account: a, view }: { account: Account; view: (key: View) => void }) {
  const { go, detail } = useLinks()
  const recent = a.history.filter((o) => !o.archived)
  const orders = [...a.active, ...recent]
  const last = recent.find((o) => o.status === 'delivered')
  return (
    <div className="crm-grid">
      {a.incidents.length > 0 && (
        <Notice tone="amber">
          <div className="crm-row">
            <span>
              {a.incidents.length === 1
                ? '1 incidencia abierta'
                : a.incidents.length + ' incidencias abiertas'}{' '}
              · {a.incidents[0].type}
            </span>
            <button className="link" type="button" onClick={() => view('incidencias')}>
              Revisar incidencias
            </button>
          </div>
        </Notice>
      )}
      <Panel
        title="Expediciones"
        action={<Jump to={'/expediciones?cliente=' + a.id}>Ver todas · {orders.length}</Jump>}
      >
        {orders.slice(0, 7).map((o) => (
          <Row
            key={o.id}
            title={journey(o)}
            info={o.id + ' · ' + dateLabel(o.date) + ' · ' + o.goods}
            end={<Stage order={o} />}
            onClick={() => go(detail('/expediciones/' + o.id))}
          />
        ))}
        {!orders.length && (
          <Empty
            title="Sin expediciones"
            description="Aquí aparecerán las solicitudes y los servicios del cliente."
          />
        )}
      </Panel>
      {last && !a.client.archived && (
        <button
          type="button"
          className="crm-repeat"
          onClick={() => go(detail('/expediciones/nueva?cliente=' + a.id + '&repetir=' + last.id))}
        >
          <Copy size={18} />
          <span className="crm-stack">
            <strong>Repetir último servicio</strong>
            <small>
              {journey(last)} · {last.id} · {dateLabel(last.date)}
            </small>
          </span>
          <ArrowRight size={17} />
        </button>
      )}
    </div>
  )
}

function AccountCenters({ account: a, open }: { account: Account; open: (key: ModalKind) => void }) {
  const { mutate, params, session } = useApp()
  const { go, detail } = useLinks()
  const [remove, setRemove] = useState<Address>()
  const [primary, setPrimary] = useState<Address>()
  const [limit, setLimit] = useState(7)
  const [q, setQ] = useState(params.get('centro') ?? '')
  const needle = q
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  const rows = a.centers.filter((c) =>
    [c.name, c.street, c.city, c.dock, c.id]
      .join(' ')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .includes(needle),
  )
  return (
    <Panel title={'Centros habituales · ' + a.centers.length}>
      {!a.client.archived && (
        <div className="crm-toolbar">
          <Button onClick={() => open('vincular')}>
            <Warehouse size={16} />
            Vincular centro
          </Button>
          <Button onClick={() => open('nuevo')}>
            <Plus size={16} />
            Nuevo centro
          </Button>
        </div>
      )}
      {a.centers.length > 7 && (
        <div className="crm-search">
          <input
            aria-label="Buscar en centros habituales"
            placeholder="Buscar localidad, dirección o muelle"
            value={q}
            type="search"
            onChange={(e) => {
              setQ(e.target.value)
              setLimit(7)
            }}
          />
        </div>
      )}
      {rows.slice(0, limit).map((c) => {
        const first = a.client.addressIds[0] === c.id
        return (
          <div key={c.id} className="crm-site">
            <button type="button" onClick={() => go(detail('/centros/' + c.id + '?cliente=' + a.id))}>
              <MapPin size={17} />
              <span className="crm-stack">
                <strong>{c.name}</strong>
                <small>
                  {c.street} · {c.city}
                </small>
                <small>
                  {c.dock} · {c.hours}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
            <div className="crm-tools">
              {first ? (
                <Status tone="blue">Principal</Status>
              ) : (
                !a.client.archived &&
                managesMoney(session.role) && (
                  <button type="button" className="crm-link" onClick={() => setPrimary(c)}>
                    Hacer principal
                  </button>
                )
              )}
              {!a.client.archived && (
                <button
                  type="button"
                  className="crm-link"
                  onClick={() => go(detail('/expediciones/nueva?cliente=' + a.id + '&origen=' + c.id))}
                >
                  Recoger aquí
                </button>
              )}
              {!first && !a.client.archived && (
                <button type="button" className="crm-link crm-dim" onClick={() => setRemove(c)}>
                  Desvincular
                </button>
              )}
            </div>
          </div>
        )
      })}
      {rows.length > limit && (
        <div className="crm-pad">
          <Button onClick={() => setLimit((n) => n + 10)}>Ver más centros</Button>
        </div>
      )}
      {!rows.length && (
        <Empty
          title="Sin centros coincidentes"
          action={q ? <Button onClick={() => setQ('')}>Quitar búsqueda</Button> : undefined}
        />
      )}
      {primary && (
        <Confirm
          title="Cambiar el centro principal"
          description={
            primary.name +
            ' será la dirección de facturación y la recogida inicial de los nuevos servicios.'
          }
          action="Hacer principal"
          onClose={() => setPrimary(undefined)}
          onConfirm={() => {
            if (
              mutate((s) => changeCenter(s, a.id, primary.id, 'primary'), 'Centro principal actualizado')
            )
              setPrimary(undefined)
          }}
        />
      )}
      {remove && (
        <Confirm
          title="Desvincular centro"
          description={
            remove.name +
            ' dejará de aparecer entre los centros habituales. Se conservan el directorio y las expediciones anteriores.'
          }
          action="Desvincular centro"
          onClose={() => setRemove(undefined)}
          onConfirm={() => {
            if (mutate((s) => changeCenter(s, a.id, remove.id, 'remove'), 'Centro desvinculado'))
              setRemove(undefined)
          }}
        />
      )}
    </Panel>
  )
}

function AccountPallets({ account: a, open }: { account: Account; open: () => void }) {
  const { go, detail } = useLinks()
  const p = a.pallets
  return (
    <div className="crm-grid">
      <Panel title="Intercambio de palés">
        <div className="crm-pad crm-grid">
          <Definition
            rows={[
              ['Entregados', num(p.outgoing)],
              ['Recuperados', num(p.incoming)],
              [
                p.balance < 0 ? 'A favor del cliente' : 'Por recuperar',
                <strong className={p.balance > 0 ? 'crm-warn' : ''} key="pallets">
                  {num(Math.abs(p.balance))}
                </strong>,
              ],
            ]}
          />
          {p.balance > 0 && (
            <Button variant="primary" onClick={open}>
              <Boxes size={16} />
              Registrar recuperación
            </Button>
          )}
        </div>
      </Panel>
      <Records
        name="Intercambio de palés"
        rows={p.rows}
        placeholder="Buscar albarán o expedición"
        columns={[
          {
            key: 'referencia',
            label: 'Referencia',
            value: (r) => r.orderId || r.id,
            render: (r) => (
              <span className="crm-stack">
                {r.orderId ? (
                  <button
                    className="crm-link"
                    type="button"
                    onClick={() => go(detail('/documentos/pod/' + r.orderId))}
                  >
                    {r.orderId}
                    <ArrowRight size={13} />
                  </button>
                ) : (
                  <strong>{r.id}</strong>
                )}
                <small>{r.note}</small>
              </span>
            ),
          },
          { key: 'nota', label: 'Detalle', value: (r) => r.note, hidden: true },
          { key: 'fecha', label: 'Fecha', value: (r) => r.date, render: (r) => dateLabel(r.date, true) },
          { key: 'entregados', label: 'Entregados', value: (r) => r.outgoing, right: true },
          { key: 'recogidos', label: 'Recuperados', value: (r) => r.incoming, right: true },
        ]}
        filters={[
          {
            key: 'origen',
            label: 'Origen',
            value: (r) => (r.orderId ? 'Justificante' : 'Recuperación posterior'),
          },
        ]}
        date={(r) => r.date}
        initialSort="fecha"
        descending
        mobile={(r) => (
          <div className="crm-card">
            <div className="crm-row">
              <strong>{r.orderId || r.id}</strong>
              {dateLabel(r.date)}
            </div>
            <span>{r.note}</span>
            <small>
              {r.outgoing === 1 ? '1 entregado' : r.outgoing + ' entregados'} ·{' '}
              {r.incoming === 1 ? '1 recuperado' : r.incoming + ' recuperados'}
            </small>
            {r.orderId && (
              <Button onClick={() => go(detail('/documentos/pod/' + r.orderId))}>
                Ver justificante
              </Button>
            )}
          </div>
        )}
      />
    </div>
  )
}

function AccountIssues({ account: a }: { account: Account }) {
  const { go, detail } = useLinks()
  const labels = { open: 'Abierta', resolved: 'Resuelta', progress: 'En gestión' }
  return (
    <Records
      name="Incidencias del cliente"
      rows={a.issues}
      date={(i) => i.date}
      initialSort="fecha"
      descending
      placeholder="Buscar incidencia o expedición"
      onRow={(i) => go(detail('/incidencias/' + i.id))}
      search={(i) => i.text}
      filters={[{ key: 'incidencia', label: 'Estado', value: (i) => labels[i.status] }]}
      columns={[
        {
          key: 'tipo',
          label: 'Incidencia',
          value: (i) => i.type,
          render: (i) => (
            <span className="crm-stack">
              <strong>{i.type}</strong>
              <small>{i.id}</small>
            </span>
          ),
        },
        { key: 'referencia', label: 'Servicio', value: (i) => i.orderId },
        { key: 'fecha', label: 'Fecha', value: (i) => i.date, render: (i) => dateLabel(i.date) },
        {
          key: 'estado',
          label: 'Estado',
          value: (i) => labels[i.status],
          render: (i) => (
            <Status tone={i.status === 'resolved' ? 'green' : i.status === 'open' ? 'amber' : 'blue'}>
              {labels[i.status]}
            </Status>
          ),
        },
      ]}
      empty={
        <Empty
          title="Sin incidencias registradas"
          description="Los avisos de tráfico y reparto aparecerán aquí."
        />
      }
    />
  )
}

function AccountInvoices({ account: a }: { account: Account }) {
  const { state: s } = useApp()
  const { go, detail } = useLinks()
  return (
    <div className="crm-grid">
      <Panel
        title="Cobros"
        action={<Jump to={'/facturacion?cliente=' + a.id + '&tab=facturas'}>Facturación</Jump>}
      >
        <div className="crm-pad">
          <Definition
            rows={[
              ['Por cobrar, con IVA', money(a.pending)],
              [
                'Saldo vencido',
                <span className={a.overdue ? 'crm-danger' : ''} key="overdue">
                  {money(a.overdue)}
                </span>,
              ],
            ]}
          />
        </div>
      </Panel>
      <Records
        name="Facturas del cliente"
        rows={a.invoices}
        date={(i) => i.date}
        initialSort="fecha"
        descending
        onRow={(i) => go(detail('/facturacion/' + i.id))}
        search={(i) => i.lines.map((l) => l.orderId).join(' ')}
        placeholder="Buscar factura o servicio"
        columns={[
          { key: 'id', label: 'Documento', value: (i) => i.id },
          { key: 'fecha', label: 'Fecha', value: (i) => i.date, render: (i) => dateLabel(i.date, true) },
          {
            key: 'base',
            label: 'Base (€)',
            value: (i) => invoiceNet(i) / 100,
            render: (i) => money(invoiceNet(i)),
            right: true,
            hidden: true,
          },
          {
            key: 'total',
            label: 'Total (€)',
            value: (i) => invoiceTotal(i) / 100,
            render: (i) => <strong>{money(invoiceTotal(i))}</strong>,
            right: true,
          },
          {
            key: 'estado',
            label: 'Estado',
            value: (i) => invoiceStatuses[invoiceState(s, i)],
            render: (i) => <InvoiceTag invoice={i} />,
          },
        ]}
      />
    </div>
  )
}

export function ClientPage({ id }: { id: string }) {
  const { state: s, session, mutate, params, switchRole } = useApp()
  const { go, back, detail, update } = useLinks()
  const financial = managesMoney(session.role)
  const a = useMemo(() => accountRows(s, financial).find((row) => row.id === id), [id, s, financial])
  const [modal, setModal] = useState<ModalKind>()
  if (!a) return <Missing />
  const close = () => setModal(undefined)
  const c = a.client
  const tabs: [View, string, number?][] = [
    ['actividad', 'Actividad'],
    ['centros', 'Centros', a.centers.length],
    ['incidencias', 'Incidencias', a.incidents.length],
    ['pales', 'Palés'],
  ]
  if (financial) tabs.push(['facturas', 'Facturas'])
  const view = tabs.find(([k]) => k === params.get('tab'))?.[0] ?? 'actividad'
  const choose = (tab: View) =>
    update({
      tab,
      ordenar: undefined,
      sentido: undefined,
      q: undefined,
      origen: undefined,
      desde: undefined,
      hasta: undefined,
      incidencia: undefined,
    })
  const next = '/expediciones/nueva?cliente=' + c.id
  const pallets = a.pallets
  const sale = a.result
  const profitability = () => go(detail('/informes?cliente=' + c.id))
  return (
    <div className="page crm-page">
      <PageHeader
        title={c.name}
        back={back('/clientes')}
        subtitle={
          <span className="crm-inline">
            {c.id} · {c.taxId} {c.archived && <Status>Archivado</Status>}
          </span>
        }
        actions={
          <>
            {financial && !c.archived && (
              <Button onClick={() => switchRole('client', c.id, '/portal')}>
                <UserRound size={16} />
                Ver portal
              </Button>
            )}
            {!c.archived && (
              <Button variant="primary" onClick={() => go(detail(next))}>
                <Plus size={16} />
                Nuevo servicio
              </Button>
            )}
          </>
        }
      />
      <Metrics
        items={[
          {
            title: 'Expediciones',
            icon: <ClipboardList size={16} />,
            value: a.orders.filter((o) => !o.archived).length,
            info: a.active.length + ' en curso',
            onClick: () => go(detail('/expediciones?cliente=' + id)),
          },
          ...(financial
            ? [
                {
                  title: 'Venta en 30 días',
                  icon: <TrendingUp size={16} />,
                  value: money(sale?.revenue ?? 0),
                  info: (sale?.count ?? 0) + ' servicios cerrados',
                  onClick: profitability,
                },
                {
                  title: 'Margen en 30 días',
                  icon: <BadgeEuro size={16} />,
                  value: sale?.revenue ? percent(sale.percent) : '—',
                  tone: sale && sale.margin < 0 ? ('red' as const) : ('green' as const),
                  info: money(sale?.margin ?? 0) + ' de beneficio',
                  onClick: profitability,
                },
                {
                  title: 'Por cobrar',
                  icon: <Banknote size={16} />,
                  value: money(a.pending),
                  info: a.overdue ? money(a.overdue) + ' vencidos' : 'Sin vencidos',
                  tone: a.overdue ? ('amber' as const) : ('neutral' as const),
                  onClick: () => choose('facturas'),
                },
              ]
            : [
                {
                  title: 'Centros',
                  icon: <Warehouse size={16} />,
                  value: a.centers.length,
                  info: 'Puntos habituales',
                  onClick: () => choose('centros'),
                },
                {
                  title: 'Incidencias',
                  value: a.incidents.length,
                  info: 'Pendientes de resolver',
                  onClick: () => choose('incidencias'),
                },
                {
                  title: 'Saldo de palés',
                  icon: <Boxes size={16} />,
                  value: pallets.balance,
                  info: 'Entregados menos recuperados',
                  onClick: () => choose('pales'),
                },
              ]),
        ]}
      />
      <div className="crm-layout">
        <div className="crm-grid">
          <FinanceTabs label="Apartado de cliente" items={tabs} active={view} onChange={choose} />
          {view === 'actividad' ? (
            <AccountActivity account={a} view={choose} />
          ) : view === 'centros' ? (
            <AccountCenters account={a} open={setModal} />
          ) : view === 'incidencias' ? (
            <AccountIssues account={a} />
          ) : view === 'pales' ? (
            <AccountPallets account={a} open={() => setModal('recuperar')} />
          ) : (
            <AccountInvoices account={a} />
          )}
        </div>
        <div className="crm-grid">
          <AccountContact account={a} open={setModal} />
          <Panel title="Accesos rápidos">
            <Row
              icon={<Files size={17} />}
              title="Documentos"
              info="Órdenes, cartas y justificantes"
              onClick={() => go(detail('/documentos?cliente=' + id))}
            />
            {financial && (
              <Row
                icon={<BadgeEuro size={17} />}
                title="Presupuestos"
                info="Solicitudes y ofertas"
                onClick={() => go(detail('/presupuestos?cliente=' + id))}
              />
            )}
            {view !== 'pales' && (
              <Row
                icon={<Boxes size={17} />}
                title="Intercambio de palés"
                info={pallets.balance < 0 ? 'A favor del cliente' : 'Pendientes de recuperar'}
                end={
                  <strong className={pallets.balance > 0 ? 'crm-warn' : ''}>
                    {num(Math.abs(pallets.balance))}
                  </strong>
                }
                onClick={() => choose('pales')}
              />
            )}
          </Panel>
        </div>
      </div>
      {(modal === 'editar' || modal === 'duplicar') && (
        <ClientEditor
          client={c}
          duplicate={modal === 'duplicar'}
          close={close}
          created={(key) => go('/clientes/' + key)}
        />
      )}
      {modal === 'archivar' && a.active.length > 0 && (
        <Confirm
          title="Servicios pendientes"
          description={
            'El cliente tiene ' +
            a.active.length +
            ' solicitudes o servicios en curso. Resuélvelos antes de archivar la ficha.'
          }
          action="Ver servicios"
          onClose={close}
          onConfirm={() => go(detail('/expediciones?cliente=' + id))}
        />
      )}
      {modal === 'archivar' && a.active.length === 0 && (
        <Confirm
          title={c.archived ? 'Reactivar cliente' : 'Archivar cliente'}
          description={
            c.archived
              ? c.name + ' volverá a estar disponible al crear expediciones.'
              : 'La ficha dejará de ofrecerse en nuevas expediciones. Se conservan contactos, documentos, saldos e historial.'
          }
          action={c.archived ? 'Reactivar cliente' : 'Archivar cliente'}
          danger={!c.archived}
          onClose={close}
          onConfirm={() => {
            if (
              mutate(
                (s) => setArchived(s, id, !c.archived),
                c.archived ? 'Cliente reactivado' : 'Cliente archivado',
              )
            )
              close()
          }}
        />
      )}
      {modal === 'vincular' && <LinkCenter client={c} close={close} />}
      {modal === 'nuevo' && <CenterEditor client={c} close={close} />}
      {modal === 'recuperar' && <Recovery account={a} close={close} />}
    </div>
  )
}
