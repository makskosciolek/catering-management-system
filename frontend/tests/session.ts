import { expect, type APIRequestContext } from '@playwright/test'

const orders = '/api/orders/v1'

export async function csrfHeaders(request: APIRequestContext) {
  const { csrfToken } = await (await request.get(orders + '/auth/csrf/')).json()
  return { 'X-CSRFToken': csrfToken }
}

export async function signIn(
  request: APIRequestContext,
  email: string,
  password = 'SmakBox-demo-2026!',
) {
  const login = await request.post(orders + '/auth/login/', {
    headers: await csrfHeaders(request),
    data: { email, password },
  })
  expect(login.ok()).toBeTruthy()
}
