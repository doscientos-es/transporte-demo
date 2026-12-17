import type { ReactNode } from 'react'
import { ArrowUpRight, Copy } from 'lucide-react'
import { useApp } from '@/core/app'
import { Button, Empty, IconButton } from '@/ui'
import { useBack } from '@/orders/shared'

export function useLinks() {
  const { go, params, path } = useApp()
  const { detail, back } = useBack()
  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    next.delete('pagina')
    go(path + (next.size ? '?' + next.toString() : ''))
  }
  return { go, detail, back, update }
}

export function Missing({ center = false }: { center?: boolean }) {
  const { go } = useApp()
  return (
    <div className="panel">
      <Empty
        title={center ? 'No se encuentra el centro' : 'No se encuentra el cliente'}
        action={
          <Button onClick={() => go(center ? '/centros' : '/clientes')}>
            {center ? 'Ver centros' : 'Ver clientes'}
          </Button>
        }
      />
    </div>
  )
}

export function CopyValue({
  label,
  value,
  children,
}: {
  label: string
  value: string
  children?: ReactNode
}) {
  const { notify } = useApp()
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      notify('Copiado al portapapeles', 'success')
    } catch {
      notify(
        'El navegador no ha permitido copiar. Selecciona el valor para copiarlo manualmente.',
        'info',
      )
    }
  }
  return (
    <span className="crm-copy">
      {children}
      <span>{value || '—'}</span>
      {value && (
        <IconButton label={'Copiar ' + label} onClick={() => void copy()}>
          <Copy size={14} />
        </IconButton>
      )}
    </span>
  )
}

export function Definition({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="crm-fields">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Jump({ to, children }: { to: string; children: ReactNode }) {
  const { go, detail } = useLinks()
  return (
    <button type="button" className="crm-link" onClick={() => go(detail(to))}>
      {children}
      <ArrowUpRight size={14} />
    </button>
  )
}
