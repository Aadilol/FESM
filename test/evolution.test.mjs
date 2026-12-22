import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { eventHistory, eventLedger } from '../server/event-ledger.ts'
import { milestones } from '../src/evolution.ts'

const hour = 3600000
const now = Date.UTC(2026,10,1)
const row = (i,source,title,code='IN') => ({
  url:'https://example.org/'+i, published:now+i*hour, observed:now+10*hour, code,source,title
})
const a = row(0,'BBC Asia','Cyclone Mira makes landfall in India')
const b = row(1,'BBC World',a.title)
const c = row(3,'Reuters','Cyclone Mira closes schools in India')
const d = row(4,'AP','Bangladesh issues warnings for Cyclone Mira','BD')

test('batched reports use publication order with cumulative publisher and location counts', () => {
  const result = milestones([c,b,d,a,{...a,url:a.url+'?utm_campaign=x'}],now+11*hour)
  assert.deepEqual(result.map(s=>s.label),['First report','Later reporting','New country'])
  assert.deepEqual(result.map(s=>s.publishers),[1,2,3])
  assert.deepEqual(result.map(s=>s.added),[1,1,1])
  assert.deepEqual(result[0].countries,['IN'])
  assert.deepEqual(result[2].countries,['IN','BD'])
  assert.deepEqual(result.flatMap(s=>s.reports),[a,b,c,d])
})
test('syndication counts as evidence and publisher growth without inventing developments', () => {
  const rows = [a,row(3,'Reuters',a.title),row(6,'AP',a.title)]
  const result = milestones(rows,now+11*hour)
  assert.deepEqual(result.map(s=>s.label),['First report','Third publisher'])
  assert.equal(result[0].reports.length,2)
  assert.equal(result[1].publishers,3)
})
test('unsafe URLs, unseen and future publications stay out of a historical view', () => {
  assert.deepEqual(milestones([a,b],now+hour),[])
  assert.deepEqual(milestones([{...a,url:'javascript:void(0)'},{...c,published:now+20*hour}],now+12*hour),[])
})
test('database history is event-specific, read-only, bounded by both clocks and expires', () => {
  const db = new DatabaseSync(':memory:')
  eventLedger(db,true)
  const insert = db.prepare('INSERT INTO event_reports VALUES(?,?,?,?,?,?,?,?)')
  for(const r of [a,b,c]) insert.run(r.url,'one',now,r.observed,r.published,r.title,r.source,r.code)
  insert.run(d.url,'two',now,d.observed,d.published,d.title,d.source,d.code)
  insert.run('https://example.org/future','one',now,now,now+20*hour,'Future','AP','IN')
  db.exec('PRAGMA query_only=ON')
  assert.equal(eventHistory(db,'one',now+hour,now+11*hour).length,0)
  assert.equal(eventHistory(db,'one',now+10*hour,now+11*hour).length,3)
  assert.equal(eventHistory(db,'one',now+10*hour,now+31*24*hour).length,0)
  db.close()
})
