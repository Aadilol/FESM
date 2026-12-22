import { spawn } from 'node:child_process'
import type { DatabaseSync } from 'node:sqlite'
import type { Discovery } from '../src/topics.ts'

export function schedule(db: DatabaseSync, enabled: boolean) {
  db.exec(`CREATE TABLE IF NOT EXISTS discoveries (
   id INTEGER PRIMARY KEY, nextRun INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'pending', payload TEXT
 );
 INSERT OR IGNORE INTO discoveries(id) VALUES(1);`)
  const claim = db.prepare("UPDATE discoveries SET nextRun=?,state='indexing' WHERE id=1 AND nextRun<=?")
  const fail = db.prepare(
    "UPDATE discoveries SET state='delayed',nextRun=? WHERE id=1 AND state='indexing'",
  )
  const read = db.prepare('SELECT state,payload FROM discoveries WHERE id=1')
  let job: Promise<void> | undefined
  function run(now: number, force = false) {
    if (!enabled || job) return job
    if (force) db.prepare("UPDATE discoveries SET nextRun=0 WHERE id=1 AND state!='indexing'").run()
    if (!claim.run(now + 180000, now).changes) return
    job = new Promise<void>((resolve) => {
      // Keep model loading and pair comparisons off the request and rendering threads.
      const child = spawn(process.execPath, ['server/indexer.ts'], {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'inherit'],
        timeout: 150000,
      })
      child.once('error', (error) => console.warn('Could not start discovery', error.message))
      child.once('close', (code) => {
        if (code !== 0) fail.run(Date.now() + 120000)
        resolve()
      })
    }).finally(() => {
      job = undefined
    })
    return job
  }
  function snapshot(now: number): Discovery {
    const row = read.get()!
    const result: Discovery = row.payload
      ? JSON.parse(String(row.payload))
      : { scanned: 0, asOf: 0, groups: [] }
    result.state = row.state as Discovery['state']
    if (result.asOf && now - result.asOf > 10 * 60000) {
      result.groups = []
      if (result.state === 'ready') result.state = 'delayed'
    }
    return result
  }
  return { run, snapshot, wait: () => job }
}
