import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { regional } from '../server/regional.ts'
mkdirSync('.murmur', { recursive: true })
const db = new DatabaseSync('.murmur/pulse.sqlite')
db.exec('PRAGMA busy_timeout=5000')
const panel = regional(db)
await panel.refresh()
console.log('Reports in seven days', panel.reports(Date.now()).length)
console.table(db.prepare('select source,count(*) reports from regional_reports group by source').all())
db.close()
