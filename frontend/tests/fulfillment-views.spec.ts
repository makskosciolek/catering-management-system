import { expect, test } from '@playwright/test'
import { signIn } from './session'

test('kuchnia otwiera plan dnia, magazyn ma odczyt, a kierowca własną listę na telefonie', async ({
  page,
}) => {
  await signIn(page.request, 'kuchnia@smakbox.example')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Produkcja w kuchni' })).toBeVisible()
  await page.getByLabel('Termin dostawy').fill('2099-06-01')
  await expect(page.getByText('Brak porcji na ten dzień.')).toBeVisible()
  await expect(page.getByText('Brak zamówień na wybrany dzień.')).toBeVisible()
  await page.goto('/deliveries')
  await expect(page).toHaveURL(/\/kitchen$/)
  await signIn(page.request, 'magazyn@smakbox.example')
  await page.goto('/kitchen')
  await expect(page.getByRole('heading', { name: 'Produkcja w kuchni' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Dostawy', exact: true })).toHaveCount(0)

  await signIn(page.request, 'kierowca@smakbox.example')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Moje dostawy' })).toBeVisible()
  await page.getByLabel('Termin dostawy').fill('2099-06-01')
  await expect(page.getByText('Brak przydzielonych dostaw na wybrany dzień.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Kuchnia' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

test('menedżer przechodzi do przydziału i zmienia dzień podsumowania', async ({ page }) => {
  await signIn(page.request, 'manager@smakbox.example')
  await page.goto('/')
  await page.getByRole('link', { name: 'Dostawy', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Przydział dostaw' })).toBeVisible()
  await page.getByLabel('Termin dostawy').fill('2099-06-02')
  await expect(page.getByRole('heading', { name: 'Wyniki dnia' })).toBeVisible()
  await expect(page.getByText('Brak spakowanych zamówień na wybrany dzień.')).toBeVisible()
  await expect(page.getByText('W terminie', { exact: true })).toBeVisible()
})
