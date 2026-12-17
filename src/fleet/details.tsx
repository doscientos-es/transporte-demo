import { useState } from 'react'
import {
  Archive,
  ArrowRight,
  CalendarMinus,
  FileText,
  FolderOpen,
  HardHat,
  IdCard,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Route as RouteIcon,
  Truck,
  UserRoundMinus,
  Wrench,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, kindLabel, money, num } from '@/core/format'
import type { Driver, Vehicle } from '@/core/model'
import { readyDriver, readyVehicle } from '@/core/planning'
import { Avatar, Button, Confirm, IconButton, Notice, PageHeader, Panel, Row, Status, Tabs } from '@/ui'
import { Activity, Expenses, Issues, Maintenance, Settlements, Shifts, Stats, TripRow } from './activity'
import { ServiceForm, WorkshopForm } from './actions'
import { VehicleArt } from './art'
import {
  archiveResource,
  attention,
  baseName,
  cancelAbsence,
  compatible,
  isVehicle,
  pendingRoutes,
  rangeLabel,
  recordPath,
  renewal,
  resourceName,
  resourceState,
  rootPath,
  type Absence,
  type Resource,
} from './domain'
import { ProfileEditor } from './editor'
import { Pair, StateLabel, Tiny, driverDestination, planningPath, useAccess } from './parts'
import { AbsenceForm, Agenda } from './week'

type Props = { item: Resource }
type ModalName = 'edit' | 'absence' | 'service' | 'workshop' | 'archive'

function VehicleCard({ v }: { v: Vehicle }) {
  const { state: s, go } = useApp()
  const access = useAccess()
  const driver = s.drivers.find((d) => d.id === v.driverId)
  return (
    <section className="panel rf-profile">
      <div className="rf-vehicle-head">
        <VehicleArt item={v} />
      </div>
      <div className="rf-pad rf-tight">
        <div className="rf-spread">
          <h2 className="section-title">{v.model}</h2>
          <StateLabel item={v} />
        </div>
        <p className="muted">
          {kindLabel[v.type]} · {baseName(s, v.base)}
        </p>
      </div>
      <dl className="rf-pairs">
        {v.type !== 'trailer' && (
          <Pair label="Conductor habitual">
            {driver ? (
              <button type="button" className="link" onClick={() => go(recordPath(driver))}>
                {driver.name}
              </button>
            ) : (
              'Sin asignar'
            )}
          </Pair>
        )}
        <Pair label="Kilometraje">{num(v.odometer)} km</Pair>
        <Pair label="Carga útil">{num(v.kg)} kg</Pair>
        <Pair label="MMA">{num(v.mma)} kg</Pair>
        <Pair label="Volumen">{num(v.m3, 1)} m³</Pair>
        <Pair label="Capacidad">{num(v.pallets)} palés</Pair>
        {access.money && <Pair label="Sin carburante">{money(v.costKm)}/km</Pair>}
        {!!v.equipment.length && <Pair label="Equipo">{v.equipment.join(' · ')}</Pair>}
      </dl>
    </section>
  )
}

function PersonalCard({ d }: { d: Driver }) {
  const { state: s, go } = useApp()
  const access = useAccess()
  const vehicles = s.vehicles.filter((v) => v.driverId === d.id && !v.archived)
  return (
    <section className="panel rf-profile">
      <div className="rf-pad rf-person-head">
        <Avatar name={d.name} size={52} />
        <div className="rf-tight">
          <h2 className="section-title">{d.carrier ?? 'Tramo Logística'}</h2>
          <p className="muted">
            {d.carrier ? 'Colaborador' : 'Plantilla'} · {baseName(s, d.base)}
          </p>
          <StateLabel item={d} />
        </div>
      </div>
      <dl className="rf-pairs">
        <Pair label="Teléfono">{d.phone}</Pair>
        <Pair label="Correo">{d.email}</Pair>
        <Pair label="Permiso">{d.license}</Pair>
        {vehicles.map((v) => (
          <Pair key={v.id} label="Vehículo habitual">
            <button type="button" className="link" onClick={() => go(recordPath(v))}>
              {v.plate}
            </button>
          </Pair>
        ))}
        {access.money && (
          <Pair label={d.carrier ? 'Tarifa pactada' : 'Coste de personal'}>{money(d.hourly)}/h</Pair>
        )}
      </dl>
    </section>
  )
}

