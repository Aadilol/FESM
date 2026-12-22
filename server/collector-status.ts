import { DatabaseSync } from 'node:sqlite'
import { status } from './collector.ts'
import { runtime } from './runtime.ts'

try {
  const db = new DatabaseSync(runtime.database, { readOnly: true })
  try {
    const result = status(db)
    console.log(JSON.stringify({ environment: runtime.environment, ...result }))
    if (!result.healthy) process.exitCode = 1
  } finally {
    db.close()
  }
} catch (error) {
  console.error('Collector status unavailable', runtime.environment, error)
  process.exitCode = 1
}
