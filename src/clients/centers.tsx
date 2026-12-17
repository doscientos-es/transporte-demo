import { useMemo, useState } from 'react'
import { Clock, Copy, List, Map as MapIcon, MapPin, Pencil, Plus, Truck, Warehouse } from 'lucide-react'
import { useApp } from '@/core/app'
import { managesMoney } from '@/shell/access'
import { dateLabel, num, statusLabel } from '@/core/format'
import { duration } from '@/finance/common'
import { RouteMap, type MapRoute } from '@/geo'
import { Pick, Stage } from '@/orders/shared'
import { Avatar, Button, Empty, IconButton, Modal, PageHeader, Panel, Row, Status, Tabs } from '@/ui'
import { Records } from '@/ui/Records'
import { CenterEditor } from './forms'
import { centerRows, changeCenter, type Center } from './model'
import { CopyValue, Definition, Missing, useLinks } from './shared'

function hub(c: Center): MapRoute {
  const a = c.address
  return {
    id: c.id,
    label: a.name,
    stops: [{ lat: a.lat, lng: a.lng, label: a.name + ' · ' + a.city, kind: 'hub' }],
    progress: 0,
  }
}

function CenterIdentity({ center: c }: { center: Center }) {
  return (
    <span className="crm-name">
      <span className="crm-icon">
        <Warehouse size={18} />
      </span>
      <span className="crm-stack">
        <strong>{c.address.name}</strong>
        <small>{c.address.street}</small>
      </span>
    </span>
  )
}

function CenterOverview({ rows }: { rows: Center[] }) {
  const { go, detail } = useLinks()
  const [selected, setSelected] = useState<string>()
  const maps = useMemo(() => rows.map(hub), [rows])
  const match = rows.find((c) => c.id === selected) ?? rows[0]
  if (!match) return <Empty title="Sin centros para mostrar" />
  return (
    <div className="crm-layout">
      <div className="panel crm-map crm-big-map">
        <RouteMap
          routes={maps}
          selectedId={selected}
          focusId={selected}
          onSelect={setSelected}
          onStop={(id) => setSelected(id)}
        />
      </div>
      <div className="panel crm-pad crm-grid">
        <Pick
          label="Buscar un centro"
          items={rows}
          value={selected ?? ''}
          describe={(c) => c.address.name + ' · ' + c.address.city + ' · ' + c.address.street}
          onChange={(c) => setSelected(c.id)}
        />
        <CenterIdentity center={match} />
        <Definition
          rows={[
            ['Localidad', match.address.city],
            ['Acceso', match.address.dock],
            ['Recepción', match.address.hours],
            ['Clientes vinculados', num(match.clients.length)],
            ['Espera acumulada', duration(match.total)],
          ]}
        />
        <p className="crm-caption">{match.address.access}</p>
        <Button variant="primary" onClick={() => go(detail('/centros/' + match.id))}>
          Ver centro
        </Button>
        {selected && <Button onClick={() => setSelected(undefined)}>Ver todo el mapa</Button>}
      </div>
    </div>
  )
}

