import { jsPDF } from 'jspdf'
import { dateLabel, money } from '@/core/format'
import { issuer, type Paper, type Section } from './paper'

const blue = '#3153e7',
  ink = '#15223a',
  muted = '#566479',
  line = '#dce2ed'
const clean = (value: string) =>
  value.normalize('NFC').replaceAll('→', ' a ').replace(/[–—−]/g, '-').replace(/\s+/gu, ' ').trim()

/** Draw selectable text, including multi-page invoices, independently of screen width. */
export function makePdf(p: Paper) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true })
  pdf.setProperties({
    title: p.title + ' ' + p.id,
    subject: p.reference,
    author: issuer.name,
    creator: 'Tramo',
  })
  pdf.setLanguage('es-ES')
  let y = 0
  function font(size: number, bold = false, color = ink) {
    return pdf
      .setFont('helvetica', bold ? 'bold' : 'normal')
      .setFontSize(size)
      .setTextColor(color)
  }
  function text(
    value: string,
    x: number,
    top: number,
    size = 10,
    bold = false,
    color = ink,
    align: 'left' | 'right' = 'left',
  ) {
    font(size, bold, color).text(clean(value), x, top, { align })
  }
  function wrap(value: string, w: number, size = 10, bold = false) {
    return font(size, bold).splitTextToSize(clean(value), w) as string[]
  }
  function rule(x: number, to: number, at: number, color = line) {
    pdf.setDrawColor(color).setLineWidth(0.25).line(x, at, to, at)
  }
  function mark(x: number, base: number) {
    pdf.setFillColor(blue)
    for (const [left, top, w, h] of [
      [1.7, 0, 9.3, 2.7],
      [3.4, 3.55, 3.6, 5.9],
      [8, 3.55, 1.3, 5.9],
    ]) {
      const offset = h * 0.52
      pdf.lines(
        [
          [w, 0],
          [-offset, h],
          [-w, 0],
        ],
        x + left,
        base + top,
        [1, 1],
        'F',
        true,
      )
    }
  }
  function header(first: boolean) {
    mark(15, 13)
    text('Tramo', 28, 21, 21, true)
    text(p.title, 195, 18, first ? 17 : 12, true, ink, 'right')
    text(p.id + '  ·  ' + dateLabel(p.date, true), 195, 24, 10, false, muted, 'right')
    rule(15, 195, 29, blue)
    y = 36
    if (first) {
      const parts = wrap(p.reference, 120, 10, true)
      text(issuer.name, 15, y, 10, true)
      for (const row of parts) {
        text(row, 195, y, 10, true, blue, 'right')
        y += 4.5
      }
      y += 4
    }
  }
  function ensure(height: number) {
    if (y + height <= 272) return false
    pdf.addPage()
    header(false)
    return true
  }
  function section(s: Section) {
    ensure(16)
    text(s.title, 15, y + 2, 11, true)
    y += 5.5
    rule(15, 195, y)
    y += 5.5
    for (const [label, value] of s.rows) {
      const wrapped = wrap(value, 132, 9.7)
      ensure(6.6 * Math.min(20, wrapped.length))
      text(label, 15, y, 9.2, false, muted)
      for (const row of wrapped) {
        ensure(5)
        text(row, 61, y, 9.7)
        y += 4.7
      }
      y += 1.3
    }
    y += 4
  }
  header(true)
  if (p.parties) {
    const partyHeights = p.parties.map((party) =>
      party.rows.reduce((a, [, val]) => a + wrap(val, 82, 9.5).length * 4.4 + 1, 0),
    )
    const height = 12 + Math.max(...partyHeights)
    ensure(height + 2)
    pdf.setFillColor('#f2f5fb').roundedRect(15, y, 180, height, 2, 2, 'F')
    pdf
      .setLineWidth(0.25)
      .setDrawColor(line)
      .line(105, y + 3, 105, y + height - 3)
    p.parties.forEach((party, index) => {
      const x = 19 + 90 * index
      text(party.title, x, y + 6, 10, true, blue)
      let pos = y + 12
      party.rows.forEach(([, value], i) => {
        for (const row of wrap(value, 82, 9.5, i === 0)) {
          text(row, x, pos, 9.5, i === 0)
          pos += 4.4
        }
        pos += 1
      })
    })
    y += height + 6.5
  }
  for (const s of p.sections) section(s)

  if (p.lines?.length) {
    const economic = !!p.totals
    function lineHeader() {
      pdf.setFillColor(ink).rect(15, y, 180, 8, 'F')
      text('Concepto', 18, y + 5.4, 9, true, '#ffffff')
      text('Detalle', 64, y + 5.4, 9, true, '#ffffff')
      text(economic ? 'Importe' : 'Cantidad', 192, y + 5.4, 9, true, '#ffffff', 'right')
      y += 14
    }
    ensure(23)
    lineHeader()
    for (const row of p.lines) {
      const title = wrap(row.title, 43, 9.4, true)
      const details = wrap(row.detail, 92, 9.4)
      const height = Math.max(title.length, details.length) * 4.5 + 5
      if (ensure(height)) lineHeader()
      title.forEach((line, i) => text(line, 18, y + 4.5 * i, 9.4, true))
      details.forEach((line, i) => text(line, 64, y + 4.5 * i, 9.4))
      text(
        row.amount === undefined ? (row.units ?? '') : money(row.amount),
        192,
        y,
        9.4,
        true,
        ink,
        'right',
      )
      y += height
      rule(15, 195, y - 5.7)
    }
    y += 3
  }
  if (p.totals?.length) {
    ensure(27)
    for (const [label, value] of p.totals) {
      const last = label === 'Total'
      if (last) rule(116, 195, y - 5, blue)
      text(label, 116, y, last ? 11 : 9.8, last, last ? ink : muted)
      text(value, 192, y, last ? 13 : 10.2, true, last ? blue : ink, 'right')
      y += 7.5
    }
    y += 4
  }
  if (p.signatureFields) {
    ensure(31)
    const w = 180 / p.signatureFields.length
    p.signatureFields.forEach((label, i) => {
      text(label, 15 + i * w, y + 4, 10, true)
      rule(15 + i * w, 15 + (i + 1) * w - 7, y + 24)
    })
    y += 31
  }
  if (p.notes.length) {
    for (const note of p.notes) {
      const rows = wrap(note, 178, 9.2)
      ensure(5 * Math.min(12, rows.length) + 2)
      for (const row of rows) {
        ensure(5)
        text(row, 15, y + 1, 9.2, false, muted)
        y += 4.5
      }
      y += 2
    }
  }
  for (let i = 0; i < p.evidence.length; i += 2) {
    const pair = p.evidence.slice(i, i + 2)
    const maxHeight = pair.every((e) => e.signature) ? 22 : 49
    const labels = pair.map((e) => wrap(e.title, 82, 9, true))
    const offset = Math.max(...labels.map((ls) => ls.length)) * 4.3 + 2
    ensure(maxHeight + offset + 8)
    pair.forEach((item, index) => {
      const x = 15 + 92 * index
      labels[index].forEach((row, n) => text(row, x, y + 4 + n * 4.3, 9, true))
      pdf.setDrawColor(line).roundedRect(x, y + offset, 88, maxHeight + 3, 1.5, 1.5, 'S')
      if (!/^data:image\/(png|jpe?g|webp);base64,/i.test(item.url))
        throw new Error('No se pudo incorporar la imagen al PDF. Utiliza Imprimir para conservarla.')
      const info = pdf.getImageProperties(item.url)
      const factor = Math.min(84 / info.width, (item.signature ? 22 : maxHeight) / info.height)
      const w = info.width * factor,
        h = info.height * factor
      pdf.addImage(
        item.url,
        info.fileType,
        x + (88 - w) / 2,
        y + offset + (maxHeight + 3 - h) / 2,
        w,
        h,
        undefined,
        'FAST',
      )
    })
    y += maxHeight + offset + 9
  }
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page)
    rule(15, 195, 278)
    text(issuer.email + (p.footer ? '   ·   ' + p.footer : ''), 15, 284, 8.7, false, muted)
    text(p.id + '   ·   ' + page + ' / ' + pages, 195, 284, 8.7, false, muted, 'right')
  }
  return pdf
}

export function savePdf(p: Paper) {
  makePdf(p).save('Tramo-' + p.type + '-' + p.id.replace(/[^a-z0-9-]+/gi, '-') + '.pdf')
}
