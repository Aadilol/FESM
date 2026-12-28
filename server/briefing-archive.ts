import type { DatabaseSync } from 'node:sqlite'
import { composeEdition, editionSlot, type Edition } from '../src/edition.ts'
import type { NewsReport } from '../src/news.ts'

const week = 7*86400000
export function editionArchive(db:DatabaseSync) {
  db.exec('CREATE TABLE IF NOT EXISTS daily_editions(slot INTEGER PRIMARY KEY, at INTEGER UNIQUE, body TEXT NOT NULL)')
  const exists = db.prepare('SELECT 1 FROM daily_editions WHERE slot=?')
  const insert = db.prepare('INSERT OR IGNORE INTO daily_editions VALUES(?,?,?)')
  const expire = db.prepare('DELETE FROM daily_editions WHERE at<?')
  const saved = db.prepare('SELECT at FROM daily_editions WHERE at BETWEEN ? AND ? ORDER BY at DESC')
  const get = db.prepare('SELECT body FROM daily_editions WHERE at=?')
  return {
    record(news:NewsReport[],at:number) {
      const slot = editionSlot(at)
      if (!news.length || exists.get(slot)) return
      const edition = composeEdition(news,at)
      if (!edition) return
      insert.run(slot,at,JSON.stringify(edition))
      expire.run(at-week)
    },
    read(requested:number,now = Date.now()) {
      const dates = saved.all(now-week,now).map(row=>Number(row.at))
      const at = requested || dates[0]
      const row = dates.includes(at) && get.get(at)
      return { dates, edition: row ? JSON.parse(String(row.body)) as Edition : null }
    }
  }
}
