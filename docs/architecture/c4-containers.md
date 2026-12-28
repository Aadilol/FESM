# Containers

```mermaid
C4Container
  title FESM container diagram
  Person(reader, "Reader", "Browses live and historical coverage")
  System_Ext(sources, "Public sources", "News feeds and platform APIs")
  System_Ext(modelRegistry, "Hugging Face Hub", "Embedding model distribution")
  System_Boundary(fesm, "FESM") {
    Container(browser, "Browser application", "React, TypeScript, WebGL2 / Canvas 2D", "Renders the globe, briefings and analysis")
    Container(web, "Web server", "Node.js HTTP", "Serves compiled UI, public pages and API")
    Container(collector, "News collector", "Node.js and Transformers.js", "Ingests news and builds indexes and archives")
    ContainerDb(database, "News database", "SQLite with WAL", "Posts, reports, snapshots, indexes and feed health")
    Container(backup, "Backup process", "Node.js CLI and scheduler", "Creates and verifies database backups")
    ContainerDb(archives, "Backup archives", "Compressed files", "Independent recovery copies")
  }
  Rel(reader, browser, "Explores coverage")
  Rel(browser, web, "Loads assets and queries snapshots", "HTTP / HTTPS")
  Rel(web, database, "Reads snapshots and serves API responses", "SQLite")
  Rel(collector, sources, "Fetches coverage and public metadata", "HTTPS")
  Rel(collector, modelRegistry, "Downloads and caches model files", "HTTPS")
  Rel(collector, database, "Writes reports, indexes and history", "SQLite")
  Rel(backup, database, "Reads a consistent snapshot", "SQLite backup API")
  Rel(backup, archives, "Writes compressed archives and manifests", "Filesystem")
```

The compiled web server switches its database connection to query-only mode after schema setup. Collection runs on its own cadence, coordinated by a database lease. In Compose, the UI can still serve saved data while the separate collector is down. A healthy HTTP response and current source data are separate checks.

Browser preferences are stored in local storage. The rolling news database is stored on the host. The backup process shown here is scheduled in Compose and can also be invoked through the CLI.

Source anchors include [`server/start.ts`](../../server/start.ts), [`server/store.ts`](../../server/store.ts), [`server/collector.ts`](../../server/collector.ts) and [`server/backup.ts`](../../server/backup.ts).