function Validity({ item, edit }: { item: Resource; edit: () => void }) {
  const { state: s, go } = useApp()
  const key = isVehicle(item) ? 'vehiculo' : 'conductor'
  const docs = isVehicle(item)
    ? [
        ['ITV', item.itv],
        ['Seguro', item.insurance],
      ]
    : [
        ['Permiso ' + item.license, item.licenseUntil],
        ...(item.license === 'B' ? [] : [['CAP', item.capUntil ?? '']]),
      ]
  return (
    <Panel
      title="Documentación"
      action={
        !item.archived && (
          <IconButton label="Editar vencimientos" onClick={edit}>
            <Pencil />
          </IconButton>
        )
      }
    >
      {docs.map(([title, day]) => {
        const validity = renewal(day, s.today)
        return (
          <Row
            key={title}
            title={title}
            info={day ? dateLabel(day, true) : 'Sin fecha'}
            icon={<IdCard size={17} />}
            end={<Status tone={validity.tone}>{validity.label}</Status>}
          />
        )
      })}
      <Row
        title="Abrir documento"
        icon={<FileText size={17} />}
        onClick={() => go('/documentos/' + key + '/' + item.id)}
      />
      <Row
        title="Ver todos los documentos"
        icon={<FolderOpen size={17} />}
        onClick={() => go('/documentos?' + key + '=' + item.id)}
      />
    </Panel>
  )
}

function Absences({ driver, add }: { driver: Driver; add: () => void }) {
  const { state: s, mutate } = useApp()
  const [selected, choose] = useState<Absence>()
  const access = useAccess()
  const early = !!selected && selected.start < s.today
  const canEdit = access.planning && !driver.archived
  return (
    <Panel
      title="Ausencias"
      action={
        canEdit && (
          <Button onClick={add}>
            <CalendarMinus />
            Registrar ausencia
          </Button>
        )
      }
    >
      {driver.absences.length ? (
        driver.absences.map((a) => (
          <Row
            key={a.start}
            title={a.reason}
            info={rangeLabel(a)}
            icon={<UserRoundMinus size={17} />}
            end={
              a.end < s.today ? (
                <Status>Finalizada</Status>
              ) : canEdit ? (
                <Button variant="ghost" onClick={() => choose(a)}>
                  {a.start < s.today ? 'Finalizar' : 'Cancelar'}
                </Button>
              ) : undefined
            }
          />
        ))
      ) : (
        <Tiny>Sin ausencias registradas.</Tiny>
      )}
      {selected && (
        <Confirm
          title={early ? 'Finalizar ausencia' : 'Cancelar ausencia'}
          description={
            <>
              {selected.reason} · {rangeLabel(selected)}.{' '}
              {early
                ? 'Se conservarán los días anteriores a hoy.'
                : 'El periodo quedará disponible para asignaciones.'}
            </>
          }
          action={early ? 'Finalizar ausencia' : 'Cancelar ausencia'}
          onClose={() => choose(undefined)}
          onConfirm={() => {
            if (
              mutate(
                (draft) => cancelAbsence(draft, driver.id, selected.start),
                'Calendario actualizado',
              )
            )
              choose(undefined)
          }}
        />
      )}
    </Panel>
  )
}

function Compatible({ driver: d }: { driver: Driver }) {
  const { state: s, go } = useApp()
  const matches = compatible(s, d)
  const [expanded, show] = useState(false)
  const ready = matches.filter(
    (v) => resourceState(s, v) === 'disponible' && readyDriver(d, s.today, v.type),
  )
  const others = matches.filter((v) => !ready.includes(v))
  const sorted = [...ready, ...others]
  return (
    <Panel
      title="Vehículos compatibles"
      action={<Status tone={ready.length ? 'green' : 'neutral'}>{ready.length} disponibles</Status>}
    >
      {(expanded ? sorted : sorted.slice(0, 4)).map((v) => (
        <Row
          key={v.id}
          title={v.plate}
          info={v.model + ' · ' + baseName(s, v.base)}
          icon={<Truck size={18} />}
          end={
            readyDriver(d, s.today, v.type) ? (
              <StateLabel item={v} />
            ) : (
              <Status tone="amber">Revisar permiso</Status>
            )
          }
          onClick={() => go(recordPath(v))}
        />
      ))}
      {!matches.length && <Tiny>No hay vehículos compatibles con este permiso.</Tiny>}
      {matches.length > 4 && (
        <div className="rf-pad">
          <button
            type="button"
            className="link"
            aria-expanded={expanded}
            onClick={() => show(!expanded)}
          >
            {expanded ? 'Ver menos' : 'Ver los ' + matches.length + ' vehículos'}
          </button>
        </div>
      )}
    </Panel>
  )
}

