import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
const pending = '/trafico?vista=pendientes'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const popup = (page: Page) => page.getByRole('dialog')

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((e) => e.message)).toEqual([])
})

test('El resumen de la semana lleva al mismo resultado y el reloj conserva la hora', async ({
  page,
}) => {
  await page.goto('/inicio')
  await expect(page.locator('.week-detail strong')).toHaveCount(3)
  const totals = await page.locator('.week-detail strong').allTextContents()
  await page.locator('.week-detail').click()
  await expect(page).toHaveURL(/periodo=7/)
  for (const amount of totals) await expect(page.locator('.fn-metrics')).toContainText(amount)
  await button(page, 'Presentación').click()
  await expect(popup(page)).toContainText('10:20')
  await button(page, '+1 h').click()
  await expect(popup(page)).toContainText('11:20')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(button(page, 'Presentación y reloj')).toHaveText('11:20')
})

test('Tráfico agrupa tres cargas de Barcelona, reordena las entregas y separa una', async ({ page }) => {
  await page.goto(pending)
  const orders = page.getByRole('region', { name: 'Servicios pendientes' })
  for (const id of ['TR-2651', 'TR-2652', 'TR-2653'])
    await orders.getByRole('checkbox', { name: 'Seleccionar ' + id }).check()
  await orders.getByRole('button', { name: 'Proponer rutas' }).click()
  await expect(popup(page).locator('.proposal-item')).toHaveCount(1)
  await expect(popup(page)).toContainText('Se evitan')
  await button(page, 'Guardar sin publicar').click()
  await expect(page.locator('.road-stop-open')).toHaveCount(6)
  const route = page.url()
  const last = await page.locator('.road-stop-open').last().innerText()
  await button(page, 'Subir parada 6').click()
  await expect(page.locator('.road-stop-open').nth(4)).toHaveText(last, { useInnerText: true })
  await button(page, 'Dividir ruta').click()
  await popup(page)
    .getByRole('checkbox', { name: /TR-2653/ })
    .check()
  await popup(page).getByRole('button', { name: 'Dividir ruta' }).click()
  await expect(page).not.toHaveURL(route)
  await expect(page.locator('.road-stop-open')).toHaveCount(2)
  await expect(page.locator('.road-list')).toContainText('TR-2653')
  await page.goto(route)
  await expect(page.locator('.road-stop-open')).toHaveCount(4)
  await expect(page.locator('.road-list')).not.toContainText('TR-2653')
})

test('Búsqueda, filtro, vista guardada y CSV mantienen la misma selección', async ({ page }) => {
  await page.goto(pending)
  const field = page.getByLabel('Buscar en Servicios pendientes')
  await field.fill('Barcelona')
  await button(page, 'Filtros').click()
  await popup(page).getByRole('combobox', { name: 'Vehículo' }).selectOption({ label: 'Furgoneta' })
  await button(page, 'Aplicar filtros').click()
  await expect(button(page, 'Abrir TR-2651')).toBeVisible()
  await expect(button(page, 'Abrir TR-2650')).not.toBeVisible()
  await button(page, 'Columnas').click()
  await popup(page).getByRole('checkbox', { name: 'Distancia' }).check()
  await button(page, 'Listo').click()
  await button(page, 'Vistas guardadas').click()
  await popup(page).getByRole('textbox').fill('Reparto de Barcelona')
  await button(page, 'Guardar vista').click()
  await expect(button(page, 'Reparto de Barcelona')).toBeVisible()
  await page.goto(pending)
  await expect(button(page, 'Abrir TR-2650')).toBeVisible()
  await button(page, 'Vistas guardadas').click()
  await button(page, 'Reparto de Barcelona').click()
  await expect(field).toHaveValue('Barcelona')
  await expect(page.getByRole('columnheader', { name: 'Distancia' })).toBeVisible()
  await expect(button(page, 'Abrir TR-2650')).not.toBeVisible()
  await page.getByRole('checkbox', { name: 'Seleccionar TR-2651' }).check()
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Exportar selección en CSV').click(),
  ])
  const content = await readFile(await csv.path(), 'utf-8')
  expect(content).toContain('TR-2651')
  expect(content).not.toContain('TR-2652')
  await field.fill('TR-999999')
  await expect(page.getByText('Sin coincidencias')).toBeVisible()
  await button(page, 'Limpiar filtros').first().click()
  await expect(button(page, 'Abrir TR-2650')).toBeVisible()
})

test('Resolver la reserva de mercancía libera la facturación de ese envío', async ({ page }) => {
  await page.goto('/facturacion?tab=bloqueadas')
  await expect(button(page, 'Abrir TR-2505')).toBeVisible()
  await page.goto('/incidencias/IN-101')
  await button(page, 'Resolver').click()
  await expect(button(page, 'Confirmar resolución')).toBeDisabled()
  await popup(page)
    .getByRole('textbox')
    .fill('Se confirmó la recepción completa y se revisó el embalaje.')
  await button(page, 'Confirmar resolución').click()
  await expect(page.locator('.page-subtitle')).toContainText('Resuelta')
  await page.goto('/facturacion?tab=pendientes')
  await page.getByLabel('Buscar en Pendientes de facturar').fill('TR-2505')
  await expect(button(page, 'Abrir TR-2505')).toBeVisible()
})

test('La semana y la agenda muestran las horas y abren la ruta tocada en móvil', async ({
  browser,
  baseURL,
}) => {
  const p = await browser.newPage({
    baseURL,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 800 },
  })
  try {
    await p.goto('/trafico?vista=calendario')
    const days = p.getByRole('navigation', { name: 'Día de la semana' })
    await expect(days.getByRole('button')).toHaveCount(7)
    await days.getByRole('button').first().tap()
    await expect(days.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true')
    await days.locator('[aria-current=date]').tap()
    await expect(p.locator('.calendar-day:visible')).toHaveCount(1)
    await p.getByLabel('Vista de tráfico').selectOption('linea')
    const route = p.getByRole('button', { name: /Barcelona → Madrid.*R-201/ })
    await expect(route).toContainText('05:52')
    expect(
      await p.locator('.time-scroll').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThan(2)
    await route.tap()
    await expect(p).toHaveURL(/rutas\/R-201/)
    expect(await p.pageErrors()).toEqual([])
  } finally {
    await p.close()
  }
})

test('Volver a la dirección pública permite elegir otro perfil sin perder la actividad', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Conductor de camión/ }).click()
  await expect(page.getByRole('heading', { name: 'Mi jornada' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Elige tu perfil' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /Dirección.*Marta Puig/ }).click()
  await expect(page).toHaveURL(/\/inicio$/)
  await expect(page.getByRole('heading', { name: 'Centro de operaciones' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Centro de operaciones' })).toBeVisible()
})
