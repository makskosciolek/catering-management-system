import { expect, test } from '@playwright/test'
import { signIn } from '../session'
import { checkTrial } from './environment'

test('panele menedżera mieszczą się na ekranie', async ({ page }, info) => {
  checkTrial()
  await signIn(page.request, 'manager@smakbox.example')
  const browser = await page.context().newCDPSession(page)
  const screens = {
    orders: 'Panel zamówień',
    warehouse: 'Stany składników',
    'warehouse/purchase-plan': 'Lista zakupów',
    kitchen: 'Porcje według dań',
    deliveries: 'Wyniki dnia',
  }
  for (const [path, name] of Object.entries(screens)) {
    await page.goto('/' + path)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    if (path === 'orders') await expect(page.getByRole('table')).toBeVisible()
    if (path === 'warehouse/purchase-plan') {
      await expect(page.getByText('Obliczanie zakupów…')).toBeHidden()
    }
    await expect(page.getByRole('alert')).toHaveCount(0)
    for (const width of [390, 1280, 1920, 1536]) {
      await page.setViewportSize({ width, height: 900 })
      const scale = width === 1536 ? 1.25 : 1
      await browser.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: scale,
        mobile: false,
      })
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
      await expect.poll(() => page.evaluate(() => window.devicePixelRatio)).toBe(scale)
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
      await page.screenshot({ path: info.outputPath(path.split('/').pop() + '-' + width + '.png') })
    }
    await browser.send('Emulation.clearDeviceMetricsOverride')
  }
})
