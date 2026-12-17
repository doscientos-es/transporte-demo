import { Minus, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from '@/ui'

export function Counter({
  label,
  description,
  value,
  onChange,
  min = 0,
  max,
}: {
  label: string
  description?: string
  value: number
  onChange: (value: number) => void
  min?: number
  max: number
}) {
  return (
    <div className="dr-counter">
      <div>
        <span className="dr-label">{label}</span>
        {description && <small className="muted">{description}</small>}
      </div>
      <div className="dr-counter-buttons">
        <IconButton
          label={'Reducir ' + label.toLowerCase()}
          onClick={() => onChange(Number.isNaN(value) ? min : value - 1)}
          disabled={value <= min}
        >
          <Minus />
        </IconButton>
        <input
          aria-label={label}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={Number.isNaN(value) ? '' : value}
          onChange={(e) => {
            const n = e.currentTarget.valueAsNumber
            onChange(Number.isNaN(n) ? n : Math.max(min, Math.min(max, Math.floor(n))))
          }}
        />
        <IconButton
          label={'Aumentar ' + label.toLowerCase()}
          onClick={() => onChange(Number.isNaN(value) ? min : value + 1)}
          disabled={value >= max}
        >
          <Plus />
        </IconButton>
      </div>
    </div>
  )
}

export function CheckLine({
  value,
  onChange,
  children,
}: {
  value: boolean
  onChange: (value: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="dr-check">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span>{children}</span>
    </label>
  )
}

export function FormAction({ children, error }: { children: ReactNode; error?: string }) {
  return (
    <div className="dr-form-end">
      {error && (
        <p role="alert" className="dr-error">
          {error}
        </p>
      )}
      <div className="dr-form-buttons">{children}</div>
    </div>
  )
}
