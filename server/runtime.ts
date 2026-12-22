import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function runtimePaths(root: string, environment = 'development') {
  if (environment !== 'development' && environment !== 'staging' && environment !== 'production')
    throw Error('FESM_ENV must be development, staging or production')
  // Preserve the original local archive and keep each volume independently mountable.
  const directory = resolve(root, environment === 'development' ? '.murmur' : '.murmur-' + environment)
  return {
    environment,
    directory,
    database: join(directory, 'pulse.sqlite'),
    models: join(directory, 'models'),
  }
}

export const runtime = runtimePaths(resolve(import.meta.dirname, '..'), process.env.FESM_ENV)

export function openDatabase(paths = runtime) {
  mkdirSync(paths.directory, { recursive: true })
  return new DatabaseSync(paths.database)
}

export function requireLocalRuntime() {
  if (runtime.environment === 'production')
    throw Error('Vite and standalone exports cannot use production data')
}
