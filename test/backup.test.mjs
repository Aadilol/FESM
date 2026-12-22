import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, truncateSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { runtimePaths, openDatabase } from '../server/runtime.ts'
import { createStore } from '../server/store.ts'
import { vault } from '../server/backup.ts'
import { acquire } from '../server/collector.ts'

test('online WAL backup, rotation, corruption handling and fresh recovery', async t => {
  const root = mkdtempSync(join(tmpdir(), 'fesm-recovery-'))
  const paths = runtimePaths(root, 'staging')
  const db = openDatabase(paths)
  const store = createStore(db)
  t.after(async () => { await store.close(); rmSync(root, { recursive: true, force: true }) })
  acquire(db)
  const now = Date.now()
  const archive = vault(paths, root, 2)
  assert.throws(() => vault(paths, root, 0))
  assert.ok(archive.due(now))
  db.exec("UPDATE feeds SET error='original'")
  const manual = await archive.save()
  db.exec("UPDATE feeds SET error='changed'")
  await archive.save('daily', now)
  assert.ok(archive.healthy(now))
  assert.ok(!archive.due(now+60000))
  assert.ok(archive.due(now+86400000))
  assert.ok(!archive.healthy(now+90000000))
  await archive.save('daily', now+1)
  await archive.save('daily', now+2)
  assert.equal(archive.list().length, 3)
  const target = join(root, 'restore')
  await assert.rejects(vault(runtimePaths(root,'production'),root).verify(manual.name,target))
  await archive.verify(manual.name,target)
  const recovered = openDatabase({ ...paths, directory:target, database:join(target,'pulse.sqlite') })
  try {
    assert.equal(recovered.prepare('SELECT error FROM feeds').get().error,'original')
    acquire(recovered)
  } finally { recovered.close() }
  await assert.rejects(archive.verify(manual.name,target), /fresh/)
  writeFileSync(join(root,'pulse.sqlite-wal'),'occupied')
  await assert.rejects(archive.verify(manual.name,root), /fresh/)
  truncateSync(join(root,'staging',manual.name), 8)
  await assert.rejects(archive.verify(manual.name))
  assert.equal(db.prepare('SELECT error FROM feeds').get().error,'changed')
})
