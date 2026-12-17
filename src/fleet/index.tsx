import { useApp } from '@/core/app'
import { Button, Empty } from '@/ui'
import { Profile } from './details'
import { Directory } from './directory'
import './fleet.css'

export function FleetPage() {
  const { state: s, path, go } = useApp()
  const [, area, id] = path.split('/')
  const fleet = area === 'flota'
  if (!id) return <Directory key={area} fleet={fleet} />
  const item = (fleet ? s.vehicles : s.drivers).find((i) => i.id === id)
  return item ? (
    <Profile key={item.id} item={item} />
  ) : (
    <Empty
      title="Esta ficha no está disponible"
      action={<Button onClick={() => go('/' + area)}>Volver al directorio</Button>}
    />
  )
}
