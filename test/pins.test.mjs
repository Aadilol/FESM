import test from 'node:test'
import assert from 'node:assert/strict'
import {newStoryPin,readPins,refreshPins,resolvePins,sameStory} from '../src/pins.ts'

const base = {url:'https://example.net/one',title:'First report',eventId:'e1',published:100,seen:101,source:'Publisher',code:'US'}
const snapshot = (news=[],groups=[]) => ({asOf:200,news,discovery:{groups}})

test('a pin follows its event, deduplicates links and respects the read cutoff', () => {
  const pin = newStoryPin(base,110)
  const newer = {...base,url:'https://example.net/two',title:'Next development',published:120,seen:130}
  const future = {...newer,url:'https://example.net/three',published:201}
  const data = snapshot([base,newer,{...newer,url:newer.url+'?utm_source=test'},future])
  const rows = resolvePins([pin],data)
  assert.equal(rows[0].report,newer)
  assert.equal(rows[0].change,'1 new report')
  const [refreshed] = refreshPins(rows,data)
  assert.equal(refreshed.through,110)
  assert.ok(sameStory(refreshed,base))
  assert.equal(resolvePins([{...refreshed,through:200}],data)[0].change,undefined)
})
test('conversation pins detect new posts and keep a fallback when the group drops out', () => {
  const pin = {kind:'conversation',id:'conversation:a',key:'a',title:'Original title',last:base,through:110}
  const latest = {...base,url:'https://example.net/two',published:138}
  const group = {key:'a',name:'Updated title',stories:[base,latest]}
  const data = snapshot([], [group])
  const rows = resolvePins([pin],data)
  assert.equal(rows[0].change,'New activity')
  const olderIndex = {...data,discovery:{...data.discovery,asOf:120}}
  assert.equal(resolvePins([pin],olderIndex)[0].change,undefined)
  const [refreshed] = refreshPins(rows,data)
  assert.equal(refreshed.last,latest)
  assert.equal(refreshed.title,group.name)
  assert.equal(refreshed.through,110)
  const [unmatched] = resolvePins([refreshed],snapshot([], [{...group,key:'b'}]))
  assert.equal(unmatched.group,undefined)
  assert.equal(unmatched.pin.last,latest)
})
test('saved pins tolerate malformed storage and reject non-web links', () => {
  const pin = newStoryPin(base,110)
  assert.deepEqual(readPins('broken'),[])
  assert.deepEqual(readPins(JSON.stringify([null,pin,{...pin,report:{...base,url:'javascript:void(0)'}}])),[pin])
})
