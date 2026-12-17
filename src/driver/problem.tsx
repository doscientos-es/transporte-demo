import { useState, type FormEvent } from 'react'
import { AlertTriangle, Ban, Clock3, House, ShieldAlert, Truck, UserRoundX } from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, time } from '@/core/format'
import { arrive, reasons, report, type Report } from '@/core/operations'
import { Button, Field, Notice } from '@/ui'
import { Photos } from './attachments'
import { ownRoute, pending, stopData } from './duty'
import { FormAction } from './fields'
import { linkTo, type StopProps } from './navigation'

const outcomes = {
  retry: ['Reintentar al final de la ruta', 'La parada se moverá al final. Se conservará este intento.'],
  fail: [
    'Registrar intento fallido',
    'La mercancía queda pendiente de instrucciones de Tráfico. Podrás continuar con la ruta.',
  ],
  reschedule: ['Reprogramar', 'El envío vuelve a Tráfico para asignarle una ruta en la fecha elegida.'],
  return: [
    'Devolver a origen',
    'Quedará registrada la devolución y se cancelarán las siguientes paradas del envío.',
  ],
  delay: ['Actualizar hora prevista', 'La nueva previsión se aplicará a las paradas pendientes.'],
  breakdown: [
    'Inmovilizar vehículo',
    'Se detendrá la ruta y el vehículo quedará fuera de servicio hasta que Tráfico lo revise.',
  ],
  notify: ['Avisar a Tráfico', 'Se añadirá una incidencia al envío. La ruta seguirá disponible.'],
} as const

const nextActions: Record<string, Report['action'][]> = {
  'Destinatario ausente': ['retry', 'reschedule', 'fail', 'return'],
  'Dirección incorrecta': ['notify', 'reschedule', 'fail', 'retry'],
  Avería: ['breakdown'],
  'Retraso por tráfico': ['delay', 'notify'],
  'Acceso restringido': ['notify', 'retry', 'reschedule', 'fail'],
  'Mercancía dañada': ['notify', 'return', 'fail'],
  'Falta de bultos': ['notify', 'fail'],
  'Rechazo de mercancía': ['return', 'fail', 'notify'],
  'Problema en la carga': ['notify', 'delay', 'reschedule', 'fail'],
  'Espera en muelle': ['notify', 'delay'],
  Reprogramación: ['reschedule', 'retry'],
  Devolución: ['return'],
  'Otra incidencia': ['notify', 'reschedule', 'delay'],
}

const quick: Record<string, typeof Truck> = {
  'Destinatario ausente': UserRoundX,
  'Acceso restringido': House,
  Avería: Truck,
  'Retraso por tráfico': Clock3,
  'Espera en muelle': Clock3,
  'Mercancía dañada': ShieldAlert,
  'Problema en la carga': Ban,
}

const usualNotes: Record<string, string> = {
  'Destinatario ausente': 'Nadie ha atendido en la dirección indicada.',
  'Acceso restringido': 'No he podido acceder al punto indicado.',
  Reprogramación: 'El destinatario solicita otra fecha de entrega.',
  'Rechazo de mercancía': 'El destinatario ha rechazado el envío.',
  'Espera en muelle': 'Pendiente de que el muelle quede disponible.',
  'Retraso por tráfico': 'Tráfico lento en el trayecto.',
  'Dirección incorrecta': 'La dirección de la orden no coincide con el lugar de entrega.',
}

