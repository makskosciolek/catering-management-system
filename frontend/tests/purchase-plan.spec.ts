import { expect, test } from '@playwright/test'

test('lista zakupów pokazuje niepełne dane, pusty wynik i błąd odświeżenia', async ({
  page,
}, info) => {
  await page.route('**/api/orders/v1/auth/me/', (route) =>
    route.fulfill({
      json: { id: 'manager', role: 'manager', first_name: 'Marta', last_name: 'Nowak' },
    }),
  )
  const missing = '00000000-0000-4000-8000-000000000003'
  await page.route('**/api/orders/v1/menu/', (route) =>
    route.fulfill({ json: [{ id: missing, name: 'Zupa sezonowa' }] }),
  )
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  let state = 'partial'
  await page.route('**/api/inventory/v1/purchase-plan/?*', async (route) => {
    await ready
    const through = new URL(route.request().url()).searchParams.get('through')
    if (state === 'error') return route.fulfill({ status: 503, json: {} })
    return route.fulfill({
      json: {
        through,
        missing_recipes: state === 'partial' ? [missing] : [],
        lines:
          state === 'partial'
            ? [
                {
                  ingredient_id: 'rice',
                  name: 'Ryż długoziarnisty do dań z warzywami i kurczakiem w sosie pomidorowym',
                  unit: 'kg',
                  available: '3.000',
                  needed: '5.000',
                  minimum: '1.000',
                  to_buy: '3.000',
                },
              ]
            : [],
      },
    })
  })
  await page.goto('/warehouse/purchase-plan')
  await expect(page.getByText('Obliczanie zakupów…')).toBeVisible()
  release()
  await expect(page.getByText('Zupa sezonowa')).toBeVisible()
  await expect(page.getByText('Lista jest niepełna.')).toBeVisible()
  const date = page.getByLabel('Dostawy do dnia włącznie')
  await page.getByRole('link', { name: 'Lista zakupów' }).focus()
  await page.keyboard.press('Tab')
  await expect(date).toBeFocused()
  await expect(page.locator('td[data-label="Do kupienia"]')).toHaveText('3\u00a0kg')
  const chrome = await page.context().newCDPSession(page)
  for (const width of [390, 1280, 1920, 1536]) {
    await page.setViewportSize({ width, height: 900 })
    const scale = width === 1536 ? 1.25 : 1
    await chrome.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: scale,
      mobile: false,
    })
    await expect.poll(() => page.evaluate(() => window.devicePixelRatio)).toBe(scale)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath('purchase-' + width + '.png') })
  }
  await chrome.send('Emulation.clearDeviceMetricsOverride')
  await date.clear()
  await expect(page.getByText('Wybierz ostatni dzień dostawy.')).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
  state = 'error'
  await date.fill('2028-04-02')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByText('Zupa sezonowa')).toHaveCount(0)
  state = 'empty'
  await page.getByRole('button', { name: 'Ponów' }).click()
  await expect(page.getByText(/Zapas wystarczy na dostawy do 2 kwi 2028/)).toBeVisible()
})
