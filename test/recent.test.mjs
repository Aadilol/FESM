import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readEvents, recordOpen, recentStories} from '../src/recent.ts'
import {week} from '../src/visit.ts'

test('reading history keeps ten event IDs, never moves a cutoff backward and expires', () => {
  let rows = []
  for (let i=0; i<12; i++) rows = recordOpen(rows, String(i), 100+i)
  rows = recordOpen(rows,'9',50)
  assert.deepEqual(rows[0], {id:'9', through:109})
  assert.equal(rows.length,10)
  assert.deepEqual(readEvents(JSON.stringify(rows),week+112),[])
  assert.deepEqual(readEvents('broken',112),[])
})

test('new coverage outranks unchanged reads and excludes duplicates and future observations', () => {
  const reads = [{id:'a',through:50},{id:'b',through:50}]
  const first = {eventId:'a',published:30,observed:30,seen:30,url:'https://example.org/a'}
  const update = {...first,eventId:'b',published:60,observed:62,url:'https://example.org/b'}
  const results = recentStories(reads,[first,update,update,{...update,observed:80,url:'https://example.org/c'}],70)
  assert.deepEqual(results.map(row=>[row.report.eventId,row.fresh]),[['b',1],['a',0]])
  assert.equal(recentStories(recordOpen(reads,'b',70),[update],70)[0].fresh,0)
})
