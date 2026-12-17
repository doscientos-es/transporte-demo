import { useMemo, useRef, useState } from 'react'
import { Camera, Check, ChevronDown, ImagePlus, ScanBarcode, X } from 'lucide-react'
import type { Order } from '@/core/model'
import { Button, Field, IconButton } from '@/ui'
import { labelCanvas, scanLabel, scanPhoto } from './barcode'
import { packageImage, photoCanvas } from './media'
import { codeMatches } from './proof'

type PhotosProps = {
  value: string[]
  onChange: (images: string[]) => void
  onBusy: (busy: boolean) => void
  reference?: string
  max?: number
  label?: string
}

export function Photos({ value, onChange, onBusy, reference, max = 3, label = 'Fotos' }: PhotosProps) {
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [large, setLarge] = useState<number>()
  const full = value.length >= max

  async function add(input: HTMLInputElement) {
    const files = [...(input.files ?? [])]
    input.value = ''
    if (!files.length) return
    setBusy(true)
    onBusy(true)
    setError('')
    const draft = [...value]
    for (const file of files.slice(0, max - value.length)) {
      try {
        draft.push((await photoCanvas(file)).toDataURL('image/jpeg', 0.78))
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo preparar la foto.')
      }
    }
    if (files.length > max - value.length)
      setError('Se han adjuntado las primeras fotos hasta el límite de ' + max + '.')
    onChange(draft)
    setBusy(false)
    onBusy(false)
  }

  return (
    <section className="dr-stack dr-photos" aria-label={label}>
      <div className="dr-label">
        {label}
        {max > 1 && (
          <span className="muted">
            {value.length} de {max}
          </span>
        )}
      </div>
      {!full && (
        <div className="dr-two">
          <Button disabled={busy} onClick={() => camera.current?.click()}>
            <Camera />
            Hacer foto
          </Button>
          <Button disabled={busy} onClick={() => gallery.current?.click()}>
            <ImagePlus />
            Adjuntar
          </Button>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            aria-label="Cámara para la foto"
            onChange={(e) => void add(e.currentTarget)}
          />
          <input
            ref={gallery}
            type="file"
            multiple={max > 1}
            accept="image/*"
            hidden
            aria-label="Adjuntar imagen"
            onChange={(e) => void add(e.currentTarget)}
          />
        </div>
      )}
      {!full && reference && (
        <button
          className="dr-link"
          type="button"
          disabled={busy}
          onClick={() => {
            const image = packageImage(reference)
            setError('')
            if (value.includes(image)) {
              setLarge(value.indexOf(image))
              return
            }
            onChange([...value, image])
          }}
        >
          Usar imagen del bulto
        </button>
      )}
      {busy && <output>Preparando imagen…</output>}
      {!!value.length && (
        <div className="dr-strip">
          {value.map((src, i) => (
            <div className="dr-thumb" key={i}>
              <button
                type="button"
                aria-label={'Ver imagen ' + (i + 1)}
                aria-expanded={large === i}
                onClick={() => setLarge(large === i ? undefined : i)}
              >
                <img src={src} alt={'Imagen adjunta ' + (i + 1)} />
              </button>
              <IconButton
                label={'Quitar imagen ' + (i + 1)}
                disabled={busy}
                onClick={() => {
                  onChange(value.filter((_, index) => index !== i))
                  setLarge(undefined)
                  setError('')
                }}
              >
                <X />
              </IconButton>
            </div>
          ))}
        </div>
      )}
      {large !== undefined && value[large] && (
        <button
          type="button"
          aria-label="Cerrar imagen ampliada"
          className="dr-large-img"
          onClick={() => setLarge(undefined)}
        >
          <img src={value[large]} alt="Imagen adjunta ampliada" />
        </button>
      )}
      {error && (
        <p className="dr-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export function Barcode({
  order,
  code,
  onChange,
  onBusy,
}: {
  order: Order
  code: string
  onChange: (value: string) => void
  onBusy: (value: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const label = useMemo(() => labelCanvas(order.id), [order.id])
  const match = codeMatches(order, code)

  function setCode(result: string) {
    onChange(result)
    setError(
      result ? '' : 'No se reconoce la etiqueta. Encuadra las barras en horizontal o escribe el código.',
    )
    if (codeMatches(order, result)) setOpen(false)
  }

  async function scan(file: File | undefined) {
    if (!file) return
    setBusy(true)
    onBusy(true)
    try {
      setCode(await scanPhoto(await photoCanvas(file, 1800)))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo leer la imagen.')
    } finally {
      onBusy(false)
      setBusy(false)
    }
  }

  return (
    <div className="dr-stack">
      <Button
        className={'dr-scan ' + (match ? 'dr-scan-ok' : '')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {match ? <Check /> : <ScanBarcode />}
        {match ? 'Verificado · ' + order.id : 'Escanear etiqueta'}
        <ChevronDown className="dr-push" />
      </Button>
      {open && (
        <div className="dr-scanner dr-stack">
          <div className="dr-label-image">
            <img src={label.toDataURL()} alt={'Etiqueta de ' + order.id} />
            <span>{order.id}</span>
          </div>
          <div className="dr-two">
            <Button onClick={() => setCode(scanLabel(label))} disabled={busy}>
              <ScanBarcode />
              Leer etiqueta
            </Button>
            <Button onClick={() => input.current?.click()} disabled={busy}>
              <Camera />
              Cámara
            </Button>
            <input
              hidden
              ref={input}
              type="file"
              accept="image/*"
              capture="environment"
              aria-label="Escanear con la cámara"
              onChange={(e) => {
                void scan(e.currentTarget.files?.[0])
                e.currentTarget.value = ''
              }}
            />
          </div>
          <Field
            label="Código manual"
            error={error || (code && !match ? 'El código no coincide con ' + order.id + '.' : '')}
          >
            <input
              autoComplete="off"
              disabled={busy}
              maxLength={70}
              value={code}
              placeholder={order.id}
              onChange={(e) => {
                setError('')
                onChange(e.currentTarget.value)
              }}
            />
          </Field>
          {busy && <output>Leyendo código…</output>}
        </div>
      )}
    </div>
  )
}
