import { IconButton } from '@doscientos/ui/icon-button'
import {
  Check,
  CircleAlert,
  Clock3,
  Crosshair,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Truck,
  Van,
  Warehouse,
  X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useAtlas } from './atlas'
import { fit, screen, type Camera, type Size } from './camera'
import { project } from './geometry'
import { paint } from './paint'
import { loadDetails } from './roads'
import { cluster, path, progress, trace, tracesKey, vehicle, type Pin, type Trace } from './trace'
import type { MapRoute, RouteMapProps } from './types'
import { useCamera } from './use-camera'
import './map.css'

const descriptions = {
  active: 'En ruta',
  planned: 'Planificada',
  incident: 'Con incidencia',
  late: 'Con retraso',
  done: 'Finalizada',
}

function color(route: MapRoute, selected: boolean) {
  if (route.status === 'incident') return 'var(--map-alert)'
  if (route.status === 'late') return 'var(--map-late)'
  if (route.status === 'done') return 'var(--map-done)'
  if (selected) return 'var(--map-route)'
  const hash = [...route.id].reduce((n, c) => n + c.charCodeAt(0), 0)
  return ['var(--map-route)', '#167f9d', '#745bc9', '#1d77c5'][hash % 4]
}

function description(pin: Pin) {
  const { route, stop } = pin
  if (stop == null)
    return [
      route.label,
      route.vehicle,
      descriptions[route.status ?? 'active'],
      route.eta && 'Llegada ' + route.eta,
    ]
      .filter(Boolean)
      .join(' · ')
  const s = route.stops[stop]
  const kind = s.kind === 'pickup' ? 'Recogida' : s.kind === 'hub' ? 'Centro' : 'Entrega'
  return [
    kind + (pin.number ? ' ' + pin.number : ''),
    s.label,
    s.eta,
    s.incident ? 'Con incidencia' : s.done ? 'Completada' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

type Layout = { camera: Camera; size: Size }
function RouteLine({
  route,
  line,
  selected,
  camera,
  size,
  fraction,
  dim,
  interactive,
}: Layout & {
  route: MapRoute
  line: Trace
  selected: boolean
  fraction: number
  dim: boolean
  interactive: boolean
}) {
  if (!line.traced || line.points.length < 2) return null
  const { point, index } = vehicle(line, route, fraction)
  const past = path([...line.points.slice(0, index), point], camera, size)
  const future = path([point, ...line.points.slice(index)], camera, size)
  const ink = color(route, selected)
  const width = selected ? 4.4 : 3.2
  return (
    <g opacity={dim ? 0.38 : 1}>
      <path d={past + future} stroke="#fff" strokeWidth={width + 3} />
      {interactive && (
        <path
          d={past + future}
          data-route-id={route.id}
          stroke="transparent"
          strokeWidth={14}
          className="tr-map-hit"
        />
      )}
      <path d={past} stroke={route.status === 'done' ? ink : 'var(--map-past)'} strokeWidth={width} />
      <path
        d={future}
        stroke={ink}
        strokeWidth={width}
        strokeDasharray={route.status === 'planned' ? '7 6' : undefined}
      />
    </g>
  )
}

function PinFace({
  pin,
  count,
  selected,
  target,
  overview,
}: {
  pin: Pin
  count: number
  selected: boolean
  target?: Pin
  overview: boolean
}) {
  const { route, angle, stop: index } = pin
  const s = index == null ? undefined : route.stops[index]
  const Vehicle = route.vehicleType === 'van' ? Van : Truck
  const hub = s?.kind === 'hub' || pin.number === 0
  const picked = s?.kind === 'pickup'
  const pinColor = s
    ? s.incident
      ? 'var(--map-alert)'
      : s.done
        ? 'var(--map-done)'
        : picked
          ? 'var(--ink)'
          : 'var(--map-route)'
    : color(route, selected)
  return (
    <span
      className={`tr-map-face ${s ? 'is-stop' : 'is-vehicle'} ${picked || hub ? 'is-pickup' : ''} ${selected ? 'is-chosen' : ''}`}
      style={{ backgroundColor: pinColor }}
    >
      {s ? (
        hub ? (
          <Warehouse size={14} />
        ) : overview && s.incident ? (
          <CircleAlert size={14} />
        ) : (
          pin.number
        )
      ) : (
        <Vehicle size={17} strokeWidth={2.2} />
      )}
      {!s && (
        <span className="tr-map-bearing" style={{ transform: `rotate(${angle}deg)`, color: pinColor }} />
      )}
      {target?.number && !s ? (
        <span className="tr-map-count is-next">{target.number}</span>
      ) : count > 1 ? (
        <span className="tr-map-count">{s ? '+' + (count - 1) : count}</span>
      ) : s?.incident && !overview ? (
        <span className="tr-map-count is-issue">!</span>
      ) : s?.done && selected ? (
        <span className="tr-map-count is-complete">
          <Check size={10} strokeWidth={3} />
        </span>
      ) : null}
    </span>
  )
}

type Replay = { id: string; at: number; playing: boolean }

function Surface({
  routes,
  selectedId,
  focusId,
  selectedStop,
  onSelect,
  onStop,
  compact,
  allowReplay = true,
  full,
  toggle,
}: RouteMapProps & { full: boolean; toggle: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [detail, setDetail] = useState(false)
  const [popup, setPopup] = useState<Pin[]>([])
  const [localId, setLocalId] = useState<string>()
  const [replay, setReplay] = useState<Replay>()
  const key = tracesKey(routes)
  const lines = useMemo(
    () => new Map(routes.map((route) => [route.id, trace(route.stops, detail)])),
    [routes, detail],
  )
  const active =
    routes.find((r) => r.id === (selectedId ?? localId)) ??
    routes.find((r) => r.id === focusId) ??
    (routes.length === 1 ? routes[0] : undefined)
  const nearby =
    compact && !full && active && active.stops.length > 7 && selectedStop != null && selectedStop >= 0
  const bounds = useMemo(() => {
    if (nearby && active && selectedStop != null) {
      const points = active.stops.slice(Math.max(0, selectedStop - 2), selectedStop + 3).map(project)
      const line = lines.get(active.id)
      if (line) points.push(vehicle(line, active, progress(active)).point)
      return points
    }
    return lines.get(focusId ?? '')?.points ?? [...lines.values()].flatMap((l) => l.points)
  }, [focusId, lines, nearby, active, selectedStop])
  const { region, size, camera, events, reset, adjust, update, moved } = useCamera(
    bounds,
    full,
    key + (focusId ?? '') + (nearby ? selectedStop : ''),
    () => setPopup((old) => (old.length ? [] : old)),
    onSelect,
  )
  const atlas = useAtlas(camera, size)
  const focused = active && selectedStop != null ? active.stops[selectedStop] : undefined
  const small = !full && (compact || size.height < 255 || size.width < 430)
  const canPlay =
    allowReplay &&
    active &&
    progress(active) > 0 &&
    lines.get(active.id)?.traced &&
    active.stops.length > 1
  const playback = replay && replay.id === active?.id && canPlay ? replay : undefined
  const wantDetail = camera.scale > 27500
  const note = useMemo(() => {
    if (
      !active?.eta ||
      active.stops.length > 3 ||
      active.status === 'planned' ||
      active.status === 'done'
    )
      return
    const line = lines.get(active.id)
    if (!line?.points.length) return
    const p = screen(vehicle(line, active, progress(active)).point, camera, size)
    const width = size.width > 615 && active.vehicle ? 141 : 68
    if (p.x < width / 2 + 6 || p.x > size.width - width / 2 - 57 || p.y < 0 || p.y > size.height) return
    const y = p.y < 71 ? p.y + 39 : p.y - 39
    return { x: p.x, y, width }
  }, [active, lines, camera, size])

  useEffect(() => {
    if (!wantDetail || detail) return
    let alive = true
    loadDetails().then(() => {
      if (alive) setDetail(true)
    })
    return () => {
      alive = false
    }
  }, [wantDetail, detail])

  useEffect(() => {
    if (!playback?.playing) return
    const id = window.setInterval(() => {
      setReplay((old) => {
        if (!old || !old.playing) return old
        const at = Math.min(1, old.at + 1 / 300)
        return { ...old, at, playing: at < 1 }
      })
    }, 40)
    return () => window.clearInterval(id)
  }, [playback?.playing])

  const lastFocus = useRef<string>('')
  useEffect(() => {
    const identity = active?.id + '/' + selectedStop
    if (identity === lastFocus.current) return
    lastFocus.current = identity
    if (!focused || !moved) return
    const pos = screen(project(focused), camera, size)
    if (pos.x < 30 || pos.x > size.width - 55 || pos.y < 25 || pos.y > size.height - 25) {
      update((c) => ({ ...c, ...project(focused) }))
    }
  }, [selectedStop, active?.id, focused, moved, camera, size, update])

  const pins: Pin[] = []
  function add(pin: Pin) {
    if (pin.x > size.width - 68 && pin.y < (moved ? 202 : 157)) return
    if (pin.x > size.width - 152 && pin.y > size.height - 29) return
    if (pin.x >= 14 && pin.x <= size.width - 14 && pin.y >= 15 && pin.y <= size.height - 14)
      pins.push(pin)
  }
  function fraction(route: MapRoute) {
    return progress(route) * (playback?.id === route.id ? playback.at : 1)
  }
  for (const route of routes) {
    const line = lines.get(route.id)!
    if (!line.points.length) continue
    const pos = vehicle(line, route, fraction(route))
    const showStops = route === active || routes.length === 1
    if (
      route.vehicle ||
      route.status === 'active' ||
      route.status === 'late' ||
      route.status === 'incident' ||
      playback?.id === route.id
    ) {
      add({ ...screen(pos.point, camera, size), route, angle: pos.angle })
    }
    const seen = new Set<string>()
    route.stops.forEach((s, i) => {
      const hub = s.kind === 'hub' || s.number === 0
      if (!showStops && !hub && !s.incident && route.vehicle) return
      const k = `${s.lat},${s.lng}`
      if (seen.has(k) && hub && i !== selectedStop) return
      if (
        hub &&
        selectedStop != null &&
        selectedStop !== i &&
        focused &&
        focused.lat === s.lat &&
        focused.lng === s.lng
      )
        return
      seen.add(k)
      add({ ...screen(project(s), camera, size), route, angle: 0, stop: i, number: s.number ?? i + 1 })
    })
  }
  function chosen(pin: Pin) {
    return pin.route === active && (pin.stop == null || pin.stop === selectedStop)
  }
  function priority(pin: Pin) {
    return (
      Number(chosen(pin)) * 10 +
      Number(pin.stop == null) * 5 +
      Number(pin.route.status === 'incident') * 2 +
      Number(pin.route === active)
    )
  }
  pins.sort((a, b) => priority(b) - priority(a))
  const groups = cluster(pins, small ? 28 : 32)

  useLayoutEffect(() => {
    if (!canvas.current) return
    const fixed = routes.flatMap((route) => {
      const line = lines.get(route.id)!
      const pins = route === active ? route.stops.map(project) : []
      if (line.points.length) pins.push(vehicle(line, route, progress(route)).point)
      return pins
    })
    const blocked = fixed.map((pos) => {
      const p = screen(pos, camera, size)
      return { left: p.x - 16, top: p.y - 16, right: p.x + 16, bottom: p.y + 16 }
    })
    if (note)
      blocked.push({
        left: note.x - note.width / 2,
        top: note.y - 15,
        right: note.x + note.width / 2,
        bottom: note.y + 15,
      })
    if (!small && canPlay) blocked.push({ left: 0, top: 0, right: 119, bottom: 54 })
    const paths = [...lines.values()].filter((l) => l.traced).map((l) => l.points)
    paint(canvas.current, atlas, camera, size, blocked, paths)
  }, [camera, size, atlas, active, routes, lines, note, small, canPlay])

  function show(pin: Pin) {
    if (!onSelect) setLocalId(pin.route.id)
    if (pin.stop != null && onStop) onStop(pin.route.id, pin.stop)
    else onSelect?.(pin.route.id)
    if (compact && pin.stop != null && onStop) {
      setPopup([])
      if (full) toggle()
    } else setPopup([pin])
  }
  function frame(pin: Pin) {
    if (pin.stop != null) {
      const p = project(pin.route.stops[pin.stop])
      update((c) => ({ ...p, scale: Math.max(c.scale * 1.6, 390000) }))
    } else update(() => fit(lines.get(pin.route.id)?.points ?? [], size))
    setPopup([])
  }
  const picked = popup.flatMap((pin) => {
    const current = routes.find((r) => r.id === pin.route.id)
    if (!current || (pin.stop != null && !current.stops[pin.stop])) return []
    return [{ ...pin, route: current }]
  })
  const popupKey = (pin: Pin) => pin.route.id + '-' + (pin.stop ?? 'vehicle')

  return (
    <div
      ref={region}
      role="application"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Permite mover el mapa por teclado sin tener que seleccionar una parada.
      tabIndex={0}
      aria-label="Mapa de rutas. Flechas para desplazar, más y menos para ampliar o reducir y cero para encuadrar."
      className={`tr-map-surface ${full ? 'is-full' : ''} ${small ? 'is-small' : ''}`}
      {...events}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <svg
        aria-hidden="true"
        className="tr-map-lines"
        width={size.width}
        height={size.height}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {[...routes]
          .sort((a, b) => Number(a === active) - Number(b === active))
          .map((route) => (
            <RouteLine
              key={route.id}
              route={route}
              line={lines.get(route.id)!}
              camera={camera}
              size={size}
              selected={route === active}
              fraction={fraction(route)}
              dim={!!active && route !== active}
              interactive={!!onSelect}
            />
          ))}
      </svg>
      {groups.map((group) => {
        const first = group.pins[0]
        const count = group.pins.length
        const target =
          selectedStop == null
            ? undefined
            : group.pins.find((p) => p.route === active && p.stop === selectedStop)
        const label =
          target && compact
            ? description(target)
            : count > 1
              ? `${count} elementos en esta zona. ${description(first)}`
              : description(first)
        return (
          <button
            type="button"
            className="tr-map-pin"
            key={popupKey(first)}
            aria-label={label}
            title={label}
            style={{ left: group.x, top: group.y, zIndex: chosen(first) ? 4 : 2 }}
            onClick={() =>
              target && compact && onStop ? show(target) : count > 1 ? setPopup(group.pins) : show(first)
            }
          >
            <PinFace
              pin={first}
              count={count}
              selected={chosen(first)}
              target={target}
              overview={first.route !== active}
            />
          </button>
        )
      })}
      {note && active && !playback && !picked.length && (
        <span className="tr-map-note" style={{ left: note.x, top: note.y }}>
          {note.width > 100 && <span>{active.vehicle}</span>}
          <Clock3 size={13} />
          {active.eta}
        </span>
      )}
      {routes.length === 0 && <span className="tr-map-empty">Sin rutas en esta selección</span>}
      <div className="tr-map-controls">
        <IconButton
          label={full ? 'Cerrar mapa ampliado' : 'Ampliar mapa'}
          variant="ghost"
          onPress={toggle}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </IconButton>
        <div>
          <IconButton
            label="Acercar mapa"
            variant="ghost"
            isDisabled={camera.scale >= 4800000}
            onPress={() => adjust(1.7)}
          >
            <Plus />
          </IconButton>
          <IconButton
            label="Alejar mapa"
            variant="ghost"
            isDisabled={camera.scale <= 4600}
            onPress={() => adjust(1 / 1.7)}
          >
            <Minus />
          </IconButton>
        </div>
        {moved && (
          <IconButton label="Encuadrar rutas" variant="ghost" onPress={reset}>
            <Crosshair />
          </IconButton>
        )}
      </div>
      {!playback && canPlay && active && (!small || full) && !picked.length && (
        <button
          type="button"
          className="tr-map-play"
          onClick={() => setReplay({ id: active.id, at: 0, playing: true })}
        >
          <Play size={13} fill="currentColor" />
          Reproducir
        </button>
      )}
      {playback && (
        <div className="tr-map-replay">
          <IconButton
            variant="ghost"
            label={playback.playing ? 'Pausar recorrido' : 'Continuar recorrido'}
            onPress={() =>
              setReplay({
                ...playback,
                at: playback.at === 1 ? 0 : playback.at,
                playing: !playback.playing,
              })
            }
          >
            {playback.playing ? <Pause /> : <Play />}
          </IconButton>
          <IconButton
            variant="ghost"
            label="Reiniciar recorrido"
            onPress={() => setReplay({ ...playback, at: 0 })}
          >
            <RotateCcw />
          </IconButton>
          <input
            type="range"
            min="0"
            max="1"
            step="0.001"
            aria-label="Recorrido realizado"
            value={playback.at}
            onChange={(e) => setReplay({ ...playback, at: Number(e.target.value), playing: false })}
          />
          <IconButton
            variant="ghost"
            label="Volver a la posición actual"
            onPress={() => setReplay(undefined)}
          >
            <X />
          </IconButton>
        </div>
      )}
      {picked.length > 0 && (
        <div className="tr-map-info">
          <header>
            <strong>
              {picked.length === 1
                ? picked[0].stop == null
                  ? picked[0].route.label
                  : 'Parada ' + (picked[0].number || 'de carga')
                : 'En esta zona · ' + picked.length}
            </strong>
            <IconButton variant="ghost" label="Cerrar información del mapa" onPress={() => setPopup([])}>
              <X />
            </IconButton>
          </header>
          {picked.length === 1 ? (
            <>
              <p>{description(picked[0])}</p>
              <button type="button" onClick={() => frame(picked[0])}>
                {picked[0].stop == null ? 'Centrar ruta' : 'Centrar parada'}
              </button>
            </>
          ) : (
            picked.map((pin) => (
              <button type="button" key={popupKey(pin)} onClick={() => show(pin)}>
                {description(pin)}
              </button>
            ))
          )}
        </div>
      )}
      <div className="tr-map-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap
        </a>
        <span> · </span>
        <a href="/maps/licencias.html" target="_blank" rel="noopener noreferrer">
          Fuentes
        </a>
      </div>
    </div>
  )
}

export function RouteMap(props: RouteMapProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [expanded, setExpanded] = useState(false)
  useLayoutEffect(() => {
    if (expanded) dialog.current?.showModal()
  }, [expanded])
  return (
    <div className={`tr-map ${props.className ?? ''}`}>
      <Surface {...props} full={false} toggle={() => setExpanded(true)} />
      {expanded &&
        createPortal(
          <dialog
            ref={dialog}
            className="tr-map-modal"
            aria-label="Mapa ampliado"
            onClose={() => setExpanded(false)}
          >
            <Surface {...props} full toggle={() => dialog.current?.close()} />
          </dialog>,
          document.body,
        )}
    </div>
  )
}
