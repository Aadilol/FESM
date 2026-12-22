import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { parseFeed } from '../server/feeds.ts'
import { accountKey, profileOrigins } from '../src/geography.ts'
import { countryOf, resolveAccount, places } from '../server/places.ts'
import { countryAt, rad, countries, origins, earthCenter } from '../src/geography.ts'
import { project, sphere } from '../src/geometry.ts'

test('Earth raster follows the camera and wraps across the date line', () => {
  for (const [lon, lat, iso] of [
    [-100, 40, 'US'],
    [25, -29, 'ZA'],
    [134, -25, 'AU'],
    [79, 22, 'IN'],
    [-53, -12, 'BR'],
    [103.85, 1.34, 'SG'],
    [14.45, 35.89, 'MT'],
    [114.17, 22.32, 'HK'],
    [0, 0, ''],
  ]) {
    const y = -lon * rad + Math.PI * 4 + 0.25,
      p = lat * rad - 0.14
    const [point] = project(y, p, [sphere(lon * rad, lat * rad)])
    assert.equal(countries[countryAt(point.x, point.y, point.z, y, p)].code, iso)
  }
})
const post = (source, published, url) => ({ source, published, url, title: 'London and Paris' })
const frame = (asOf, stories, key = 'a') => ({ asOf, discovery: { groups: [{ key, stories }] } })
const dev = post('DEV', 2, 'https://dev.to/example/story')
const bbc = post('BBC World', 3, 'https://bbc.co.uk/news/test')
test('Only the earliest visible evidence counts, never a headline mention or later publisher', () => {
  const early = frame(2, [bbc, dev])
  const late = frame(4, [bbc])
  assert.equal(origins(late, [early]).get(0)[0].post, dev)
  assert.equal(origins(early, [late]).get(0)[0].post, dev)
  assert.equal(origins(frame(1, [dev])).size, 0)
  const result = origins(late, [early], 3)
  assert.equal(countries[[...result.keys()][0]].code, 'GB')
  assert.ok(earthCenter(result).every(Number.isFinite))
})
test('Replayed origins exclude later profile lookups and deduplicate a shared starting post', () => {
  const early = frame(2, [dev])
  const late = { ...frame(4, [dev], 'b'), countries: { example: 'IN' } }
  assert.ok(origins(early, [late]).has(0))
  const result = origins(late, [early])
  assert.equal(countries[[...result.keys()][0]].code, 'IN')
  assert.equal([...result.values()].flat().length, 1)
})
test('Earlier syndicated evidence changes the inferred origin', () => {
  const snapshot = { ...frame(4, [bbc]), shared: [post('Hacker News', 1, bbc.url)] }
  assert.equal([...origins(snapshot).values()][0][0].post.source, 'Hacker News')
})
test('Country matching requires a recognized place', () => {
  assert.equal(countryOf('Bengaluru, India'), 'IN')
  assert.equal(countryOf('Remote'), '')
  assert.equal(countryOf('Traveling in India'), '')
  assert.equal(countryOf('IN'), '')
  assert.equal(countryOf('Warszawa, Polska'), 'PL')
  assert.equal(countryOf('🇯🇵'), 'JP')
  assert.equal(countryOf('India 🇨🇦'), '')
  assert.equal(countryOf('France, Canada'), '')
  assert.equal(countryOf('Georgia'), '')
})

test('GitHub fallback requires an explicit link and verifies the returned login', async () => {
  const calls = []
  const load = async (url) => {
    calls.push(url)
    if (url.includes('dev.to')) return { username: 'example', github_username: 'other' }
    return { login: 'other', location: 'Pune' }
  }
  assert.deepEqual(await resolveAccount('example', load), {
    code: 'IN',
    basis: 'GitHub linked by DEV author',
  })
  assert.equal(calls[1], 'https://api.github.com/users/other')
  let n = 0
  assert.equal(
    (
      await resolveAccount('example', async () => {
        n++
        return { username: 'example' }
      })
    ).code,
    '',
  )
  assert.equal(n, 1)
  assert.equal(
    (await resolveAccount('gh:other', async () => ({ login: 'wrong', location: 'Canada' }))).code,
    '',
  )
})
test('Repository estimates are distinct from authors and exclude unrelated links', () => {
  const repo = post('Hacker News', 2, 'https://github.com/example/repo')
  assert.equal(accountKey(repo), 'gh:example')
  for (const url of [
    'https://github.com.evil.com/example/repo',
    'https://github.com/topics/foo',
    'https://github.com/example',
  ])
    assert.equal(accountKey({ ...repo, url }), undefined)
  const snapshot = frame(4, [repo])
  snapshot.locations = { 'gh:example': { code: 'CA', basis: 'GitHub repository owner' } }
  const all = origins(snapshot)
  assert.equal([...all.values()][0][0].kind, 'Repository owner')
  assert.equal(profileOrigins(all).size, 0)
})
test('Mastodon only accepts a declared public location, ignoring host, bio and conflicting fields', () => {
  const now = Date.now()
  const p = {
    visibility: 'public',
    language: 'en',
    content: 'Reviewing the latest software release notes',
    url: 'https://example.org/@author/123',
    created_at: new Date(now).toISOString(),
    account: { note: 'London' },
  }
  const parse = (fields) =>
    parseFeed('Mastodon', JSON.stringify([{ ...p, account: { ...p.account, fields } }]), now)[0]
  const canada = { name: 'Location', value: '<span>Canada</span>' }
  assert.equal(parse([]).profileCountry, undefined)
  assert.equal(parse([canada, { name: 'Country', value: 'France' }]).profileCountry, undefined)
  const item = parse([canada])
  assert.equal(item.profileCountry, 'CA')
  const db = new DatabaseSync(':memory:')
  const cache = places(db)
  cache.ingest([item], now)
  assert.equal(Object.keys(cache.snapshot(now - 1)).length, 0)
  const snapshot = { ...frame(now, [item]), locations: cache.snapshot(now) }
  assert.equal(profileOrigins(origins(snapshot)).size, 1)
  db.close()
})
test('An organization slug does not override the actual DEV byline', () => {
  const now = Date.now()
  const db = new DatabaseSync(':memory:')
  const cache = places(db)
  cache.ingest([{ ...dev, devAccount: 'actual', tags: '' }], now)
  const snapshot = { ...frame(now, [dev]), countries: { example: 'CA' }, locations: cache.snapshot(now) }
  assert.equal(origins(snapshot).get(0).length, 1)
  db.close()
})
