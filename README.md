# FESM — Four Eyes See More (Than Two)

[Try the public snapshot demo](https://fesm-tt-demo.vercel.app/) in your browser without installing FESM.

## What FESM is

FESM (Four Eyes See More Than Two) is a self-hosted web app for exploring public news and online conversations. It maps coverage by geography and topic so you can compare sources and see how stories develop over time.

## Local setup

Install Git and Node.js 24. In PowerShell or a terminal, clone FESM and install its dependencies once.

```sh
git clone https://github.com/Aadilol/FESM.git
cd FESM
npm ci
```

From the FESM folder, run this whenever you want to start it.

```sh
npm run start:local
```

Open [localhost:8081](http://127.0.0.1:8081/). Keep the terminal open and press **Ctrl+C** to stop the server and collector. Collection needs internet access, and the first run may download the semantic model. Local data persists in `.murmur-staging/`.

### Windows desktop shortcut

After installing dependencies, run this once from the FESM folder in PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-desktop-shortcut.ps1
```

Double-click **FESM** on your desktop to start the app and open your browser. If PowerShell blocks `npm.ps1`, use `npm.cmd` in the setup commands.


## How it works

1. **Collect.** A background worker fetches public feeds, normalizes posts and checks source freshness.
2. **Index.** FESM groups related coverage and locates stories where the reports provide enough geographic evidence. SQLite stores the results and historical snapshots.
3. **Explore.** The Node server serves the app and API. The browser renders the globe and map and lets you browse briefings, compare coverage or replay an earlier snapshot.

## C4 architecture

### System context

```mermaid
C4Context
  title FESM system context
  Person(reader, "Reader", "Explores news and online conversations")
  Person(operator, "Operator", "Runs FESM and checks source health")
  System(fesm, "FESM", "Collects and visualizes public news and posts")
  System_Ext(sources, "Publishers and public platforms", "News feeds, post APIs and original coverage")
  System_Ext(modelRegistry, "Hugging Face Hub", "Distributes the local embedding model")
  Rel(reader, fesm, "Explores coverage and its history", "Browser")
  Rel(operator, fesm, "Runs collection and monitors freshness", "Browser and CLI")
  Rel(fesm, sources, "Fetches feeds and public metadata", "HTTPS")
  Rel(reader, sources, "Opens original coverage", "HTTPS")
  Rel(fesm, modelRegistry, "Downloads the model when needed", "HTTPS")
```

### Containers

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

See the [architecture map](docs/architecture/README.md) for browser and backend components, deployment and source links. Browse the [documentation index](docs/README.md) for security, collection, monitoring and other topics.
