import { backup, DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, constants, copyFileSync, linkSync, renameSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGzip, createGunzip } from 'node:zlib'
import type { runtime } from './runtime.ts'

const day = 86400000
export function vault(paths: typeof runtime, root: string, keep = 7) {
  if (!Number.isInteger(keep) || keep < 1 || keep > 365) throw Error('Invalid FESM_BACKUP_KEEP')
  const dir = join(root, paths.environment)
  const pattern = new RegExp('^' + paths.environment + '-(daily|manual)-([0-9]{13})-([a-f0-9]{64})[.]sqlite[.]gz$')
  function list() {
    if (!existsSync(dir)) return []
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const match = pattern.exec(entry.name)
      return entry.isFile() && match
        ? [{ name: entry.name, kind: match[1], time: Number(match[2]), digest: match[3] }] : []
    }).sort((a, b) => b.time - a.time)
  }
  function inspect(file: string, restore = false) {
    const db = new DatabaseSync(file)
    try {
      db.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE')
      if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
        throw Error('SQLite integrity check failed')
      const counts = db.prepare(`SELECT (SELECT count(*) FROM posts) posts,
        (SELECT count(*) FROM timeline) snapshots, (SELECT count(*) FROM regional_reports) reports,
        (SELECT count(*) FROM feeds) feeds`).get()
      if (restore && db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='collector'").get())
        db.exec('DELETE FROM collector')
      return counts
    } finally { db.close() }
  }
  async function unpack(file: string, digest: string, destination?: string) {
    const folder = destination ?? dir
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const target = join(folder, 'pulse.sqlite')
    const temp = join(folder, '.' + randomUUID() + '.partial')
    const clear = () => {
      if (destination && ['', '-wal', '-shm', '-journal'].some(ext => existsSync(target + ext)))
        throw Error('Restore requires a fresh database location')
    }
    clear()
    try {
      const hash = createHash('sha256')
      const unzip = createGunzip()
      unzip.on('data', chunk => hash.update(chunk))
      await pipeline(createReadStream(file), unzip, createWriteStream(temp, { flags: 'wx', mode: 0o600 }))
      if (hash.digest('hex') !== digest) throw Error('Backup checksum mismatch')
      const counts = inspect(temp, !!destination)
      clear()
      if (destination) {
        if (process.platform === 'win32') copyFileSync(temp, target, constants.COPYFILE_EXCL)
        else linkSync(temp, target)
      }
      return counts
    } finally { if (existsSync(temp)) unlinkSync(temp) }
  }
  async function verify(name: string, destination?: string) {
    const entry = list().find(item => item.name === name)
    if (!entry) throw Error('Select a backup filename from this environment')
    return unpack(join(dir, name), entry.digest, destination)
  }
  async function save(kind: 'daily' | 'manual' = 'manual', now = Date.now()) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const temp = join(dir, '.' + randomUUID() + '.partial')
    const compressed = temp + '.gz'
    try {
      const db = new DatabaseSync(paths.database, { readOnly: true })
      try { await backup(db, temp, { rate: 256 }) } finally { db.close() }
      inspect(temp)
      const hash = createHash('sha256')
      const source = createReadStream(temp)
      source.on('data', chunk => hash.update(chunk))
      await pipeline(source, createGzip({ level: 1 }), createWriteStream(compressed, { flags: 'wx', mode: 0o600 }))
      const digest = hash.digest('hex')
      unlinkSync(temp)
      const counts = await unpack(compressed, digest)
      const name = [paths.environment, kind, now, digest].join('-') + '.sqlite.gz'
      renameSync(compressed, join(dir, name))
      if (kind === 'daily') {
        for (const item of list().filter(x => x.kind === 'daily').slice(keep))
          unlinkSync(join(dir, item.name))
      }
      return { name, counts }
    } finally {
      for (const file of [temp, compressed]) if (existsSync(file)) unlinkSync(file)
    }
  }
  function age(now: number) {
    const last = list().find(entry => entry.kind === 'daily')
    return last && last.time <= now ? now - last.time : Infinity
  }
  return { list, save, verify, due: (now = Date.now()) => age(now) >= day,
    healthy: (now = Date.now()) => age(now) < day + 3600000 }
}
