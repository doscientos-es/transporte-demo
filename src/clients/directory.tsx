import { useMemo, useState } from 'react'
import {
  Banknote,
  Boxes,
  Building2,
  CircleAlert,
  ClipboardList,
  Download,
  Plus,
  Warehouse,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { downloadCsv, money, num, dateLabel } from '@/core/format'
import { managesMoney } from '@/shell/access'
import { Avatar, Button, Empty, PageHeader, Status } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import { amountTone, Metrics, percent } from '@/finance/common'
import { ClientEditor } from './forms'
import { accountRows, type Account } from './model'
import { useLinks } from './shared'

function ClientIdentity({ account: a }: { account: Account }) {
  return (
    <span className="crm-name">
      <Avatar name={a.client.name} size={36} />
      <span className="crm-stack">
        <strong>{a.client.name}</strong>
        <small>
          {a.client.archived ? 'Archivado' : (a.centers[0]?.city ?? a.id)} ·{' '}
          {a.centers.length === 1 ? '1 centro' : a.centers.length + ' centros'}
        </small>
      </span>
    </span>
  )
}

function exportContacts(rows: Account[]) {
  downloadCsv('Contactos de clientes', [
    [
      'Referencia',
      'Razón social',
      'NIF',
      'Persona de contacto',
      'Teléfono',
      'Correo',
      'Centro principal',
      'Localidad',
      'Estado',
    ],
    ...rows.map(({ client: c, centers: [hub] }) => [
      c.id,
      c.name,
      c.taxId,
      c.contact,
      c.phone,
      c.email,
      hub?.name ?? '',
      hub?.city ?? '',
      c.archived ? 'Archivado' : 'Activo',
    ]),
  ])
}

export function ClientDirectory() {
  const { state: s, session, params } = useApp()
  const { go, detail, update } = useLinks()
  const financial = managesMoney(session.role)
  const [create, setCreate] = useState(false)
  const all = useMemo(() => accountRows(s, financial), [s, financial])
  const open = all.filter((a) => !a.client.archived)
  const active = all.filter((a) => a.active.length > 0)
  const overdue = financial
    ? all.filter((a) => a.overdue > 0)
    : all.filter((a) => a.incidents.length > 0)
  const pallets = all.filter((a) => a.pallets.balance > 0)
  const selection = params.get('ver')
  const records =
    selection === 'activos'
      ? open
      : selection === 'servicios'
        ? active
        : selection === 'revisar'
          ? overdue
          : selection === 'pales'
            ? pallets
            : all
  const toggle = (key: string) =>
    update({ ver: selection === key ? undefined : key, estado: undefined, q: undefined })
  const cols: Column<Account>[] = [
    {
      key: 'empresa',
      label: 'Cliente',
      value: (a) => a.client.name,
      render: (a) => <ClientIdentity account={a} />,
    },
    { key: 'nif', label: 'NIF', value: (a) => a.client.taxId, hidden: true },
    {
      key: 'contacto',
      label: 'Contacto',
      value: (a) => a.client.contact,
      render: (a) => (
        <span className="crm-stack">
          <strong>{a.client.contact}</strong>
          <small>{a.client.phone}</small>
        </span>
      ),
    },
    { key: 'telefono', label: 'Teléfono', value: (a) => a.client.phone, hidden: true },
    { key: 'correo', label: 'Correo', value: (a) => a.client.email, hidden: true },
    { key: 'ciudad', label: 'Localidad', value: (a) => a.centers[0]?.city ?? '', hidden: true },
    {
      key: 'actividad',
      label: 'En curso',
      value: (a) => a.active.length,
      render: (a) =>
        a.active.length ? (
          <Status tone="blue">{a.active.length === 1 ? '1 envío' : a.active.length + ' envíos'}</Status>
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: 'incidencias',
      label: 'Incidencias',
      value: (a) => a.incidents.length,
      render: (a) =>
        a.incidents.length ? <Status tone="amber">{a.incidents.length} abiertas</Status> : '—',
      hidden: financial,
    },
    {
      key: 'fecha',
      label: 'Último servicio',
      value: (a) => a.last,
      render: (a) => dateLabel(a.last, true),
      hidden: financial,
    },
    {
      key: 'pales',
      label: 'Saldo palés',
      value: (a) => a.pallets.balance,
      render: (a) => (
        <span className={a.pallets.balance > 0 ? 'crm-warn' : ''}>{num(a.pallets.balance)}</span>
      ),
      right: true,
      hidden: financial,
    },
  ]
  if (financial)
    cols.push(
      {
        key: 'ventas',
        label: 'Venta 30 días (€)',
        value: (a) => (a.result?.revenue ?? 0) / 100,
        render: (a) => (a.result ? money(a.result.revenue) : '—'),
        right: true,
      },
      {
        key: 'margen',
        label: 'Margen (%)',
        value: (a) => (a.result?.revenue ? Number(a.result.percent.toFixed(2)) : ''),
        render: (a) =>
          a.result?.revenue ? (
            <span className={amountTone(a.result.margin)}>{percent(a.result.percent)}</span>
          ) : (
            '—'
          ),
        right: true,
      },
      {
        key: 'saldo',
        label: 'Por cobrar (€)',
        value: (a) => a.pending / 100,
        render: (a) => (
          <span className="crm-stack crm-end">
            <strong>{a.pending ? money(a.pending) : '—'}</strong>
            {a.overdue > 0 && <small className="crm-danger">{money(a.overdue)} vencidos</small>}
          </span>
        ),
        right: true,
      },
      {
        key: 'tarifa',
        label: 'Tarifa (€/km)',
        value: (a) => a.client.rateKm / 100,
        render: (a) => money(a.client.rateKm),
        right: true,
        hidden: true,
      },
      {
        key: 'pago',
        label: 'Plazo (días)',
        value: (a) => a.client.paymentDays,
        right: true,
        hidden: true,
      },
    )
  return (
    <div className="page crm-page">
      <PageHeader
        title="Clientes"
        subtitle={
          financial
            ? 'Ventas de los últimos 30 días y cobros pendientes de cada cuenta.'
            : 'Centros habituales, contactos y expediciones de cada cliente.'
        }
        actions={
          <>
            <Button onClick={() => go('/centros')}>
              <Warehouse size={16} />
              Centros
            </Button>
            {financial && (
              <Button variant="primary" onClick={() => setCreate(true)}>
                <Plus size={16} />
                Nuevo cliente
              </Button>
            )}
          </>
        }
      />
      <Metrics
        items={[
          {
            title: 'Clientes activos',
            icon: <Building2 size={16} />,
            value: open.length,
            info: all.length - open.length + ' archivados',
            active: selection === 'activos',
            onClick: () => toggle('activos'),
          },
          {
            title: 'Servicios en curso',
            icon: <ClipboardList size={16} />,
            value: active.reduce((a, c) => a + c.active.length, 0),
            info: active.length + ' clientes',
            active: selection === 'servicios',
            onClick: () => toggle('servicios'),
          },
          {
            title: financial ? 'Saldo vencido' : 'Incidencias abiertas',
            icon: financial ? <Banknote size={16} /> : <CircleAlert size={16} />,
            value: financial
              ? money(overdue.reduce((a, c) => a + c.overdue, 0))
              : overdue.reduce((a, c) => a + c.incidents.length, 0),
            info: overdue.length + ' clientes',
            tone: overdue.length ? 'red' : 'neutral',
            active: selection === 'revisar',
            onClick: () => toggle('revisar'),
          },
          {
            title: 'Palés por recuperar',
            icon: <Boxes size={16} />,
            value: num(pallets.reduce((a, c) => a + c.pallets.balance, 0)),
            info: pallets.length + ' clientes',
            tone: pallets.length ? 'amber' : 'neutral',
            active: selection === 'pales',
            onClick: () => toggle('pales'),
          },
        ]}
      />
      <Records
        name="Clientes"
        rows={records}
        columns={cols}
        initialSort={financial ? 'ventas' : 'actividad'}
        descending
        filters={[
          { key: 'estado', label: 'Estado', value: (a) => (a.client.archived ? 'Archivado' : 'Activo') },
          { key: 'ciudad', label: 'Localidad principal', value: (a) => a.centers[0]?.city ?? '' },
          {
            key: 'pales',
            label: 'Palés',
            value: (a) => (a.pallets.balance > 0 ? 'Pendientes' : 'Conciliados'),
          },
          {
            key: 'servicios',
            label: 'Servicios en curso',
            value: (a) => (a.active.length ? 'Con actividad' : 'Sin actividad'),
          },
          ...(financial
            ? [
                {
                  key: 'pago',
                  label: 'Cobro',
                  value: (a: Account) =>
                    a.overdue ? 'Con deuda vencida' : a.pending ? 'Pendiente' : 'Al día',
                },
              ]
            : []),
        ]}
        search={(a) => a.centers.map((c) => c.name + ' ' + c.street + ' ' + c.city).join(' ')}
        placeholder="Buscar cliente, NIF, contacto o centro"
        onRow={(a) => go(detail('/clientes/' + a.id))}
        bulk={(rows) => (
          <Button onClick={() => exportContacts(rows)}>
            <Download size={15} />
            Exportar contactos
          </Button>
        )}
        mobile={(a) => (
          <span className="crm-card">
            <ClientIdentity account={a} />
            <span className="crm-row">
              <span>{a.client.contact}</span>
              <small>{a.active.length} en curso</small>
            </span>
            {financial ? (
              <span className="crm-row">
                <small>Venta · {money(a.result?.revenue ?? 0)}</small>
                <strong className={a.overdue ? 'crm-danger' : ''}>
                  {a.overdue ? money(a.overdue) + ' vencidos' : money(a.pending) + ' por cobrar'}
                </strong>
              </span>
            ) : (
              <span className="crm-row">
                <small>{a.client.phone}</small>
                <strong>{a.pallets.balance} palés</strong>
              </span>
            )}
          </span>
        )}
        empty={
          <Empty
            title="Sin clientes en esta selección"
            action={<Button onClick={() => go('/clientes')}>Ver todos los clientes</Button>}
          />
        }
      />
      {create && (
        <ClientEditor close={() => setCreate(false)} created={(id) => go(detail('/clientes/' + id))} />
      )}
    </div>
  )
}