export function CentersDirectory() {
  const { state: s, params, session } = useApp()
  const { go, back, detail, update } = useLinks()
  const [create, setCreate] = useState(false)
  const rows = useMemo(() => centerRows(s, managesMoney(session.role)), [s, session.role])
  const map = params.get('vista') === 'mapa'
  const cities = new Set(rows.map((c) => c.address.city))
  return (
    <div className="page crm-page">
      <PageHeader
        title="Centros y direcciones"
        back={back('/clientes')}
        subtitle={num(rows.length) + ' centros · ' + num(cities.size) + ' localidades'}
        actions={
          <Button variant="primary" onClick={() => setCreate(true)}>
            <Plus size={16} />
            Nuevo centro
          </Button>
        }
      />
      <div className="crm-row">
        <Tabs
          active={map ? 'mapa' : 'lista'}
          label="Vista de centros"
          items={[
            [
              'lista',
              <>
                <List size={15} />
                Listado
              </>,
            ],
            [
              'mapa',
              <>
                <MapIcon size={15} />
                Mapa
              </>,
            ],
          ]}
          onChange={(v) => update({ vista: v })}
        />
        {!map && (
          <button
            type="button"
            className="crm-link"
            onClick={() => update({ ordenar: 'espera', sentido: 'desc' })}
          >
            <Clock size={15} />
            Ordenar por esperas
          </button>
        )}
      </div>
      {map ? (
        <CenterOverview rows={rows} />
      ) : (
        <Records
          name="Centros"
          rows={rows}
          initialSort="visitas"
          descending
          onRow={(c) => go(detail('/centros/' + c.id))}
          search={(c) =>
            [
              c.address.street,
              c.address.access,
              c.address.contact,
              c.address.phone,
              c.address.dock,
              ...c.clients.map((x) => x.name),
            ].join(' ')
          }
          placeholder="Buscar centro, dirección o cliente"
          filters={[
            { key: 'ciudad', label: 'Localidad', value: (c) => c.address.city },
            {
              key: 'pais',
              label: 'País',
              value: (c) => (c.address.country === 'ES' ? 'España' : 'Francia'),
            },
            {
              key: 'cliente',
              label: 'Vinculación',
              value: (c) => (c.clients.length ? 'Con cliente' : 'Sin cliente'),
            },
            { key: 'esperas', label: 'Esperas', value: (c) => (c.total ? 'Con espera' : 'Sin espera') },
          ]}
          columns={[
            {
              key: 'centro',
              label: 'Centro',
              value: (c) => c.address.name,
              render: (c) => <CenterIdentity center={c} />,
            },
            { key: 'calle', label: 'Dirección', value: (c) => c.address.street, hidden: true },
            { key: 'localidad', label: 'Localidad', value: (c) => c.address.city },
            {
              key: 'muelle',
              label: 'Acceso',
              value: (c) => c.address.dock,
              render: (c) => (
                <span className="crm-stack">
                  {c.address.dock}
                  <small>{c.address.hours}</small>
                </span>
              ),
            },
            { key: 'contacto', label: 'Contacto', value: (c) => c.address.contact, hidden: true },
            { key: 'telefono', label: 'Teléfono', value: (c) => c.address.phone, hidden: true },
            { key: 'clientes', label: 'Clientes', value: (c) => c.clients.length, right: true },
            { key: 'visitas', label: 'Servicios', value: (c) => c.list.length, right: true },
            {
              key: 'espera',
              label: 'Espera (min)',
              value: (c) => c.total,
              right: true,
              render: (c) =>
                c.total ? (
                  <span className={c.total > 60 ? 'crm-warn' : ''}>{duration(c.total)}</span>
                ) : (
                  '—'
                ),
            },
            {
              key: 'ultima',
              label: 'Última visita',
              value: (c) => c.last,
              render: (c) => dateLabel(c.last, true),
              hidden: true,
            },
          ]}
          mobile={(c) => (
            <span className="crm-card">
              <CenterIdentity center={c} />
              <span className="crm-row">
                {c.address.city}
                <small>{c.address.dock}</small>
              </span>
              <span className="crm-row">
                <small>{c.address.hours}</small>
                {c.total > 0 && <span className="crm-warn">{duration(c.total)} de espera</span>}
              </span>
            </span>
          )}
        />
      )}
      {create && (
        <CenterEditor close={() => setCreate(false)} created={(id) => go(detail('/centros/' + id))} />
      )}
    </div>
  )
}

