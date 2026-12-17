import { useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  MessageSquarePlus,
  Pencil,
  Plus,
  ReceiptText,
  Truck,
  UserRound,
  Wrench,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, event, remaining, time } from '@/core/format'
import { mapRoute, shipmentMap } from '@/core/maps'
import type { Incident } from '@/core/model'
import { requireItem, unfinished } from '@/core/planning'
import { canBill } from '@/finance/costs'
import { RouteMap } from '@/geo'
import { journey, Stage, useBack } from '@/orders/shared'
import { Button, Empty, IconButton, Modal, Notice, PageHeader, Panel, Row, Status, Tabs } from '@/ui'
import { Records, type Column } from '@/ui/Records'
import { EditIssue, Log, NewIssue, owners } from './Forms'
import { Rescue } from './Rescue'
import './issues.css'

const labels = { open: 'Abierta', progress: 'En gestión', resolved: 'Resuelta' }
const prior = { Alta: 'red', Media: 'amber', Baja: 'neutral' } as const
function StateLabel({ item: i }: { item: Incident }) {
  return (
    <Status tone={i.status === 'resolved' ? 'green' : i.status === 'progress' ? 'blue' : 'amber'}>
      {labels[i.status]}
    </Status>
  )
}

function Cases() {
  const { state: s, session, mutate, params, go } = useApp()
  const { detail } = useBack()
  const [selected, select] = useState<Incident[]>([])
  const [owner, choose] = useState(session.name)
  const group = params.get('grupo') ?? 'abiertas'
  const linked = (i: Incident) => requireItem(s.orders, i.orderId)
  const client = (i: Incident) => requireItem(s.clients, linked(i).clientId)
  const location = (i: Incident) => linked(i).destination.city
  const open = s.incidents.filter((i) => i.status !== 'resolved')
  const high = open.filter((i) => i.priority === 'Alta')
  const rows = (
    group === 'todas'
      ? s.incidents
      : group === 'urgentes'
        ? high
        : group === 'resueltas'
          ? s.incidents.filter((i) => i.status === 'resolved')
          : open
  )
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
  const columns: Column<Incident>[] = [
    {
      key: 'causa',
      label: 'Incidencia',
      value: (i) => i.type,
      render: (i) => (
        <div className="case-type">
          {i.type === 'Avería' ? <Wrench size={17} /> : <CircleAlert size={17} />}
          <span>
            <strong>{i.type}</strong>
            <small>
              {i.id} · {dateLabel(i.date)} · {time(i.at)}
            </small>
          </span>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Prioridad',
      value: (i) => i.priority,
      render: (i) => <Status tone={prior[i.priority]}>{i.priority}</Status>,
    },
    {
      key: 'orden',
      label: 'Expedición',
      value: (i) => i.orderId,
      render: (i) => (
        <div>
          {i.orderId} · {location(i)}
          <small>{client(i).name}</small>
        </div>
      ),
    },
    { key: 'responsable', label: 'Responsable', value: (i) => i.owner },
    {
      key: 'fase',
      label: 'Estado',
      value: (i) => labels[i.status],
      render: (i) => <StateLabel item={i} />,
    },
    { key: 'fecha', label: 'Fecha', value: (i) => i.date, hidden: true },
    { key: 'ruta', label: 'Ruta', value: (i) => i.routeId ?? '—', hidden: true },
    { key: 'texto', label: 'Detalle', value: (i) => i.text, hidden: true },
    { key: 'fotos', label: 'Fotos', value: (i) => i.photos.length, hidden: true, right: true },
  ]
  function batch() {
    if (
      mutate((d) => {
        for (const i of selected) {
          const issue = requireItem(d.incidents, i.id)
          if (issue.status === 'resolved')
            throw new Error('Una incidencia se acaba de cerrar. Revisa la selección.')
          issue.status = 'progress'
          issue.owner = owner
          issue.events.push(event(d, 'Responsable asignado · ' + owner, session.name, true))
        }
      }, 'Responsable actualizado')
    )
      select([])
  }
  return (
    <div className="page">
      <PageHeader
        title="Incidencias"
        subtitle={
          open.length +
          ' abiertas · ' +
          open.filter((i) => i.blocksBilling).length +
          ' con retención de facturación'
        }
        actions={
          <Button variant="primary" onClick={() => go(detail('/incidencias/nueva'))}>
            <Plus />
            Registrar incidencia
          </Button>
        }
      />
      <Tabs
        active={group}
        onChange={(v) => go('/incidencias?grupo=' + v)}
        items={[
          ['abiertas', 'Abiertas · ' + open.length],
          ['urgentes', 'Prioridad alta · ' + high.length],
          ['resueltas', 'Resueltas'],
          ['todas', 'Todas'],
        ]}
      />
      {group === 'abiertas' &&
        open
          .filter(
            (i) => i.type === 'Avería' && s.routes.find((r) => r.id === i.routeId)?.status === 'blocked',
          )
          .map((i) => (
            <Notice tone="red" key={i.id}>
              <div className="case-banner">
                <strong>
                  {i.routeId} · {journey(linked(i))} está detenida
                </strong>
                <button
                  type="button"
                  className="link"
                  onClick={() => go(detail('/incidencias/' + i.id))}
                >
                  Buscar relevo <ArrowRight size={14} />
                </button>
              </div>
            </Notice>
          ))}
      <Records
        name="Incidencias"
        rows={rows}
        columns={columns}
        onRow={(i) => go(detail('/incidencias/' + i.id))}
        search={(i) =>
          [
            i.text,
            client(i).name,
            location(i),
            journey(linked(i)),
            i.routeId,
            i.events.map((e) => e.text).join(' '),
          ].join(' ')
        }
        placeholder="Buscar referencia, cliente, motivo…"
        date={(i) => i.date}
        filters={[
          { key: 'prioridad', label: 'Prioridad', value: (i) => i.priority },
          { key: 'fase', label: 'Estado', value: (i) => labels[i.status] },
          { key: 'responsable', label: 'Responsable', value: (i) => i.owner },
          { key: 'motivo', label: 'Motivo', value: (i) => i.type },
          {
            key: 'cliente',
            label: 'Cliente',
            value: (i) => linked(i).clientId,
            options: s.clients.map((c) => ({ value: c.id, label: c.name })),
          },
          { key: 'ruta', label: 'Ruta', value: (i) => i.routeId ?? '' },
          {
            key: 'conductor',
            label: 'Conductor',
            value: (i) => i.driverId ?? '',
            options: s.drivers.map((d) => ({ value: d.id, label: d.name })),
          },
        ]}
        bulk={
          group === 'resueltas'
            ? undefined
            : (list, clear) => (
                <Button
                  disabled={!list.some((i) => i.status !== 'resolved')}
                  onClick={() => {
                    select(list.filter((i) => i.status !== 'resolved'))
                    clear()
                  }}
                >
                  <UserRound />
                  Asignar abiertas
                </Button>
              )
        }
        mobile={(i) => (
          <div className="case-mini">
            <div>
              <strong>{i.type}</strong>
              <StateLabel item={i} />
            </div>
            <span>
              {i.orderId} · {location(i)} · {i.owner}
            </span>
            <div>
              <span>
                {dateLabel(i.date)} · {time(i.at)}
              </span>
              <Status tone={prior[i.priority]}>{i.priority}</Status>
            </div>
          </div>
        )}
        empty={
          <Empty
            title="Sin incidencias en este grupo"
            action={<Button onClick={() => go('/incidencias?grupo=todas')}>Consultar historial</Button>}
          />
        }
      />
      {!!selected.length && (
        <Modal title={'Asignar responsable · ' + selected.length} onClose={() => select([])}>
          <div className="case-form">
            <label>
              Responsable
              <select value={owner} onChange={(e) => choose(e.target.value)}>
                {owners.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <Button variant="primary" onClick={batch}>
              Asignar responsable
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function CaseDetail({ issue: i }: { issue: Incident }) {
  const { state: s, session, go, switchRole } = useApp()
  const { detail, back } = useBack()
  const [form, set] = useState<'edit' | 'schedule' | 'resolve' | 'note'>()
  const o = requireItem(s.orders, i.orderId)
  const r = s.routes.find((r) => r.id === i.routeId)
  const live = r?.stops.find((st) => st.orderId === o.id && unfinished(st))
  const client = requireItem(s.clients, o.clientId)
  const closed = i.status === 'resolved'
  const stopped = r && r.status === 'blocked' && i.type === 'Avería'
  const planner = session.role !== 'admin'
  const canPlan =
    !closed &&
    planner &&
    !stopped &&
    !['cancelled', 'delivered', 'returned', 'request', 'quoted'].includes(o.status)
  const charge = session.role !== 'traffic' && canBill(s, o)
  const context = r && o.routeId === r.id
  const map = context ? mapRoute(s, r) : shipmentMap(s, o)
  const relay = i.type === 'Avería' && r?.handovers?.length && closed
  return (
    <div className="page">
      <PageHeader
        title={i.type}
        subtitle={
          <span className="actions">
            <StateLabel item={i} />
            {i.id} · {dateLabel(i.date, true)} · {time(i.at)}
          </span>
        }
        back={back('/incidencias' + (closed ? '?grupo=resueltas' : ''))}
        actions={
          <>
            <Button onClick={() => set('note')}>
              <MessageSquarePlus />
              Añadir nota
            </Button>
            {canPlan && (
              <Button onClick={() => set('schedule')}>
                <CalendarClock />
                Reprogramar
              </Button>
            )}
            {!closed && !stopped && (
              <Button variant="primary" onClick={() => set('resolve')}>
                <CheckCircle2 />
                Resolver
              </Button>
            )}
            {closed && o.status === 'accepted' && planner && (
              <Button
                variant="primary"
                onClick={() => go('/trafico?vista=pendientes&dia=' + o.date + '&asignar=' + o.id)}
              >
                Asignar servicio <ArrowRight />
              </Button>
            )}
            {charge && (
              <Button
                variant="primary"
                onClick={() => go(detail('/facturacion?tab=pendientes&orden=' + o.id))}
              >
                Preparar factura <ArrowRight />
              </Button>
            )}
          </>
        }
      />
      {!!relay && (
        <Notice tone="green">
          <div className="case-banner">
            <span>
              <strong>Relevo publicado</strong> · {requireItem(s.vehicles, r.vehicleId).plate} ·{' '}
              {requireItem(s.drivers, r.driverId).name}
              {live ? ' · Llegada ' + time(live.eta + r.delay) : ''}
            </span>
            <button
              type="button"
              className="link"
              onClick={() => switchRole('client', o.clientId, '/portal/' + o.id)}
            >
              Ver como cliente <ArrowRight size={15} />
            </button>
          </div>
        </Notice>
      )}
      <div className="issue-layout">
        <div className="case-main">
          <Panel title={'Expedición ' + o.id} action={<Stage order={o} />}>
            <div className="case-description">
              <p>{i.text}</p>
              <div>
                <Status tone={prior[i.priority]}>Prioridad {i.priority.toLowerCase()}</Status>
                <span>
                  <UserRound size={15} />
                  {i.owner}
                </span>
                {!closed && (
                  <IconButton label="Cambiar responsable y prioridad" onClick={() => set('edit')}>
                    <Pencil />
                  </IconButton>
                )}
              </div>
              {i.blocksBilling && !closed && (
                <span className="hold-billing">
                  <ReceiptText size={15} />
                  Facturación retenida hasta resolver
                </span>
              )}
              {o.status === 'partial' && (
                <Notice tone="amber">
                  {remaining(o)} bultos pendientes. Reprograma solo la parte que falta.
                </Notice>
              )}
            </div>
            <Row
              icon={<ClipboardList size={18} />}
              title={journey(o)}
              info={client.name + ' · ' + o.goods}
              onClick={() => go(detail('/expediciones/' + o.id))}
            />
            {r && (
              <Row
                icon={<Truck size={18} />}
                title={r.id + ' · ' + requireItem(s.vehicles, r.vehicleId).plate}
                info={requireItem(s.drivers, r.driverId).name}
                onClick={planner ? () => go(detail('/rutas/' + r.id)) : undefined}
              />
            )}
            <div className="case-links actions">
              {!closed &&
                planner &&
                context &&
                r &&
                ['published', 'draft'].includes(r.status) &&
                !r.startedAt && (
                  <Button onClick={() => go(detail('/rutas/' + r.id + '?editar=1'))}>Reasignar</Button>
                )}
              {!closed && !planner && (
                <Button onClick={() => switchRole('traffic', undefined, '/incidencias/' + i.id)}>
                  Abrir en tráfico
                </Button>
              )}
              {r && r.status === 'published' && planner && (
                <Button
                  onClick={() =>
                    switchRole(
                      requireItem(s.vehicles, r.vehicleId).type === 'van' ? 'van' : 'truck',
                      r.driverId,
                      '/conductor?ruta=' + r.id,
                    )
                  }
                >
                  Abrir conductor
                </Button>
              )}
              {!['cancelled', 'request', 'quoted'].includes(o.status) && (
                <Button onClick={() => switchRole('client', o.clientId, '/portal/' + o.id)}>
                  Ver seguimiento
                </Button>
              )}
              {stopped && r && (
                <Button onClick={() => go(detail('/flota/' + r.vehicleId))}>
                  <Wrench />
                  Revisar vehículo
                </Button>
              )}
            </div>
          </Panel>
          <Log issue={i} />
        </div>
        {stopped && r ? (
          <Rescue route={r} />
        ) : (
          <Panel
            title={context && r ? r.name : 'Seguimiento'}
            action={
              context && r && planner ? (
                <button type="button" className="link" onClick={() => go(detail('/rutas/' + r.id))}>
                  Ver ruta <ArrowRight size={14} />
                </button>
              ) : undefined
            }
          >
            <div className="issue-map">
              <RouteMap routes={[map]} />
            </div>
            <Row
              title={o.destination.name}
              info={o.destination.street + ' · ' + o.destination.city}
              end={live && r ? time(live.eta + r.delay) : undefined}
            />
          </Panel>
        )}
      </div>
      {form && <EditIssue issue={i} mode={form} close={() => set(undefined)} />}
    </div>
  )
}

export function IssuePage() {
  const { state: s, go, path } = useApp()
  const id = path.split('/')[2]
  if (!id) return <Cases />
  if (id === 'nueva') return <NewIssue />
  const issue = s.incidents.find((i) => i.id === id)
  return issue ? (
    <CaseDetail issue={issue} />
  ) : (
    <Empty
      title="Incidencia no disponible"
      action={<Button onClick={() => go('/incidencias')}>Volver a incidencias</Button>}
    />
  )
}
