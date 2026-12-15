import { expect, test, type Page } from '@playwright/test'
import { orderCode } from '../../src/format'
import type { Ingredient } from '../../src/api/inventory-client'
import { signIn } from '../session'
import { checkTrial } from './environment'

const stock = '/api/inventory/v1/'
const admin = '/api/orders/admin/'

async function save(page: Page, model: string) {
  await page.locator('input[name="_save"]').click()
  await expect(page).toHaveURL(new RegExp(admin + model + '/$'))
  await expect(page.locator('.messagelist .success')).toBeVisible()
}

test('dzień pracy SmakBox od przygotowania menu do podsumowania dostaw', async ({
  page,
  browser,
  baseURL,
}, info) => {
  checkTrial()
  const stamp = Date.now()
  const meal = 'Krem z marchwi ' + stamp
  const ingredient = 'Marchew ' + stamp
  const email = 'magazyn-' + stamp + '@smakbox.example'
  const password = crypto.randomUUID()
  const contexts: Page[] = []
  async function session(account: string, secret?: string) {
    const actor = await browser.newPage({ baseURL })
    contexts.push(actor)
    await signIn(actor.request, account, secret)
    return actor
  }

  await test.step('Administrator dodaje konto magazyniera i danie', async () => {
    await page.goto(admin)
    await page.locator('#id_username').fill('admin@smakbox.example')
    await page.locator('#id_password').fill('SmakBox-demo-2026!')
    await page.locator('input[type="submit"]').click()
    await expect(page).toHaveURL(baseURL + admin)
    await page.goto(admin + 'accounts/user/add/')
    await page.locator('#id_email').fill(email)
    await page.locator('#id_password1').fill(password)
    await page.locator('#id_password2').fill(password)
    await page.locator('#id_role').selectOption('warehouse')
    await page.locator('input[name="_save"]').click()
    await expect(page.locator('.messagelist .success')).toBeVisible()
    await page.goto(admin + 'sales/meal/add/')
    await page.locator('#id_name').fill(meal)
    await page.locator('#id_price').fill('12')
    await page.locator('#id_category').selectOption('soup')
    await save(page, 'sales/meal')
  })

  try {
    const warehouse = await session(email, password)
    const manager = await session('manager@smakbox.example')
    const kitchen = await session('kuchnia@smakbox.example')
    const first = await session('kierowca@smakbox.example')
    const driver = await session('kierowca2@smakbox.example')
    const customer = await session('klient@smakbox.example')
    const window = await customer.request.get('/api/orders/v1/orders/delivery-window/')
    const day = (await window.json()).latest_delivery_date
    const option = { label: ingredient + ' (kg)' }
    const picker = warehouse.getByRole('combobox', { name: 'Składnik 1' })
    const qty = warehouse.getByLabel(/^Ilość 1/)
    await test.step('Magazynier tworzy składnik z minimum 1 kg oraz recepturę', async () => {
      await warehouse.goto('/warehouse')
      await warehouse.getByText('Dodaj składnik', { exact: true }).click()
      await warehouse.getByLabel('Nazwa składnika').fill(ingredient)
      await warehouse.getByLabel('Minimum', { exact: true }).fill('1')
      await warehouse.getByRole('button', { name: 'Zapisz składnik' }).click()
      await expect(warehouse.getByText('Składnik zapisany.')).toBeVisible()
      await warehouse.getByRole('link', { name: 'Receptury' }).click()
      await warehouse
        .getByRole('combobox', { name: 'Danie', exact: true })
        .selectOption({ label: meal })
      await picker.selectOption(option)
      await qty.fill('0.5')
      await warehouse.getByRole('button', { name: 'Zapisz recepturę' }).click()
      await expect(warehouse.getByText('Receptura zapisana.')).toBeVisible()
    })

    async function place() {
      await customer.goto('/menu')
      const add = customer.getByRole('button', { name: 'Dodaj ' + meal, exact: true })
      await add.click()
      await add.click()
      await customer.getByLabel('Termin dostawy').fill(day)
      await customer.getByLabel('Adres dostawy').fill('ul. Próbna 8, Kraków')
      await customer.getByLabel('Telefon kontaktowy').fill('500600701')
      await customer.getByRole('button', { name: 'Złóż zamówienie' }).click()
      await customer.waitForURL('**/orders/*')
      return customer.url().split('/').pop()!
    }
    const state = async () => {
      const result = await warehouse.request.get(stock + 'ingredients/')
      const items: Ingredient[] = await result.json()
      const item = items.find((row) => row.name === ingredient)!
      return [item.on_hand, item.reserved]
    }
    const status = (text: string) => expect(customer.getByText(text, { exact: true })).toBeVisible()
    const id = await place()
    await test.step('Niedobór, zakupy, dostawa i ponowienie rezerwacji', async () => {
      await status('Brak składników lub receptury')
      await manager.goto('/warehouse/purchase-plan')
      await manager.getByLabel('Dostawy do dnia włącznie').fill(day)
      const row = manager.getByRole('row').filter({ hasText: ingredient })
      await expect(row.locator('td[data-label="Do kupienia"]')).toHaveText('2 kg')
      await manager.screenshot({ path: info.outputPath('zakupy.png') })
      await warehouse.getByRole('link', { name: 'Przyjęcia' }).click()
      await warehouse.getByLabel('Dostawca').fill('Gospodarstwo testowe')
      await picker.selectOption(option)
      await qty.fill('3')
      await warehouse.getByRole('button', { name: 'Zapisz przyjęcie' }).click()
      await expect(warehouse.getByText('Przyjęcie zapisane.')).toBeVisible()
      await warehouse.getByRole('link', { name: 'Stan i rezerwacje' }).click()
      const entry = warehouse.getByRole('listitem').filter({ hasText: orderCode(id) })
      await entry.getByRole('button', { name: 'Ponów rezerwację' }).click()
      await status('Składniki zarezerwowane')
      await expect.poll(state).toEqual(['3.000', '1.000'])
      await expect(row).toHaveCount(0)
    })

    await manager.goto('/deliveries')
    await manager.getByLabel('Termin dostawy').fill(day)
    const counter = (name: string) =>
      manager
        .locator('dl div')
        .filter({
          has: manager.getByText(name, { exact: true }),
        })
        .locator('dd')
    async function deliver(order: string, delivered: boolean) {
      const card = { name: orderCode(order) }
      await kitchen.goto('/kitchen')
      await kitchen.getByLabel('Termin dostawy').fill(day)
      const production = kitchen.getByRole('article', card)
      for (const name of [
        'Rozpocznij przygotowanie',
        'Oznacz jako przygotowane',
        'Oznacz jako spakowane',
      ]) {
        await production.getByRole('button', { name }).click()
      }
      await status('Spakowane')
      await expect.poll(state).toEqual([delivered ? '2.000' : '1.000', '0.000'])
      const dispatch = manager.getByRole('article', card)
      const select = dispatch.getByLabel('Kierowca')
      await select.selectOption({ label: 'Adam Wrona' })
      await dispatch.getByRole('button', { name: 'Przydziel' }).click()
      await status('U kierowcy')
      if (delivered) {
        const path = '/api/fulfillment/v1/deliveries/' + order + '/contact/'
        expect((await first.request.get(path)).status()).toBe(200)
        await select.selectOption({ label: 'Ewa Wójcik' })
        await dispatch.getByRole('button', { name: 'Zmień kierowcę' }).click()
        await expect.poll(async () => (await first.request.get(path)).status()).toBe(404)
      }
      const courier = delivered ? driver : first
      await courier.goto('/deliveries')
      await courier.getByLabel('Termin dostawy').fill(day)
      const own = courier.getByRole('article', card)
      await own.getByRole('button', { name: 'Pokaż adres i telefon' }).click()
      await expect(own.getByText('ul. Próbna 8, Kraków')).toBeVisible()
      if (!delivered) courier.once('dialog', (dialog) => dialog.accept())
      const label = delivered ? 'Doręczone' : 'Nieudane'
      const before = Number(await counter(label).innerText())
      await own
        .getByRole('button', {
          name: delivered ? 'Potwierdź doręczenie' : 'Zgłoś nieudaną dostawę',
        })
        .click()
      await status(delivered ? 'Doręczone' : 'Dostawa nieudana')
      await expect(counter(label)).toHaveText(String(before + 1))
    }
    await test.step('Kuchnia, zmiana kierowcy i doręczenie', () => deliver(id, true))
    await test.step('Anulowanie zwalnia rezerwację', async () => {
      await place()
      await status('Składniki zarezerwowane')
      customer.once('dialog', (dialog) => dialog.accept())
      await customer.getByRole('button', { name: 'Anuluj zamówienie' }).click()
      await status('Anulowane')
      await expect.poll(state).toEqual(['2.000', '0.000'])
    })
    await test.step('Nieudana dostawa i podsumowanie dnia', async () => {
      const next = await place()
      await status('Składniki zarezerwowane')
      await deliver(next, false)
      await manager.screenshot({ path: info.outputPath('wyniki.png') })
    })
  } finally {
    await Promise.all(contexts.map((actor) => actor.close()))
  }
})