function LinkCustomer({ center: c, close }: { center: Center; close: () => void }) {
  const { state: s, mutate } = useApp()
  const [client, setClient] = useState('')
  const choices = s.clients.filter((a) => !a.archived && !a.addressIds.includes(c.id))
  function link() {
    if (mutate((state) => changeCenter(state, client, c.id, 'add'), 'Centro vinculado al cliente'))
      close()
  }
  return (
    <Modal title="Vincular cliente" onClose={close}>
      <div className="crm-grid">
        <Pick
          label="Cliente"
          items={choices}
          value={client}
          onChange={(a) => setClient(a.id)}
          describe={(a) => a.name}
        />
        <span className="crm-caption">{c.address.name} aparecerá entre sus centros habituales.</span>
        <div className="crm-actions">
          <Button onClick={close}>Cancelar</Button>
          <Button variant="primary" disabled={!client} onClick={link}>
            Vincular centro
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function CenterPage({ id }: { id: string }) {
  const { state: s, params, session } = useApp()
  const { go, detail, back } = useLinks()
  const [dialog, setDialog] = useState<'edit' | 'duplicate' | 'client' | 'pickup'>()
  const c = useMemo(
    () => centerRows(s, managesMoney(session.role)).find((center) => center.id === id),
    [id, s, session.role],
  )
  const routes = useMemo(() => (c ? [hub(c)] : []), [c])
  if (!c) return <Missing center />
  const a = c.address
  const clients = c.clients.filter((client) => !client.archived)
  const linked =
    clients.find((client) => client.id === params.get('cliente')) ??
    (clients.length === 1 ? clients[0] : undefined)
  const close = () => setDialog(undefined)
  const load = (clientId: string) =>
    go(detail('/expediciones/nueva?cliente=' + clientId + '&origen=' + id))
  const company = (cid: string) => s.clients.find((c) => c.id === cid)?.name ?? cid
  return (
    <div className="page crm-page">
      <PageHeader
        title={a.name}
        back={back('/centros')}
        subtitle={a.id + ' · ' + a.city + ' · ' + (a.country === 'ES' ? 'España' : 'Francia')}
        actions={
          <>
            <IconButton label="Duplicar centro" onClick={() => setDialog('duplicate')}>
              <Copy size={17} />
            </IconButton>
            <Button onClick={() => setDialog('edit')}>
              <Pencil size={15} />
              Editar centro
            </Button>
            {clients.length > 0 && (
              <Button variant="primary" onClick={() => (linked ? load(linked.id) : setDialog('pickup'))}>
                <Truck size={16} />
                Recoger aquí
              </Button>
            )}
          </>
        }
      />
      <div className="panel crm-hub">
        <div className="crm-pad crm-grid">
          <h2 className="section-title">
            <MapPin size={18} />
            {a.street} · {a.city}
          </h2>
          <Definition
            rows={[
              ['Punto de acceso', a.dock],
              ['Recepción', a.hours],
              ['Contacto', a.contact || '—'],
              ['Teléfono', <CopyValue key="phone" label="teléfono" value={a.phone} />],
            ]}
          />
          <p className="crm-instruction">{a.access || 'Sin instrucciones adicionales.'}</p>
        </div>
        <div className="crm-map">
          <RouteMap routes={routes} selectedId={id} compact />
        </div>
      </div>
      <div className="crm-layout">
        <div className="crm-grid">
          <div className="crm-row">
            <h2 className="section-title">Recogidas y entregas</h2>
            {c.active.length > 0 && <Status tone="blue">{num(c.active.length)} en curso</Status>}
          </div>
          <Records
            name="Servicios del centro"
            rows={c.list}
            initialSort="fecha"
            descending
            date={(v) => v.order.date}
            placeholder="Buscar por referencia o cliente"
            onRow={(v) => go(detail('/expediciones/' + v.order.id))}
            filters={[
              { key: 'tipo', label: 'Operación', value: (v) => (v.pickup ? 'Recogida' : 'Entrega') },
              { key: 'estado', label: 'Estado', value: (v) => statusLabel[v.order.status] },
            ]}
            columns={[
              {
                key: 'id',
                label: 'Operación',
                value: (v) => v.order.id,
                render: (v) => (
                  <span className="crm-stack">
                    <strong>{v.order.id}</strong>
                    <small>{v.pickup ? 'Recogida' : 'Entrega'}</small>
                  </span>
                ),
              },
              { key: 'cliente', label: 'Cliente', value: (v) => company(v.order.clientId) },
              {
                key: 'fecha',
                label: 'Fecha',
                value: (v) => v.order.date,
                render: (v) => dateLabel(v.order.date),
              },
              {
                key: 'espera',
                label: 'Espera (min)',
                value: (v) => v.wait,
                render: (v) => (v.wait ? <span className="crm-warn">{duration(v.wait)}</span> : '—'),
              },
              {
                key: 'estado',
                label: 'Estado',
                value: (v) => statusLabel[v.order.status],
                render: (v) => <Stage order={v.order} />,
              },
            ]}
            empty={
              <Empty
                title="Sin servicios en el centro"
                description="Aquí aparecerán las expediciones de recogida y entrega."
              />
            }
          />
        </div>
        <div className="crm-grid">
          <Panel title="Esperas en muelle">
            <div className="crm-pad">
              <Definition
                rows={[
                  [
                    'Espera acumulada',
                    <strong key="total" className={c.total ? 'crm-warn' : ''}>
                      {duration(c.total)}
                    </strong>,
                  ],
                  ['Servicios con espera', num(c.waiting)],
                  ['Media en esas visitas', c.waiting ? duration(Math.round(c.total / c.waiting)) : '—'],
                ]}
              />
            </div>
          </Panel>
          <Panel
            title={'Clientes · ' + c.clients.length}
            action={
              <IconButton label="Vincular cliente" onClick={() => setDialog('client')}>
                <Plus size={17} />
              </IconButton>
            }
          >
            {c.clients.map((client) => (
              <Row
                key={client.id}
                title={client.name}
                info={client.contact}
                icon={<Avatar size={32} name={client.name} />}
                onClick={() => go(detail('/clientes/' + client.id + '?tab=centros'))}
              />
            ))}
            {!c.clients.length && (
              <Empty
                title="Sin clientes vinculados"
                action={<Button onClick={() => setDialog('client')}>Vincular cliente</Button>}
              />
            )}
          </Panel>
        </div>
      </div>
      {(dialog === 'edit' || dialog === 'duplicate') && (
        <CenterEditor
          address={a}
          duplicate={dialog === 'duplicate'}
          close={close}
          created={(key) => go('/centros/' + key)}
        />
      )}
      {dialog === 'client' && <LinkCustomer close={close} center={c} />}
      {dialog === 'pickup' && (
        <Modal title="Recoger para un cliente" onClose={close}>
          {clients.map((client) => (
            <Row
              key={client.id}
              title={client.name}
              info={'Recogida en ' + a.name}
              icon={<Avatar size={32} name={client.name} />}
              onClick={() => load(client.id)}
            />
          ))}
        </Modal>
      )}
    </div>
  )
}
