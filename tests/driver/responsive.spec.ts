import { expect, test } from '@playwright/test'

const screens = [
  [320, 650],
  [360, 740],
  [390, 844],
  [430, 932],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]

test('la jornada mantiene acciones accesibles en móvil, apaisado y escritorio', async ({
  page,
}, info) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('button', { name: /Repartidor de furgoneta/ }).click()
  const main = page.locator('.dr-scroll')
  const delivery = page.getByRole('button', { name: 'He llegado', exact: true })
  const nav = page.getByRole('navigation', { name: 'Navegación del conductor' })
  await expect(delivery).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of screens) {
    await test.step(width + '×' + height, async () => {
      await page.setViewportSize({ width, height })
      await main.evaluate((el) => el.scrollTo(0, 0))
      await expect(delivery).toBeInViewport({ ratio: 0.99 })
      await expect(nav).toBeInViewport({ ratio: 0.99 })
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      const sizes = await nav
        .locator('button')
        .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().height))
      expect(sizes.every((h) => h >= 44)).toBe(true)
      if (width === 390 || width === 1366)
        await page.screenshot({ path: info.outputPath('jornada-' + width + '.png') })
    })
  }
  await page.setViewportSize({ width: 360, height: 740 })
  for (const label of ['Ruta', 'Gastos', 'Documentos', 'Cuenta']) {
    await nav.getByRole('button', { name: label, exact: true }).click()
    await expect(nav.getByRole('button', { name: label, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await nav.getByRole('button', { name: 'Jornada', exact: true }).click()
  await delivery.click()
  await page.getByRole('button', { name: 'Confirmar entrega' }).click()
  await expect(page.locator('[data-slot=signature-pad-surface]')).toBeVisible()
  for (const [width, height] of screens) {
    await page.setViewportSize({ width, height })
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await expect(page.locator('.dr-form-end button')).toBeInViewport({ ratio: 0.99 })
  }
  expect(errors).toEqual([])
})
