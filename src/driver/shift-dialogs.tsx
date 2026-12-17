import { AlertTriangle, Check, ClipboardCheck, Coffee, Flag, Warehouse } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useApp } from '@/core/app'
import { num, time } from '@/core/format'
import type { Route, Shift } from '@/core/model'
import { Button, Field, Modal, Notice } from '@/ui'
import {
  breakMinutes,
  duration,
  endDuty,
  finishBreak,
  inspectionItems,
  markDockReady,
  ongoingBreak,
  pending,
  startBreak,
  startDuty,
  validOdometer,
} from './duty'
import { CheckLine } from './fields'
import { linkTo, type StopProps } from './navigation'

type Close = { close: () => void }

export function Inspection({ route, close }: { route: Route } & Close) {
  const { state, mutate, go } = useApp()
  const vehicle = state.vehicles.find((v) => v.id === route.vehicleId)
  const trailer = state.vehicles.find((v) => v.id === route.trailerId)
  const next = route.stops.find(pending)
  const [odo, setOdo] = useState(String(vehicle?.odometer ?? ''))
  const [items, setItems] = useState<string[]>([])
  const [error, setError] = useState('')
  const invalid = !odo || !validOdometer(Number(odo), vehicle?.odometer ?? 0)
  function start(e: FormEvent) {
    e.preventDefault()
    if (invalid) return setError('Comprueba el kilometraje.')
    if (items.length !== inspectionItems.length)
      return setError('Falta comprobar algún punto de la revisión.')
    if (
      mutate(
        (s) => startDuty(s, route.driverId, route.id, Number(odo), items),
        'Jornada iniciada y revisión guardada',
      )
    )
      close()
  }
  return (
    <Modal title="Revisar vehículo" onClose={close}>
      <form className="dr-dialog" noValidate onChange={() => setError('')} onSubmit={start}>
        <div>
          <h3>
            {vehicle?.plate} · {vehicle?.model}
          </h3>
          {trailer && <p className="muted">Semirremolque · {trailer.plate}</p>}
        </div>
        <Field
          label="Kilometraje inicial"
          hint={'Última lectura · ' + num(vehicle?.odometer ?? 0) + ' km'}
          error={invalid ? 'Indica la lectura actual en kilómetros.' : undefined}
        >
          <input
            value={odo}
            inputMode="numeric"
            maxLength={7}
            onChange={(e) => setOdo(e.currentTarget.value)}
          />
        </Field>
        <fieldset className="dr-stack dr-checks">
          <legend>
            Inspección de salida · {items.length}/{inspectionItems.length}
          </legend>
          {inspectionItems.map((item) => (
            <CheckLine
              key={item}
              value={items.includes(item)}
              onChange={(selected) =>
                setItems((v) => (selected ? [...v, item] : v.filter((i) => i !== item)))
              }
            >
              {item}
            </CheckLine>
          ))}
        </fieldset>
        {next && (
          <button
            type="button"
            className="dr-link"
            onClick={() => go(linkTo('incidencia', route, next, { motivo: 'Avería' }))}
          >
            <AlertTriangle />
            El vehículo no puede salir
          </button>
        )}
        {error && (
          <p className="dr-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary">
          <ClipboardCheck />
          Iniciar jornada
        </Button>
      </form>
    </Modal>
  )
}

export function EndShift({ shift, close }: { shift: Shift } & Close) {
  const { state, mutate } = useApp()
  const vehicle = state.vehicles.find((v) => v.id === shift.vehicleId)
  const min = Math.max(vehicle?.odometer ?? 0, shift.odometer)
  const [odo, setOdo] = useState(String(min))
  const valid = !!odo && validOdometer(Number(odo), min)
  const blocked = state.routes.some(
    (r) => r.date === state.today && r.driverId === shift.driverId && r.status === 'active',
  )
  const later = state.routes.some(
    (r) => r.date === state.today && r.driverId === shift.driverId && r.status === 'published',
  )
  return (
    <Modal title="Finalizar jornada" onClose={close}>
      <form
        className="dr-dialog"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (
            valid &&
            !blocked &&
            mutate((s) => endDuty(s, shift.driverId, Number(odo)), 'Jornada finalizada')
          )
            close()
        }}
      >
        <div className="dr-facts">
          <div>
            <strong>{time(shift.start)}</strong>
            <span>Inicio</span>
          </div>
          <div>
            <strong>{time(state.now)}</strong>
            <span>Fin</span>
          </div>
          <div>
            <strong>{duration(breakMinutes(shift, state.now))}</strong>
            <span>Pausas</span>
          </div>
        </div>
        {blocked ? (
          <Notice tone="amber">
            Hay una ruta en curso. Completa o reprograma las paradas pendientes antes de cerrar.
          </Notice>
        ) : (
          <>
            {later && (
              <Notice tone="amber">
                Tienes otra ruta prevista para hoy. Al cerrar tendrás que volver a revisar el vehículo
                antes de salir.
              </Notice>
            )}
            <Field
              label="Kilometraje final"
              error={!valid ? 'La última lectura es ' + num(min) + ' km.' : undefined}
              hint={'Lectura inicial · ' + num(shift.odometer) + ' km'}
            >
              <input
                inputMode="numeric"
                maxLength={7}
                value={odo}
                onChange={(e) => setOdo(e.currentTarget.value)}
              />
            </Field>
            {valid && (
              <p>
                <strong>{num(Number(odo) - shift.odometer)} km</strong> registrados con {vehicle?.plate}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={!valid}>
              <Flag />
              Guardar y finalizar
            </Button>
          </>
        )}
        <Button onClick={close}>Volver</Button>
      </form>
    </Modal>
  )
}

function TimeControl({
  value,
  min,
  onChange,
  options,
  label,
}: {
  value: string
  min: number
  onChange: (v: string) => void
  options: number[]
  label: string
}) {
  const valid =
    value !== '' && Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= 1440
  return (
    <div className="dr-stack">
      <Field label={label} error={valid ? undefined : 'Indica entre ' + min + ' y 1.440 minutos.'}>
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={1440}
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
        />
      </Field>
      <div className="dr-presets">
        {options.map((n) => (
          <Button
            key={n}
            disabled={n < min}
            aria-pressed={value === String(n)}
            onClick={() => onChange(String(n))}
          >
            {n} min
          </Button>
        ))}
      </div>
    </div>
  )
}

export function PauseDialog({ shift, close }: { shift: Shift } & Close) {
  const { state, mutate } = useApp()
  const pause = ongoingBreak(shift)
  const elapsed = pause ? state.now - pause.start : 0
  const [minutes, setMinutes] = useState(String(elapsed || 45))
  const end = (pause?.start ?? state.now) + Number(minutes)
  const min = Math.max(elapsed, 1)
  return (
    <Modal title={pause ? 'Finalizar pausa' : 'Hacer una pausa'} onClose={close}>
      <form
        className="dr-dialog"
        onSubmit={(e) => {
          e.preventDefault()
          const done = pause
            ? mutate(
                (s) => finishBreak(s, shift.driverId, Number(minutes)),
                'Pausa de ' + duration(Number(minutes)) + ' registrada',
              )
            : mutate((s) => startBreak(s, shift.driverId), 'Pausa iniciada')
          if (done) close()
        }}
      >
        {pause ? (
          <>
            <p>
              En pausa desde las <strong>{time(pause.start)}</strong>
            </p>
            <TimeControl
              label="Duración total (min)"
              value={minutes}
              min={min}
              onChange={setMinutes}
              options={[15, 30, 45]}
            />
            <Button type="submit" variant="primary" disabled={!minutes || Number(minutes) < min}>
              <Coffee />
              Reanudar a las {time(end)}
            </Button>
          </>
        ) : (
          <>
            <p>
              Con el vehículo estacionado, registra el inicio a las <strong>{time(state.now)}</strong>.
              Podrás indicar la duración al reanudar.
            </p>
            <Button type="submit" variant="primary">
              <Coffee />
              Iniciar pausa
            </Button>
          </>
        )}
      </form>
    </Modal>
  )
}

export function DockDialog({ route, stop, close }: StopProps & Close) {
  const { state, mutate } = useApp()
  const arrival = stop.arrivedAt ?? state.now
  const elapsed = Math.max(0, state.now - arrival)
  const [minutes, setMinutes] = useState(String(elapsed))
  return (
    <Modal title="Espera en muelle" onClose={close}>
      <form
        className="dr-dialog"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            mutate(
              (s) => markDockReady(s, route.driverId, route.id, stop.id, Number(minutes)),
              'Hora de muelle registrada',
            )
          )
            close()
        }}
      >
        <div className="dr-line">
          <Warehouse />
          Llegada a las {time(arrival)}
        </div>
        <TimeControl
          label="Espera hasta disponer de muelle (min)"
          value={minutes}
          min={elapsed}
          onChange={setMinutes}
          options={[0, 30, 60, 90]}
        />
        <p className="muted">
          La espera constará en el envío al terminar la parada. El tiempo de trabajo en muelle se
          registra aparte.
        </p>
        <Button variant="primary" type="submit" disabled={!minutes || Number(minutes) < elapsed}>
          <Check />
          Muelle disponible a las {time(arrival + Number(minutes))}
        </Button>
      </form>
    </Modal>
  )
}
