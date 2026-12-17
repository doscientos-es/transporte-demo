import { SignaturePad, type SignatureValue } from '@doscientos/ui/signature-pad'
import { AlertTriangle, Box, Camera, Check, ChevronDown, PackageCheck, PenLine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useApp } from '@/core/app'
import { num, remaining, time } from '@/core/format'
import { deliver, pickup } from '@/core/operations'
import { Button, Field, Notice } from '@/ui'
import { Barcode, Photos } from './attachments'
import { currentStop, stopData } from './duty'
import { CheckLine, Counter, FormAction } from './fields'
import { signaturePng } from './media'
import { linkTo, type StopProps } from './navigation'
import { codeMatches, deliveryProblem, enoughInk, makeProof, pendingPallets } from './proof'

function Goods({ route, stop }: StopProps) {
  const { state } = useApp()
  const { order, address } = stopData(state, route, stop)
  return (
    <div className="dr-manifest-title">
      <span className="dr-icon">
        <Box />
      </span>
      <div>
        <h2>{address.name}</h2>
        <p>
          {address.street} · {address.city}
        </p>
        <p>
          {order.goods} · {num(order.kg)} kg {order.pallets > 0 && '· ' + num(order.pallets) + ' palés'}
        </p>
      </div>
    </div>
  )
}

export function PickupForm({ route, stop }: StopProps) {
  const { state, mutate, go } = useApp()
  const { order } = stopData(state, route, stop)
  const [verified, setVerified] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (code && !codeMatches(order, code))
      return setError('Comprueba la etiqueta. No es la de este envío.')
    if (!verified) return setError('Confirma que has comprobado la carga antes de salir.')
    const saved = mutate((s) => {
      currentStop(s, route.driverId, route.id, stop.id)
      const message = [code && 'Etiqueta verificada · ' + order.id, note.trim()]
        .filter(Boolean)
        .join(' · ')
      pickup(s, route.id, stop.id, message)
    }, 'Recogida confirmada · ' + order.id)
    if (saved) go(linkTo('inicio', route), true)
  }

  return (
    <form className="dr-form" noValidate onSubmit={save} onChange={() => setError('')}>
      <div className="dr-form-section">
        <Goods route={route} stop={stop} />
        <div className="dr-facts">
          <div>
            <strong>{num(remaining(order))}</strong>
            <span>Bultos</span>
          </div>
          <div>
            <strong>{num(order.m3, 1)} m³</strong>
            <span>Volumen</span>
          </div>
          <div>
            <strong>{time(stop.arrivedAt ?? state.now)}</strong>
            <span>Llegada</span>
          </div>
        </div>
        {order.requirements.length > 0 && <Notice>{order.requirements.join(' · ')}</Notice>}
        <Barcode
          order={order}
          code={code}
          onChange={(c) => {
            setCode(c)
            setError('')
          }}
          onBusy={setBusy}
        />
        <Field label="Observaciones de recogida">
          <textarea
            rows={2}
            placeholder="Precinto, instrucciones del muelle…"
            value={note}
            maxLength={700}
            onChange={(e) => setNote(e.currentTarget.value)}
          />
        </Field>
        <CheckLine value={verified} onChange={setVerified}>
          He comprobado que la carga coincide con el albarán.
        </CheckLine>
        <button
          type="button"
          className="dr-link"
          onClick={() => go(linkTo('incidencia', route, stop, { motivo: 'Problema en la carga' }))}
        >
          <AlertTriangle />
          Hay una diferencia en la carga
        </button>
      </div>
      <FormAction error={error}>
        <Button type="submit" variant="primary" disabled={busy}>
          <PackageCheck />
          Confirmar recogida
        </Button>
      </FormAction>
    </form>
  )
}

