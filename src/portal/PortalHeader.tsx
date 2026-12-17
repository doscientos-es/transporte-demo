import { useState } from 'react'
import {
  Building2,
  ChevronDown,
  ClipboardCheck,
  FileText,
  Monitor,
  Package,
  ReceiptText,
  Users,
} from 'lucide-react'
import { useApp } from '@/core/app'
import { Avatar, Brand, Modal, Row } from '@/ui'
import { clientOrders } from './tracking'
import './header.css'

const destinations = [
  { id: 'envios', label: 'Envíos', icon: Package },
  { id: 'presupuestos', label: 'Presupuestos', icon: FileText },
  { id: 'justificantes', label: 'Justificantes', icon: ClipboardCheck },
  { id: 'facturas', label: 'Facturas', icon: ReceiptText },
] as const

export function portalView(path: string, params: URLSearchParams) {
  const [, screen, key] = path.split('/')
  if (screen === 'facturacion' || (screen === 'documentos' && key === 'factura')) return 'facturas'
  if (screen === 'presupuestos' || (screen === 'documentos' && key === 'presupuesto'))
    return 'presupuestos'
  if (screen === 'documentos') return 'justificantes'
  if (key) return 'envios'
  return destinations.find((d) => d.id === params.get('vista'))?.id ?? 'envios'
}

export function PortalHeader() {
  const { state, path, params, session, go, profiles, present, switchRole } = useApp()
  const [account, setAccount] = useState(false)
  const client = state.clients.find((c) => c.id === session.clientId)
  const orders = clientOrders(state, session)
  const pending = orders.filter((o) => !o.archived && o.status === 'quoted').length
  const active = portalView(path, params)
  const ref = path.split('/').at(-1)
  const current = orders.find((o) => o.id === ref)
  if (session.role !== 'client' || !client) return null
  return (
    <header className="pt-header no-print">
      <div>
        <button
          type="button"
          className="pt-logo"
          onClick={() => go('/portal')}
          aria-label="Tramo, mis envíos"
        >
          <Brand />
        </button>
        <nav className="pt-nav" aria-label="Portal del cliente">
          {destinations.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              aria-current={active === id ? 'page' : undefined}
              onClick={() => go(id === 'envios' ? '/portal' : '/portal?vista=' + id)}
            >
              <Icon size={17} strokeWidth={1.9} />
              <span>{label}</span>
              {id === 'presupuestos' && pending > 0 && (
                <strong aria-label={pending + ' por aceptar'}>{pending}</strong>
              )}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="pt-account"
          aria-label={'Cambiar perfil · ' + client.name}
          aria-expanded={account}
          onClick={() => setAccount(true)}
        >
          <Avatar name={client.name} size={32} />
          <span>{client.name}</span>
          <ChevronDown size={16} />
        </button>
      </div>
      {account && (
        <Modal title={client.name} onClose={() => setAccount(false)}>
          <div className="pt-profile">
            <Row
              icon={<Avatar name={client.contact} size={38} />}
              title={client.contact}
              info={client.email}
            />
            {current && (
              <Row
                icon={<Building2 size={18} />}
                title="Ver en oficina"
                info={current.id}
                onClick={() => {
                  setAccount(false)
                  switchRole('admin', undefined, '/expediciones/' + current.id)
                }}
              />
            )}
            <Row
              icon={<Users size={18} />}
              title="Cambiar perfil"
              onClick={() => {
                setAccount(false)
                profiles()
              }}
            />
            <Row
              icon={<Monitor size={18} />}
              title="Presentación"
              onClick={() => {
                setAccount(false)
                present()
              }}
            />
          </div>
        </Modal>
      )}
    </header>
  )
}
