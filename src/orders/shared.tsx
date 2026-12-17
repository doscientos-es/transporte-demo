import { AutocompleteCombobox } from '@doscientos/ui/combobox'
import { useApp } from '@/core/app'
import { addressMatch } from '@/core/orders'
import { Status, type Tone } from '@/ui'
import { statusLabel } from '@/core/format'
import type { Address, Order, OrderStatus, State } from '@/core/model'
import './orders.css'

export function Pick<T extends { id: string }>({
  items,
  value,
  label,
  onChange,
  describe,
  placeholder,
}: {
  items: T[]
  value: string
  label: string
  onChange: (item: T) => void
  describe: (item: T) => string
  placeholder?: string
}) {
  return (
    <div className="tr-pick">
      <AutocompleteCombobox
        label={label}
        items={items}
        getItemKey={(item) => item.id}
        getItemLabel={describe}
        value={value || null}
        placeholder={placeholder ?? 'Escribe para buscar'}
        emptyState="Sin coincidencias"
        onChange={(_, item) => {
          if (item) onChange(item)
        }}
      />
    </div>
  )
}
export function ClientPick({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { state: s } = useApp()
  return (
    <Pick
      label="Cliente"
      items={s.clients.filter((c) => !c.archived)}
      value={value}
      describe={(c) => c.name}
      onChange={(c) => onChange(c.id)}
    />
  )
}
export function AddressPick({
  value,
  preferred,
  label,
  onChange,
}: {
  value: Address
  preferred: string[]
  label: string
  onChange: (a: Address) => void
}) {
  const { state: s } = useApp()
  const items = s.addresses
    .slice()
    .sort((a, b) => Number(preferred.includes(b.id)) - Number(preferred.includes(a.id)))
  return (
    <Pick
      label={label}
      items={items}
      value={value.id}
      describe={(a) => a.city + ' · ' + a.name + ' · ' + a.street}
      onChange={(a) => onChange({ ...a })}
    />
  )
}
export function withLocality(s: State, old: Address, city: string) {
  const match = addressMatch(s, city)
  return {
    ...old,
    city,
    lat: match?.lat ?? old.lat,
    lng: match?.lng ?? old.lng,
    country: match?.country ?? 'ES',
  }
}
export const stageTone: Record<OrderStatus, Tone> = {
  request: 'amber',
  quoted: 'blue',
  accepted: 'amber',
  assigned: 'neutral',
  published: 'blue',
  transit: 'blue',
  delivered: 'green',
  partial: 'amber',
  failed: 'red',
  returned: 'red',
  cancelled: 'neutral',
}
export function Stage({ order }: { order: Order }) {
  return <Status tone={stageTone[order.status]}>{statusLabel[order.status]}</Status>
}
export const journey = (order: Order) =>
  order.origin.city === order.destination.city
    ? order.destination.street
    : order.origin.city + ' → ' + order.destination.city
export function useBack() {
  const { path, params } = useApp()
  const href = path + (params.size ? '?' + params : '')
  const back = params.get('volver') ?? ''
  return {
    back: (fallback: string) =>
      /^\/(?!\/)/.test(back) && !back.includes('\\') && back.split('?')[0] !== path ? back : fallback,
    detail: (to: string) => to + (to.includes('?') ? '&' : '?') + 'volver=' + encodeURIComponent(href),
  }
}
