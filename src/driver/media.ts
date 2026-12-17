import type { SignatureValue } from '@doscientos/ui/signature-pad'
import { dateLabel, money, num } from '@/core/format'
import type { Expense } from '@/core/model'
import { labelCanvas } from './barcode'

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar la imagen en este navegador.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  return { canvas, ctx }
}

export function signaturePng(ink: SignatureValue) {
  const { canvas, ctx } = sheet(600, 240)
  ctx.strokeStyle = '#15223a'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const stroke of ink.strokes) {
    if (!stroke.length) continue
    ctx.beginPath()
    ctx.moveTo(stroke[0].x, stroke[0].y)
    for (const p of stroke) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  return canvas.toDataURL('image/png')
}

/** Renderiza la imagen en un lienzo nuevo para descartar EXIF y limitar la copia local. */
export async function photoCanvas(file: File, max = 1200) {
  if (file.size > 24 * 1024 * 1024) throw new Error('Elige una imagen de menos de 24 MB.')
  if (!/^image\/(?:jpeg|png|webp|heic|heif|avif)$/i.test(file.type))
    throw new Error('Usa una foto en formato JPG, PNG, HEIC o WebP.')
  const source = URL.createObjectURL(file)
  try {
    const photo = new Image()
    photo.src = source
    await photo.decode()
    const ratio = Math.min(1, max / Math.max(photo.naturalWidth, photo.naturalHeight))
    const { canvas, ctx } = sheet(
      Math.max(1, Math.round(photo.naturalWidth * ratio)),
      Math.max(1, Math.round(photo.naturalHeight * ratio)),
    )
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height)
    return canvas
  } catch {
    throw new Error('No se reconoce la imagen. Prueba con otra foto.')
  } finally {
    URL.revokeObjectURL(source)
  }
}

/** Ilustración identificable del bulto, con la misma referencia escaneable de la entrega. */
export function packageImage(reference: string) {
  const { canvas, ctx } = sheet(760, 540)
  function shape(color: string, points: number[][]) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = '#e2e8ef'
  ctx.fillRect(0, 0, 760, 540)
  ctx.fillStyle = '#c8d3df'
  ctx.fillRect(0, 290, 760, 250)
  shape('#acb9c9', [
    [58, 398],
    [382, 316],
    [713, 374],
    [438, 478],
  ])
  shape('#b8824d', [
    [110, 148],
    [421, 182],
    [421, 468],
    [110, 398],
  ])
  shape('#966237', [
    [421, 182],
    [656, 135],
    [656, 366],
    [421, 468],
  ])
  shape('#edbd83', [
    [110, 148],
    [374, 78],
    [656, 135],
    [421, 182],
  ])
  shape('#f4d0a1', [
    [210, 160],
    [470, 97],
    [548, 113],
    [292, 169],
    [292, 221],
    [210, 207],
  ])
  shape('#cca173', [
    [210, 160],
    [292, 169],
    [292, 221],
    [210, 207],
  ])
  ctx.save()
  ctx.setTransform(1, 0.17, 0, 1, 136, 226)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 250, 124)
  ctx.fillStyle = '#15223a'
  ctx.font = 'bold 22px Arial'
  ctx.fillText('Tramo', 12, 26)
  ctx.font = '16px monospace'
  ctx.fillText(reference, 12, 108)
  ctx.drawImage(labelCanvas(reference), 0, 35, 250, 52)
  ctx.restore()
  ctx.fillStyle = '#283549'
  ctx.font = 'bold 40px Arial'
  ctx.fillText('↑↑', 140, 388)
  ctx.fillStyle = '#776145'
  ctx.fillRect(320, 368, 66, 8)
  ctx.fillRect(320, 383, 44, 8)
  return canvas.toDataURL('image/jpeg', 0.84)
}

export interface Ticket {
  category: Expense['category']
  description: string
  amount: number
  liters?: number
  reference: string
}

export const tickets: Ticket[] = [
  {
    category: 'Combustible',
    description: 'Estación Vía Norte',
    amount: 7296,
    liters: 48,
    reference: 'EC-5409',
  },
  { category: 'Peajes', description: 'Acceso al túnel', amount: 1240, reference: 'PE-1128' },
  { category: 'Dietas', description: 'Área de descanso La Venta', amount: 1675, reference: 'AV-1604' },
]

export function ticketImage(ticket: Ticket, date: string, plate: string) {
  const { canvas, ctx } = sheet(570, 724)
  const rule = (y: number) => {
    ctx.strokeStyle = '#9ca8b7'
    ctx.setLineDash([6, 5])
    ctx.beginPath()
    ctx.moveTo(32, y)
    ctx.lineTo(538, y)
    ctx.stroke()
  }
  const line = (y: number, left: string, right: string) => {
    ctx.textAlign = 'left'
    ctx.fillText(left, 36, y)
    ctx.textAlign = 'right'
    ctx.fillText(right, 534, y)
  }
  ctx.font = 'bold 28px monospace'
  ctx.fillStyle = '#17253a'
  ctx.textAlign = 'center'
  ctx.fillText(ticket.description.toUpperCase(), 285, 74, 512)
  ctx.font = '20px monospace'
  ctx.fillText('TICKET ' + ticket.reference, 285, 112)
  rule(148)
  line(204, 'FECHA', dateLabel(date, true))
  line(251, 'MATRÍCULA', plate)
  rule(290)
  line(342, ticket.category.toUpperCase(), money(ticket.amount))
  if (ticket.liters) {
    ctx.font = '19px monospace'
    line(
      381,
      num(ticket.liters, 2) + ' L × ' + money(Math.round(ticket.amount / ticket.liters)) + ' / L',
      'Gasóleo',
    )
  }
  rule(426)
  ctx.font = 'bold 32px monospace'
  line(490, 'TOTAL', money(ticket.amount))
  rule(540)
  ctx.drawImage(labelCanvas(ticket.reference), 68, 572, 434, 74)
  ctx.font = '16px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('Sin validez fiscal', 285, 688)
  return canvas.toDataURL('image/png')
}
