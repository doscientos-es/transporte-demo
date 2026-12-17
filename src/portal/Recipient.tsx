import { ArrowRight, Check, Clock3, MapPin, PackageCheck, TriangleAlert, Truck } from 'lucide-react'
import { RouteMap } from '@/geo'
import { Brand, Empty, Status } from '@/ui'
import type { recipientTracking } from './tracking'

type Tracking = NonNullable<ReturnType<typeof recipientTracking>>

function Milestones({ tracking }: { tracking: Tracking }) {
  const { step, origin, destination, map, confirmed, pickedUp } = tracking
  const steps = [
    { label: 'Envío confirmado', note: confirmed ?? origin, icon: PackageCheck },
    {
      label: step === 2 ? tracking.label : 'En ruta',
      note: step === 2 && !map ? '' : pickedUp ? 'Recogida · ' + pickedUp : 'Hacia ' + destination,
      icon: Truck,
    },
    {
      label: step === 3 ? 'Entregado' : 'Entrega',
      note: step === 3 ? tracking.when : destination,
      icon: MapPin,
    },
  ]
  return (
    <ol className="pt-track-log" aria-label="Progreso del envío">
      {steps.map(({ label, note, icon: Icon }, i) => {
        const complete = step > i + 1 || step === 3
        return (
          <li
            key={i}
            data-state={complete ? 'done' : step === i + 1 ? 'current' : 'next'}
            aria-current={step === i + 1 ? 'step' : undefined}
          >
            <span className="pt-track-dot">
              {complete ? <Check size={17} strokeWidth={2.5} /> : <Icon size={18} />}
            </span>
            <div>
              <strong>{label}</strong>
              {note && <span>{note}</span>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function Recipient({ tracking }: { tracking?: Tracking }) {
  return (
    <div className="pt-recipient">
      <header className="pt-track-head">
        <Brand />
        {tracking && (
          <span>
            Envío <strong>{tracking.id}</strong>
          </span>
        )}
      </header>
      {tracking ? (
        <main className={`pt-track-body${tracking.map ? '' : ' pt-no-track-map'}`}>
          <div className="pt-track-title">
            <div className="pt-track-state">
              <Status tone={tracking.tone}>{tracking.label}</Status>
              <span>
                {tracking.origin === tracking.destination ? (
                  'Reparto en ' + tracking.origin
                ) : (
                  <>
                    {tracking.origin}
                    <ArrowRight size={15} />
                    {tracking.destination}
                  </>
                )}
              </span>
            </div>
            <h1 aria-live="polite">
              {tracking.caption}
              <strong>{tracking.when}</strong>
            </h1>
            {tracking.window && (
              <p>
                <Clock3 size={15} /> Franja acordada · {tracking.window}
              </p>
            )}
            {tracking.message && (
              <div className="pt-alert">
                <TriangleAlert size={17} />
                {tracking.message}
              </div>
            )}
          </div>
          {tracking.map && (
            <div className="pt-track-map" aria-label="Recorrido estimado">
              <RouteMap routes={[tracking.map]} allowReplay={false} />
            </div>
          )}
          <Milestones tracking={tracking} />
        </main>
      ) : (
        <main>
          <Empty
            title="Seguimiento no disponible"
            description="Comprueba el enlace del envío o solicita uno nuevo al remitente."
          />
        </main>
      )}
    </div>
  )
}
