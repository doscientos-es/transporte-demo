import { Button as Action } from '@doscientos/ui/button'
import { IconButton as Icon } from '@doscientos/ui/icon-button'
import { ResponsiveDialog } from '@doscientos/ui/responsive-dialog'
import { AlertCircle, ArrowLeft, ChevronRight, Inbox, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '@/core/app'

type Control = {
  onClick?: () => void
  children: ReactNode
  disabled?: boolean
  className?: string
  title?: string
  'aria-label'?: string
  'aria-expanded'?: boolean
  'aria-pressed'?: boolean
}
export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  className = '',
  type = 'button',
  ...rest
}: Control & {
  variant?: 'secondary' | 'primary' | 'danger' | 'ghost'
  type?: 'button' | 'submit' | 'reset'
}) {
  const look = (
    { secondary: 'outline', primary: 'default', danger: 'destructive', ghost: 'ghost' } as const
  )[variant]
  return (
    <Action
      type={type}
      onPress={onClick}
      variant={look}
      isDisabled={disabled}
      className={'tr-btn tr-' + variant + ' ' + className}
      {...rest}
    >
      {children}
    </Action>
  )
}

export function IconButton({
  label,
  children,
  onClick,
  disabled,
  className = '',
  ...rest
}: Control & { label: string }) {
  return (
    <Icon
      label={label}
      onPress={onClick}
      isDisabled={disabled}
      variant="ghost"
      className={'tr-icon ' + className}
      {...rest}
    >
      {children}
    </Icon>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  back?: string
}) {
  const { go } = useApp()
  return (
    <header className="page-head">
      <div className="flex items-start gap-2 min-w-0">
        {back && (
          <IconButton label="Volver" onClick={() => go(back)}>
            <ArrowLeft />
          </IconButton>
        )}
        <div className="min-w-0">
          <h1>{title}</h1>
          {subtitle && <div className="page-subtitle">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  )
}
export type Tone = 'neutral' | 'blue' | 'green' | 'amber' | 'red'
export function Status({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={'tr-status tone-' + tone}>{children}</span>
}
export function Empty({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="tr-empty">
      <Inbox size={24} />
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <ResponsiveDialog
      open
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
      title={title}
      size={wide ? 'lg' : 'md'}
      className={'tr-modal' + (wide ? ' tr-wide' : '')}
      closeLabel="Cerrar"
      expandLabel="Ampliar"
      peekHeight="90dvh"
    >
      <div className="tr-modal-body">{children}</div>
    </ResponsiveDialog>
  )
}
export function Confirm({
  title,
  onClose,
  description,
  action,
  onConfirm,
  danger = false,
}: {
  title: string
  description: ReactNode
  action: string
  onClose: () => void
  onConfirm: () => void
  danger?: boolean
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="leading-relaxed muted">{description}</div>
      <div className="actions justify-end mt-5">
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </Modal>
  )
}
export function Field({
  label,
  hint,
  children,
  error,
}: {
  label: string
  children: ReactNode
  hint?: string
  error?: string
}) {
  return (
    <label className="tr-field">
      <span>{label}</span>
      {children}
      {error ? (
        <small className="field-error" role="alert">
          <AlertCircle size={14} />
          {error}
        </small>
      ) : hint ? (
        <small>{hint}</small>
      ) : null}
    </label>
  )
}
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
  const color = Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0) % 6
  return (
    <span
      aria-hidden="true"
      className={'tr-avatar avatar-' + color}
      style={{ width: size, height: size, fontSize: size * 0.355 }}
    >
      {initials}
    </span>
  )
}
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 42 38" width={(size * 42) / 38} height={size} fill="none" aria-hidden="true">
      <path d="M7.8 2H41L35.8 12H2.6L7.8 2Z" fill="currentColor" />
      <path d="M13.8 15H26.5L15.5 36H2.8L13.8 15Z" fill="currentColor" />
      <path d="M30 15H34.3L23.3 36H19L30 15Z" fill="currentColor" />
    </svg>
  )
}
export function Brand() {
  return (
    <span className="tr-brand">
      <Mark size={29} />
      Tramo
    </span>
  )
}

export function Row({
  title,
  info,
  icon,
  end,
  onClick,
}: {
  title: ReactNode
  info?: ReactNode
  icon?: ReactNode
  end?: ReactNode
  onClick?: () => void
}) {
  const content = (
    <>
      {icon}
      <span className="tr-row-label">
        <strong>{title}</strong>
        {info && <span>{info}</span>}
      </span>
      {end}
      {onClick && <ChevronRight size={15} className="muted shrink-0" />}
    </>
  )
  return onClick ? (
    <button type="button" className="tr-row" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="tr-row">{content}</div>
  )
}
export function Panel({
  title,
  action,
  children,
  className = '',
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={'panel ' + className}>
      <div className="panel-title">
        <h2 className="section-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export function Tabs<T extends string>({
  items,
  active,
  onChange,
  label = 'Vista',
}: {
  items: readonly (readonly [T, ReactNode])[]
  active: T
  onChange: (k: T) => void
  label?: string
}) {
  return (
    <div role="group" aria-label={label} className="tr-tabs">
      {items.map(([id, text]) => (
        <button type="button" key={id} onClick={() => onChange(id)} aria-pressed={id === active}>
          {text}
        </button>
      ))}
    </div>
  )
}
export function Notice({
  children,
  tone = 'blue',
  onClose,
}: {
  children: ReactNode
  tone?: Tone
  onClose?: () => void
}) {
  return (
    <div className={'tr-notice tone-' + tone}>
      <AlertCircle size={17} />
      <div className="min-w-0 flex-1">{children}</div>
      {onClose && (
        <IconButton label="Cerrar" onClick={onClose}>
          <X />
        </IconButton>
      )}
    </div>
  )
}
