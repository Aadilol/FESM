import { sourceHealth } from './source-health.ts'
import { regional } from './regional.ts'
import { eventHistory, eventLedger } from './event-ledger.ts'
import { editionArchive } from './briefing-archive.ts'
import { locate } from './events.ts'
import { places } from './places.ts'
import { summarize, sections, communities } from '../src/communities.ts'
import { sharedPosts } from '../src/origin.ts'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './runtime.ts'
import { platforms, type Platform, type Snapshot, type FeedStatus } from '../src/topics.ts'
import { fetchFeed, FeedError, intervals, type Post } from './feeds.ts'
import { rank, retention, classify, uniquePosts } from './ranking.ts'
import { schedule } from './schedule.ts'
import { openHistory } from './history.ts'

export function openStore(semantic = false) {
  return createStore(openDatabase(), fetchFeed, semantic)
}

export function openReader() {
  const db = openDatabase()
  const store = createStore(db, fetchFeed, false, false)
  db.exec('PRAGMA query_only=ON')
  return store
}

export function createStore(db: DatabaseSync, load = fetchFeed, semantic = false, record = true) {
  db.exec(`
 PRAGMA busy_timeout=4000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS excerpts(url TEXT PRIMARY KEY,excerpt TEXT,published INTEGER);
 CREATE TABLE IF NOT EXISTS media(url TEXT PRIMARY KEY,image TEXT, published INTEGER);
 CREATE TABLE IF NOT EXISTS posts(
  source TEXT, url TEXT, title TEXT, published INTEGER, tags TEXT, discussion TEXT,
  PRIMARY KEY(source,url)
 );
 CREATE INDEX IF NOT EXISTS recent ON posts(published);
 CREATE TABLE IF NOT EXISTS feeds(
  name TEXT PRIMARY KEY, lastSuccess INTEGER, nextCheck INTEGER NOT NULL DEFAULT 0, error TEXT
 );
 `)
  const index = schedule(db, semantic)
  const locations = places(db)
  const regionalNews = regional(db)
  const trackEvents = eventLedger(db, record)
  const editions = editionArchive(db)
  let reports: Snapshot['news'],
    checked = 0
  let pendingLocations: Promise<void> | undefined
  async function updateIndex(now: number, force = false) {
    await index.run(now, force)
    if (!semantic) return
    pendingLocations ??= locations.refresh(index.snapshot(now).groups, now).finally(() => {
      cached = undefined
      pendingLocations = undefined
    })
    await pendingLocations
  }
  const history = openHistory(db)
  const init = db.prepare('INSERT OR IGNORE INTO feeds(name) VALUES(?)')
  platforms.forEach((name) => init.run(name))
  const claim = db.prepare('UPDATE feeds SET nextCheck=? WHERE name=? AND nextCheck<=?')
  const describe = db.prepare('INSERT OR REPLACE INTO excerpts VALUES(?,?,?)')
  const photo = db.prepare('INSERT OR REPLACE INTO media VALUES(?,?,?)')
  const put = db.prepare('INSERT OR REPLACE INTO posts VALUES (?,?,?,?,?,?)')
  const mark = db.prepare('UPDATE feeds SET lastSuccess=?, nextCheck=?, error=NULL WHERE name=?')
  const fail = db.prepare('UPDATE feeds SET nextCheck=?,error=? WHERE name=?')
  const prune = db.prepare('DELETE FROM posts WHERE published<=?')
  const latest = db.prepare(
    'SELECT * FROM posts WHERE published>? AND published<=? ORDER BY published DESC',
  )
  const status = db.prepare(`SELECT feeds.*, COUNT(posts.url) AS count FROM feeds
 LEFT JOIN posts ON posts.source=feeds.name AND published>? AND published<=? GROUP BY feeds.name`)
  let cached: Snapshot | undefined
  const pending = new Map<Platform, Promise<void>>()

  async function refreshOne(name: Platform, now: number) {
    if (!claim.run(now + 45000, name, now).changes) return
    try {
      const posts = await load(name, now)
      if (!posts.length) throw Error('No entries')
      db.exec('BEGIN IMMEDIATE')
      try {
        locations.ingest(posts, now)
        for (const p of posts) put.run(name, p.url, p.title, p.published, p.tags, p.discussion ?? null)
        for (const p of posts) if (p.image) photo.run(p.url, p.image, p.published)
        db.prepare('DELETE FROM media WHERE published<?').run(now - 30 * 86400000)
        prune.run(now - retention)
        mark.run(now, now + intervals[name] * 1000, name)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } catch (error) {
      const reason =
        error instanceof FeedError
          ? error.message
          : error instanceof Error && error.name === 'TimeoutError'
            ? 'Timed out'
            : 'Feed unavailable'
      const next = Math.max(
        now + Math.min(intervals[name], 900) * 1000,
        error instanceof FeedError ? error.retryAt + 1000 : 0,
      )
      fail.run(next, reason, name)
      console.warn(name, reason)
    } finally {
      cached = undefined
    }
  }

  function refreshFeeds(now: number) {
    for (const name of platforms) {
      if (pending.has(name)) continue
      const job = refreshOne(name, now).finally(() => pending.delete(name))
      pending.set(name, job)
    }
    return Promise.all(pending.values())
  }
  function refreshRegional(now: number) {
    return regionalNews.refresh(now).then(() => { reports = undefined })
  }
  function refresh(now = Date.now()) {
    const feeds = refreshFeeds(now).then(() => updateIndex(now))
    if (!semantic) return feeds
    return Promise.all([feeds, refreshRegional(now)]).then(() => {})
  }
  function snapshot(now = Date.now()): Snapshot {
    if (cached && now >= cached.asOf && now - cached.asOf < 15000)
      return { ...cached, discovery: index.snapshot(now) }
    const posts = latest.all(now - retention, now) as unknown as Post[]
    const feeds = status.all(now - retention, now) as unknown as FeedStatus[]
    const media = Object.fromEntries(
      db
        .prepare('SELECT url,image FROM media ORDER BY published DESC LIMIT 1500')
        .all()
        .map((r) => [String(r.url), String(r.image)]),
    )
    const coverage = summarize(
      communities.flatMap((name) =>
        [
          ...uniquePosts(
            posts.filter((p) => sections[p.source] === name && now - p.published < 86400000),
            now,
          ),
        ].map((post) => ({ id: classify(post), post })),
      ),
      now,
    )
    if (!reports || now - checked > 60000 || now < checked) {
      checked = now
      reports = trackEvents(regionalNews.reports(now).flatMap((r) => {
        const located = locate(r)
        return located ? [located] : []
      }), now)
    }
    cached = {
      health: sourceHealth(db, now, !record),
      news: reports,
      coverage,
      media,
      asOf: now,
      feeds,
      clusters: rank(posts, now),
      discovery: index.snapshot(now),
    }
    cached.locations = locations.snapshot(now)
    const urls = new Set(cached.discovery.groups.flatMap((g) => g.stories.map((p) => p.url)))
    cached.excerpts = Object.fromEntries(
      db
        .prepare('SELECT url,excerpt FROM excerpts WHERE published<=?')
        .all(now)
        .filter((r) => urls.has(String(r.url)))
        .map((r) => [String(r.url), String(r.excerpt)]),
    )
    cached.shared = sharedPosts(posts, cached.discovery.groups)
    if (!record) return cached
    editions.record(reports,now)
    // Keep live lookups for older groups available to the map while avoiding
    // repeated copies of unrelated bylines in every archived minute.
    const locationsAtCapture = Object.fromEntries(
      Object.entries(cached.locations).filter(([key, entry]) => entry.code || urls.has(key.slice(5))),
    )
    history.record({ ...cached, health: undefined, locations: locationsAtCapture, news: undefined, media: undefined })
    return cached
  }
  return {
    healthy: () => Boolean(db.prepare('SELECT 1 FROM feeds LIMIT 1').get()),
    evolution: (event: string, at: number) => eventHistory(db, event, at),
    editions: editions.read,
    archive: history.archive,
    selectHistory: history.select,
    historyPayloads: history.payloads,
    indexNow: () => updateIndex(Date.now(), true),
    refresh,
    refreshFeeds,
    refreshRegional,
    updateIndex,
    stopRegional: regionalNews.stop,
    snapshot,
    async close() {
      await Promise.allSettled(pending.values())
      await index.wait()
      await pendingLocations
      await regionalNews.wait()
      db.close()
    },
  }
}
