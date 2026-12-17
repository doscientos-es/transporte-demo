import { useState } from 'react'
import {
  ArrowRight,
  Box,
  Clock3,
  Gauge,
  PackageCheck,
  Pause,
  Play,
  RotateCcw,
  Route,
  UsersRound,
  Wrench,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { profiles } from './access'
import { dateLabel, time } from '@/core/format'
import { Button, Modal } from '@/ui'
import type { Role } from '@/core/model'

export const scenarios: { name: string; label: string; role: Role; path: string; icon: typeof Box }[] = [
  {
    name: 'Del pedido al cobro',
    label: 'Barcelona → Madrid',
    role: 'client',
    path: '/portal/nueva?pedido=TR-2801',
    icon: PackageCheck,
  },
  {
    name: 'Veinte entregas',
    label: 'Reparto en Barcelona',
    role: 'van',
    path: '/conductor?ruta=R-202',
    icon: Box,
  },
  {
    name: 'Avería en la A-2',
    label: 'Relevo cerca de Zaragoza',
    role: 'traffic',
    path: '/incidencias/IN-104',
    icon: Wrench,
  },
  {
    name: 'Una vuelta con carga',
    label: 'Zaragoza → Barcelona',
    role: 'traffic',
    path: '/trafico?vista=retornos',
    icon: Route,
  },
  {
    name: 'El margen de Marea',
    label: 'Revisión de tarifas',
    role: 'director',
    path: '/informes?cliente=CL-02',
    icon: Gauge,
  },
  {
    name: 'Dos horas en el muelle',
    label: 'Recuperación de la espera',
    role: 'admin',
    path: '/facturacion?tab=esperas',
    icon: Clock3,
  },
]
export function Presentation({
  close,
  reset,
  running,
  toggle,
  step,
}: {
  close: () => void
  reset: (id: number) => void
  running: boolean
  toggle: () => void
  step: (mins: number) => void
}) {
  const { state: s, profiles: choose } = useApp()
  const [confirm, setConfirm] = useState<number>()
  const scene = confirm ? scenarios[confirm - 1] : null
  if (confirm !== undefined)
    return (
      <Modal title={scene ? scene.name : 'Restaurar datos'} onClose={() => setConfirm(undefined)}>
        <p className="muted">
          {scene
            ? 'Volverás al inicio de este recorrido como ' +
              profiles[scene.role].label.toLowerCase() +
              '.'
            : 'Volverás a la jornada inicial y a la selección de perfil.'}{' '}
          Se sustituirán los cambios, las firmas y los archivos de este navegador.
        </p>
        <div className="actions justify-end mt-5">
          <Button onClick={() => setConfirm(undefined)}>Cancelar</Button>
          <Button onClick={() => reset(confirm)} variant="primary">
            {scene ? 'Iniciar recorrido' : 'Restaurar datos'}
          </Button>
        </div>
      </Modal>
    )
  return (
    <Modal title="Presentación" onClose={close} wide>
      <div className="present-panel">
        <div className="present-clock">
          <div>
            <strong>{time(s.now)}</strong>
            <span>{dateLabel(s.today, true)}</span>
          </div>
          <div className="actions">
            <Button onClick={toggle} variant="primary">
              {running ? <Pause /> : <Play />}
              {running ? 'Pausar' : 'Reproducir'}
            </Button>
            <Button onClick={() => step(15)}>+15 min</Button>
            <Button onClick={() => step(60)}>+1 h</Button>
          </div>
        </div>
        <h2 className="section-title">Recorridos</h2>
        <div className="scene-choices">
          {scenarios.map(({ name, label, icon: Icon }, i) => (
            <button type="button" key={name} onClick={() => setConfirm(i + 1)}>
              <Icon />
              <span>
                <strong>{name}</strong>
                <small>{label}</small>
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
        <div className="actions">
          <Button
            onClick={() => {
              close()
              choose()
            }}
          >
            <UsersRound />
            Cambiar de perfil
          </Button>
          {s.scenario > 0 && (
            <Button onClick={() => setConfirm(s.scenario)}>
              <RotateCcw />
              Reiniciar recorrido
            </Button>
          )}
          <Button variant="ghost" onClick={() => setConfirm(0)}>
            <RotateCcw />
            Restaurar datos
          </Button>
        </div>
      </div>
    </Modal>
  )
}
