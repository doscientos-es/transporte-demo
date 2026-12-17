import { type Atlas, type Label, terrainBox, units } from './atlas'
import { type Camera, type Size, type Rect, screen, intersects } from './camera'
import { project, type XY } from './geometry'
import { places } from './places'

const sea = '#d9ecf7'
const land = '#f6f7f3'
const urban = '#e9ecef'
const ink = '#35495f'
const localities: Label[] = places.map((location) => ({
  ...project(location),
  text: location.city,
  rank: 72000,
}))
const districts: Label[] = [
  ['Les Corts', 2.128, 41.386],
  ['Sants', 2.132, 41.375],
  ['El Poble-sec', 2.159, 41.372],
  ['Montjuïc', 2.157, 41.36],
  ['Eixample', 2.156, 41.388],
  ['Gràcia', 2.152, 41.404],
  ['El Clot', 2.191, 41.408],
  ['El Poblenou', 2.203, 41.402],
  ['Barceloneta', 2.19, 41.379],
  ['Zona Franca', 2.127, 41.34],
  ['Sant Andreu', 2.19, 41.434],
  ['Horta', 2.158, 41.429],
  ['Chamartín', -3.676, 40.461],
  ['Salamanca', -3.675, 40.43],
  ['Centro', -3.704, 40.415],
  ['Retiro', -3.67, 40.413],
  ['Moratalaz', -3.635, 40.407],
  ['Vicálvaro', -3.609, 40.401],
  ['Villaverde', -3.699, 40.344],
  ['Hortaleza', -3.645, 40.475],
  ['Barajas', -3.584, 40.472],
  ['Vallecas', -3.646, 40.385],
].map(([text, lng, lat]) => ({
  text: String(text),
  rank: -1,
  ...project({ lat: Number(lat), lng: Number(lng) }),
}))

const regions: Label[] = [
  ['Francia', 1.6, 44.65],
  ['Portugal', -7.96, 39.56],
  ['Andalucía', -4.715, 37.19],
  ['Galicia', -8.022, 42.834],
  ['Aragón', -0.65, 41.233],
  ['Cataluña', 1.7, 41.82],
  ['Castilla y León', -4.587, 41.968],
  ['Castilla-La Mancha', -2.74, 39.38],
  ['Extremadura', -6.05, 39.277],
  ['Mar Mediterráneo', 1.8, 39.934],
  ['Mar Cantábrico', -4.95, 44.54],
  ['Océano Atlántico', -11.64, 40.02],
].map(([text, lng, lat]) => ({
  text: String(text),
  rank: -2,
  ...project({ lat: Number(lat), lng: Number(lng) }),
}))

const major = new Set([
  'Barcelona',
  'Madrid',
  'Valencia',
  'Sevilla',
  'Zaragoza',
  'Bilbao',
  'Lisboa',
  'Oporto',
  'Málaga',
])
const nationalRoads: Label[] = [
  ['A-2', -2.54, 41.12],
  ['A-3', -2.31, 39.65],
  ['A-4', -3.56, 38.56],
  ['A-1', -3.62, 41.48],
  ['A-6', -5.56, 42.33],
  ['A-5', -5.63, 39.68],
  ['AP-7', 0.438, 40.56],
  ['A-23', -1.32, 40.71],
  ['AP-2', 0.201, 41.47],
  ['A-7', -1.667, 37.66],
  ['A-66', -5.89, 40.4],
  ['A-8', -4.28, 43.36],
  ['AP-7', 2.86, 42.304],
  ['A-2', 1.684, 41.6],
  ['A-92', -4.425, 37.08],
].map(([text, lng, lat]) => ({
  text: String(text),
  rank: 0,
  ...project({ lat: Number(lat), lng: Number(lng) }),
}))

// Una cuadrícula en píxeles impide poner nombres sobre el trazado. El coste
// por candidato depende del tamaño de la etiqueta, no de la longitud de ruta.
function routeMask(lines: XY[][], camera: Camera, size: Size) {
  const step = 6
  const columns = Math.ceil(size.width / step)
  const rows = Math.ceil(size.height / step)
  const occupied = new Uint8Array(columns * rows)
  for (const line of lines) {
    let start: XY | undefined
    for (const point of line) {
      const end = screen(point, camera, size)
      const a = start
      start = end
      if (
        !a ||
        Math.min(a.x, end.x) > size.width ||
        Math.max(a.x, end.x) < 0 ||
        Math.min(a.y, end.y) > size.height ||
        Math.max(a.y, end.y) < 0
      )
        continue
      const dx = end.x - a.x,
        dy = end.y - a.y
      const samples = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / step) || 1
      for (let i = 0; i <= samples; i++) {
        const x = Math.floor((a.x + (dx * i) / samples) / step)
        const y = Math.floor((a.y + (dy * i) / samples) / step)
        if (x >= 0 && x < columns && y >= 0 && y < rows) occupied[y * columns + x] = 1
      }
    }
  }
  return (rect: Rect) => {
    for (let y = Math.floor(rect.top / step); y <= Math.floor(rect.bottom / step); y++)
      for (let x = Math.floor(rect.left / step); x <= Math.floor(rect.right / step); x++)
        if (occupied[y * columns + x]) return true
    return false
  }
}

