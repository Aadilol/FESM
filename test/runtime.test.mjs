import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { openDatabase, runtimePaths } from '../server/runtime.ts'

test('independent databases and model caches preserve the original development path', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fesm-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  assert.equal(runtimePaths(root).database, join(root, '.murmur', 'pulse.sqlite'))
  const paths = ['development', 'staging', 'production'].map((name) => runtimePaths(root, name))
  assert.equal(new Set(paths.map((p) => p.models)).size, 3)
  for (const p of paths) {
    const db = openDatabase(p)
    try {
      db.exec('CREATE TABLE marker (name TEXT)')
      db.prepare('INSERT INTO marker VALUES (?)').run(p.environment)
    } finally { db.close() }
  }
  for (const p of paths) {
    const db = openDatabase(p)
    try {
      assert.equal(db.prepare('SELECT name FROM marker').get().name, p.environment)
    } finally { db.close() }
  }
})

test('invalid environments fail before opening storage', () => {
  for (const name of ['', 'prod', '../production', 'Production'])
    assert.throws(() => runtimePaths('.', name), /FESM_ENV/)
})

test('production cannot be used by local preview or standalone exports', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e',
    "import { requireLocalRuntime } from './server/runtime.ts'; requireLocalRuntime()"],
    { env: { ...process.env, FESM_ENV: 'production' }, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /cannot use production data/)
})
