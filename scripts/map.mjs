import { runtime } from '../server/runtime.ts'
import { env, pipeline } from '@huggingface/transformers'
import { readFileSync, writeFileSync } from 'node:fs'
import { topics } from '../src/topics.ts'
import { sphere } from '../src/geometry.ts'
env.localModelPath = runtime.models
env.cacheDir = runtime.models
const embed = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
  dtype: 'q8',
  cache_dir: runtime.models,
  local_files_only: true,
})
const vectors = (
  await embed(
    topics.map((t) => t.category + ' news about ' + t.name),
    { pooling: 'mean', normalize: true },
  )
).tolist()
const affinity = vectors.map((a) => vectors.map((b) => a.reduce((n, x, i) => n + x * b[i], 0)))
// Constrained spherical stress layout. Keep landmarks fixed across feed changes.
const existing = JSON.parse(readFileSync('src/map.json', 'utf8')).coords
let coords = topics.map((t, i) => existing[i] ?? [t.lon, t.lat])
for (let k = 0; k < 80; k++) {
  const xyz = coords.map(([a, b]) => sphere(a, b))
  coords = coords.map(([a, b], i) => {
    if (i < existing.length || [0, 1, 10].includes(i)) return [a, b]
    function loss(l, h) {
      const p = sphere(l, h)
      return (
        2 * ((l - topics[i].lon) ** 2 + (h - topics[i].lat) ** 2) +
        xyz.reduce((n, q, j) => {
          if (i === j) return n
          const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
          return (
            n + 12 * Math.max(0.65 - d, 0) ** 2 + Math.max(0, affinity[i][j] - 0.35) ** 2 * d * d * 3
          )
        }, 0)
      )
    }
    const v = loss(a, b)
    return [a - 0.012 * (loss(a + 0.001, b) - v) * 1000, b - 0.012 * (loss(a, b + 0.001) - v) * 1000]
  })
}
writeFileSync(
  'src/map.json',
  JSON.stringify({ coords, affinity }, (_, v) => (typeof v === 'number' ? +v.toFixed(5) : v)),
)
await embed.dispose()
