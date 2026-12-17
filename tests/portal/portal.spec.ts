import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([])
})

test('filtra las incidencias, repite el servicio y permite pasar a la misma solicitud en oficina', async ({
  page,
}) => {
  await page.goto('/portal')
  await button(page, /^Incidencias/).click()
  await expect(page.getByRole('heading', { name: 'Incidencias' })).toBeVisible()
  await button(page, /^Historial/).click()
  await page.getByLabel('Buscar envíos').fill('TR-2701')
  await button(page, /TR-2701/).click()
  await expect(page).toHaveURL(/\/portal\/TR-2701/)
  await button(page, 'Repetir envío').click()
  await expect(page).toHaveURL(/\/portal\/nueva\?repetir=TR-2701/)
  await button(page, 'Solicitar transporte').last().click()
  await expect(page).toHaveURL(/\/portal\/TR-[A-Z0-9]{7}$/)
  const order = new URL(page.url()).pathname.split('/').pop()!
  await expect(page.getByRole('article', { name: 'Envío ' + order })).toContainText('Solicitud recibida')
  await button(page, /^Cambiar perfil/).click()
  await button(page, /^Ver en oficina/).click()
  await expect(page).toHaveURL('/expediciones/' + order)
  await expect(page.getByRole('heading', { name: order })).toBeVisible()
})

test.describe('Consulta móvil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('el destinatario recibe un trayecto aislado y no tiene acceso al justificante', async ({
    page,
  }) => {
    await page.goto('/portal')
    await button(page, 'Ver seguimiento').tap()
    await button(page, 'Compartir seguimiento').tap()
    const preview = page.getByRole('link', { name: 'Ver como destinatario' })
    const address = await preview.getAttribute('href')
    expect(address).toMatch(/\/seguimiento\/TR-2601$/)
    await expect(page.getByLabel('Enlace de seguimiento')).toHaveValue(address!)
    const [recipient] = await Promise.all([page.waitForEvent('popup'), preview.tap()])
    await expect(recipient.getByRole('heading', { name: /Entrega prevista/ })).toBeVisible()
    await expect(recipient.getByRole('application', { name: /Mapa/ })).toBeVisible()
    await expect(recipient.getByRole('navigation')).toHaveCount(0)
    await expect(recipient.locator('body')).not.toContainText(
      /Lumbre Hogar|TR-270|Avenida de la Industria|4518 MTZ/,
    )
    await recipient.goto('/seguimiento/TR-2701')
    await expect(recipient.getByRole('heading', { name: /Entrega confirmada/ })).toBeVisible()
    await expect(recipient.locator('body')).not.toContainText(/Justificante|Firma|Andrés Campos|Factura/)
    await expect(recipient.locator('img')).toHaveCount(0)
    await recipient.goto('/seguimiento/TR-2801')
    await expect(recipient.getByText('Seguimiento no disponible')).toBeVisible()
    await expect(recipient.getByRole('application')).toHaveCount(0)
    expect(await recipient.pageErrors()).toEqual([])
  })

  test('abre la oferta y la factura de la cuenta y descarga un justificante en PDF', async ({
    page,
  }) => {
    await page.goto('/portal')
    await button(page, /^Presupuestos/).tap()
    await button(page, 'Abrir TR-2804').tap()
    await expect(button(page, 'Aceptar presupuesto')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Portal del cliente' })).toBeVisible()
    await expect(button(page, 'Aceptar presupuesto')).toBeVisible()
    await expect(page.getByText('Coste estimado')).toHaveCount(0)
    await button(page, 'Facturas').tap()
    await button(page, /^Abrir F-\d{4}-4192$/).tap()
    await expect(page).toHaveURL(/\/facturacion\/F-\d{4}-4192/)
    await button(page, 'Volver').tap()
    await expect(page).toHaveURL(/\/portal\?vista=facturas/)
    await button(page, 'Justificantes').tap()
    await page.getByLabel('Buscar en Justificantes').fill('TR-2701')
    await button(page, 'Abrir TR-2701').tap()
    const [pdf] = await Promise.all([page.waitForEvent('download'), button(page, 'Descargar PDF').tap()])
    expect(pdf.suggestedFilename()).toContain('TR-2701')
    expect((await readFile(await pdf.path())).toString('ascii', 0, 5)).toBe('%PDF-')
    await button(page, 'Volver').tap()
    await expect(page.getByLabel('Buscar en Justificantes')).toHaveValue('TR-2701')
  })
})
