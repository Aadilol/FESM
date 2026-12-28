# Backend components

```mermaid
C4Component
  title FESM collector and web server components
  Container_Ext(sources, "Public feeds and APIs", "HTTPS", "Source headlines and metadata")
  ContainerDb(db, "Shared news database", "SQLite with WAL", "Collection and historical state")
  Container_Boundary(worker, "Collector process") {
    Component(cadence, "Collector loop", "Node.js timer and lease", "Schedules collection and indexing")
    Component(ingest, "Feed adapters", "HTTP, XML and JSON", "Fetches and normalizes coverage")
    Component(index, "Semantic index", "Transformers.js and TypeScript", "Embeds headlines and groups conversations")
    Component(store, "Store and archives", "TypeScript and SQL", "Builds snapshots and persists editions")
  }
  Container_Boundary(web, "Web server process") {
    Component(http, "HTTP entry", "Node.js HTTP", "Routes assets, public pages and API")
    Component(api, "API and response cache", "TypeScript, JSON and gzip", "Serves live, archive and milestone reads")
  }
  Rel(cadence, ingest, "Schedules feed refreshes")
  Rel(cadence, index, "Schedules semantic updates")
  Rel(cadence, store, "Records coverage snapshots")
  Rel(ingest, sources, "Fetches source records", "HTTPS")
  Rel(ingest, db, "Persists normalized items and source status", "SQLite")
  Rel(index, db, "Reads posts and stores vectors and groups", "SQLite")
  Rel(store, db, "Persists history, event reports and editions", "SQLite")
  Rel(http, api, "Dispatches API routes")
  Rel(api, db, "Reads via the query-only store", "SQLite")
```

The diagram separates responsibilities across the two processes. Some persistence modules are shared. `store.ts` wires feed ingestion, geographic event location, the event ledger, editions and historical snapshots together. The collector invokes the semantic index through `schedule.ts`. Primary feed collection, regional refresh and indexing have separate in-flight work, so a completed cycle can precede a fresh semantic index.

| Area | Start here |
| --- | --- |
| Collection and health | [`managed-worker.ts`](../../server/managed-worker.ts), [`worker.ts`](../../server/worker.ts), [`collector.ts`](../../server/collector.ts), [`source-health.ts`](../../server/source-health.ts) |
| Geographic processing | [`regional.ts`](../../server/regional.ts), [`events.ts`](../../server/events.ts), [`event-ledger.ts`](../../server/event-ledger.ts) |
| Semantic processing | [`schedule.ts`](../../server/schedule.ts), [`indexer.ts`](../../server/indexer.ts), [`discovery.ts`](../../server/discovery.ts), [`embeddings.ts`](../../server/embeddings.ts) |
| History and editions | [`history.ts`](../../server/history.ts), [`briefing-archive.ts`](../../server/briefing-archive.ts) |
| HTTP and cached reads | [`http.ts`](../../server/http.ts), [`api.ts`](../../server/api.ts), [`cache.ts`](../../server/cache.ts), [`store.ts`](../../server/store.ts) |
