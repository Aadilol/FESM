import { openStore } from '../server/store.ts'
import { topics } from '../src/topics.ts'
const store = openStore(true)
try {
  await store.refresh()
  const { feeds, clusters } = store.snapshot()
  console.table(feeds.map(({ name, count, error }) => ({ name, count, error })))
  console.table(
    clusters.map((c) => ({
      topic: topics[c.id].name,
      count: c.count,
      hour: c.history[23],
      previous: c.history[22],
      latest: c.stories[0]?.title.slice(0, 42),
    })),
  )
  if (!clusters.some((c) => c.count)) process.exitCode = 1
} finally {
  await store.close()
}
