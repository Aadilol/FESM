import { runtime } from './runtime.ts'
import { balancedSample } from './sample.ts'
import type { DatabaseSync } from 'node:sqlite'
import type { Post } from './feeds.ts'
import { env, pipeline } from '@huggingface/transformers'
import { HOUR, uniquePosts } from './ranking.ts'

env.localModelPath = runtime.models
env.cacheDir = runtime.models
const model = 'Xenova/all-MiniLM-L6-v2'
const version = model + ':q8:v1'
export const maxHeadlines = 3000

export async function vectorsFor(db: DatabaseSync, now: number, hours = 24) {
  const raw = db
    .prepare('SELECT * FROM posts WHERE published>? AND published<=? ORDER BY published DESC,url ASC')
    .all(now - hours * HOUR, now) as unknown as Post[]
  const eligible = Array.from(uniquePosts(raw, now))
  const posts = hours === 24 ? balancedSample(eligible, maxHeadlines) : eligible.slice(0, maxHeadlines)
  const vectors = await embedTitles(db, posts, now)
  return posts.map((post) => ({ post, vector: vectors.get(post.title)! }))
}

export async function embedTitles(db: DatabaseSync, posts: {title:string; published:number}[], now:number) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS embeddings(model TEXT,title TEXT, published INTEGER,vector BLOB, PRIMARY KEY(model,title))',
  )
  db.prepare('DELETE FROM embeddings WHERE published<=? OR model<>?').run(now - 24 * HOUR, version)
  const read = db.prepare('SELECT vector FROM embeddings WHERE model=? AND title=? AND published=?')
  const write = db.prepare('INSERT OR REPLACE INTO embeddings VALUES(?,?,?,?)')
  const vectors = new Map<string, Float32Array>()
  const missing: typeof posts = []
  for (const p of posts) {
    const row = read.get(version, p.title, p.published)
    const value = row?.vector
    if (value instanceof Uint8Array && value.byteLength === 384 * 4)
      vectors.set(p.title, new Float32Array(value.slice().buffer))
    else missing.push(p)
  }
  if (missing.length) {
    const embed = await pipeline('feature-extraction', model, {
      dtype: 'q8',
      cache_dir: runtime.models,
      session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 },
    })
    missing.sort((a, b) => a.title.length - b.title.length)
    try {
      for (let i = 0; i < missing.length; i += 24) {
        const batch = missing.slice(i, i + 24)
        const texts = batch.map((p) =>
          p.title.replace(/^(ask|show|tell) hn:\s*/i, '').replace(/^\S+?\/([^ /]+) — /, '$1. '),
        )
        const result = await embed(texts, { pooling: 'mean', normalize: true })
        if (result.dims[1] !== 384) throw Error('Unexpected embedding dimensions')
        db.exec('BEGIN IMMEDIATE')
        try {
          for (let j = 0; j < batch.length; j++) {
            const p = batch[j]
            const vector = new Float32Array(result.data.slice(j * 384, (j + 1) * 384) as Float32Array)
            write.run(version, p.title, p.published, new Uint8Array(vector.buffer))
            vectors.set(p.title, vector)
          }
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
        result.dispose()
      }
    } finally {
      await embed.dispose()
    }
  }
  return vectors
}
