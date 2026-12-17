import { useState } from 'react'
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Coffee,
  FileCheck2,
  Flag,
  Gauge,
  ListChecks,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  Play,
  ReceiptText,
  ShieldCheck,
  Truck,
  UserRoundX,
  Warehouse,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { dateLabel, money, num, remaining, time } from '@/core/format'
import type { Route, Stop, Vehicle } from '@/core/model'
import { arrive, startRoute } from '@/core/operations'
import { nextStop, readyVehicle, vehicleKm } from '@/core/planning'
import { Button, Notice } from '@/ui'
import {
  breakMinutes,
  currentShift,
  currentStop,
  drivingEstimate,
  duration,
  ongoingBreak,
  ownRoute,
  routeStats,
  routeShift,
  showDrivingTime,
  stopData,
} from './duty'
import { docLink, linkTo } from './navigation'
import { DriverMap, RouteHeader } from './routes'
import { DockDialog, EndShift, Inspection, PauseDialog } from './shift-dialogs'

type HomeProps = {
  route: Route
  vehicle: Vehicle
  open: (stop: Stop, action?: 'contact' | 'navigate' | 'handover') => void
}

export function ProofBanner({ route }: { route: Route }) {
  const { state, params, go } = useApp()
  const ref = params.get('justificante')
  const order =
    ref &&
    state.orders.find(
      (o) =>
        o.id === ref && o.proofs.some((p) => p.routeId === route.id && p.driverId === route.driverId),
    )
  if (!order) return null
  return (
    <button
      type="button"
      className="dr-saved"
      onClick={() => go(docLink('pod', order.id, linkTo('inicio', route)))}
    >
      <FileCheck2 />
      Ver justificante · {order.id}
      <ChevronRight className="dr-push" />
    </button>
  )
}

function Summary({ route }: { route: Route }) {
  const { state, go } = useApp()
  const stats = routeStats(route)
  const day = routeShift(state, route)
  const open = day?.end == null ? day : undefined
  const [closing, setClosing] = useState(false)
  const next = state.routes
    .filter(
      (r) =>
        r.id !== route.id &&
        r.driverId === route.driverId &&
        r.date === state.today &&
        (r.status === 'published' || r.status === 'active' || r.status === 'blocked'),
    )
    .sort(
      (a, b) => Number(b.status === 'active') - Number(a.status === 'active') || a.start - b.start,
    )[0]
  const cost = state.expenses
    .filter((e) => e.routeId === route.id && e.driverId === route.driverId && e.status !== 'rejected')
    .reduce((n, e) => n + e.amount, 0)
  return (
    <div className="dr-page">
      <section className="dr-section">
        <div className="dr-line">
          <CheckCircle2 className="dr-good" />
          <h2>{day?.end != null ? 'Jornada finalizada' : 'Ruta terminada'}</h2>
        </div>
        <p className="muted">
          {route.name} · {dateLabel(route.date)}
        </p>
        <ProofBanner route={route} />
        <div className="dr-facts">
          <div>
            <strong>
              {stats.delivered}/{stats.total}
            </strong>
            <span>Entregas</span>
          </div>
          <div>
            <strong>{stats.incidents}</strong>
            <span>Excepciones</span>
          </div>
          <div>
            <strong>{num(vehicleKm(route, route.vehicleId))} km</strong>
            <span>{route.handovers?.length ? 'Tu tramo' : 'Ruta'}</span>
          </div>
        </div>
        <dl className="dr-info">
          <div>
            <dt>Recogidas completadas</dt>
            <dd>{stats.collected}</dd>
          </div>
          <div>
            <dt>Ruta</dt>
            <dd>
              {time(Math.max(route.startedAt ?? route.start, day?.start ?? 0))}–
              {time(route.endedAt ?? route.end)}
            </dd>
          </div>
          {day && (
            <>
              <div>
                <dt>Pausas</dt>
                <dd>{duration(breakMinutes(day, state.now))}</dd>
              </div>
              {day.end != null && (
                <div>
                  <dt>Jornada</dt>
                  <dd>
                    {time(day.start)}–{time(day.end)}
                  </dd>
                </div>
              )}
              {day.endOdometer != null && (
                <div>
                  <dt>Lectura final</dt>
                  <dd>{num(day.endOdometer)} km</dd>
                </div>
              )}
            </>
          )}
          <div>
            <dt>Gastos de la ruta</dt>
            <dd>{money(cost)}</dd>
          </div>
        </dl>
        {stats.incidents > 0 && open && (
          <Notice tone="amber">
            Revisa las paradas con incidencias y la mercancía que quede a bordo antes de cerrar.
          </Notice>
        )}
        {next && (
          <Button variant="primary" onClick={() => go(linkTo('inicio', next))}>
            Abrir próxima ruta · {next.id}
          </Button>
        )}
        <Button onClick={() => go(linkTo('ruta', route))}>
          <ListChecks />
          Revisar paradas
        </Button>
        <Button onClick={() => go(linkTo('documentos', route))}>
          <FileCheck2 />
          Ver justificantes
        </Button>
        <Button onClick={() => go(linkTo('gasto', route))}>
          <ReceiptText />
          Registrar gasto
        </Button>
        {open && route.date === state.today && (
          <Button variant={next ? 'secondary' : 'primary'} onClick={() => setClosing(true)}>
            <Flag />
            Finalizar jornada
          </Button>
        )}
      </section>
      {closing && open && <EndShift shift={open} close={() => setClosing(false)} />}
    </div>
  )
}