function text(
  ctx: CanvasRenderingContext2D,
  atlas: Atlas,
  camera: Camera,
  size: Size,
  blocked: Rect[],
  lines: XY[][],
) {
  const scale = camera.scale
  const metro = scale > 290000
  const used = [
    ...blocked,
    { left: size.width - 56, top: 0, right: size.width, bottom: 184 },
    { left: size.width - 149, top: size.height - 18, right: size.width, bottom: size.height },
  ]
  const hitsRoute = routeMask(lines, camera, size)
  const drawn = new Set<string>()
  const cities = atlas.base.cities
  const narrow = size.width < 500
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  function draw(label: Label) {
    const { x, y } = screen(label, camera, size)
    if (x < 12 || y < 10 || x > size.width - 12 || y > size.height - 15) return
    const name = label.text
      .replace('Castellón de la Plana', 'Castellón')
      .replace('La Coruña', 'A Coruña')
      .replace('Orense', 'Ourense')
    const shield = label.rank === 0
    const zone = label.rank < 0
    const water = zone && /^(Mar|Océano) /.test(name)
    const capital = !zone && major.has(name)
    const city = capital || label.rank > 275000
    if (drawn.has(name)) return
    const font = shield ? 9 : capital ? (size.width > 550 ? 14 : 12) : city ? 12 : zone ? 11 : 10.5
    const weight = city || shield ? 650 : zone ? 540 : 520
    ctx.font = `${water ? 'italic ' : ''}${weight} ${font}px "Inter Variable", Inter, Arial, sans-serif`
    const w = Math.ceil(ctx.measureText(name).width)
    const pad = shield ? 13 : zone ? 9 : city ? 8 : 7
    const dx = Math.min(w * 0.63 + 13, 70)
    const candidates =
      shield || zone
        ? [[0, 0]]
        : [
            [0, -font + 1],
            [0, font],
            [w / 2 + 7, 0],
            [-w / 2 - 7, 0],
            [0, -font - 14],
            [0, font + 15],
            [dx, -10],
            [-dx, 10],
          ]
    if (city)
      for (const y of [29, -29, 38, -38, 0, 15, -15]) {
        for (const x of [0, -19, 19, -37, 37, 67, -67]) candidates.push([x, y])
      }
    if (!city && !zone && !shield && scale < 22500) candidates.length = 4
    for (const [ox, oy] of candidates) {
      const px = x + ox,
        py = y + oy
      const box = { left: px - w / 2 - pad, top: py - 10, right: px + w / 2 + pad, bottom: py + 10 }
      if (
        box.left < 0 ||
        box.top < 0 ||
        box.right > size.width ||
        box.bottom > size.height ||
        used.some((item) => intersects(box, item)) ||
        hitsRoute(box)
      )
        continue
      used.push(box)
      drawn.add(name)
      if (shield) {
        ctx.beginPath()
        ctx.roundRect(px - w / 2 - 3.5, py - 6, w + 7, 12, 3)
        ctx.fillStyle = '#f8fbff'
        ctx.fill()
        ctx.strokeStyle = '#a4b9d1'
        ctx.lineWidth = 0.8
        ctx.stroke()
        ctx.fillStyle = '#567091'
      } else {
        ctx.strokeStyle = water ? '#d9ecf7ee' : '#ffffffea'
        ctx.lineWidth = city ? 3.4 : 2.5
        ctx.strokeText(name, px, py)
        ctx.fillStyle = water ? '#5684a1' : zone ? '#6d7f79' : city ? ink : '#607286'
        if (
          !zone &&
          !metro &&
          !blocked.some((r) => intersects(r, { left: x - 2, right: x + 2, top: y - 2, bottom: y + 2 }))
        ) {
          ctx.beginPath()
          ctx.arc(x, y, city ? 2 : 1.5, 0, 2 * Math.PI)
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 1.5
          ctx.stroke()
          ctx.fill()
        }
      }
      ctx.fillText(name, px, py)
      break
    }
  }

  for (const label of cities) if (major.has(label.text)) draw(label)
  for (const label of localities) if (major.has(label.text)) draw(label)
  if (metro) for (const label of districts) draw(label)
  for (const label of cities) if (label.rank > 220000) draw(label)
  if (scale < 55000) for (const label of regions) draw(label)
  if (scale > 26000) for (const label of localities) draw(label)
  for (const label of cities) if (scale > 15000 || label.rank > (narrow ? 155000 : 72000)) draw(label)
  if (!cities.length || scale > 16000) for (const label of localities) draw(label)
  const shields = scale > 23000 && atlas.roads ? atlas.roads.shields : nationalRoads
  if (!narrow || scale > 24000) for (const label of shields) draw(label)
}