export function ProblemForm({ route, stop }: StopProps) {
  const { state, params, go, mutate } = useApp()
  const { order, address } = stopData(state, route, stop)
  const isPickup = stop.kind === 'pickup'
  const isPublished = route.status === 'published'
  const shortlist = isPublished
    ? ['Avería', 'Retraso por tráfico']
    : isPickup
      ? ['Espera en muelle', 'Problema en la carga', 'Retraso por tráfico', 'Avería']
      : ['Destinatario ausente', 'Mercancía dañada', 'Retraso por tráfico', 'Avería']
  const choices = reasons.filter(
    (reason) =>
      reason !== 'Entrega parcial' &&
      (isPublished
        ? ['Avería', 'Retraso por tráfico', 'Otra incidencia'].includes(reason)
        : isPickup
          ? !['Destinatario ausente', 'Rechazo de mercancía', 'Devolución'].includes(reason)
          : reason !== 'Problema en la carga'),
  )
  const from = params.get('motivo') ?? ''
  const initial = choices.includes(from) ? from : ''
  const [type, setType] = useState(initial)
  const [note, setNote] = useState(usualNotes[initial] ?? '')
  const [action, setAction] = useState<Report['action']>()
  const [photos, setPhotos] = useState<string[]>([])
  const [delay, setDelay] = useState('30')
  const [date, setDate] = useState(addDays(state.today, 1))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const available = (nextActions[type] ?? ['notify']).filter(
    (a) => !isPickup || (a !== 'retry' && a !== 'return'),
  )
  const result = action ?? available[0]
  const destructive = ['fail', 'return', 'breakdown'].includes(result)

  function updateType(value: string) {
    setType(value)
    if (!note || note === usualNotes[type]) setNote(usualNotes[value] ?? '')
    setAction(undefined)
    setConfirm(false)
    setError('')
  }

  function send(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!type) return setError('Elige el motivo de la incidencia.')
    if (!note.trim()) return setError('Anota qué ha pasado para que Tráfico pueda intervenir.')
    if (result === 'reschedule' && (!date || date <= state.today))
      return setError('Indica una fecha posterior a hoy.')
    if (
      result === 'delay' &&
      (!Number.isInteger(Number(delay)) || Number(delay) < 1 || Number(delay) > 720)
    )
      return setError('Indica entre 1 y 720 minutos de retraso.')
    if (destructive && !confirm) {
      setConfirm(true)
      return
    }
    const saved = mutate(
      (s) => {
        const live = ownRoute(s, route.driverId, route.id)
        if (
          !['active', 'published'].includes(live.status) ||
          live.date !== s.today ||
          live.stops.find(pending)?.id !== stop.id ||
          s.orders.find((o) => o.id === order.id)?.routeId !== route.id
        )
          throw new Error('Esta parada ha cambiado. Consulta la ruta actualizada.')
        if (type === 'Destinatario ausente' && stop.arrivedAt == null) arrive(s, route.id, stop.id)
        report(s, {
          orderId: order.id,
          stopId: stop.id,
          type,
          text: note.trim(),
          photos,
          action: result,
          delay: result === 'delay' ? Number(delay) : undefined,
          date: result === 'reschedule' ? date : undefined,
        })
      },
      result === 'retry'
        ? 'Reintento añadido al final de la ruta'
        : result === 'reschedule'
          ? 'Envío reprogramado'
          : 'Incidencia registrada en Tráfico',
    )
    if (saved) go(linkTo('inicio', route), true)
  }

  return (
    <form
      className="dr-form"
      onSubmit={send}
      noValidate
      onChange={() => {
        setError('')
        setConfirm(false)
      }}
    >
      <div className="dr-form-section">
        <div>
          <h2>{address.name}</h2>
          <p className="muted">
            {address.street} · {address.city}
          </p>
        </div>
        <div className="dr-reasons">
          {shortlist.map((reason) => {
            const Icon = quick[reason]
            return (
              <Button key={reason} aria-pressed={reason === type} onClick={() => updateType(reason)}>
                <Icon />
                {reason}
              </Button>
            )
          })}
        </div>
        <Field label="Motivo">
          <select value={type} onChange={(e) => updateType(e.currentTarget.value)}>
            <option value="">Selecciona un motivo</option>
            {choices.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </select>
        </Field>
        {type && (
          <>
            {available.length > 1 && (
              <Field label="Qué hacemos con el envío">
                <select
                  value={result}
                  onChange={(e) => setAction(e.currentTarget.value as Report['action'])}
                >
                  {available.map((a) => (
                    <option key={a} value={a}>
                      {outcomes[a][0]}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {result === 'delay' && (
              <Field
                label="Retraso en minutos"
                hint={
                  'Llegada prevista · ' +
                  time(Math.max(stop.eta + route.delay, state.now) + (Number(delay) || 0))
                }
              >
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="720"
                  value={delay}
                  onChange={(e) => setDelay(e.currentTarget.value)}
                />
              </Field>
            )}
            {result === 'reschedule' && (
              <Field label="Nueva fecha">
                <input
                  type="date"
                  min={addDays(state.today, 1)}
                  value={date}
                  onChange={(e) => setDate(e.currentTarget.value)}
                />
              </Field>
            )}
            <Notice tone={destructive ? 'amber' : 'blue'}>{outcomes[result][1]}</Notice>
            {(type === 'Mercancía dañada' || type === 'Falta de bultos') &&
              !isPickup &&
              stop.arrivedAt != null && (
                <button
                  className="dr-link"
                  type="button"
                  onClick={() => go(linkTo('entrega', route, stop))}
                >
                  Si el destinatario acepta parte, registrar entrega con reserva
                </button>
              )}
          </>
        )}
        <Field label="Nota para Tráfico">
          <textarea
            value={note}
            rows={3}
            maxLength={700}
            placeholder="Explica qué ha ocurrido…"
            onChange={(e) => setNote(e.currentTarget.value)}
          />
        </Field>
        <Photos reference={order.id} value={photos} onChange={setPhotos} onBusy={setBusy} />
      </div>
      <FormAction error={error}>
        {confirm && <Button onClick={() => setConfirm(false)}>Cancelar</Button>}
        <Button variant={confirm ? 'danger' : 'primary'} type="submit" disabled={busy}>
          <AlertTriangle />
          {confirm ? 'Confirmar · ' : ''}
          {!type ? 'Registrar incidencia' : outcomes[result][0]}
        </Button>
      </FormAction>
    </form>
  )
}
