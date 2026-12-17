import {
  ArrowLeft,
  CircleUserRound,
  Files,
  MapPinned,
  ReceiptText,
  Route as RouteIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useApp } from '@/core/app'
import { dateLabel } from '@/core/format'
import type { Route, Stop } from '@/core/model'
import { nextStop } from '@/core/planning'
import { Avatar, Button, Empty, IconButton, Mark } from '@/ui'
import { Account, Documents } from './account'
import { currentShift, ongoingBreak, routesForDriver, selectRoute } from './duty'
import { ExpenseForm, Expenses, myExpenseRoutes } from './expense-page'
import { Home } from './home'
import { DeliveryForm, PickupForm } from './manifest'
import { linkTo, sectionOf, sections, type Section } from './navigation'
import { ProblemForm } from './problem'
import { RoutePage, Shipments } from './routes'
import { StopDetail } from './stop-detail'
import './forms.css'
import './driver.css'

const tabs = [
  ['inicio', 'Jornada', MapPinned],
  ['ruta', 'Ruta', RouteIcon],
  ['gastos', 'Gastos', ReceiptText],
  ['documentos', 'Documentos', Files],
  ['cuenta', 'Cuenta', CircleUserRound],
] as const

type View = { route?: Route; routes: Route[]; section: Section }
type Detail = { id: string; action?: 'contact' | 'navigate' | 'handover' }

function Screen({ route, routes, section }: View) {
  const { params, state, go, session } = useApp()
  const [detail, setDetail] = useState<Detail>()
  const open = (stop: Stop, action?: Detail['action']) => setDetail({ id: stop.id, action })
  const viewed = route?.stops.find((st) => st.id === detail?.id)

  if (section === 'cuenta') return <Account route={route} />
  if (section === 'servicios') return <Shipments route={route} routes={routes} />
  if (section === 'documentos') return <Documents route={route} />
  if (section === 'gastos') return <Expenses route={route} routes={routes} />
  const transferred = state.routes.find(
    (r) =>
      r.id === params.get('ruta') &&
      r.driverId !== session.driverId &&
      r.handovers?.some((h) => h.previousDriver === session.driverId),
  )
  if (transferred)
    return (
      <Empty
        title={'Ruta ' + transferred.id + ' transferida'}
        description="Tráfico ha asignado un relevo. Consulta tu jornada cerrada en Cuenta."
        action={<Button onClick={() => go(linkTo('servicios', route), true)}>Ver mis servicios</Button>}
      />
    )
  const vehicle = state.vehicles.find((v) => v.id === route?.vehicleId)
  if (!route || !vehicle)
    return (
      <Empty
        title="Sin rutas publicadas"
        description="Aquí verás las rutas que Tráfico te asigne."
        action={<Button onClick={() => go(linkTo('cuenta'))}>Ver mi cuenta</Button>}
      />
    )
  const stop = nextStop(route)
  const shift = currentShift(state, session.driverId ?? '')
  const valid = stop && stop.id === params.get('parada') && route.date === state.today
  const working =
    valid &&
    shift?.vehicleId === route.vehicleId &&
    !ongoingBreak(shift) &&
    route.status === 'active' &&
    stop.arrivedAt != null
  if (section === 'incidencia' && valid && ['active', 'published'].includes(route.status))
    return <ProblemForm route={route} stop={stop} />
  if (section === 'entrega' && working && stop.kind === 'dropoff')
    return <DeliveryForm route={route} stop={stop} />
  if (section === 'recogida' && working && stop.kind === 'pickup')
    return <PickupForm route={route} stop={stop} />
  if (section === 'gasto' && route.date <= state.today)
    return <ExpenseForm route={route} routes={myExpenseRoutes(routes, state.today)} />
  if (section !== 'inicio' && section !== 'ruta')
    return (
      <Empty
        title="Esta acción ya no está disponible"
        description="Consulta tu jornada para seguir con la parada actual."
        action={<Button onClick={() => go(linkTo('inicio', route), true)}>Volver a mi jornada</Button>}
      />
    )
  return (
    <>
      {section === 'ruta' ? (
        <RoutePage route={route} van={vehicle.type === 'van'} open={open} />
      ) : (
        <Home route={route} vehicle={vehicle} open={open} />
      )}
      {viewed && (
        <StopDetail
          route={route}
          stop={viewed}
          action={detail?.action}
          close={() => setDetail(undefined)}
        />
      )}
    </>
  )
}

export function DriverPage() {
  const { state, session, path, params, profiles, go } = useApp()
  const driverId = session.driverId
  const routes = routesForDriver(state, driverId ?? '')
  const route = selectRoute(routes, state.today, params.get('ruta'))
  const section = sectionOf(path)
  const child = !tabs.some(([key]) => key === section)
  const back = section === 'servicios' ? 'cuenta' : section === 'gasto' ? 'gastos' : 'inicio'
  if (!driverId || !['truck', 'van'].includes(session.role))
    return (
      <Empty
        title="Selecciona un conductor"
        action={<Button onClick={profiles}>Cambiar perfil</Button>}
      />
    )
  return (
    <div className={'dr-app' + (child ? ' dr-subscreen' : '')}>
      <header className="dr-header">
        <div className="dr-header-inner">
          {child ? (
            <IconButton label="Volver" onClick={() => go(linkTo(back, route), true)}>
              <ArrowLeft />
            </IconButton>
          ) : (
            <span className="dr-mark">
              <Mark size={24} />
            </span>
          )}
          <h1>{sections[section]}</h1>
          <span className="dr-date">
            {child && ['recogida', 'entrega', 'incidencia'].includes(section) && route
              ? nextStop(route)?.orderId
              : dateLabel(state.today)}
          </span>
          {!child && (
            <button
              type="button"
              className="dr-profile"
              onClick={profiles}
              aria-label={'Cambiar perfil · ' + session.name}
            >
              <span>{session.name}</span>
              <Avatar name={session.name} size={34} />
            </button>
          )}
        </div>
      </header>
      <main
        className="dr-scroll"
        key={[driverId, section, route?.id, params.get('parada'), state.scenario].join('/')}
      >
        <Screen route={route} routes={routes} section={section} />
      </main>
      {!child && (
        <nav aria-label="Navegación del conductor" className="dr-nav">
          <div>
            {tabs.map(([key, label, Icon]) => (
              <button
                type="button"
                key={key}
                aria-current={section === key ? 'page' : undefined}
                onClick={() => go(linkTo(key, route))}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
