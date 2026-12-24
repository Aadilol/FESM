import test from 'node:test'
import assert from 'node:assert/strict'
import { linkEvents } from '../server/related.ts'

const report = {event:'event',title:'Lunar mission launches',published:100}
const group = () => ({stories:[{title:'Lunar mission begins'}, {title:'Rocket reaches orbit'}]})
const encode = async rows => new Map(rows.map(r => [r.title, Float32Array.of(1,0)]))
const vectors = score => new Map(group().stories.map(({title},i) =>
  [title,Float32Array.of(i ? score : 1,0)]))

test('news links to a single closely related discussion once across reports',async () => {
  const groups = [group(),group()]
  await linkEvents(groups,[report,report],vectors(.8),encode)
  assert.deepEqual(groups.map(g => g.relatedEvents),[['event'],undefined])
})
test('one strong post or a shared generic term cannot link an event',async () => {
  const groups = [group()]
  await linkEvents(groups,[report],vectors(.4),encode)
  await linkEvents(groups,[{...report,title:'Mission delayed'}],vectors(1),async () => assert.fail())
  assert.equal(groups[0].relatedEvents,undefined)
})
