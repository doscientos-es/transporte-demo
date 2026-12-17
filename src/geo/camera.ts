import { project, type XY } from './geometry'

export type Camera = XY & { scale: number }
export type Size = { width: number; height: number }
export type Rect = { left: number; top: number; right: number; bottom: number }

const firstCorner = project({ lat: 45.1, lng: -10.2 })
const lastCorner = project({ lat: 34.9, lng: 4.7 })
const minScale = 4600
const maxScale = 4_800_000

export function clampCamera(camera: Camera): Camera {
  return {
    x: Math.min(lastCorner.x, Math.max(firstCorner.x, camera.x)),
    y: Math.min(lastCorner.y, Math.max(firstCorner.y, camera.y)),
    scale: Math.max(minScale, Math.min(maxScale, camera.scale)),
  }
}

export function fit(points: XY[], size: Size): Camera {
  const { width, height } = size
  if (!points.length) {
    return fit([project({ lat: 43.6, lng: -8.7 }), project({ lat: 36.3, lng: 3.2 })], size)
  }
  const compact = width < 500 || height < 300
  const side = compact ? 30 : 56
  const top = compact ? 32 : 47
  const bottom = compact ? 34 : 50
  const controls = compact ? 48 : 34
  const bounds = boundingBox(points)
  const scale = Math.min(
    Math.max(60, width - side * 2 - controls) / Math.max(0.00001, bounds.right - bounds.left),
    Math.max(60, height - top - bottom) / Math.max(0.00001, bounds.bottom - bounds.top),
    1_600_000,
  )
  return clampCamera({
    x: (bounds.left + bounds.right) / 2 + controls / (2 * scale),
    y: (bounds.top + bounds.bottom) / 2 + (bottom - top) / (2 * scale),
    scale,
  })
}

export function boundingBox(points: XY[]): Rect {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const p of points) {
    box.left = Math.min(box.left, p.x)
    box.right = Math.max(box.right, p.x)
    box.top = Math.min(box.top, p.y)
    box.bottom = Math.max(box.bottom, p.y)
  }
  return box
}

export function screen(p: XY, camera: Camera, size: Size): XY {
  return {
    x: (p.x - camera.x) * camera.scale + size.width / 2,
    y: (p.y - camera.y) * camera.scale + size.height / 2,
  }
}

export function zoom(camera: Camera, factor: number, anchor: XY = { x: 0, y: 0 }): Camera {
  const scale = Math.max(minScale, Math.min(maxScale, camera.scale * factor))
  const delta = 1 / camera.scale - 1 / scale
  return clampCamera({ x: camera.x + anchor.x * delta, y: camera.y + anchor.y * delta, scale })
}

export function intersects(a: Rect, b: Rect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}
