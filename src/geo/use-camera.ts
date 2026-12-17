import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'

import { clampCamera, fit, zoom, type Camera, type Size } from './camera'
import type { XY } from './geometry'

const midpoint = (a: XY, b: XY) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

export function useCamera(
  bounds: XY[],
  full: boolean,
  selection: string,
  onMove: () => void,
  pick?: (id: string) => void,
) {
  const region = useRef<HTMLDivElement>(null)
  const contacts = useRef(new Map<number, XY>())
  const hit = useRef<(XY & { id: string }) | undefined>(undefined)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [manual, setManual] = useState<{ key: string; camera: Camera }>()
  const key = [size.width, size.height, selection].join('-')
  const auto = useMemo(() => fit(bounds, size), [bounds, size])
  const camera = manual?.key === key ? manual.camera : auto

  const update = useCallback(
    (move: (value: Camera) => Camera) => {
      setManual((old) => ({ key, camera: clampCamera(move(old?.key === key ? old.camera : auto)) }))
    },
    [auto, key],
  )

  useLayoutEffect(() => {
    const el = region.current
    if (!el) return
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight
      setSize((old) => (old.width === w && old.height === h ? old : { width: w, height: h }))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const node = region.current
    if (!node) return
    const wheel = (event: WheelEvent) => {
      if (!full && !event.ctrlKey && !event.metaKey) return
      if ((event.target as Element).closest('.tr-map-info')) return
      event.preventDefault()
      const rect = node.getBoundingClientRect()
      const anchor = {
        x: event.clientX - rect.x - rect.width / 2,
        y: event.clientY - rect.y - rect.height / 2,
      }
      const rate = Math.exp(-Math.max(-160, Math.min(160, event.deltaY)) / 250)
      update((c) => zoom(c, rate, anchor))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [full, update])

  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest('button, a, input, .tr-map-info')) return
    contacts.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const route = (event.target as Element).getAttribute('data-route-id')
    hit.current =
      route && contacts.current.size === 1
        ? { x: event.clientX, y: event.clientY, id: route }
        : undefined
    event.currentTarget.setPointerCapture(event.pointerId)
    onMove()
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    contacts.current.delete(event.pointerId)
    if (event.type === 'pointerup' && hit.current) pick?.(hit.current.id)
    hit.current = undefined
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const pressed = contacts.current
    const start = pressed.get(event.pointerId)
    if (!start) return
    const next = { x: event.clientX, y: event.clientY }
    if (hit.current && distance(next, hit.current) > 4) hit.current = undefined
    const other = [...pressed.entries()].find(([id]) => id !== event.pointerId)?.[1]
    pressed.set(event.pointerId, next)
    const a = other ? midpoint(start, other) : start
    const b = other ? midpoint(next, other) : next
    const factor = other ? Math.max(1, distance(other, next)) / Math.max(1, distance(other, start)) : 1
    const rect = event.currentTarget.getBoundingClientRect()
    const anchor = { x: a.x - rect.x - rect.width / 2, y: a.y - rect.y - rect.height / 2 }
    update((c) => {
      const target = zoom(c, factor, anchor)
      return {
        x: target.x + (a.x - b.x) / target.scale,
        y: target.y + (a.y - b.y) / target.scale,
        scale: target.scale,
      }
    })
  }
  function reset() {
    setManual(undefined)
    onMove()
  }
  function adjust(factor: number) {
    update((c) => zoom(c, factor))
    onMove()
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as Element).closest('input, .tr-map-info')) return
    const moves: Record<string, XY> = {
      ArrowLeft: { x: -72, y: 0 },
      ArrowRight: { x: 72, y: 0 },
      ArrowUp: { x: 0, y: -72 },
      ArrowDown: { x: 0, y: 72 },
    }
    const step = moves[event.key]
    if (step) update((c) => ({ ...c, x: c.x + step.x / c.scale, y: c.y + step.y / c.scale }))
    else if (['=', '+'].includes(event.key)) adjust(1.65)
    else if (event.key === '-') adjust(1 / 1.65)
    else if (event.key === '0') reset()
    else return
    event.preventDefault()
    onMove()
  }
  return {
    region,
    size,
    camera,
    adjust,
    reset,
    update,
    moved: manual?.key === key,
    events: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onPointerUp: release,
      onKeyDown: keyboard,
    },
  }
}
