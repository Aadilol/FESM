import { openDatabase } from '../server/runtime.ts'
import { regional } from '../server/regional.ts'
const db = openDatabase()
db.exec('PRAGMA busy_timeout=5000')
const panel = regional(db)
await panel.refresh()
console.log('Reports in seven days', panel.reports(Date.now()).length)
console.table(db.prepare('select source,count(*) reports from regional_reports group by source').all())
db.close()
