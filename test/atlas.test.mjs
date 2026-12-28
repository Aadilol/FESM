import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layout, locations } from '../src/raster.ts'
import { project } from '../src/geometry.ts'
import { topics } from '../src/topics.ts'
import { rank, classify } from '../server/ranking.ts'
import map from '../src/map.json' with { type: 'json' }

test('semantic coordinates center each continent and preserve atlas landmarks', () => {
  assert.equal(locations.length, topics.length)
  for (const [i, [lon, lat]] of map.coords.entries()) {
    const p = project(-lon, lat, locations)[i]
    assert.ok(p.z > 0.99999)
    if ([0, 1, 10].includes(i)) {
      assert.ok(Math.abs(topics[i].lon - lon) < 0.00001)
      assert.ok(Math.abs(topics[i].lat - lat) < 0.00001)
    }
  }
})

test('globe center and radius stay on the cell grid through zoom and focus', () => {
  for (const [w, h, unit] of [[1440, 900, 8], [390, 844, 6]]) {
    for (const z of [0.65, 1, 1.42, 2.5]) for (const focus of [true, false]) {
      const { cx, cy, radius, c } = layout(w, h, z, focus)
      assert.equal(c, unit)
      for (const n of [cx, cy, radius]) assert.equal(n % unit, 0)
    }
  }
})

test('weak tags and spam do not displace relevant space posts', () => {
  const p = { title: 'Unrelated headline', source: 'DEV', url: 'https://dev.to/a', tags: 'space', published: 1 }
  assert.equal(topics[classify(p)].name, 'Around the web')
  const rows = [p, { ...p, url: 'https://dev.to/b', title: 'Rice cooker sale in space' },
    { ...p, url: 'https://dev.to/c', title: 'Observing two moons of Mars' }]
  assert.equal(rank(rows, 2)[1].count, 1)
})

test('expanded semantic topics classify news by subject and use trusted tags with context', async () => {
  const { aroundTheWeb } = await import('../src/topics.ts')
  const fixtures = [
    ['Al Jazeera', 'Myanmar announces ceasefire after renewed air strikes', '', 'Conflict & diplomacy'],
    ['BBC World', 'South Korean students march on parliament over judge impeachment', '', 'Public affairs'],
    ['Hacker News', 'A surgery could help prosthetics feel like part of the body', '', 'Health'],
    ['Guardian World', 'England recall fast bowler ahead of cricket semifinal', '', 'Sport'],
    ['ScienceDaily', 'The strange behaviour of an orphaned baby elephant', '', 'Science & discoveries'],
    ['DEV', 'Batch onboarding models into a shared platform', 'devops architecture', 'Cloud & systems'],
  ]
  for (const [source, title, tags, name] of fixtures)
    assert.equal(topics[classify({source, title, tags})].name, name, title)
  assert.equal(classify({source:'DEV', title:'A letter to my friends', tags:'ai'}), aroundTheWeb)
})

test('card quality preserves short news headlines and suppresses low-signal titles', async () => {
  const { cleanHeadline, headlineQuality } = await import('../src/headline.ts')
  assert.equal(headlineQuality({source:'BBC World', title:'Parliament approves new budget'}), 1)
  assert.equal(headlineQuality({source:'DEV', title:'Cómo comprobar un código para leer en una hoja'}), 0)
  assert.ok(headlineQuality({source:'GitHub', title:'owner/repository'}) <= .2)
  const social = {source:'Bluesky', title:'Japan approves new flood plan https://example.com #News #Climate'}
  assert.equal(cleanHeadline(social), 'Japan approves new flood plan')
})

test('story cards recognize paraphrased headlines with an attribution suffix', async () => {
  const { headlineTerms, sameHeadline } = await import('../src/headline.ts')
  const truce = headlineTerms('US-China trade truce extended by six months, Bessent says')
  assert.ok(sameHeadline(truce, headlineTerms('US and China agree to extend trade truce for another six months')))
  assert.ok(!sameHeadline(truce, headlineTerms('US farmers weigh impact of tariffs as China negotiations continue')))
})
