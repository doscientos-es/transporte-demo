import { useState } from 'react'
import { Check, Copy, ExternalLink, FileText, MapPin, Phone } from 'lucide-react'
import { useApp } from '@/core/app'
import { documentAllowed } from '@/finance/library'
import { event, num, time } from '@/core/format'
import { nextStop } from '@/core/planning'
import { Button, Field, Modal, Notice } from '@/ui'
import { ownRoute, stopData } from './duty'
import { docLink, linkTo, type StopProps } from './navigation'
import { outcomeText } from './routes'

type Action = 'contact' | 'navigate' | 'handover'
export function StopDetail({
  route,
  stop,
  action,
  close,
}: StopProps & { action?: Action; close: () => void }) {
  const { state, go, mutate, notify, session, path, params } = useApp()
  const { order, address: target, eta, window } = stopData(state, route, stop)
  const [dialog, setDialog] = useState(action)
  const address = dialog === 'handover' && route.rescuePoint ? route.rescuePoint : target
  const [note, setNote] = useState('')
  const [result, setResult] = useState('Confirma la recepción')
  const current = nextStop(route)?.id === stop.id
  const destination = address.lat + ',' + address.lng
  const stopName = stop.kind === 'pickup' ? 'Recogida' : 'Entrega'
  const document = (type: string) => go(docLink(type, order.id, path + '?' + params))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address.street + ', ' + address.city)
      notify('Dirección copiada')
    } catch {
      notify('Selecciona el texto de la dirección para copiarlo.', 'info')
    }
  }
  function contact() {
    if (
      mutate((s) => {
        const r = ownRoute(s, route.driverId, route.id)
        const target = s.orders.find((o) => o.id === order.id)
        if (!target || !r.stops.some((st) => st.id === stop.id))
          throw new Error('Esta parada ha cambiado.')
        target.events.push(
          event(
            s,
            'Contacto con ' +
              address.contact +
              ' · ' +
              result +
              (note.trim() ? ' · ' + note.trim() : ''),
            session.name,
            true,
          ),
        )
      }, 'Contacto anotado en el envío')
    )
      close()
  }
  return (
    <Modal
      title={
        dialog === 'contact'
          ? 'Contactar'
          : dialog === 'handover'
            ? 'Punto de relevo'
            : dialog === 'navigate'
              ? 'Navegar'
              : stopName + ' · ' + order.id
      }
      onClose={close}
    >
      <div className="dr-dialog">
        <div>
          <h2>{address.name}</h2>
          <p>
            {address.street} · {address.city}
          </p>
        </div>
        {dialog === 'contact' ? (
          <>
            <div className="dr-line">
              <Phone />
              <strong>{address.contact}</strong> · {address.phone}
            </div>
            <p className="muted">Anota el resultado del contacto con la parada.</p>
            <Field label="Resultado">
              <select value={result} onChange={(e) => setResult(e.currentTarget.value)}>
                <option>Confirma la recepción</option>
                <option>Confirma la recogida</option>
                <option>No responde</option>
                <option>Solicita otro horario</option>
                <option>Confirma el acceso</option>
              </select>
            </Field>
            <Field label="Nota para Tráfico">
              <textarea
                value={note}
                rows={2}
                placeholder="Instrucciones adicionales"
                maxLength={500}
                onChange={(e) => setNote(e.currentTarget.value)}
              />
            </Field>
            <Button variant="primary" onClick={contact}>
              <Check />
              Registrar contacto
            </Button>
            {current &&
              stop.kind === 'dropoff' &&
              result === 'Solicita otro horario' &&
              route.status === 'active' && (
                <Button
                  onClick={() => go(linkTo('incidencia', route, stop, { motivo: 'Reprogramación' }))}
                >
                  Reprogramar entrega
                </Button>
              )}
          </>
        ) : dialog === 'navigate' || dialog === 'handover' ? (
          <>
            {dialog === 'handover' && <p>Recibe la carga antes de continuar hacia {target.city}.</p>}
            <p>
              {address.dock} · {address.access}
            </p>
            <Notice>
              Abre la navegación con el vehículo estacionado. Solo se compartirán las coordenadas del
              destino. Comprueba las restricciones del vehículo.
            </Notice>
            <a
              className="dr-open-maps"
              href={
                'https://www.google.com/maps/dir/?api=1&destination=' +
                encodeURIComponent(destination) +
                '&travelmode=driving'
              }
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            >
              <ExternalLink />
              Abrir Google Maps
            </a>
            <Button onClick={() => void copy()}>
              <Copy />
              Copiar dirección
            </Button>
          </>
        ) : (
          <>
            <div className="dr-two">
              <Button onClick={() => setDialog('navigate')}>
                <MapPin />
                Navegar
              </Button>
              <Button onClick={() => setDialog('contact')}>
                <Phone />
                Contactar
              </Button>
            </div>
            <dl className="dr-info">
              <div>
                <dt>Hora acordada</dt>
                <dd>
                  {time(window[0])}–{time(window[1])}
                </dd>
              </div>
              <div>
                <dt>{stop.arrivedAt != null ? 'Llegada' : 'Previsión'}</dt>
                <dd>{time(eta)}</dd>
              </div>
              {stop.outcome && (
                <div>
                  <dt>Estado</dt>
                  <dd>
                    {outcomeText[stop.outcome]} · {time(stop.completedAt ?? eta)}
                  </dd>
                </div>
              )}
              <div>
                <dt>Mercancía</dt>
                <dd>{order.goods}</dd>
              </div>
              <div>
                <dt>Carga prevista</dt>
                <dd>
                  {num(order.units)} bultos · {num(order.kg)} kg
                </dd>
              </div>
              {order.pallets > 0 && (
                <div>
                  <dt>Palés</dt>
                  <dd>{num(order.pallets)}</dd>
                </div>
              )}
              {!!address.dock && (
                <div>
                  <dt>Acceso</dt>
                  <dd>{address.dock}</dd>
                </div>
              )}
              {!!address.hours && (
                <div>
                  <dt>Horario</dt>
                  <dd>{address.hours}</dd>
                </div>
              )}
            </dl>
            {address.access && <Notice>{address.access}</Notice>}
            {order.requirements.length > 0 && <p>{order.requirements.join(' · ')}</p>}
            {order.notes && <p>{order.notes}</p>}
            {stop.note && <p>{stop.note}</p>}
            {state.incidents
              .filter((i) => i.driverId === route.driverId && i.stopId === stop.id)
              .map((i) => (
                <Notice tone="amber" key={i.id}>
                  <strong>{i.type}</strong> · {i.text}
                </Notice>
              ))}
            {documentAllowed(state, session, 'albaran', order.id) && (
              <Button onClick={() => document('albaran')}>
                <FileText />
                Abrir albarán
              </Button>
            )}
            {order.proofs.some((p) => p.driverId === route.driverId) && (
              <Button onClick={() => document('pod')}>
                <FileText />
                Ver justificante
              </Button>
            )}
            {current && path !== '/conductor' && (
              <Button variant="primary" onClick={() => go(linkTo('inicio', route))}>
                Volver a la jornada
              </Button>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
