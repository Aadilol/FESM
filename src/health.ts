import type { Snapshot } from './topics.ts'

export type SourceRow = {
  country?: string
  name: string
  group: 'Primary' | 'Regional'
  count: number
  lastSuccess: number | null
  nextCheck: number
  error: string | null
}

export type Health = { cycle?: number; running?: boolean; regional: SourceRow[] }

export function sourceState(row: SourceRow, now: number) {
  if (row.error) return 'Failed'
  if (row.nextCheck && now > row.nextCheck + 150000) return 'Overdue'
  if (!row.lastSuccess) return 'Pending'
  return 'Current'
}

export function summarizeHealth(data: Pick<Snapshot, 'health' | 'asOf' | 'feeds'>, now = data.asOf) {
  const rows: SourceRow[] = [
    ...data.feeds.map(f => ({ ...f, group: 'Primary' as const })),
    ...(data.health?.regional ?? []),
  ]
  const issues = rows.filter(row => ['Failed', 'Overdue'].includes(sourceState(row, now)))
  const current = rows.filter(row => sourceState(row, now) === 'Current')
  const cycle = data.health?.cycle
  const collector = cycle === undefined ? 'On demand'
    : !data.health?.running ? 'Stopped'
    : !cycle ? 'Starting'
    : now - cycle >= 150000 ? 'Stalled' : 'Running'
  const delayed = collector === 'Stopped' || collector === 'Stalled'
  const failed = rows.filter(row => row.error)
  const overdue = rows.filter(row => sourceState(row, now) === 'Overdue')
  const pending = rows.filter(row => sourceState(row, now) === 'Pending')
  const last = Math.max(0, ...rows.map(row => row.lastSuccess ?? 0))
  const label = collector === 'Starting' ? 'Syncing' : delayed || (last && now - last > 600000) ? 'Delayed'
    : !current.length ? (issues.length ? 'Cached' : 'Syncing')
    : current.length < rows.length ? 'Live · partial' : 'Live'
  return { rows, issues, current, last, label, collector, delayed, failed, overdue, pending }
}