export function paint(
  canvas: HTMLCanvasElement,
  atlas: Atlas,
  camera: Camera,
  size: Size,
  blocked: Rect[],
  lines: XY[][] = [],
) {
  const { width, height } = size
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.round(width * dpr),
    h = Math.round(height * dpr)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')
  if (!ctx || !width || !height) return
  const { base, relief, roads, metro } = atlas
  const scale = camera.scale
  const level = Math.log2(scale / 256)
  const unit = units / scale
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = sea
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  ctx.translate(width / 2 - camera.x * scale, height / 2 - camera.y * scale)
  ctx.scale(1 / unit, 1 / unit)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  function fill(path: Path2D | undefined, color: string) {
    if (!path || !ctx) return
    ctx.fillStyle = color
    ctx.fill(path)
  }
  function line(path: Path2D | undefined, color: string, thickness: number, dash: number[] = []) {
    if (!path || !ctx) return
    ctx.strokeStyle = color
    ctx.lineWidth = thickness * unit
    ctx.setLineDash(dash.map((d) => d * unit))
    ctx.stroke(path)
  }
  function rectangle(rect: Rect): [number, number, number, number] {
    return [
      rect.left * units,
      rect.top * units,
      (rect.right - rect.left) * units,
      (rect.bottom - rect.top) * units,
    ]
  }
  fill(base.land, land)
  if (metro?.land && metro.frame) {
    ctx.fillStyle = sea
    ctx.fillRect(...rectangle(metro.frame))
    fill(metro.land, land)
  }
  if (relief && level < 11.5) {
    ctx.globalAlpha = Math.min(1, (11.5 - level) * 0.55)
    ctx.drawImage(relief, ...rectangle(terrainBox))
    ctx.globalAlpha = 1
  }
  if (level > 6) {
    ctx.save()
    if (metro?.land) ctx.clip(metro.land)
    else if (base.land) ctx.clip(base.land)
    fill(base.urban, urban)
    ctx.restore()
  }
  fill(base.lakes, '#c5e1f3')
  line(base.rivers, '#bcdaed', level > 8 ? 1.7 : 0.9)
  line(base.regions, '#96a7b266', 0.8, [2, 3])
  line(base.borders, '#97a5b1', 1.15, [4, 2])
  if (atlas.backup && !metro && (!roads || level > 9)) {
    line(atlas.backup, '#d4dee2', level > 9 ? 2.8 : 1.8)
    line(atlas.backup, '#fff', level > 9 ? 1.75 : 0.9)
  }
  if (level < 9 || !roads) {
    line(base.roads, '#c9d1d6', level > 6 ? 1.7 : 1.4)
    line(base.roads, '#fff', level > 6 ? 1.04 : 0.8)
  }
  if (roads && !metro && level > 6.4) {
    line(roads.large, '#d7dee2', level > 9 ? 2.5 : 1.25)
    line(roads.large, '#fff', level > 9 ? 1.5 : 0.66)
    line(roads.express, '#aebfce', level > 9 ? 3.5 : 1.9)
    line(roads.express, '#fefefe', level > 9 ? 2 : 1)
  }
  if (metro) {
    const ratio = Math.min(1.7, Math.max(0.52, (level - 9) / 3.2))
    fill(metro.green, '#d3ebd5')
    fill(metro.water, '#c2deef')
    line(metro.river, '#b7d9ec', 3.3 * ratio)
    if (level > 10.3) line(metro.local, '#ffffff', 1.7 * ratio)
    line(metro.small, '#fff', 2.7 * ratio)
    line(metro.large, '#cdd5dc', 4.85 * ratio)
    line(metro.large, '#fff', 3.65 * ratio)
    line(metro.express, '#afc1ce', 5.4 * ratio)
    line(metro.express, '#f9fbfe', 3.9 * ratio)
  }
  ctx.restore()
  text(ctx, atlas, camera, size, blocked, lines)
}