export function Home({ route, vehicle, open }: HomeProps) {
  const { state, go, mutate } = useApp()
  const [dialog, setDialog] = useState<'inspection' | 'pause' | 'dock' | 'end'>()
  const stop = nextStop(route)
  if (route.status === 'done' || !stop) return <Summary route={route} />
  const shift = currentShift(state, route.driverId)
  const resting = ongoingBreak(shift)
  const { order, address, window, eta } = stopData(state, route, stop)
  const van = vehicle.type === 'van'
  const trailer = state.vehicles.find((v) => v.id === route.trailerId)
  const docked = stop.arrivedAt != null
  const isPickup = stop.kind === 'pickup'
  const today = route.date === state.today
  const blocked =
    route.status === 'blocked' ||
    !readyVehicle(vehicle, route.date) ||
    (!!trailer && !readyVehicle(trailer, route.date))
  const different = shift && shift.vehicleId !== vehicle.id
  const active = route.status === 'active'
  const current =
    today &&
    !active &&
    state.routes.find(
      (r) =>
        r.id !== route.id &&
        r.driverId === route.driverId &&
        r.date === state.today &&
        (r.status === 'active' || r.status === 'blocked'),
    )
  const canAct = today && !blocked && !resting && !different && !current
  const estimate =
    shift && today && !different && showDrivingTime(state, route, vehicle)
      ? drivingEstimate(state, shift)
      : undefined
  const lastIncident = state.incidents.find((i) => i.routeId === route.id && i.status !== 'resolved')
  const close = () => setDialog(undefined)
  const late = eta > window[1]
  const handover = route.handovers?.findLast((h) => h.stopId === stop.id)
  const previous = state.vehicles.find((v) => v.id === handover?.previousVehicle)
  function arrival(stop: Stop) {
    const changed = mutate((s) => {
      currentStop(s, route.driverId, route.id, stop.id)
      arrive(s, route.id, stop.id)
    }, 'Llegada registrada · ' + address.city)
    if (changed) go(linkTo('inicio', route), true)
  }
  function begin() {
    mutate((s) => {
      ownRoute(s, route.driverId, route.id)
      startRoute(s, route.id)
    }, 'Ruta iniciada')
  }
  const main = !today ? (
    <Button variant="primary" onClick={() => go(linkTo('ruta', route))}>
      <ListChecks />
      Ver planificación
    </Button>
  ) : blocked ? (
    <Button variant="primary" onClick={() => go(linkTo('servicios', route))}>
      <Truck />
      Ver mis servicios
    </Button>
  ) : resting ? (
    <Button variant="primary" onClick={() => setDialog('pause')}>
      <Coffee />
      Finalizar pausa
    </Button>
  ) : current ? (
    <Button variant="primary" onClick={() => go(linkTo('inicio', current))}>
      <MapPin />
      Volver a {current.id}
    </Button>
  ) : different ? (
    <Button variant="primary" onClick={() => setDialog('end')}>
      <Flag />
      Cerrar jornada anterior
    </Button>
  ) : !shift ? (
    <Button variant="primary" onClick={() => setDialog('inspection')}>
      <ShieldCheck />
      Iniciar jornada
    </Button>
  ) : !active ? (
    <Button variant="primary" onClick={begin}>
      <Play />
      Iniciar ruta
    </Button>
  ) : !docked ? (
    <Button variant="primary" onClick={() => arrival(stop)}>
      <MapPin />
      He llegado
    </Button>
  ) : (
    <Button variant="primary" onClick={() => go(linkTo(isPickup ? 'recogida' : 'entrega', route, stop))}>
      <PackageCheck />
      {isPickup ? 'Confirmar recogida' : 'Confirmar entrega'}
    </Button>
  )
  const incident = (motivo = '') => go(linkTo('incidencia', route, stop, { motivo }))
  return (
    <div className="dr-home">
      <RouteHeader route={route} van={van} />
      <DriverMap route={route} stop={stop} select={open} />
      <section className="dr-next">
        {!today && (
          <Notice>
            Ruta del {dateLabel(route.date, true)}. Las acciones estarán disponibles el día del servicio.
          </Notice>
        )}
        {blocked && (
          <Notice tone="red">
            <strong>Vehículo fuera de servicio.</strong> Espera instrucciones de Tráfico antes de
            continuar.{lastIncident && ' ' + lastIncident.text}
          </Notice>
        )}
        {resting && today && (
          <Notice>
            En pausa desde las {time(resting.start)}. Vuelve a la jornada cuando hayas descansado.
          </Notice>
        )}
        {current && (
          <Notice>
            Ya tienes una ruta en curso. Completa {current.id} antes de iniciar este servicio.
          </Notice>
        )}
        {different && today && !current && (
          <Notice tone="amber">
            Tienes una jornada abierta con otro vehículo. Ciérrala antes de cambiar.
          </Notice>
        )}
        {handover && route.rescuePoint && !docked && (
          <button type="button" className="dr-handover" onClick={() => open(stop, 'handover')}>
            <Truck size={20} />
            <span>
              <strong>
                Relevo en {route.rescuePoint.city} · {time(handover.readyAt)}
              </strong>
              <small>{previous?.plate ?? 'Vehículo anterior'} · Ver punto de encuentro</small>
            </span>
            <ChevronRight className="dr-push" size={18} />
          </button>
        )}
        <div className="dr-destination">
          <div>
            <h2>{address.name}</h2>
            <p>
              {address.street} · {address.city}
            </p>
          </div>
          <div className={'dr-eta ' + (late ? 'dr-red' : docked ? 'dr-good' : '')}>
            <strong>{time(eta)}</strong>
            <span>{docked ? 'Llegada' : late ? 'Con retraso' : 'Prevista'}</span>
          </div>
        </div>
        <div className="dr-window">
          <span>
            <Clock3 />
            {time(window[0])}–{time(window[1])}
          </span>
          <span>
            <Box />
            {num(remaining(order))} {remaining(order) === 1 ? 'bulto' : 'bultos'}
          </span>
          {order.pallets > 0 && (
            <span>
              {num(order.pallets)} {order.pallets === 1 ? 'palé' : 'palés'}
            </span>
          )}
        </div>
        <div className="dr-stop-tools">
          <button type="button" onClick={() => open(stop, 'navigate')}>
            <Navigation />
            Navegar
          </button>
          <button type="button" onClick={() => open(stop, 'contact')}>
            <Phone />
            Contactar
          </button>
          <button type="button" onClick={() => open(stop)}>
            <ListChecks />
            Detalles
          </button>
        </div>
        <div className="dr-access">
          <Warehouse />
          <div>
            {address.dock && <strong>{address.dock} · </strong>}
            {address.access || 'Consultar acceso con el contacto de la parada.'}
          </div>
        </div>
        {canAct &&
          active &&
          docked &&
          (!van || isPickup) &&
          (stop.readyAt == null ? (
            <Button onClick={() => setDialog('dock')}>
              <Clock3 />
              Registrar espera en muelle
            </Button>
          ) : (
            <span className="dr-line dr-good">
              <CheckCircle2 />
              Muelle disponible · {time(stop.readyAt)}
            </span>
          ))}
        {order.requirements.length > 0 && <p className="dr-special">{order.requirements.join(' · ')}</p>}
        {!van && (
          <p>
            <strong>{isPickup ? 'Recogida' : 'Descarga'}</strong> · {order.goods} · {num(order.kg)} kg
          </p>
        )}
        {order.notes && <p className="muted">{order.notes}</p>}
        {van && docked && canAct && !isPickup && (
          <button type="button" className="dr-link" onClick={() => incident('Destinatario ausente')}>
            <UserRoundX />
            Destinatario ausente
          </button>
        )}
        <ProofBanner route={route} />
      </section>
      <aside className="dr-trip">
        {estimate && (
          <div className="dr-driving">
            <div className="dr-between">
              <span className="dr-line">
                <Gauge />
                Conducción estimada
              </span>
              <strong>{duration(estimate.travelled)}</strong>
            </div>
            <div className="dr-progress">
              <span style={{ width: Math.min(100, estimate.travelled / 2.7) + '%' }} />
            </div>
            <p>
              {estimate.left
                ? 'Pausa prevista en ' + duration(estimate.left)
                : 'Pausa recomendada ahora'}{' '}
              · {estimate.pause} min
            </p>
            <small>Comprueba el tacógrafo antes de continuar.</small>
          </div>
        )}
        <div className="dr-line">
          <Truck />
          {vehicle.plate} · {vehicle.model}
        </div>
        {trailer && <p>Semirremolque · {trailer.plate}</p>}
        <div className="dr-between">
          <span>
            {route.id} · {time(route.start)}–{time(route.end + route.delay)}
          </span>
          <button type="button" className="dr-link" onClick={() => go(linkTo('ruta', route))}>
            Ver ruta
            <ChevronRight />
          </button>
        </div>
        {shift && today && (
          <div className="dr-two">
            <Button onClick={() => setDialog('pause')}>
              <Coffee />
              {resting ? 'Finalizar pausa' : 'Hacer pausa'}
            </Button>
            <Button onClick={() => go(linkTo('gasto', route))}>
              <ReceiptText />
              Añadir gasto
            </Button>
          </div>
        )}
      </aside>
      <div className="dr-action">
        {canAct && (
          <Button className="dr-report" onClick={() => incident()}>
            <AlertTriangle />
            Incidencia
          </Button>
        )}
        {main}
      </div>
      {dialog === 'inspection' && <Inspection route={route} close={close} />}
      {dialog === 'pause' && shift && <PauseDialog shift={shift} close={close} />}
      {dialog === 'dock' && <DockDialog route={route} stop={stop} close={close} />}
      {dialog === 'end' && shift && <EndShift shift={shift} close={close} />}
    </div>
  )
}
