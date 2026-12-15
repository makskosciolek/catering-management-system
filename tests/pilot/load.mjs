import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const docker = promisify(execFile)
const root = new URL('../../', import.meta.url)
const output = new URL('.artifacts/trial/', root)
mkdirSync(output, { recursive: true })
const script = readFileSync(new URL('requests.js', import.meta.url))
const names = execFileSync(
  'docker',
  [
    'ps',
    '--filter',
    'label=com.docker.compose.project=cateringhub-trial',
    '--format',
    '{{.Names}}',
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split(/\s+/)
const web = 'cateringhub-trial-web-1'
if (names.length !== 9 || !names.includes(web)) throw Error('Wymagany działający projekt próbny.')
function memory(text) {
  const [, amount, unit] = text.match(/^([\d.]+)([A-Za-z]+)/)
  const factor = { B: 1 / 1048576, KiB: 1 / 1024, MiB: 1, GiB: 1024 }[unit]
  if (!factor) throw Error(text)
  return Number(amount) * factor
}
for (const users of [1, 10, 25]) {
  const samples = []
  const test = docker('docker', [
    'run',
    '--rm',
    '-i',
    '--network',
    'container:' + web,
    '-e',
    'USERS=' + users,
    'grafana/k6:1.4.2',
    'run',
    '--quiet',
    '--no-usage-report',
    '-',
  ])
  test.child.stdin.end(script)
  let running = true
  const completed = test.finally(() => {
    running = false
  })
  async function measure() {
    while (running) {
      const { stdout } = await docker('docker', [
        'stats',
        '--no-stream',
        '--format',
        '{{json .}}',
        ...names,
      ])
      if (!running) break
      const rows = stdout
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line))
      if (rows.length !== names.length) throw Error('Niekompletny pomiar zasobów.')
      const cpu = rows.reduce((sum, row) => sum + parseFloat(row.CPUPerc), 0)
      const mib = rows.reduce((sum, row) => sum + memory(row.MemUsage), 0)
      samples.push({ cpu, mib })
    }
  }
  const [{ stdout, stderr }] = await Promise.all([completed, measure()])
  const api = JSON.parse(stdout)
  if (!samples.length || Object.values(api).some((row) => row.count !== users * 4)) {
    throw Error('Niepełny pomiar: ' + stdout)
  }
  const results = { users, api, samples }
  writeFileSync(new URL('load-' + users + '.json', output), JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results))
  if (stderr.trim()) console.error(stderr.trim().slice(0, 200))
  if (Object.values(api).some((row) => row.errors > 0)) process.exitCode = 1
}
