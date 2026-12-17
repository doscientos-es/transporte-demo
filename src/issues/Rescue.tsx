import { useState } from 'react'
import { ArrowRight, Check, ChevronDown, Clock3, MapPin, Truck, Wrench } from 'lucide-react'
import { useApp } from '@/core/app'
import { applyRescue, parking, rescueOptions } from '@/core/dispatch'
import { num, place, time } from '@/core/format'
import { mapRoute } from '@/core/maps'
import type { Route } from '@/core/model'
import { nextStop, requireItem, routeOrders, windowOf } from '@/core/planning'
import { RouteMap } from '@/geo'
import { Avatar, Button, Confirm, Empty, Panel, Status } from '@/ui'

export function Rescue({ route: r }: { route: Route }) {
  const { state: s, mutate, go, session, switchRole, path } = useApp()
  const [selected, select] = useState('')
  const [confirm, review] = useState(false)
  const [more, setMore] = useState(false)
  const options = rescueOptions(s, r)
  const best = options.find((x) => x.vehicle.id === selected) ?? options[0]
  const stop = nextStop(r)
  const vehicle = requireItem(s.vehicles, r.vehicleId)
  if (!stop) return <Empty title="Sin entregas pendientes" />
  if (!best)
    return (
      <Panel title="Relevo">
        <Empty
          title="No hay un equipo compatible libre"
          description="Revisa disponibilidad, permisos y documentación de la flota antes de volver a intentarlo."
          action={
            <Button onClick={() => go('/flota/' + vehicle.id)}>
              <Wrench />
              Revisar vehículo
            </Button>
          }
        />
      </Panel>
    )
  const { vehicle: v, driver, at, minutes, eta, plan } = best
  const original = stop.eta + r.delay
  const order = requireItem(s.orders, stop.orderId)
  const destination = place(order, stop)
  const window = windowOf(order, stop)
  const route = mapRoute(s, r)
  const delay = eta - original
  const pending = routeOrders(s, r, true)
  const trailer = s.vehicles.find((t) => t.id === plan.trailerId)
  const late = eta > window[1]
  const visible = options.slice(0, more ? options.length : 3)
  function save() {
    if (
      mutate((d) => applyRescue(d, r.id, v.id), 'Relevo publicado. Previsión del cliente actualizada.')
    )
      review(false)
  }
  return (
    <section className="panel rescue-panel">
      <div className="panel-title">
        <h2 className="section-title">Relevo en {at.city}</h2>
        <Status tone="red">{vehicle.plate} detenido</Status>
      </div>
      <div className="rescue-map">
        <RouteMap routes={[{ ...route, eta: undefined }]} />
      </div>
      <div className="rescue-body">
        <div className="rescue-eta">
          <div>
            <small>
              {stop.kind === 'pickup' ? 'Recogida' : 'Entrega'} en {destination.city}
            </small>
            <div>
              <del>{time(original)}</del>
              <ArrowRight size={17} />
              <strong>{time(eta)}</strong>
              <span>+{delay} min</span>
            </div>
          </div>
          <div>
            <small>Fin de la franja · {time(window[1])}</small>
            <Status tone={late ? 'amber' : 'green'}>
              {late ? eta - window[1] + ' min fuera de franja' : 'Dentro de la franja'}
            </Status>
          </div>
        </div>
        <div className="rescue-count">
          <strong>Equipos compatibles</strong>
          <span>{options.length} disponibles</span>
        </div>
        <fieldset aria-label="Equipo de relevo" className="rescue-choices">
          {visible.map((opt, n) => {
            const base = parking(s, opt.vehicle)
            return (
              <label
                key={opt.vehicle.id}
                aria-label={'Seleccionar ' + opt.vehicle.plate + ' con ' + opt.driver.name}
              >
                <input
                  type="radio"
                  name="equipo"
                  value={opt.vehicle.id}
                  checked={opt.vehicle.id === v.id}
                  onChange={() => select(opt.vehicle.id)}
                />
                <Avatar name={opt.driver.name} />
                <span>
                  <b>
                    {opt.vehicle.plate} · {opt.driver.name}
                  </b>
                  <small>
                    {base.city} · {num(opt.distance, 1)} km de aproximación
                  </small>
                </span>
                <span>
                  <b>{opt.minutes} min</b>
                  <small>{n === 0 ? 'Más rápido' : 'Hasta el relevo'}</small>
                </span>
              </label>
            )
          })}
        </fieldset>
        {options.length > 3 && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setMore(!more)
              if (more && !options.slice(0, 3).includes(best)) select('')
            }}
          >
            <ChevronDown size={14} />
            {more ? 'Ver menos' : 'Ver todos los equipos'}
          </button>
        )}
        <div className="rescue-explain">
          <span>
            <Clock3 />
            {minutes} min hasta retomar la marcha, con 25 min para el cambio.
          </span>
          <span>
            <Truck />
            {trailer
              ? (trailer.id === r.trailerId
                  ? 'Mantiene el semirremolque '
                  : 'Cambio de semirremolque a ') +
                trailer.plate +
                '. '
              : 'Carga y equipamiento compatibles. '}
            {pending.length} {pending.length === 1 ? 'expedición pendiente' : 'expediciones pendientes'}.
          </span>
          <span>
            <MapPin />
            {at.name} · {at.city} · {time(s.now + minutes)}
          </span>
        </div>
        {session.role === 'admin' ? (
          <Button variant="primary" onClick={() => switchRole('traffic', undefined, path)}>
            Abrir como tráfico <ArrowRight />
          </Button>
        ) : (
          <Button variant="primary" onClick={() => review(true)}>
            <Check />
            Asignar relevo
          </Button>
        )}
      </div>
      {confirm && (
        <Confirm
          title="Confirmar relevo"
          action="Reasignar y publicar"
          onClose={() => review(false)}
          onConfirm={save}
          description={
            <>
              {driver.name} recogerá la carga con <strong>{v.plate}</strong> en {at.city}. La ruta {r.id}{' '}
              pasará a su jornada y el cliente verá la nueva hora de llegada. El vehículo {vehicle.plate}{' '}
              seguirá fuera de servicio.
            </>
          }
        />
      )}
    </section>
  )
}
