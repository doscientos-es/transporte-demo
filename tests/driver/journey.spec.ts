import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = async (page: Page, name: string) => button(page, name).click()

async function sheetReady(page: Page) {
  await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('[data-slot=bottom-sheet-overlay][data-entering]')).toHaveCount(0)
}

async function openSheet(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  await sheetReady(page)
}

async function begin(page: Page, profile: 'truck' | 'van' = 'van') {
  await page.goto('/')
  await page
    .getByRole('button', { name: profile === 'van' ? /Repartidor de furgoneta/ : /Conductor de camión/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Mi jornada' })).toBeVisible()
}

async function sign(page: Page) {
  const area = page.locator('[data-slot=signature-pad-surface]')
  await area.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(area).toBeInViewport({ ratio: 0.99 })
  const bounds = await area.boundingBox()
  const action = await page.locator('.dr-form-end').boundingBox()
  if (!bounds || !action || bounds.y + bounds.height > action.y)
    throw new Error('La zona de firma tiene que estar al alcance de la mano')
  const points = [
    [0.12, 0.64],
    [0.24, 0.23],
    [0.2, 0.72],
    [0.34, 0.4],
    [0.4, 0.58],
    [0.62, 0.35],
    [0.48, 0.65],
    [0.76, 0.46],
  ]
  await page.mouse.move(bounds.x + points[0][0] * bounds.width, bounds.y + points[0][1] * bounds.height)
  await page.mouse.down()
  for (const [x, y] of points.slice(1))
    await page.mouse.move(bounds.x + x * bounds.width, bounds.y + y * bounds.height, { steps: 4 })
  await page.mouse.up()
  await expect(area.locator('svg path')).toHaveCount(1)
}

async function enterDelivery(page: Page) {
  await click(page, 'He llegado')
  await click(page, 'Confirmar entrega')
  await expect(page.getByRole('heading', { name: 'Confirmar entrega' })).toBeVisible()
}

test.describe('Jornada del conductor', () => {
  test('el relevo publicado recibe el punto de encuentro y entrega sin repetir recogida', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.goto('/')
    await openSheet(page, 'Presentación')
    await page.getByRole('button', { name: /Avería en la A-2/ }).click()
    await click(page, 'Iniciar recorrido')
    await openSheet(page, 'Asignar relevo')
    await expect(page.getByRole('dialog')).toContainText('R-201')
    await click(page, 'Reasignar y publicar')
    await expect(page.getByText('Relevo publicado', { exact: true })).toBeVisible()
    await click(page, 'Abrir conductor')
    await openSheet(page, /Relevo en Zaragoza/)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Punto de relevo')
    await expect(dialog).toContainText('Madrid')
    await expect(dialog.getByRole('link', { name: 'Abrir Google Maps' })).toHaveAttribute(
      'href',
      /destination=/,
    )
    await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await openSheet(page, 'Iniciar jornada')
    for (const check of await dialog.getByRole('checkbox').all()) await check.check()
    await dialog.getByRole('button', { name: 'Iniciar jornada' }).click()
    await click(page, 'Iniciar ruta')
    await enterDelivery(page)
    await expect(page.locator('.dr-date')).toHaveText('TR-2601')
    await sign(page)
    await click(page, 'Confirmar entrega')
    await expect(page.getByRole('heading', { name: 'Ruta terminada' })).toBeVisible()
    await expect(page.getByText('Tu tramo', { exact: true })).toBeVisible()
    await openSheet(page, 'Finalizar jornada')
    await click(page, 'Guardar y finalizar')
    await expect(page.getByRole('heading', { name: 'Jornada finalizada' })).toBeVisible()
    await click(page, 'Ver justificante · TR-2601')
    await expect(page.getByRole('img', { name: /Firma/ }).first()).toBeVisible()
  })
  test('el retorno publicado abre una segunda jornada sin reutilizar el cierre de la primera', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.goto('/')
    await openSheet(page, 'Presentación')
    await page.getByRole('button', { name: /Una vuelta con carga/ }).click()
    await click(page, 'Iniciar recorrido')
    await expect(page.getByText('TR-2650', { exact: false }).first()).toBeVisible()
    await openSheet(page, 'Incorporar retorno')
    await expect(page.getByRole('dialog')).toContainText('TR-2650')
    await click(page, 'Asignar y publicar')
    await expect(page).toHaveURL(/\/rutas\/R-/)
    await click(page, 'Abrir conductor')
    await openSheet(page, 'Iniciar jornada')
    const dialog = page.getByRole('dialog')
    for (const check of await dialog.getByRole('checkbox').all()) await check.check()
    await dialog.getByRole('button', { name: 'Iniciar jornada' }).click()
    await click(page, 'Iniciar ruta')
    await click(page, 'He llegado')
    await click(page, 'Confirmar recogida')
    await expect(page.locator('.dr-date')).toHaveText('TR-2650')
    await page.getByLabel(/He comprobado que la carga/).check()
    await click(page, 'Confirmar recogida')
    await enterDelivery(page)
    await sign(page)
    await click(page, 'Confirmar entrega')
    await expect(page.getByRole('heading', { name: 'Ruta terminada' })).toBeVisible()
    await openSheet(page, 'Finalizar jornada')
    await click(page, 'Guardar y finalizar')
    await expect(page.getByRole('heading', { name: 'Jornada finalizada' })).toBeVisible()
    await click(page, 'Ver justificante · TR-2650')
    await expect(page.getByRole('img', { name: /Firma/ }).first()).toBeVisible()
  })
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test.beforeEach(({ page }) => {
    page.setDefaultTimeout(9_000)
  })

  test('el conductor asignado revisa el vehículo antes de la recogida publicada', async ({ page }) => {
    await page.addInitScript(() =>
      sessionStorage.setItem('tramo.profile', JSON.stringify({ role: 'truck', driverId: 'D-11' })),
    )
    await page.goto('/conductor?ruta=R-211')
    await openSheet(page, 'Iniciar jornada')
    const dialog = page.getByRole('dialog')
    const start = dialog.getByRole('button', { name: 'Iniciar jornada' })
    await start.click()
    await expect(dialog.getByText('Falta comprobar algún punto de la revisión.')).toBeVisible()
    const checks = dialog.getByRole('checkbox')
    await expect(checks).toHaveCount(4)
    for (const check of await checks.all()) await check.check()
    await start.click()
    await click(page, 'Iniciar ruta')
    await click(page, 'He llegado')
    await click(page, 'Confirmar recogida')
    await page.getByLabel(/Observaciones de recogida/).fill('Precinto confirmado')
    await page.getByLabel(/He comprobado que la carga/).check()
    await click(page, 'Confirmar recogida')
    await expect(page.getByText('Etapa 2 de 2')).toBeVisible()
    await enterDelivery(page)
    await sign(page)
    await click(page, 'Confirmar entrega')
    await expect(page.getByRole('heading', { name: 'Ruta terminada' })).toBeVisible()
  })

  test('el escenario de veinte entregas termina sin perder reintentos ni cargar datos a mano', async ({
    page,
  }) => {
    test.setTimeout(150_000)
    await page.goto('/')
    await openSheet(page, 'Presentación')
    await page.getByRole('button', { name: /Veinte entregas/ }).click()
    await click(page, 'Iniciar recorrido')
    await expect(page.getByText('Entrega 1 de 20')).toBeVisible()
    for (let i = 1; i <= 21; i++) {
      if (i === 2) {
        await click(page, 'He llegado')
        await click(page, 'Destinatario ausente')
        await click(page, 'Reintentar al final de la ruta')
      } else if (i === 4) {
        await click(page, 'Incidencia')
        await page.getByRole('combobox', { name: 'Motivo' }).selectOption({ label: 'Reprogramación' })
        await click(page, 'Reprogramar')
      } else {
        await enterDelivery(page)
        if (i === 1) await sign(page)
        else {
          await click(page, 'Foto de entrega')
          await click(page, 'Usar imagen del bulto')
        }
        await click(page, 'Confirmar entrega')
      }
      if (i === 10) {
        await expect(page.getByText('Entrega 11 de 20')).toBeVisible()
        await page.reload()
        await expect(page.getByText('Entrega 11 de 20')).toBeVisible()
      }
    }
    await expect(page.getByText('19/20', { exact: true })).toBeVisible()
    await openSheet(page, 'Finalizar jornada')
    await click(page, 'Guardar y finalizar')
    await expect(page.getByRole('heading', { name: 'Jornada finalizada' })).toBeVisible()
    await click(page, 'Cuenta')
    await openSheet(page, 'Presentación')
    await click(page, 'Reiniciar recorrido')
    await click(page, 'Iniciar recorrido')
    await expect(page.getByText('Entrega 1 de 20')).toBeVisible()
    await expect(page.getByText('0 entregadas')).toBeVisible()
  })
  test('el lector valida la etiqueta y el justificante firmado sobrevive a una recarga', async ({
    page,
  }) => {
    const issues: string[] = []
    page.on('pageerror', (error) => issues.push(error.message))
    await begin(page)
    await expect(page.getByText('Entrega 7 de 20')).toBeVisible()
    await enterDelivery(page)
    await click(page, 'Escanear etiqueta')
    await page.getByLabel('Código manual').fill('TR-2709')
    await expect(page.getByText(/El código no coincide con TR-2707/)).toBeVisible()
    await click(page, 'Leer etiqueta')
    await expect(button(page, 'Verificado · TR-2707')).toBeVisible()
    await click(page, 'Confirmar entrega')
    await expect(page.getByText(/Falta la firma/)).toBeVisible()
    await page.getByLabel('Persona que recibe').fill('Mar de la Torre')
    await sign(page)
    await click(page, 'Borrar firma')
    await expect(page.locator('[data-slot=signature-pad-surface] svg path')).toHaveCount(0)
    await sign(page)
    await click(page, 'Confirmar entrega')
    await expect(page.getByText('Entrega 8 de 20')).toBeVisible()
    await click(page, 'Ver justificante · TR-2707')
    await page.reload()
    const signature = page.getByRole('img', { name: 'Firma · Mar de la Torre' })
    await expect(signature).toBeVisible()
    await expect(signature).toHaveAttribute('src', /^data:image\/png/)
    const ready = page.waitForEvent('download')
    await click(page, 'Descargar PDF')
    const file = await ready
    expect(file.suggestedFilename()).toMatch(/\.pdf$/i)
    expect(await file.failure()).toBeNull()
    await click(page, 'Volver')
    await expect(page.getByText('Entrega 8 de 20')).toBeVisible()
    expect(issues).toEqual([])
  })

  test('reparto con fotografía, segundo intento y cambio de fecha', async ({ page }) => {
    await begin(page)
    await enterDelivery(page)
    await click(page, 'Foto de entrega')
    await click(page, 'Usar imagen del bulto')
    await expect(page.getByRole('img', { name: 'Imagen adjunta 1' })).toBeVisible()
    await click(page, 'Confirmar entrega')
    await expect(page.getByText('Entrega 8 de 20')).toBeVisible()
    await click(page, 'He llegado')
    await click(page, 'Destinatario ausente')
    await click(page, 'Usar imagen del bulto')
    await click(page, 'Reintentar al final de la ruta')
    await expect(page.getByText('Entrega 9 de 20')).toBeVisible()
    await click(page, 'Incidencia')
    await page.getByRole('combobox', { name: 'Motivo' }).selectOption({ label: 'Reprogramación' })
    await click(page, 'Reprogramar')
    await expect(page.getByText('Entrega 10 de 20')).toBeVisible()
    await click(page, 'Ruta')
    await page.getByRole('textbox', { name: 'Buscar parada' }).fill('TR-2708')
    await expect(page.getByText('1 parada', { exact: true })).toBeVisible()
    await page.getByLabel('Estado de las paradas').selectOption('all')
    await expect(page.getByText('2 paradas', { exact: true })).toBeVisible()
    await expect(page.getByText('Fallida', { exact: true })).toBeVisible()
    await page.getByRole('textbox', { name: 'Buscar parada' }).fill('TR-2709')
    await expect(page.getByText('Reprogramada', { exact: true })).toBeVisible()
  })

  test('se conserva el gasto corregido, el ticket y los litros', async ({ page }) => {
    await begin(page)
    await click(page, 'Gastos')
    await click(page, 'Registrar gasto')
    await click(page, 'Leer ticket disponible')
    await click(page, 'Leer ticket de combustible')
    await expect(page.getByLabel('Importe (€)')).toHaveValue('72,96')
    await page.getByLabel('Importe (€)').fill('71,25')
    await page.getByLabel('Litros').fill('47,5')
    await page.getByLabel('Depósito lleno').check()
    await page.getByRole('button', { name: /Guardar gasto/ }).click()
    await expect(page.getByText(/Revisa la lectura/)).toBeVisible()
    const meter = page.getByLabel('Odómetro')
    const previous = await meter.getAttribute('placeholder')
    await meter.fill(String(Number(previous) + 15))
    await page.getByRole('button', { name: /Guardar gasto/ }).click()
    await expect(page.getByText('Estación Vía Norte')).toBeVisible()
    await page.reload()
    await openSheet(page, /Estación Vía Norte/)
    await expect(page.getByText(/47,50 L/)).toBeVisible()
    await click(page, 'Abrir ticket')
    await expect(page.getByRole('heading', { name: 'Ticket de gasto' }).first()).toBeVisible()
    await expect(page.locator('figure img').first()).toHaveAttribute('src', /^data:image\/png/)
  })

  test('el tráiler registra pausa, espera, palés, daños y firma con reserva', async ({ page }) => {
    await begin(page, 'truck')
    await openSheet(page, 'Hacer pausa')
    await click(page, 'Iniciar pausa')
    await expect(page.locator('.dr-action')).toContainText('Finalizar pausa')
    await page.locator('.dr-action').getByRole('button', { name: 'Finalizar pausa' }).click()
    await sheetReady(page)
    await click(page, '45 min')
    await page.getByRole('button', { name: /Reanudar a las/ }).click()
    await click(page, 'He llegado')
    await openSheet(page, 'Registrar espera en muelle')
    await click(page, '90 min')
    await page.getByRole('button', { name: /Muelle disponible a las/ }).click()
    await click(page, 'Confirmar entrega')
    await click(page, 'Reducir bultos entregados')
    await click(page, 'Aumentar palés recuperados')
    await page.getByLabel('Hay mercancía dañada').check()
    await page
      .getByLabel('Reserva de entrega')
      .fill('Embalaje abierto, un bulto se queda en el vehículo.')
    await click(page, 'Usar imagen del bulto')
    await sign(page)
    await click(page, 'Confirmar entrega parcial')
    await expect(page.getByRole('heading', { name: 'Ruta terminada' })).toBeVisible()
    await openSheet(page, 'Finalizar jornada')
    await click(page, 'Guardar y finalizar')
    await expect(page.getByRole('heading', { name: 'Jornada finalizada' })).toBeVisible()
    await click(page, 'Ver justificante · TR-2601')
    await expect(page.getByText(/Embalaje abierto/).first()).toBeVisible()
    await expect(page.locator('figure img')).toHaveCount(2)
  })
})
