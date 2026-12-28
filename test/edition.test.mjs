import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {composeEdition,editionName,editionSlot,readingList} from '../src/edition.ts'
import {editionArchive} from '../server/briefing-archive.ts'

const hour = 3600000
const now = Date.UTC(2026,10,10,10)
const report = (code,n,age=1) => ({
  url:'https://example.org/'+n, source:'Source '+n, code, title:'Local research update '+code+' '+n,
  published:now-age*hour,seen:now,category:'Science',basis:'Headline',place:code, eventId:String(n)
})
test('publication slots cross midnight and switch at 6 am and 6 pm in Trinidad',()=>{
  assert.equal(editionName(now-1),'Evening')
  assert.equal(editionName(now),'Morning')
  assert.equal(editionSlot(now+11*hour),now)
  assert.equal(editionSlot(now+12*hour),now+12*hour)
})
test('editions exclude unknown future and stale reports and keep one story per linked event',()=>{
  const rows = [report('US',1),report('BD',2),report('JP',3,-1),report('KE',4,26),
    {...report('AU',5),seen:now+1},{...report('IT',6),eventId:'1'}]
  const edition=composeEdition(rows,now)
  const list=readingList(edition,true)
  assert.deepEqual(list.items.map(i=>i.report.eventId).sort(),['1','2'])
  assert.equal(composeEdition([],now),undefined)
})
test('quick read reserves all represented regions, with additional picks in extended',()=>{
  const rows = 'BR AR CA IN BD CN DE FR IT KE NG ZA AU NZ FJ'.split(' ').map((code,i)=>report(code,i))
  const issue = composeEdition(rows,now)
  assert.equal(new Set(issue.regional.map(s=>s.region)).size,5)
  const quick=readingList(issue,false), full=readingList(issue,true)
  assert.ok(quick.minutes<=5)
  assert.ok(full.items.length>quick.items.length)
  assert.equal(new Set(full.items.map(s=>s.report.url)).size,full.items.length)
})
test('archive preserves published selections, separates editions, expires links and allows query-only reads',()=>{
  const db = new DatabaseSync(':memory:')
  const archive=editionArchive(db)
  archive.record([],now-1)
  archive.record([report('US',1)],now)
  archive.record([report('GB',2)],now+hour)
  archive.record([report('FR',3)],now+12*hour)
  db.exec('PRAGMA query_only=ON')
  const list=archive.read(0,now+13*hour)
  assert.deepEqual(list.dates,[now+12*hour,now])
  assert.equal(list.edition.lead.report.code,'FR')
  assert.equal(archive.read(now,now+13*hour).edition.lead.report.code,'US')
  assert.equal(archive.read(now,now+169*hour).edition,null)
  assert.equal(archive.read(now+12*hour,now).edition,null)
  db.close()
})
