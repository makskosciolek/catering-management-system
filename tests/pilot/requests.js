import http from 'k6/http'
import { fail, sleep } from 'k6'
import { Trend, Counter } from 'k6/metrics'

const users = Number(__ENV.USERS)
const api = 'http://127.0.0.1:8080/api/'
const paths = {
  menu: 'orders/v1/menu/',
  orders: 'orders/v1/orders/',
  purchases: 'inventory/v1/purchase-plan/?through=',
}
const times = {}
const errors = {}
for (const name in paths) {
  times[name] = new Trend('ms_' + name, true)
  errors[name] = new Counter('errors_' + name)
}

export const options = {
  scenarios: {
    read: { executor: 'per-vu-iterations', vus: users, iterations: 4, maxDuration: '90s' },
  },
  summaryTrendStats: ['avg', 'p(95)', 'count'],
}

export function setup() {
  const csrf = http.get(api + 'orders/v1/auth/csrf/').json('csrfToken')
  const session = http.post(
    api + 'orders/v1/auth/login/',
    JSON.stringify({ email: 'manager@smakbox.example', password: 'SmakBox-demo-2026!' }),
    { headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf } },
  )
  if (session.status !== 200) fail('Logowanie: HTTP ' + session.status)
  const day = http.get(api + 'orders/v1/orders/delivery-window/').json('latest_delivery_date')
  return { day, access: session.cookies.cateringhub_access[0].value }
}

export default function ({ day, access }) {
  for (const [name, path] of Object.entries(paths)) {
    const url = api + path + (name === 'purchases' ? day : '')
    const response = http.get(url, { cookies: { cateringhub_access: access }, timeout: '10s' })
    const key = name === 'orders' ? 'results' : name === 'purchases' ? 'lines' : undefined
    const ok = response.status === 200 && Array.isArray(key ? response.json(key) : response.json())
    times[name].add(response.timings.duration)
    errors[name].add(ok ? 0 : 1)
    if (!ok) console.error(name + ' HTTP ' + response.status)
    sleep(0.8)
  }
}

export function handleSummary(data) {
  const report = {}
  for (const name in paths) {
    const t = data.metrics['ms_' + name].values
    report[name] = {
      count: t.count,
      avg: t.avg,
      p95: t['p(95)'],
      errors: data.metrics['errors_' + name].values.count,
    }
  }
  return { stdout: JSON.stringify(report) }
}
