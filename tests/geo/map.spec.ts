import { test, expect } from '@playwright/test'

test('el mapa encuadra, amplía y reproduce sin cambiar la entrega prevista', async ({ page }) => {
  await page.goto('/portal/TR-2601')
  const map = page.getByRole('application', { name: /Mapa de rutas/ })
  const control = (name: string) => map.getByRole('button', { name, exact: true })
  const arrival = page.locator('.pt-when strong')
  await expect(arrival).toBeVisible()
  const previous = await arrival.textContent()
  const line = map.locator('.tr-map-lines path').first()
  await expect(line).toHaveAttribute('d', /L.*L.*L/)
  await control('Acercar mapa').click()
  await control('Encuadrar rutas').click()
  await control('Ampliar mapa').click()
  await expect(page.getByRole('dialog', { name: 'Mapa ampliado' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Mapa ampliado' })).toHaveCount(0)
  await control('Reproducir').click()
  await control('Pausar recorrido').click()
  await control('Reiniciar recorrido').click()
  const slider = map.getByRole('slider', { name: 'Recorrido realizado' })
  await expect(slider).toHaveValue('0')
  await slider.press('End')
  await expect(slider).toHaveValue('1')
  await control('Volver a la posición actual').click()
  await expect(arrival).toHaveText(previous!)
  expect(await page.pageErrors()).toEqual([])
})

test('sin acceso a las capas mantiene el trazado y los marcadores en móvil y escritorio', async ({
  page,
}) => {
  await page.route('**/maps/*', (route) => route.abort())
  for (const [width, height] of [
    [360, 780],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/seguimiento/TR-2601')
    const map = page.getByRole('application', { name: /Mapa de rutas/ })
    await expect(map.locator('.tr-map-pin')).toHaveCount(3)
    await expect(map.locator('.tr-map-lines path').first()).toHaveAttribute('d', /L.*L.*L/)
    await expect(map.getByRole('button', { name: 'Reproducir' })).toHaveCount(0)
    await expect
      .poll(() =>
        map.locator('canvas').evaluate((canvas) => {
          if (!(canvas instanceof HTMLCanvasElement) || !canvas.width || !canvas.height) return 0
          const context = canvas.getContext('2d')!
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
          return new Set(new Uint32Array(pixels.data.buffer)).size
        }),
      )
      .toBeGreaterThan(100)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(await page.pageErrors()).toEqual([])
  }
})
