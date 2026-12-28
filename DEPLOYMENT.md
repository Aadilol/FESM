# FESM releases

## Local staging

Use the [local setup in the README](README.md#local-setup). The compiled server runs on port 8081 with a managed collector and separate staging data. Restart after rebuilding. Stop Vite staging before running the compiled app against the same database.

To test the app, run `$env:PORT=8081` and then `node scripts/smoke.mjs public/preview.png` in another PowerShell terminal. Regenerate preview artwork with `node scripts/preview.mjs`.

See [development and local runtimes](docs/development.md) for environment paths and the separate web and collector commands.

## Hosted setup

Use a reviewed main branch and configure GitHub environment secrets for the deployment hosts. Provision two separate x86-64 Linux hosts, each with its own DNS name, SSH on port 22, HTTP and HTTPS on 80 and 443, Docker Engine, Compose v2 with --wait, Bash, curl, tar, flock and GNU coreutils. Allow outbound HTTPS for the model, feeds and Caddy. Each host needs space for images, SQLite, models and archives. Use dedicated deploy accounts with Docker access. Treat each key as privileged on its host.

1. On the staging host as the deploy account, create `~/fesm/staging` with mode 700. Create `host.env` there with mode 600. Generate a password hash interactively with `docker run --rm -it caddy:2-alpine caddy hash-password`. Keep the single quotes around the complete bcrypt hash. Use the login name `preview`.

```dotenv
FESM_DOMAIN=stage.example.org
FESM_STAGE_HASH='REPLACE_WITH_BCRYPT_HASH'
FESM_BACKUP_KEEP=7
```

2. On the production host create `~/fesm/production/host.env` with the same permissions. Set a different bare lowercase hostname in FESM_DOMAIN and omit FESM_STAGE_HASH. FESM_CONTACT is optional. Use separate hosts and leave volume names at their defaults. Staging uses project fesm-staging and production uses fesm. Keep the environment files on the hosts.
3. Create GitHub environments named `staging` and `production`. Restrict both to main. Configure required production reviewers where available. In **each** environment set DEPLOY_HOST (hostname), DEPLOY_USER, DEPLOY_KEY (multiline private key for that account) and DEPLOY_KNOWN_HOSTS (the matching SSH known_hosts line verified with the host console). Use separate keys. Keep them out of git and chat.
4. Enable Actions. Require the check job on pull requests and review workflow changes. Merge the complete feature branch into main after review. The first deployment expects a fresh project. If migrating a manual stack, save and verify a backup, preserve the old configuration and image, confirm volume names, and take down the old project without removing volumes before the first automated run.

## Single-host Compose

The Dockerfile builds the UI and runs Node directly as a non-root user. The production Compose stack contains a collector, an app process, a backup service and a Caddy reverse proxy. Configure FESM_DOMAIN as a bare hostname in the deployment environment. Point its DNS records at the host and make ports 80 and 443 available for [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https). The Node port stays inside the Compose network.

Validate with `docker compose -p fesm config --quiet` and build with `docker compose -p fesm build`. When ready to publish, run `docker compose -p fesm up -d`. Inspect `docker compose -p fesm ps`, the logs and the public /healthz route. Check the globe and history API through HTTPS. The restart policy handles process exits. An unhealthy status alone does not restart the process.

Keep the project name fixed across releases to reuse the news and certificate volumes. The first production volume starts empty. Never use down -v on that project unless intentionally deleting its data. Take a verified backup before updates. Allow 190 seconds for shutdown to drain requests and finish pending work. Use a different host or isolated stack and storage for staging.

## Release process

Deployments start disabled. Once both hosts and environment secrets are ready, set the GitHub Actions repository variable `DEPLOY_ENABLED` to `true` before the next main push. Checks still run while deployment is disabled.

- Pull requests run tests, a compiled smoke check on an empty staging archive, the release simulation, Compose validation and a Docker build. They have no deployment step.
- Main pushes also archive the image for seven days and automatically deploy staging. SSH transports the image and configuration. The server validates Caddy, waits for Compose health checks, probes six internal routes and checks the collector. It expects unauthenticated HTTPS to return 401 on staging. Sign in and check the globe, story details, history and mobile layout.
- To ship, open **Actions → FESM release → Run workflow** on main. Enter the numeric ID from the successful staging run URL after /actions/runs/. Approve the production environment if configured. Promotion requires the same main commit and downloads that run's application image. Production expects HTTPS health to return 200. If main has advanced, check the newer staging run. If the artifact expired, push a new reviewed revision.
- Releases restart services and may interrupt requests. Host locks serialize changes. The proxy uses caddy:2-alpine, refreshed independently on each host. The application image is reused across both environments.

## Recovery and maintenance

For subsequent deployments the controller takes and verifies a manual database backup before replacing services. A failed activation triggers an attempt to restart the previous application and run the checks again. A failed first activation stops the project. If SSH or the job is interrupted, inspect the host before retrying. The file `current` contains the last successful release directory. Inspect production with the following commands. For staging substitute staging and project fesm-staging.

```bash
root="$HOME/fesm/production"
cd "$(cat "$root/current")"
export FESM_ENV=production FESM_IMAGE="fesm:$(cat revision)"
docker compose --env-file "$root/host.env" -p fesm ps
docker compose --env-file "$root/host.env" -p fesm logs --tail 80
```

To revert a successful deployment, revert the change through main, validate staging and promote. For an emergency restart of a known good release, use the same commands from that release directory with its revision, then run Compose with `up -d --no-build --pull never --wait --wait-timeout 600`. Verify health and reconcile main before resuming automation. Rollback preserves database contents. Keep migrations backward compatible and follow [recovery instructions](RECOVERY.md) for data restoration. Copy verified backups off-host. Review disk usage and rotate old manual archives, release directories and unused images separately from daily retention. Keep the current and previous working releases available.
