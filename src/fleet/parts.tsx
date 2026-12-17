import { Boxes, CalendarClock, Truck, Van } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '@/core/app'
import { dateLabel, dayDiff, kindLabel, time } from '@/core/format'
import type { Driver, Route, Vehicle, VehicleType } from '@/core/model'
import { routeLabels } from '@/core/planning'
import { Avatar, Status, type Tone } from '@/ui'
import { availability, baseName, isVehicle, resourceState, type Resource } from './domain'

export function useAccess() {
  const { session } = useApp()
  return {
    money: session.role === 'admin' || session.role === 'director',
    planning: session.role === 'director' || session.role === 'traffic',
  }
}

export function StateLabel({ item }: { item: Resource }) {
  const { state: s } = useApp()
  const [label, tone] = availability[resourceState(s, item)]
  return <Status tone={tone}>{label}</Status>
}

export function AssetLabel({ item }: { item: Vehicle }) {
  const icons = { truck: Truck, rigid: Truck, van: Van, trailer: Boxes }
  const Icon = icons[item.type]
  return (
    <span className="rf-identity">
      <span className={'rf-unit rf-' + item.type}>
        <Icon aria-hidden="true" size={18} />
      </span>
      <span>
        <strong>{item.plate}</strong>
        <small>{item.model}</small>
      </span>
    </span>
  )
}
export function PersonLabel({ item }: { item: Driver }) {
  return (
    <span className="rf-identity">
      <Avatar name={item.name} size={34} />
      <span>
        <strong>{item.name}</strong>
        <small>{item.carrier ?? 'Tramo Logística'}</small>
      </span>
    </span>
  )
}
export function RenewalLabel({ date }: { date: string }) {
  const { state: s } = useApp()
  const remaining = dayDiff(date, s.today)
  return (
    <span className={!date || remaining < 0 ? 'rf-bad' : remaining <= 30 ? 'rf-warn' : ''}>
      {(!date || remaining <= 30) && <CalendarClock size={14} aria-hidden="true" />}{' '}
      {date ? dateLabel(date, true) : 'Pendiente'}
    </span>
  )
}
export function Pair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
export function Tiny({ children }: { children: ReactNode }) {
  return <p className="rf-tiny">{children}</p>
}
export const routeTone: Record<Route['status'], Tone> = {
  draft: 'neutral',
  published: 'blue',
  active: 'green',
  blocked: 'red',
  done: 'neutral',
}
export function TripLabel({ route: r }: { route: Route }) {
  return <Status tone={routeTone[r.status]}>{routeLabels[r.status]}</Status>
}

export function MobileItem({ item }: { item: Resource }) {
  const { state: s } = useApp()
  return (
    <span className="rf-mobile">
      {isVehicle(item) ? <AssetLabel item={item} /> : <PersonLabel item={item} />}
      <span className="rf-spread">
        <span className="muted">
          {isVehicle(item) ? kindLabel[item.type] : 'Permiso ' + item.license} · {baseName(s, item.base)}
        </span>
        <StateLabel item={item} />
      </span>
    </span>
  )
}
export function routeTime(r: Route) {
  return time(r.startedAt ?? r.start) + '–' + time(r.endedAt ?? r.end + r.delay)
}
export function planningPath(item: Resource) {
  return '/trafico?vista=pendientes&' + (isVehicle(item) ? 'vehiculo' : 'conductor') + '=' + item.id
}
export function driverDestination(types: VehicleType | undefined) {
  return types === 'van' ? 'van' : 'truck'
}
