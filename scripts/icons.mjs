import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const mark = await readFile(new URL('../public/mark.svg', import.meta.url), 'utf8')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const size of [192, 512]) {
    const uri = await page.evaluate(
      async ({ mark, size }) => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const c = canvas.getContext('2d')
        const source = new Image()
        source.src =
          'data:image/svg+xml;charset=utf-8,' +
          encodeURIComponent(mark.replace('<svg ', '<svg width="' + size + '" height="' + size + '" '))
        await source.decode()
        c.fillStyle = '#3153e7'
        c.fillRect(0, 0, size, size)
        c.drawImage(source, size * 0.1, size * 0.1, size * 0.8, size * 0.8)
        return canvas.toDataURL('image/png')
      },
      { mark, size },
    )
    await writeFile(
      new URL('../public/icon-' + size + '.png', import.meta.url),
      Buffer.from(uri.split(',')[1], 'base64'),
    )
  }
} finally {
  await browser.close()
}
