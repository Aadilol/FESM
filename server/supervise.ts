import { fork, type ChildProcess } from 'node:child_process'
import type { DatabaseSync } from 'node:sqlite'
import { lifetime } from './collector.ts'
import { openDatabase } from './runtime.ts'

function spawnWorker() {
  return fork(new URL('./worker.ts', import.meta.url), [], {
    windowsHide: true, execArgv: [], stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  })
}

// Only supervise children we started. An independent collector can keep its lease.
export function supervise(db: DatabaseSync = openDatabase(), launch: () => ChildProcess = spawnWorker) {
  db.exec('PRAGMA busy_timeout=4000')
  let child: ChildProcess | undefined
  let owner = ''
  let started = 0
  let retryAt = 0
  let delay = 5000
  let stopping = false
  let terminating = false
  let deadline: NodeJS.Timeout | undefined
  let resolveClosed!: () => void
  const closed = new Promise<void>(resolve => { resolveClosed = resolve })

  function retry() {
    retryAt = Date.now() + delay
    console.warn('Collector retry in', delay / 1000, 'seconds')
    delay = Math.min(delay * 2, 60000)
  }

  function finish() {
    clearTimeout(deadline)
    db.close()
    resolveClosed()
  }

  function check() {
    if (stopping || terminating || Date.now() < retryAt) return
    try {
      const now = Date.now()
      const row = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='collector'").get()
        ? db.prepare('SELECT owner,expires,completed FROM collector WHERE id=1').get() : undefined
      if (child) {
        const completed = row?.owner === owner ? Number(row?.completed || 0) : 0
        if (completed) delay = 5000
        if (now - Math.max(started, completed) >= lifetime) {
          console.warn('Collector stalled, restarting')
          terminating = true
          if (!child.kill('SIGKILL')) terminating = false
        }
        return
      }
      if (Number(row?.expires) > now) return
      started = now
      const worker = launch()
      child = worker
      worker.on('message', message => {
        if (worker === child && typeof message === 'string') owner = message
      })
      worker.on('error', error => console.error('Collector process error', error.message))
      worker.once('close', () => {
        // A hard stop skips worker cleanup. Release only this confirmed dead child's lease.
        if (owner) {
          try {
            db.prepare('UPDATE collector SET expires=0 WHERE id=1 AND owner=?').run(owner)
          } catch (error) { console.warn('Waiting for collector lease expiry', error) }
        }
        child = undefined
        terminating = false
        owner = ''
        if (stopping) finish()
        else retry()
      })
    } catch (error) {
      console.error('Collector supervision failed', error)
      retry()
    }
  }

  const timer = setInterval(check, 5000)
  check()
  return async function stop() {
    if (!stopping) {
      stopping = true
      clearInterval(timer)
      if (!child) finish()
      else {
        deadline = setTimeout(() => child?.kill('SIGKILL'), 175000)
        if (child.connected) child.disconnect()
      }
    }
    return closed
  }
}
