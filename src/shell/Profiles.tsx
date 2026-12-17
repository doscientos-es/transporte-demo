import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  Calculator,
  ChevronRight,
  PanelTop,
  Route,
  Truck,
  Van,
  X,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { Brand, IconButton } from '@/ui'
import { profiles, asProfile } from './access'
import type { Role } from '@/core/model'
import { FreightScene } from './Scene'
const icons = {
  director: BriefcaseBusiness,
  traffic: Route,
  admin: Calculator,
  truck: Truck,
  van: Van,
  client: Building2,
}
export function Profiles({ onClose }: { onClose?: () => void }) {
  const { state, switchRole, present } = useApp()
  return (
    <main className="profiles">
      <div className="profile-wrap">
        <div className="profile-art">
          <Brand />
          <FreightScene />
          <div className="profile-preview">
            <span>
              <Truck size={18} />
              {state.routes.filter((r) => r.status === 'active' && r.date === state.today).length} en
              ruta
            </span>
            <span>
              {state.orders.filter((o) => o.date === state.today && o.status === 'delivered').length}{' '}
              entregas completadas
            </span>
          </div>
        </div>
        <section className="chooser">
          <div className="chooser-top">
            <Brand />
            {onClose && (
              <IconButton label="Volver" onClick={onClose}>
                <X />
              </IconButton>
            )}
          </div>
          <div className="chooser-list">
            <h1>Elige tu perfil</h1>
            <div className="role-list">
              {(Object.keys(profiles) as Role[]).map((role) => {
                const Icon = icons[role]
                const profile = asProfile(state, role)
                return (
                  <button
                    key={role}
                    type="button"
                    className={'role-choice role-' + role}
                    onClick={() => switchRole(role)}
                  >
                    <span className="role-icon">
                      <Icon size={22} strokeWidth={1.85} />
                    </span>
                    <span className="role-body">
                      <strong>{profiles[role].label}</strong>
                      <span>{profile.name}</span>
                    </span>
                    <ChevronRight className="choice-arrow" size={18} />
                    <ArrowRight className="choice-active" size={18} />
                  </button>
                )
              })}
            </div>
          </div>
          <button type="button" className="present-entry" onClick={present}>
            <PanelTop size={16} />
            Presentación
          </button>
        </section>
      </div>
    </main>
  )
}
