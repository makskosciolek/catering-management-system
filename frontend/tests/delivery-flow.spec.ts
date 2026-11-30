import { expect, test } from '@playwright/test'
import { csrfHeaders, signIn } from './session'

for (const delivered of [true, false]) {
  const finalStatus = delivered ? 'Doręczone' : 'Dostawa nieudana'
  test('od koszyka do wyniku dostawy: ' + finalStatus, async ({ page, browser, baseURL }, info) => {
    test.setTimeout(90_000)
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(
      new Date(Date.now() + (delivered ? 12 : 13) * 86_400_000),
    )
    const email = 'delivery-' + Date.now() + '@example.com'
    const address = 'ul. Testowa 26, Kraków'
    const phone = '500600701'
    await page.goto('/register')
    await page.getByLabel('Imię', { exact: true }).fill('Ewa')
    await page.getByLabel('Nazwisko', { exact: true }).fill('Testowa')
    await page.getByLabel('Adres e-mail').fill(email)
    await page.getByLabel('Hasło').fill('Browser-check-2026!')
    await page.getByRole('button', { name: 'Utwórz konto' }).click()
    await page.getByRole('button', { name: 'Dodaj Kurczak z pieca', exact: true }).click()
    await page.getByLabel('Termin dostawy').fill(day)
    await page.getByLabel('Adres dostawy').fill(address)
    await page.getByLabel('Telefon kontaktowy').fill(phone)
    await page.getByRole('button', { name: 'Złóż zamówienie' }).click()
    await expect(page.getByText('Składniki zarezerwowane')).toBeVisible({ timeout: 15_000 })
    const code = await page.getByRole('heading', { level: 1 }).innerText()
    const id = new URL(page.url()).pathname.split('/').pop()!
    const kitchen = await browser.newPage({ baseURL })
    const manager = await browser.newPage({ baseURL })
    const driver = await browser.newPage({ baseURL, viewport: { width: 375, height: 812 } })
    const other = await browser.newContext({ baseURL })
    try {
      await Promise.all([
        signIn(kitchen.request, 'kuchnia@smakbox.example'),
        signIn(manager.request, 'manager@smakbox.example'),
        signIn(driver.request, 'kierowca@smakbox.example'),
        signIn(other.request, 'kierowca2@smakbox.example'),
      ])
      await kitchen.goto('/')
      await kitchen.getByLabel('Termin dostawy').fill(day)
      const production = kitchen.getByRole('article', { name: code })
      await expect(production.getByText('Do przygotowania')).toBeVisible()
      await expect(production.getByText('Kurczak z pieca × 1')).toBeVisible()
      await expect(kitchen.locator('dl').getByText('Kurczak z pieca')).toBeVisible()
      await kitchen.screenshot({ path: info.outputPath('kuchnia.png') })
      await production.getByRole('button', { name: 'Rozpocznij przygotowanie' }).click()
      await production.getByRole('button', { name: 'Oznacz jako przygotowane' }).click()
      await production.getByRole('button', { name: 'Oznacz jako spakowane' }).click()
      await expect(page.getByText('Spakowane', { exact: true })).toBeVisible()

      await manager.goto('/deliveries')
      await manager.getByLabel('Termin dostawy').fill(day)
      const dispatch = manager.getByRole('article', { name: code })
      await dispatch.getByLabel('Kierowca').selectOption({ label: 'Adam Wrona' })
      await dispatch.getByRole('button', { name: 'Przydziel' }).click()
      await expect(page.getByText('U kierowcy', { exact: true })).toBeVisible()
      await manager.screenshot({ path: info.outputPath('przydzial.png') })

      const path = '/api/fulfillment/v1/deliveries/' + id + '/'
      expect((await other.request.get(path + 'contact/')).status()).toBe(404)
      expect(
        (
          await other.request.post(path + 'result/', {
            headers: await csrfHeaders(other.request),
            data: { outcome: 'failed' },
          })
        ).status(),
      ).toBe(404)
      await driver.goto('/')
      await driver.getByLabel('Termin dostawy').fill(day)
      const own = driver.getByRole('article', { name: code })
      await own.getByRole('button', { name: 'Pokaż adres i telefon' }).click()
      await expect(own.getByText(address)).toBeVisible()
      await expect(own.getByRole('link', { name: phone })).toHaveAttribute('href', 'tel:' + phone)
      expect(
        await driver.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true)
      await driver.screenshot({ path: info.outputPath('kierowca.png'), fullPage: true })
      if (!delivered) driver.once('dialog', (dialog) => dialog.accept())
      await own
        .getByRole('button', {
          name: delivered ? 'Potwierdź doręczenie' : 'Zgłoś nieudaną dostawę',
        })
        .click()
      await expect(own.getByText(finalStatus, { exact: true })).toBeVisible()
      await expect(own.getByText(address)).toHaveCount(0)
      await expect(page.getByText(finalStatus, { exact: true })).toBeVisible()
      const label = delivered ? 'Doręczone' : 'Nieudane'
      await expect(
        manager
          .locator('dl div')
          .filter({ has: manager.getByText(label, { exact: true }) })
          .locator('dd'),
      ).toHaveText('1', { timeout: 10_000 })
    } finally {
      await Promise.all([kitchen.close(), manager.close(), driver.close(), other.close()])
    }
  })
}