function Upcoming({ item, add, all }: { item: Resource; add: () => void; all: () => void }) {
  const { state: s } = useApp()
  const routes = pendingRoutes(s, item.id)
  const [expanded, show] = useState(false)
  return (
    <Panel
      title="Servicios asignados"
      action={
        <button type="button" className="link" onClick={all}>
          Historial <ArrowRight size={14} />
        </button>
      }
    >
      {routes.length ? (
        (expanded ? routes : routes.slice(0, 3)).map((r) => <TripRow key={r.id} r={r} />)
      ) : (
        <Tiny>No hay rutas pendientes de completar.</Tiny>
      )}
      {routes.length > 3 && (
        <div className="rf-pad">
          <button
            type="button"
            className="link"
            aria-expanded={expanded}
            onClick={() => show(!expanded)}
          >
            {expanded ? 'Ver menos' : 'Ver los ' + routes.length + ' servicios'}
          </button>
        </div>
      )}
      {isVehicle(item) && !item.archived && (
        <Row
          title="Próxima revisión"
          info={num(item.nextService) + ' km'}
          icon={<Wrench size={17} />}
          end={
            <Status tone={attention(item) ? 'amber' : 'neutral'}>
              {item.nextService <= item.odometer
                ? 'Pendiente'
                : 'En ' + num(item.nextService - item.odometer) + ' km'}
            </Status>
          }
          onClick={add}
        />
      )}
    </Panel>
  )
}

function directoryBack(base: string) {
  try {
    const previous = sessionStorage.getItem('tramo.url.' + base)
    if (previous?.startsWith(base + '?')) return previous
  } catch {
    /* El enlace al directorio sigue disponible sin almacenamiento local. */
  }
  return base
}

