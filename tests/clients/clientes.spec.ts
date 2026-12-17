import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const click = async (page: Page, name: string | RegExp) => button(page, name).first().click()
const modal = (page: Page) => page.getByRole('dialog')

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((e) => e.message)).toEqual([])
})

test('crea y edita una cuenta con centro propio y la precarga en la solicitud', async ({ page }) => {
  await page.goto('/clientes')
  await click(page, 'Nuevo cliente')
  const sheet = modal(page)
  const values = {
    Empresa: 'Fibras del Vallès',
    NIF: 'B-00090909',
    'Persona de contacto': 'Vega Prado',
    Teléfono: '000000000',
    'Correo de contacto': 'vega@empresa.example',
  }
  for (const [name, value] of Object.entries(values))
    await sheet.getByRole('textbox', { name, exact: true }).fill(value)
  await sheet.getByRole('spinbutton', { name: /Tarifa por km/ }).fill('2.25')
  await click(page, 'Registrar otro centro')
  await sheet.getByRole('textbox', { name: 'Nombre del centro' }).fill('Nave del Puerto')
  await sheet.getByRole('combobox', { name: /Localidad/ }).fill('Valencia')
  await sheet.getByRole('textbox', { name: 'Dirección', exact: true }).fill('Avenida del Puerto, 15')
  await sheet.getByRole('textbox', { name: 'Muelle o punto de acceso' }).fill('Muelle 13')
  await click(page, 'Crear cliente')
  await expect(page.getByRole('heading', { name: 'Fibras del Vallès' })).toBeVisible()
  const url = page.url()
  const id = new URL(url).pathname.split('/').pop()!
  await expect(page.getByText('2,25 €/km')).toBeVisible()
  await click(page, 'Editar cliente')
  await modal(page).getByRole('textbox', { name: 'Persona de contacto' }).fill('Marta Prado')
  await click(page, 'Guardar cambios')
  await page.reload()
  await expect(page.getByText('Marta Prado')).toBeVisible()
  await click(page, 'Nuevo servicio')
  await expect(page).toHaveURL(/\/expediciones\/nueva/)
  expect(new URL(page.url()).searchParams.get('cliente')).toBe(id)
  await expect(page.getByText('Avenida del Puerto, 15 · Valencia')).toBeVisible()
  await expect(page.getByText(/Vega Prado · Muelle 13/)).toBeVisible()
  await page.goto(url)
  await click(page, 'Archivar')
  await click(page, 'Archivar cliente')
  await expect(page.getByText('Archivado', { exact: true })).toBeVisible()
  await expect(button(page, 'Nuevo servicio')).toHaveCount(0)
  await click(page, 'Reactivar')
  await click(page, 'Reactivar cliente')
  await expect(button(page, 'Nuevo servicio')).toBeVisible()
})

test('el mapa de centros permite iniciar la recogida con cliente y origen elegidos', async ({
  page,
}) => {
  await page.goto('/centros')
  await click(page, 'Mapa')
  const picker = page.getByRole('combobox', { name: 'Buscar un centro' })
  await picker.fill('Terminal del Turia')
  await page
    .getByRole('option', { name: /Terminal del Turia/ })
    .first()
    .click()
  await click(page, 'Ver centro')
  await expect(page).toHaveURL(/\/centros\/CT-04/)
  await expect(page.getByText('Muelle 4', { exact: true }).first()).toBeVisible()
  await click(page, 'Recoger aquí')
  await modal(page)
    .getByRole('button', { name: /Lumbre Hogar/ })
    .click()
  await expect(page).toHaveURL(/\/expediciones\/nueva/)
  const p = new URL(page.url()).searchParams
  expect(p.get('cliente')).toBe('CL-01')
  expect(p.get('origen')).toBe('CT-04')
  await expect(page.getByText(/Ronda del Comercio, 9 · Valencia/)).toBeVisible()
})

test('reconcilia palés desde el móvil sin modificar el justificante original', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/clientes/CL-02')
  await page.getByRole('combobox', { name: 'Apartado de cliente' }).selectOption('pales')
  await click(page, 'Registrar recuperación')
  const units = modal(page).getByRole('spinbutton', { name: /Palés recuperados/ })
  const pending = Number(await units.inputValue())
  expect(pending).toBeGreaterThan(1)
  await units.fill('1')
  await modal(page)
    .getByRole('textbox', { name: /Albarán o lugar/ })
    .fill('Albarán de retorno 141')
  await click(page, 'Confirmar recuperación')
  await expect(modal(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Por recuperar', { exact: true }).locator('..')).toContainText(
    String(pending - 1),
  )
  await page.getByPlaceholder('Buscar albarán o expedición').fill('retorno 141')
  await expect(
    page.getByText('Albarán de retorno 141', { exact: true }).filter({ visible: true }),
  ).toBeVisible()
  await page.getByPlaceholder('Buscar albarán o expedición').fill('TR-2501')
  await click(page, 'Ver justificante')
  await expect(page).toHaveURL(/\/documentos\/pod\/TR-2501/)
  await expect(page.locator('.fn-paper')).toContainText('6 entregados · 6 recuperados')
})

test('tráfico consulta los centros sin ver el saldo, las tarifas ni el portal del cliente', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, /Jefe de tráfico/)
  await expect(page).toHaveURL(/\/trafico/)
  await page.goto('/clientes/CL-02')
  await expect(page.getByRole('heading', { name: 'Marea Equipamiento' })).toBeVisible()
  await expect(page.locator('.crm-page')).not.toContainText('€')
  await expect(button(page, 'Ver portal')).toHaveCount(0)
  await expect(button(page, 'Editar cliente')).toHaveCount(0)
  await click(page, /^Centros 3$/)
  await expect(page.getByText('Terminal del Turia', { exact: true })).toBeVisible()
})
