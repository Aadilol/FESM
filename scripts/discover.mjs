import { openStore } from '../server/store.ts'
const store = openStore(true)
try {
  await store.indexNow()
  const result = store.snapshot().discovery
  console.log(result.state, result.scanned, 'headlines')
  console.table(
    result.groups.map((g) => ({
      name: g.name,
      status: g.trend,
      recent: g.recent,
      previous: g.previous,
      posts: g.stories.length,
      publishers: g.publishers,
    })),
  )
  if (result.state !== 'ready') process.exitCode = 1
} finally {
  await store.close()
}
