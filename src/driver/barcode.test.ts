import { describe, it, expect } from 'vitest'
import { code39Widths, decode39 } from './barcode'

describe('Lectura local de etiquetas', () => {
  it('valida los delimitadores y patrones de Code 39', () => {
    const label = code39Widths('A')
    expect(label.slice(0, 9)).toEqual([1, 3, 1, 1, 3, 1, 3, 1, 1])
    expect(label.slice(10, 19)).toEqual([3, 1, 1, 1, 1, 3, 1, 1, 3])
    expect(decode39(label)).toBe('A')
  })
  it('lee en ambos sentidos con pequeñas variaciones de anchura', () => {
    const ref = 'TR-9518PZ'
    const scan = code39Widths(ref).map((w, i) => w * 4 + (i % 3) - 1)
    expect(decode39(scan)).toBe(ref)
    expect(decode39(scan.reverse())).toBe(ref)
    expect(decode39(scan.slice(2))).toBe('')
    expect(decode39(scan.fill(1))).toBe('')
  })
})
