import { DatabaseSync } from 'node:sqlite'
import { openStore } from '../server/store.ts'
import { places } from '../server/places.ts'
import { unpack } from '../src/history.ts'
import { origins } from '../src/geography.ts'
const s = openStore()
const data = s.snapshot()
const frames = unpack(s.archive(24, data.asOf))
await s.close()
const db = new DatabaseSync('.murmur/pulse.sqlite')
const cache = places(db)
const unknown = origins(data, frames).get(0) ?? []
console.log('Unmapped', unknown.length)
const groups = unknown.map((o) => ({ ...o.group, stories: [o.post] }))
groups.sort((a, b) => Number(a.stories[0].source === 'DEV') - Number(b.stories[0].source === 'DEV'))
await cache.refresh(groups, data.asOf, 120)
const locations = cache.snapshot(Date.now())
const after = origins({ ...data, locations }, frames)
console.log('Additional estimates for the original sample', unknown.length - (after.get(0)?.length ?? 0))
db.close()
