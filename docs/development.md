# Development and local runtimes

## Environment separation

Use Node 24 and run `npm ci` from the repository root. Run `npm run environment` to inspect the current storage paths without creating any files.

| Runtime | Local command | Storage relative to the checkout |
| --- | --- | --- |
| Development (default) | `npm run dev` on 5173 | `.murmur/` (existing history) |
| Vite staging | `npm run dev:staging` on 5174 | `.murmur-staging/` |
| Compiled local app | `npm run start:local` on 8081 | `.murmur-staging/` |
| Production | `npm start` with FESM_ENV=production | `.murmur-production/` |

Each directory owns its SQLite database, journal files and model cache. The first semantic run in a new environment may download the model. The staging command sets FESM_ENV only for its own process and children. For separate collection commands, set the process variable explicitly in a dedicated PowerShell terminal.

```powershell
$env:FESM_ENV = 'staging'
npm run environment
npm run collect
Remove-Item Env:FESM_ENV
```

Use `development`, `staging` or `production` for `FESM_ENV`. Vite and standalone exports refuse production data. Use separate deployments and persistent volumes for hosted environments. Stop Vite staging before starting the compiled local app because both use the same staging database. The staging build writes to `dist-staging/` and the standard build writes to `dist/`.

## Developer commands

- `npm test` runs deterministic tests for projection, parsing, ranking, deduplication, caching, failure recovery and replay.
- `npm run build` type-checks the frontend and server, then builds the site.
- `npm run preview` serves the build with the live API on loopback.
- `npm run standalone` builds the site and exports the latest local data and timeline into `dist/FESM.html`. Run collect first on a fresh installation. The file works offline as a dated snapshot. Opening a source link requires internet access.

## Compiled Node server

Use Node 24 from the repository root. To exercise the production code locally with staging data, use a fresh terminal with no FESM_ENV, HOST or PORT overrides. Save any standalone export outside dist before rebuilding. Vite clears dist on a normal build.

```powershell
npm ci
npm run build
Copy-Item server.env.example .env.server
npm run collector
# In a second terminal in the same directory
npm start
```

Copy the example only on first setup. Open http://127.0.0.1:8080/ and check http://127.0.0.1:8080/healthz. Stop the local staging Vite process first so only one instance manages staging data. The Node service serves the compiled app, /api/pulse and /api/history. It loads the frontend into memory at startup. Restart after each build. Health checks verify that the service can read the SQLite feed table. A 200 response does not indicate feed freshness.

The compiled server, continuous worker and its status command load the optional .env.server file. Shell settings take precedence. The service requires FESM_ENV=staging or production. HOST defaults to 127.0.0.1 and PORT to 8080. Bind a wildcard address only on a private network behind a reverse proxy. One-shot collection scripts still require the corresponding shell environment.

## Browser verification

For release testing, check each view at 320 and 375 pixels wide, short landscape phones, tablet and desktop sizes. Test dark mode, reduced motion, forced colors, browser zoom, focus return after dialogs, touch scrolling and timeline controls. Include physical iOS and Android devices and screen-reader checks alongside automated scans.

See [deployment](../DEPLOYMENT.md) for CI checks, staging and production promotion.
