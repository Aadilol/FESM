# Configured production deployment

```mermaid
C4Deployment
  title FESM single-host Docker Compose deployment
  Deployment_Node(device, "Reader device", "Web browser", "Runs the application UI") {
    Container(browser, "Browser application", "React and WebGL2 / Canvas 2D", "Renders coverage on the reader device")
  }
  Deployment_Node(host, "FESM host", "Docker Compose", "Runs the application stack") {
    Container(proxy, "Reverse proxy", "Caddy", "Terminates TLS and forwards requests")
    Container(web, "App service", "Node.js", "Serves the compiled app and API")
    Container(collector, "Collector service", "Node.js", "Runs continuous collection")
    Container(backup, "Backup service", "Node.js", "Runs scheduled verified backups")
    ContainerDb(news, "News volume", "Docker volume with SQLite and model cache", "Persists data across releases")
    ContainerDb(archives, "Archive volume", "Docker volume", "Stores compressed backups")
  }
  Rel(browser, proxy, "Loads the app and queries data", "HTTPS")
  Rel(proxy, web, "Forwards web traffic", "HTTP on port 8080")
  Rel(web, news, "Reads application data", "SQLite")
  Rel(collector, news, "Writes collected data and caches the model", "SQLite and files")
  Rel(backup, news, "Reads the database for backup", "Read-only mount")
  Rel(backup, archives, "Writes verified backup archives", "Filesystem")
```

[`compose.yaml`](../../compose.yaml) publishes ports 80 and 443 through Caddy and uses a shared news volume for the app and collector. [`Caddyfile.production`](../../Caddyfile.production) forwards requests to the app on the Compose network. The [release workflow](../../.github/workflows/release.yml) gates deployment through repository configuration and checks staging before production promotion.

For local Windows use, [`scripts/launch-fesm.cmd`](../../scripts/launch-fesm.cmd) runs the local start command. [`scripts/serve-staging.mjs`](../../scripts/serve-staging.mjs) binds the server to `127.0.0.1:8081`, uses `dist-staging` and `.murmur-staging`, and requests browser launch when invoked by the shortcut. [`server/start.ts`](../../server/start.ts) starts [`server/worker.ts`](../../server/worker.ts) in the same process when the local command passes `--collect`. Compose and Caddy are unnecessary for that setup.
