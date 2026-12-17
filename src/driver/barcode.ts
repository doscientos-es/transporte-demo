// Code 39 subset used by shipment references. Each symbol has five bars and four spaces.
// Two wide bars encode the digit, the wide space chooses the character group.
const groups = ['UVWXYZ-. *', '1234567890', 'ABCDEFGHIJ', 'KLMNOPQRST']
const bars = ['04', '14', '01', '24', '02', '12', '34', '03', '13', '23']
const symbols = new Map<string, number[]>()

for (const [group, characters] of groups.entries()) {
  for (const [index, symbol] of [...characters].entries()) {
    const mark = bars[index]
    const widths = Array.from({ length: 9 }, (_, i) =>
      (i % 2 ? (i - 1) / 2 === group : mark.includes(String(i / 2))) ? 3 : 1,
    )
    symbols.set(symbol, widths)
  }
}

export function code39Widths(text: string) {
  const values: number[] = []
  for (const char of '*' + text.toUpperCase() + '*') {
    const bars = symbols.get(char)
    if (!bars) throw new Error('No se puede generar esta etiqueta.')
    if (values.length) values.push(1)
    values.push(...bars)
  }
  return values
}

function decodeRuns(widths: number[]) {
  // Any nine consecutive runs should contain three wide elements. A damaged label
  // must be checked manually instead of accepting the nearest matching code.
  if ((widths.length + 1) % 10 || widths.length < 29) return ''
  let text = ''
  for (let i = 0; i < widths.length; i += 10) {
    const block = widths.slice(i, i + 9)
    const sorted = block.slice().sort((a, b) => a - b)
    if (sorted[6] < sorted[5] * 1.3 || sorted[8] > sorted[0] * 6) return ''
    const symbol = [...symbols].find(([, pattern]) =>
      pattern.every((bar, j) => (bar === 3) === block[j] >= sorted[6]),
    )?.[0]
    if (!symbol) return ''
    text += symbol
  }
  return /^\*[^*]+\*$/.test(text) ? text.slice(1, -1) : ''
}

export function decode39(widths: number[]) {
  return decodeRuns(widths) || decodeRuns([...widths].reverse())
}

export function labelCanvas(reference: string) {
  const canvas = document.createElement('canvas')
  const runs = code39Widths(reference)
  canvas.width = (runs.reduce((sum, w) => sum + w, 0) + 24) * 4
  canvas.height = 150
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se puede preparar la etiqueta en este dispositivo.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  let x = 48
  context.fillStyle = '#15223a'
  runs.forEach((w, i) => {
    if (i % 2 === 0) context.fillRect(x, 6, w * 4, canvas.height - 12)
    x += w * 4
  })
  return canvas
}

export function scanLabel(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  for (const position of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const pixels = ctx.getImageData(0, Math.floor(canvas.height * position), canvas.width, 1).data
    const gray = Array.from(
      { length: canvas.width },
      (_, index) => (pixels[index * 4] + pixels[index * 4 + 1] + pixels[index * 4 + 2]) / 3,
    )
    const high = Math.max(...gray)
    const low = Math.min(...gray)
    if (high - low < 55) continue
    const threshold = (high + low) / 2
    const widths: number[] = []
    for (const value of gray) {
      const dark = value < threshold
      if (dark !== (widths.length % 2 === 1)) widths.push(1)
      else if (widths.length) widths[widths.length - 1] += 1
    }
    if (widths.length % 2 === 0) widths.pop()
    const result = decode39(widths)
    if (result) return result
  }
  return ''
}

type Detector = new () => { detect(canvas: HTMLCanvasElement): Promise<{ rawValue: string }[]> }

export async function scanPhoto(canvas: HTMLCanvasElement) {
  const native = (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector
  if (native) {
    try {
      const read = await new native().detect(canvas)
      if (read[0]?.rawValue) return read[0].rawValue
    } catch {
      // Algunas cámaras permiten leer solo ciertos formatos en esta versión del navegador.
    }
  }
  return scanLabel(canvas)
}
