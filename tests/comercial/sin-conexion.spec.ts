import { test, expect } from '@playwright/test'

test('Una segunda visita sin conexión mantiene la jornada, el mapa y el justificante', async ({
  context,
  page,
  baseURL,
}) => {
  test.skip(!process.env.BASE_URL, 'El trabajador se genera al compilar para producción')
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { name: 'Centro de operaciones' })).toBeVisible()
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 60000 })
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe(new URL('/', baseURL).href)
  await context.setOffline(true)
  try {
    await page.goto('/trafico')
    await expect(page.getByRole('application', { name: /Mapa/ }).first()).toBeVisible()
    await page.goto('/documentos/pod/TR-2501')
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Justificante de entrega' }).first()).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descargar PDF' }).click()
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/i)
    await page.goto('/inicio')
    await page.getByRole('button', { name: 'Presentación', exact: true }).click()
    await page.getByRole('button', { name: /Veinte entregas/ }).click()
    await page.getByRole('button', { name: 'Iniciar recorrido' }).click()
    await expect(page.getByRole('button', { name: 'He llegado' })).toBeVisible()
    await page.getByRole('button', { name: 'He llegado' }).click()
    await expect(page.getByRole('button', { name: 'Confirmar entrega' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Confirmar entrega' })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
  expect(errors).toEqual([])
})