export function Profile({ item }: Props) {
  const { state: s, go, params, path, switchRole, mutate } = useApp()
  const access = useAccess()
  const fleet = isVehicle(item)
  const [modal, open] = useState<ModalName>()
  const close = () => open(undefined)
  const root = rootPath(item)
  const jobs = pendingRoutes(s, item.id)
  const active = jobs.find((r) => r.status === 'blocked' || r.status === 'active') ?? jobs[0]
  const vehicle = s.vehicles.find((v) => v.id === active?.vehicleId)
  const available =
    !item.archived &&
    (fleet ? readyVehicle(item, s.today) && item.type !== 'trailer' : readyDriver(item, s.today, 'van'))
  const tabs = [
    ['resumen', 'Resumen'],
    ['agenda', 'Calendario'],
    ['servicios', 'Servicios'],
    ...(fleet ? [['mantenimiento', 'Mantenimiento'] as const] : []),
    ...(!fleet || item.type !== 'trailer' ? [['jornadas', 'Jornadas'] as const] : []),
    ['incidencias', 'Incidencias'],
    ...(access.money && (!fleet || item.type !== 'trailer') ? [['gastos', 'Gastos'] as const] : []),
    ...(access.money && !fleet && item.carrier ? [['liquidaciones', 'Liquidaciones'] as const] : []),
  ] as const
  const tab = tabs.find(([name]) => name === params.get('seccion'))?.[0] ?? 'resumen'
  const view = (name: string) => go(path + (name === 'resumen' ? '' : '?seccion=' + name))
  const edit = () => open('edit')
  const add = () => open(fleet ? 'workshop' : 'absence')
  return (
    <div className="page rf-page rf-detail">
      <PageHeader
        title={resourceName(item)}
        back={directoryBack(root)}
        subtitle={item.id + ' · ' + (fleet ? kindLabel[item.type] : (item.carrier ?? 'Tramo Logística'))}
        actions={
          <>
            {!item.archived && (
              <>
                <Button onClick={edit} aria-label="Editar">
                  <Pencil />
                  <span className="rf-full">Editar</span>
                </Button>
                {access.planning && fleet && (
                  <Button
                    onClick={() => open('service')}
                    aria-label={
                      item.status === 'available' ? 'Dejar fuera de servicio' : 'Poner en servicio'
                    }
                  >
                    <HardHat />
                    <span className="rf-full">
                      {item.status === 'available' ? 'Dejar fuera de servicio' : 'Poner en servicio'}
                    </span>
                    <span className="rf-compact">
                      {item.status === 'available' ? 'Inmovilizar' : 'Reactivar'}
                    </span>
                  </Button>
                )}
                {access.planning && !fleet && active && active.status !== 'draft' && (
                  <Button
                    aria-label="Vista del conductor"
                    onClick={() =>
                      switchRole(
                        driverDestination(vehicle?.type),
                        item.id,
                        '/conductor?ruta=' + active.id,
                      )
                    }
                  >
                    <Play />
                    <span className="rf-full">Vista del conductor</span>
                    <span className="rf-compact">Conductor</span>
                  </Button>
                )}
                {access.planning && available && (
                  <Button
                    variant="primary"
                    onClick={() => go(planningPath(item))}
                    aria-label="Asignar servicio"
                  >
                    <Plus />
                    <span className="rf-full">Asignar servicio</span>
                    <span className="rf-compact">Asignar</span>
                  </Button>
                )}
                {(!access.planning || !available) && fleet && (
                  <Button variant="primary" onClick={add} aria-label="Registrar intervención">
                    <NotebookPen />
                    <span className="rf-full">Registrar intervención</span>
                    <span className="rf-compact">Intervención</span>
                  </Button>
                )}
              </>
            )}
            {item.archived && (
              <Button onClick={() => open('archive')}>
                <RotateCcw />
                Restaurar ficha
              </Button>
            )}
          </>
        }
      />
      <Tabs active={tab} items={tabs} onChange={view} label="Apartados de la ficha" />
      <label className="rf-select-tab">
        <span>Apartado</span>
        <select value={tab} onChange={(e) => view(e.currentTarget.value)}>
          {tabs.map(([name, label]) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {fleet && item.status !== 'available' && (
        <Notice tone="amber">
          {item.status === 'workshop' ? 'Vehículo en taller.' : 'Vehículo averiado.'}{' '}
          {jobs.length
            ? jobs.length === 1
              ? 'Hay una ruta afectada.'
              : 'Hay ' + jobs.length + ' rutas afectadas.'
            : 'No se podrá asignar a nuevas rutas.'}
          {access.planning && active && (
            <button type="button" className="link ml-2" onClick={() => go('/rutas/' + active.id)}>
              <RouteIcon size={15} />
              Abrir {active.id}
            </button>
          )}
        </Notice>
      )}
      {tab === 'resumen' && (
        <div className="rf-profile-grid">
          <div className="rf-sections">
            {fleet ? <VehicleCard v={item} /> : <PersonalCard d={item} />}
            <Validity item={item} edit={edit} />
            {!item.archived && (
              <button type="button" className="rf-archive" onClick={() => open('archive')}>
                <Archive size={16} />
                Archivar ficha
              </button>
            )}
          </div>
          <div className="rf-sections">
            <Upcoming item={item} add={add} all={() => view('servicios')} />
            <Stats item={item} />
            {fleet ? (
              !item.archived && <Maintenance vehicle={item} add={add} />
            ) : (
              <>
                {access.money && item.carrier && <Settlements driver={item} />}
                <Absences driver={item} add={add} />
                <Compatible driver={item} />
              </>
            )}
          </div>
        </div>
      )}
      {tab === 'agenda' && (
        <>
          <Agenda items={[item]} fleet={fleet} detail />
          {!fleet && <Absences driver={item} add={add} />}
          <Upcoming item={item} add={add} all={() => view('servicios')} />
        </>
      )}
      {tab === 'servicios' && <Activity item={item} />}
      {tab === 'incidencias' && <Issues item={item} />}
      {tab === 'jornadas' && <Shifts item={item} />}
      {tab === 'mantenimiento' && fleet && <Maintenance vehicle={item} add={add} />}
      {tab === 'gastos' && access.money && <Expenses item={item} />}
      {tab === 'liquidaciones' && access.money && !fleet && item.carrier && (
        <Settlements driver={item} />
      )}
      {modal === 'edit' && <ProfileEditor item={item} fleet={fleet} close={close} onSaved={close} />}
      {modal === 'absence' && !fleet && <AbsenceForm driver={item} day={s.today} close={close} />}
      {modal === 'workshop' && fleet && <WorkshopForm vehicle={item} close={close} />}
      {modal === 'service' && fleet && access.planning && <ServiceForm vehicle={item} close={close} />}
      {modal === 'archive' && (
        <Confirm
          title={item.archived ? 'Restaurar ficha' : 'Archivar ficha'}
          action={item.archived ? 'Restaurar' : 'Archivar'}
          danger={!item.archived}
          description={
            item.archived
              ? 'La ficha volverá al directorio. Se comprobará la vigencia de los documentos.'
              : 'Se retirará de las próximas asignaciones y se conservará el historial.'
          }
          onClose={close}
          onConfirm={() => {
            const archived = !item.archived
            if (
              mutate(
                (draft) => archiveResource(draft, item.id, archived),
                archived ? 'Ficha archivada' : 'Ficha restaurada',
              )
            ) {
              close()
              go(root + (archived ? '?seccion=archivo' : ''))
            }
          }}
        />
      )}
    </div>
  )
}
