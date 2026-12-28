# FESM architecture

This map describes the application on GitHub’s `main` at code revision `15ddf08`. The hosted deployment diagram describes repository configuration. Live infrastructure was outside the scope of this map.

| Diagram | What it shows |
| --- | --- |
| [System context](c4-context.md) | Readers, operators, sources and the model registry |
| [Containers](c4-containers.md) | Browser, HTTP server, collector, SQLite and backups |
| [Browser components](c4-components-browser.md) | Rendering, navigation, feature views and browser state |
| [Backend components](c4-components-backend.md) | Ingestion, semantic indexing, persistence and API reads |
| [Production deployment](c4-deployment.md) | Docker Compose services, network entry and storage |

Start in [`src/main.tsx`](../../src/main.tsx) for the browser, [`server/start.ts`](../../server/start.ts) for the HTTP server, and [`server/worker.ts`](../../server/worker.ts) for continuous collection. [`compose.yaml`](../../compose.yaml) connects the services for hosted deployment.

The Windows shortcut runs the same compiled web app and points the browser at localhost. The local start command starts the collector in the web server process. Docker Compose runs the collector separately and shares the same news volume with the web server. The browser renders the globe on the visitor's device in both configurations.
