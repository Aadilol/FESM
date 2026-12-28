import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { eventLedger } from '../server/event-ledger.ts'
import { activity, changesSince, checkpoint, conversationChanges, week } from '../src/visit.ts'

const now = 4 * week
const report = (code, title, source, offset = 0) => ({
  url:'https://example.org/' + source, title, code, source, published:now+offset, seen:now+offset,
  place:code, basis:'Headline', category:'Climate', context:''
})
const a = report('IN','Cyclone Mira makes landfall in India','BBC Asia')
const b = report('BD','Bangladesh prepares for Cyclone Mira','Reuters',100)
const c = report('MM','Cyclone Mira brings rain to Myanmar','AP',200)
test('matching conversation keys surface promotions and meaningful activity shifts only', () => {
  const groups = counts => counts.map((recent,key) => ({key:String(key),recent}))
  const first = groups([2,9,2,12])
  const next = groups([3,3,7,15,9])
  const before = {at:now,through:now,activity:activity(first,[{group:first[0],strong:false}])}
  const after = {at:now+100,through:now,activity:activity(next,[{group:next[0],strong:true}])}
  const changes = conversationChanges(next,before,after)
  assert.deepEqual(changes.map(c=>c.delta),[1,-6,5])
  assert.ok(changes[0].promoted)
  assert.deepEqual(conversationChanges(next,before,{...after,at:now+week+1}),[])
})
test('event identity survives a new lead, cross-border expansion and query-only readers', () => {
  const db = new DatabaseSync(':memory:')
  const track = eventLedger(db,true)
  const first = track([a],now)
  const baseline = checkpoint(first,now)
  assert.equal(checkpoint([...first,b], now+100).through,now)
  const pair = track([b,a], now+100)
  assert.ok(first[0].eventId)
  assert.equal(pair[0].eventId, first[0].eventId)
  const [update] = changesSince(pair,baseline,now+100)
  assert.equal(update.status,'New country')
  assert.deepEqual(update.spread,['BD'])
  const all = eventLedger(db,true)([c,b,a],now+200)
  assert.equal(new Set(all.map(r => r.eventId)).size,1)
  const [major] = changesSince(all,baseline,now+200)
  assert.equal(major.status,'Gaining coverage')
  assert.equal(major.added,2)
  assert.equal(major.lead.url,c.url)
  assert.equal(changesSince(all,checkpoint(all,now+200),now+200).length,0)
  assert.equal(changesSince(all,baseline,now+99).length,0)
  const reader = eventLedger(db,false)
  db.exec('PRAGMA query_only=ON')
  assert.deepEqual(reader([c,b,a],now+200), all)
  db.close()
})
test('tracking deduplicates campaign links and ages out evidence', () => {
  const db = new DatabaseSync(':memory:')
  const track = eventLedger(db,true)
  const rows = track([a,b,{...b,url:b.url+'?utm_source=x'}],now+100)
  const [item] = changesSince(rows,{through:now-1,at:now-1},now+100)
  assert.equal(item.status,'New')
  assert.equal(item.fresh.length,2)
  assert.equal(db.prepare('select count(*) n from event_reports').get().n,2)
  track([],now+5*week)
  assert.equal(db.prepare('select count(*) n from event_reports').get().n,0)
  db.close()
})
test('only tracked reports advance visits, late and high-impact items qualify, future items stay hidden', () => {
  const db = new DatabaseSync(':memory:')
  const track = eventLedger(db,true)
  assert.equal(checkpoint([a],now),undefined)
  assert.equal(checkpoint([],now),undefined)
  const quake = {...report('JP','Japan earthquake prompts evacuation','World'),published:now-100}
  const rows = track([a,quake,b],now)
  const items = changesSince(rows,{through:now-1,at:now-1},now)
  assert.deepEqual(items.map(i=>i.lead.url),[quake.url])
  assert.equal(changesSince(rows,{through:now-1,at:now-1},now+week+1).length,0)
  db.close()
})