export function DeliveryForm({ route, stop }: StopProps) {
  const { state, mutate, go } = useApp()
  const { order } = stopData(state, route, stop)
  const van = state.vehicles.find((v) => v.id === route.vehicleId)?.type === 'van'
  const expected = remaining(order)
  const pallets = pendingPallets(order)
  const [units, setUnits] = useState(expected)
  const [palletsOut, setOut] = useState(pallets)
  const [palletsIn, setIn] = useState(0)
  const [damage, setDamage] = useState(false)
  const [note, setNote] = useState('')
  const [receiver, setReceiver] = useState(order.destination.contact)
  const [photos, setPhotos] = useState<string[]>([])
  const [ink, setInk] = useState<SignatureValue | null>(null)
  const [barcode, setCode] = useState('')
  const [withPhoto, setWithPhoto] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [busyPhoto, setBusyPhoto] = useState(false)
  const [busyCode, setBusyCode] = useState(false)
  const [error, setError] = useState('')
  const partial = units < expected
  const reservation = damage || partial
  const photoAllowed = van && !reservation
  const photoMode = photoAllowed && withPhoto
  const busy = busyPhoto || busyCode

  function changed() {
    setError('')
    if (ink) setInk(null)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const input = {
      units,
      palletsOut,
      palletsIn,
      receiver,
      photos,
      damage,
      note,
      barcode,
      signature: !photoMode && ink && enoughInk(ink) ? signaturePng(ink) : '',
    }
    const issue = deliveryProblem(order, photoMode, input)
    if (issue) return setError(issue)
    const saved = mutate(
      (s) => {
        const active = currentStop(s, route.driverId, route.id, stop.id)
        const live = stopData(s, active.route, active.stop).order
        if (remaining(live) !== expected)
          throw new Error('Han cambiado los bultos pendientes. Vuelve a abrir la entrega.')
        deliver(s, route.id, stop.id, makeProof(s, live, active.route, input))
      },
      (reservation ? 'Entrega con reserva' : 'Entrega confirmada') + ' · ' + order.id,
    )
    if (saved) go(linkTo('inicio', route, undefined, { justificante: order.id }), true)
  }

  return (
    <form className="dr-form dr-delivery" noValidate onSubmit={save}>
      <div className="dr-form-section">
        <Goods route={route} stop={stop} />
        <Counter
          label="Bultos entregados"
          description={'De ' + num(expected) + ' previstos'}
          value={units}
          min={1}
          max={expected}
          onChange={(v) => {
            changed()
            setUnits(v)
          }}
        />
        {partial && (
          <Notice tone="amber">
            Entrega parcial.{' '}
            {expected - units === 1
              ? 'Queda un bulto pendiente.'
              : 'Quedan ' + num(expected - units) + ' bultos pendientes.'}
          </Notice>
        )}
        {pallets > 0 && (
          <div className="dr-pallets">
            <Counter
              label="Palés entregados"
              value={palletsOut}
              max={pallets}
              onChange={(v) => {
                changed()
                setOut(v)
                if (v < palletsIn) setIn(v)
              }}
            />
            <Counter
              label="Palés recuperados"
              value={palletsIn}
              max={palletsOut}
              onChange={(v) => {
                changed()
                setIn(v)
              }}
            />
            {palletsOut > palletsIn && (
              <p className="muted">Pendientes de devolución · {num(palletsOut - palletsIn)}</p>
            )}
          </div>
        )}
        <Barcode
          order={order}
          code={barcode}
          onChange={(code) => {
            changed()
            setCode(code)
          }}
          onBusy={setBusyCode}
        />
        <CheckLine
          value={damage}
          onChange={(v) => {
            changed()
            setDamage(v)
          }}
        >
          Hay mercancía dañada
        </CheckLine>
        {!reservation && !photoMode && (
          <button
            type="button"
            aria-expanded={expanded}
            className="dr-link dr-expand"
            onClick={() => setExpanded(!expanded)}
          >
            <Camera />
            {photos.length ? 'Fotos adjuntas · ' + photos.length : 'Añadir fotos o notas'}
            <ChevronDown className="dr-push" />
          </button>
        )}
        {(reservation || expanded || photoMode) && (
          <>
            <Field
              label={reservation ? 'Reserva de entrega' : 'Observaciones'}
              hint={reservation ? 'Se abrirá una incidencia para que Tráfico la revise.' : undefined}
            >
              <textarea
                maxLength={700}
                rows={2}
                value={note}
                onChange={(e) => {
                  changed()
                  setNote(e.currentTarget.value)
                }}
                placeholder={
                  reservation ? '¿Qué ha pasado con la mercancía?' : 'Añade una nota al justificante'
                }
              />
            </Field>
            {!photoMode && (
              <Photos
                reference={order.id}
                value={photos}
                onChange={(list) => {
                  changed()
                  setPhotos(list)
                }}
                onBusy={setBusyPhoto}
              />
            )}
          </>
        )}
      </div>
      <div className="dr-form-section">
        <Field label="Persona que recibe">
          <input
            value={receiver}
            maxLength={100}
            autoComplete="off"
            placeholder="Nombre y apellidos"
            onChange={(e) => {
              changed()
              setReceiver(e.currentTarget.value)
            }}
          />
        </Field>
        {photoAllowed && (
          <div className="dr-method">
            <Button
              aria-pressed={!withPhoto}
              disabled={busy}
              onClick={() => {
                setWithPhoto(false)
                setError('')
              }}
            >
              <PenLine />
              Firma
            </Button>
            <Button
              aria-pressed={withPhoto}
              disabled={busy}
              onClick={() => {
                setWithPhoto(true)
                setError('')
              }}
            >
              <Camera />
              Foto de entrega
            </Button>
          </div>
        )}
        {photoMode ? (
          <Photos
            label="Foto de entrega"
            reference={order.id}
            value={photos}
            onChange={(list) => {
              changed()
              setPhotos(list)
            }}
            onBusy={setBusyPhoto}
          />
        ) : (
          <>
            <SignaturePad
              value={ink}
              onChange={(v) => {
                setInk(v)
                setError('')
              }}
              label="Firma de recepción"
              description={
                'La firma confirma la recepción de ' +
                (Number.isFinite(units) ? num(units) : '—') +
                (units === 1 ? ' bulto' : ' bultos') +
                (reservation ? ' con las reservas indicadas.' : '.')
              }
              clearLabel="Borrar firma"
              emptyLabel="Firma aquí con el dedo"
              signedLabel="Firma registrada"
            />
          </>
        )}
      </div>
      <FormAction error={error}>
        <Button variant="primary" type="submit" disabled={busy}>
          <Check />
          {partial
            ? 'Confirmar entrega parcial'
            : damage
              ? 'Confirmar con reserva'
              : 'Confirmar entrega'}
        </Button>
      </FormAction>
    </form>
  )
}
