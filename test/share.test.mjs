import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicPages } from '../server/public.ts'
import { shareId, sharedView } from '../src/share.ts'

const html = '<title>FESM</title>'
const report = {url:'https://publisher.example/news',code:'CA',title:'New "evidence" & <updates>',source:'Local news'}
const store = {snapshot: () => ({news:[report],discovery:{groups:[{key:'g',name:'Space',stories:[]}]}})}
test('share links validate destinations and restore filters, range and historical cursor', () => {
  const id = shareId(report.url)
  const params = new URLSearchParams('hours=168&country=CA&section=Science&high=1&at=1700000000000')
  const result = sharedView(params)
  assert.equal(result.hours,168)
  params.set('depth','6')
  assert.equal(sharedView(params).depth,6)
  assert.equal(sharedView(params).hours,168)
  params.set('depth','99')
  assert.equal(sharedView(params).depth,undefined)
  assert.equal(result.at,1700000000000)
  assert.equal(result.section,'Science')
  assert.ok(result.high)
  params.set('story',id)
  assert.equal(sharedView(params).story,id)
  params.set('trace',id)
  assert.equal(sharedView(params),undefined)
  assert.equal(sharedView(new URLSearchParams('country=unknown')),undefined)
})

test('public pages include attribution and crawler metadata without browser scripts', () => {
  const render = publicPages(store,'https://example.org','team@example.org')
  for(const page of ['about','methodology','privacy','terms','sources','contact']) {
    const body = render('/'+page)
    assert.match(body,/<h1>/)
    assert.match(body,/https:\/\/example.org\/preview.png/)
  }
  assert.match(render('/sources'),/GeoNames/)
  assert.match(render('/contact'),/mailto:team@example.org/)
  assert.equal(render('/unknown'),undefined)
  assert.doesNotMatch(render('/about',html), /origins of conversations/)
  assert.match(render('/privacy',html), /paper theme/)
  assert.match(render('/methodology',html), /seven-day archive/)
  const story = render('/?country=CA&story='+shareId(report.url),html)
  assert.match(story,/New &quot;evidence&quot; &amp; &lt;updates&gt;/)
  assert.doesNotMatch(story,/<updates>/)
  assert.match(render('/?country=CA',html),/Canada/)
  for (const type of ['brief','trace'])
    assert.match(render('/?'+type+'='+shareId('g'),html),/Space/)
})
