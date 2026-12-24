import test from 'node:test'
import assert from 'node:assert/strict'
import { newsTiles, topicTiles, growthTone } from '../src/topicTiles.ts'
import { tree } from '../src/treemap.ts'

const h = 3600000, at = 200*h
const report = {code:'US', category:'Sport', published:at-h/2, seen:at, url:'https://example.org/a'}
test('regional tiles exclude later and unmapped coverage and deduplicate tracking links', () => {
  const posts = [report, {...report,url:report.url+'?utm_campaign=copy'},
    {...report,code:'GB'}, {...report,code:'XX',url:'bad'},
    {...report,seen:at+1,url:'future'}, {...report,published:at+1,url:'tomorrow'},
    {...report,published:at-h,url:'prior'}]
  const countries = newsTiles(posts,at,1,true)
  assert.equal(countries.length,2)
  assert.equal(countries.reduce((n,t)=>n+t.count,0),2)
  const [sport] = newsTiles(posts,at,1,false)
  assert.equal(sport.name,'Sport')
  assert.equal(sport.count,1)
  assert.equal(sport.prior,1)
  assert.equal(growthTone(sport),3)
})
test('topic growth compares adjacent periods and weekly area keeps daily growth', () => {
  const history = Array(24).fill(0)
  history[23]=3
  history[22]=2
  history[17]=8
  const tiles = hours => topicTiles([{id:0,history,previousDay:4,count:27,stories:[]}],at,hours)[0]
  assert.equal(tiles(1).prior,2)
  assert.equal(tiles(6).count,5)
  assert.equal(growthTone(tiles(6)),4)
  assert.equal(tiles(24).prior,4)
  assert.equal(tiles(168).count,27)
  assert.equal(tiles(168).recent,13)
  assert.equal(tiles(168).prior,4)
})
test('country tiles fit narrow and desktop grids without overlapping', () => {
  for (const width of [45,140]) {
    const tiles=Array.from({length:173},(_,i)=>({count:i+1}))
    const height=15*Math.ceil(tiles.length/Math.floor(width/15))
    const boxes=tree(tiles,0,0,width,height,15)
    assert.equal(boxes.length,tiles.length)
    for(const [i,b] of boxes.entries()) {
      assert.ok(b.w>=15 && b.h>=15 && b.x+b.w<=width && b.y+b.h<=height)
      for(const a of boxes.slice(0,i))
        assert.ok(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y)
    }
  }
})

test('one extra report does not trigger a fast-growth tile', () => {
  assert.equal(growthTone({ recent: 1, prior: 0 }), 3)
  assert.equal(growthTone({ recent: 3, prior: 0 }), 1)
  assert.equal(growthTone({ recent: 6, prior: 4 }), 2)
  assert.equal(growthTone({ recent: 8, prior: 10 }), 3)
})
