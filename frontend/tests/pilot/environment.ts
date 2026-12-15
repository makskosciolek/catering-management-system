import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export function compose(...args: string[]) {
  return execFileSync(
    'docker',
    [
      'compose',
      '--env-file',
      '.env.trial',
      '-f',
      'compose.pilot.yaml',
      '-p',
      'cateringhub-trial',
      ...args,
    ],
    {
      cwd: fileURLToPath(new URL('../../../', import.meta.url)),
      encoding: 'utf8',
      timeout: 90_000,
    },
  ).trim()
}

export function checkTrial() {
  if (compose('port', 'web', '8080') !== '127.0.0.1:8082') {
    throw new Error('Najpierw uruchom oddzielną instalację próbną na porcie 8082.')
  }
}
