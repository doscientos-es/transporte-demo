import { WorkspaceShell } from '@doscientos/ui/workspace-shell'
import { SearchField } from '@doscientos/ui/search-field'
import {
  ArrowUpRight,
  Boxes,
  ChevronDown,
  ChevronsUpDown,
  CirclePlay,
  Clock3,
  Files,
  MapPin,
  Search,
  UsersRound,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useApp } from '@/core/app'
import { norm, time } from '@/core/format'
import { Avatar, Brand, Empty, Modal } from '@/ui'
import { documents } from '@/finance/library'
import { moduleOf, navigation, profiles } from './access'

export function Frame({
  children,
  search,
  playing,
}: {
  children: ReactNode
  search: () => void
  playing: boolean
}) {
  const { path, session, go, profiles: choose, present, state } = useApp()
  const profile = profiles[session.role]
  const links = navigation.filter((l) => l.roles.includes(session.role))
  const groups = Array.from(new Set(links.map((l) => l.group))).map((g) => ({
    id: g || 'base',
    label: g || undefined,
    items: links
      .filter((l) => l.group === g)
      .map((l) => {
        const count =
          l.id === 'bandeja'
            ? state.orders.filter((o) => o.status === 'request' && !o.archived).length
            : l.id === 'incidencias'
              ? state.incidents.filter((i) => i.status !== 'resolved').length
              : 0
        return {
          id: l.id,
          href: l.href,
          icon: (
            <>
              <l.icon strokeWidth={1.85} />
              {count > 0 && <span className={'nav-counter counter-' + l.id}>{count}</span>}
            </>
          ),
          label: l.label,
          mobileLabel: l.mobileLabel,
          active: l.id === moduleOf(path),
        }
      }),
  }))
  const clock = (
    <button
      type="button"
      className={'tr-clock ' + (playing ? 'playing' : '')}
      onClick={present}
      aria-label="Presentación y reloj"
    >
      <Clock3 size={16} />
      <span>{time(state.now)}</span>
      <ChevronDown size={14} />
    </button>
  )
  return (
    <div
      onClickCapture={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return
        const a = (e.target as Element).closest('a[href^="/"]')
        if (!a || a.getAttribute('target') || a.hasAttribute('download')) return
        const href = a.getAttribute('href')
        if (href) {
          e.preventDefault()
          go(href)
        }
      }}
    >
      <WorkspaceShell
        className="office"
        groups={groups}
        brand={
          <button
            type="button"
            className="tr-home"
            aria-label="Tramo · Inicio"
            onClick={() => go('/inicio')}
          >
            <Brand />
          </button>
        }
        onSearch={search}
        searchLabel="Buscar"
        searchShortcut="Ctrl K"
        mobileItemIds={
          session.role === 'admin'
            ? ['inicio', 'bandeja', 'gastos', 'facturacion']
            : ['inicio', 'trafico', 'expediciones', 'incidencias']
        }
        mobileHeaderActions={
          <div className="actions">
            {clock}
            <button type="button" aria-label="Cambiar de perfil" onClick={choose}>
              <Avatar name={session.name} size={36} />
            </button>
          </div>
        }
        sidebarFooter={
          <>
            <div className="tr-utilities">
              <button type="button" onClick={present}>
                <CirclePlay size={16} />
                Presentación
              </button>
              {clock}
            </div>
            <button type="button" className="tr-user" aria-label="Cambiar de perfil" onClick={choose}>
              <Avatar name={session.name} size={36} />
              <span>
                <strong>{session.name}</strong>
                <small>{profile.label}</small>
              </span>
              <ChevronsUpDown size={16} />
            </button>
          </>
        }
      >
        {children}
      </WorkspaceShell>
    </div>
  )
}
export function SearchDialog({ close }: { close: () => void }) {
  const { state: s, session, go, profiles: choose, present } = useApp()
  const [query, setQuery] = useState('')
  const words = norm(query).split(/\s+/).filter(Boolean)
  const links = navigation.filter((l) => l.roles.includes(session.role))
  const enabled = (id: string) => links.some((l) => l.id === id)
  const items: {
    label: string
    detail: string
    path: string
    icon: typeof Search
    action?: () => void
  }[] = [
    ...links.map((l) => ({
      label: l.label,
      detail: l.group || 'Operaciones',
      path: l.href,
      icon: l.icon,
    })),
    { label: 'Cambiar de perfil', detail: 'Cuenta', path: 'roles', icon: UsersRound, action: choose },
    {
      label: 'Presentación',
      detail: 'Reloj y recorridos',
      path: 'present',
      icon: CirclePlay,
      action: present,
    },
  ]
  if (words.length) {
    items.push(
      ...s.orders.map((o) => ({
        label: o.id + ' · ' + o.origin.city + ' → ' + o.destination.city,
        detail:
          (s.clients.find((c) => c.id === o.clientId)?.name ?? '') +
          ' · ' +
          o.goods +
          ' · ' +
          o.destination.street,
        path: '/expediciones/' + o.id,
        icon: Boxes,
      })),
    )
    for (const c of s.clients)
      items.push({
        label: c.name,
        detail: c.contact + ' · ' + c.id,
        path: '/clientes/' + c.id,
        icon: UsersRound,
      })
    for (const d of s.drivers)
      items.push({
        label: d.name,
        detail: d.id + ' · ' + (d.carrier || 'Conductor'),
        path: '/conductores/' + d.id,
        icon: UsersRound,
      })
    for (const v of s.vehicles)
      items.push({
        label: v.plate,
        detail: v.id + ' · ' + v.model,
        path: '/flota/' + v.id,
        icon: MapPin,
      })
    if (enabled('trafico'))
      for (const r of s.routes)
        items.push({
          label: r.id + ' · ' + r.name,
          detail: r.date,
          path: '/rutas/' + r.id,
          icon: MapPin,
        })
    for (const address of s.addresses)
      items.push({
        label: address.name + ' · ' + address.city,
        detail: address.street + ' · ' + address.dock,
        path: '/centros/' + address.id,
        icon: MapPin,
      })
    for (const i of s.incidents)
      items.push({
        label: i.id + ' · ' + i.type,
        detail: i.orderId,
        path: '/incidencias/' + i.id,
        icon: MapPin,
      })
    for (const d of documents(s, session))
      items.push({
        label: d.title + ' · ' + d.ref,
        detail: d.subtitle,
        path: '/documentos/' + d.id,
        icon: Files,
      })
  }
  const matches = items
    .filter((i) => words.every((w) => norm(i.label + ' ' + i.detail).includes(w)))
    .sort(
      (a, b) =>
        Number(norm(b.label).startsWith(norm(query))) - Number(norm(a.label).startsWith(norm(query))),
    )
    .slice(0, 40)
  function open(item: (typeof items)[number]) {
    close()
    if (item.action) item.action()
    else go(item.path)
  }
  return (
    <Modal title="Buscar y navegar" onClose={close}>
      <SearchField
        autoFocus
        aria-label="Búsqueda global"
        placeholder="Referencia, cliente, matrícula, dirección…"
        value={query}
        onChange={setQuery}
        onSubmit={() => {
          if (matches[0]) open(matches[0])
        }}
      />
      <div className="search-results">
        {matches.map((item) => (
          <button type="button" key={item.path} onClick={() => open(item)}>
            <item.icon size={17} />
            <span>
              <strong>{item.label}</strong>
              <small>{item.detail}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
        {!matches.length && (
          <Empty title="Sin resultados" description="Busca otra referencia o una parte del nombre." />
        )}
      </div>
    </Modal>
  )
}
