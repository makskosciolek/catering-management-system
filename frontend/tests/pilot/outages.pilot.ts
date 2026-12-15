import { expect, test, type APIRequestContext } from '@playwright/test'
import type { Meal, Order } from '../../src/api/client'
import type { Ingredient } from '../../src/api/inventory-client'
import { csrfHeaders, signIn } from '../session'
import { checkTrial, compose } from './environment'

const sales = '/api/orders/v1/'
const stock = '/api/inventory/v1/'
const orders = sales + 'orders/'

async function stopped(service: string, probe: () => Promise<void>) {
  try {
    const start = Date.now()
    compose('stop', service)
    const exit = compose('ps', '-a', '--format', '{{.ExitCode}}', service)
    console.log(service, 'exit', exit, 'ms', Date.now() - start)
    await probe()
    expect(exit, 'Kod zakończenia ' + service).toBe('0')
  } finally {
    compose('start', '--wait', '--wait-timeout', '60', service)
  }
}

test('zamówienia i rezerwacje po przerwaniu komunikacji', async ({
  request,
  playwright,
  baseURL,
}) => {
  test.setTimeout(240_000)
  checkTrial()
  const manager = await playwright.request.newContext({ baseURL })
  const second = await playwright.request.newContext({ baseURL })
  try {
    await signIn(request, 'klient@smakbox.example')
    await signIn(second, 'anna@smakbox.example')
    await signIn(manager, 'manager@smakbox.example')
    const menu: Meal[] = await (await request.get(sales + 'menu/')).json()
    const meal = menu.find((item) => item.name === 'Krem z pomidorów')!
    const day = (await (await request.get(orders + 'delivery-window/')).json()).latest_delivery_date
    const ingredients = async (): Promise<Ingredient[]> => {
      const response = await manager.get(stock + 'ingredients/')
      expect(response.status()).toBe(200)
      return response.json()
    }
    const original = await ingredients()
    async function place(client: APIRequestContext = request): Promise<Order> {
      const response = await client.post(orders, {
        headers: await csrfHeaders(client),
        data: {
          delivery_date: day,
          delivery_address: 'ul. Testowa 7, Kraków',
          contact_phone: '500600700',
          items: [{ meal_id: meal.id, quantity: 1 }],
        },
      })
      expect(response.status()).toBe(201)
      return response.json()
    }
    async function reserved(id: string) {
      await expect
        .poll(async () => (await (await manager.get(orders + id + '/')).json()).status, {
          timeout: 30_000,
        })
        .toBe('stock_reserved')
      const result = await manager.get(stock + 'reservations/' + id + '/')
      expect(await result.json()).toMatchObject({ attempt: 1, status: 'reserved' })
    }
    async function cancel(id: string, client = request) {
      const result = await client.post(orders + id + '/cancel/', {
        headers: await csrfHeaders(client),
      })
      expect(result.status()).toBe(200)
    }
    for (const service of ['rabbitmq', 'inventory-worker']) {
      await test.step('Zamówienie przy zatrzymanym ' + service, async () => {
        let id = ''
        await stopped(service, async () => {
          const order = await place()
          id = order.id
          expect(order.status).toBe('submitted')
          expect((await manager.get(stock + 'reservations/' + id + '/')).status()).toBe(404)
          if (service === 'rabbitmq') {
            const pending = compose(
              'exec',
              '-T',
              'postgres',
              'psql',
              '-U',
              'catering_orders',
              '-d',
              'orders',
              '-Atc',
              'SELECT order_id FROM sales_outboxevent WHERE published_at IS NULL',
            )
            expect(pending).toBe(id)
          } else {
            await expect
              .poll(
                () =>
                  compose(
                    'exec',
                    '-T',
                    'rabbitmq',
                    'rabbitmqctl',
                    '-q',
                    'list_queues',
                    '-p',
                    'cateringhub',
                    'name',
                    'messages_ready',
                  ),
                { timeout: 20_000 },
              )
              .toMatch(/cateringhub\.inventory\.events\s+[1-9]/)
          }
        })
        await reserved(id)
        await cancel(id)
        await expect.poll(ingredients).toEqual(original)
      })
    }
    await test.step('Brak potwierdzenia sesji, a następnie odzyskanie dostępu', async () => {
      const endpoints = [stock + 'ingredients/', '/api/fulfillment/v1/session/']
      await stopped('orders-api', async () => {
        for (const url of endpoints) expect((await manager.get(url)).status()).toBe(503)
      })
      for (const url of endpoints)
        await expect.poll(async () => (await manager.get(url)).status()).toBe(200)
    })
    await test.step('Dwa równoczesne zamówienia i ponowna publikacja', async () => {
      const [a, b] = await Promise.all([place(), place(second)])
      await Promise.all([reserved(a.id), reserved(b.id)])
      const snapshot = await ingredients()
      const tomatoes = (items: Ingredient[]) =>
        Number(items.find((i) => i.name === 'Pomidory')!.reserved)
      expect(tomatoes(snapshot) - tomatoes(original)).toBeCloseTo(0.44, 3)
      compose(
        'exec',
        '-T',
        'orders-worker',
        '/app/start.sh',
        'manage',
        'publish_events',
        '--replay-order',
        a.id,
      )
      await Promise.all([cancel(a.id), cancel(b.id, second)])
      await expect.poll(ingredients).toEqual(original)
      for (const order of [a, b]) {
        const result = await manager.get(stock + 'reservations/' + order.id + '/')
        expect(await result.json()).toMatchObject({ attempt: 1, status: 'cancelled' })
      }
    })
  } finally {
    await Promise.all([manager.dispose(), second.dispose()])
  }
})
