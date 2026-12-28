import { DatabaseSync } from 'node:sqlite'
import { statSync, statfsSync } from 'node:fs'
import type { vault } from './backup.ts'
import { runtime } from './runtime.ts'
import { sourceHealth } from './source-health.ts'
import { summarizeHealth } from '../src/health.ts'
import type { FeedStatus } from '../src/topics.ts'

export function monitor(archive: ReturnType<typeof vault>) {
  const now = Date.now()
  const db = new DatabaseSync(runtime.database, { readOnly: true })
  try {
    const disk = statfsSync(runtime.directory)
    const freeBytes = disk.bavail * disk.bsize
    const databaseBytes = statSync(runtime.database).size
    const health = sourceHealth(db, now, runtime.environment !== 'development')
    const feeds = db.prepare('SELECT *, 0 AS count FROM feeds').all() as unknown as FeedStatus[]
    const summary = summarizeHealth({ health, feeds, asOf: now })
    const lastSnapshot = Number(db.prepare('SELECT MAX(at) t FROM timeline WHERE recorded=1').get()?.t)
    const latestBackup = archive.list().find(item => item.kind === 'daily')?.time
    const discovery = db.prepare('SELECT state,json_extract(payload,\'$.asOf\') indexedAt FROM discoveries WHERE id=1').get()
    const warnings = []
    if (summary.delayed) warnings.push('Collector ' + summary.collector.toLowerCase())
    else if (summary.label !== 'Live') warnings.push(summary.label)
    if (!archive.healthy(now)) warnings.push('Backup missing or overdue')
    if (freeBytes < Math.max(databaseBytes * 2, 1024 ** 3)) warnings.push('Low disk space')
    if (now - lastSnapshot > 300000) warnings.push('Timeline stale')
    if (!discovery?.indexedAt || now - Number(discovery.indexedAt) > 600000) warnings.push('Index stale')
    return { event: 'operations', environment: runtime.environment, at: new Date(now).toISOString(),
      warnings, databaseBytes, walBytes: statSync(runtime.database + '-wal', {throwIfNoEntry:false})?.size ?? 0,
      freeBytes, lastCycle: health.cycle, lastSnapshot, latestBackup, discovery,
      lastFetch: summary.last, total: summary.rows.length, current: summary.current.length,
      collector: summary.collector, pending: summary.pending.length, failed: summary.failed.length,
      overdue: summary.overdue.length,
      issues: summary.issues.map(f => ({ name: f.name, reason: f.error || (summary.delayed ? 'Collector delayed' : 'Overdue') })) }
  } finally { db.close() }
}
