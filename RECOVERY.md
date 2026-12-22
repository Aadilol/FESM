# FESM recovery runbook

## Routine backups

The Compose backup service reads the live SQLite volume after the collector becomes healthy. Only this service mounts the archives volume. Outside Compose, run one supervised `npm run backup:schedule` per environment. Backup commands load .env.server, with shell variables taking precedence. The default environment is development. Check FESM_ENV before operating.

The scheduler checks on startup and every five minutes. It takes the first daily copy immediately, then another after 24 hours. It retries failed backups on the next check. Health fails after 25 hours without a scheduled copy. Keep at least two database sizes free beyond retained archives for temporary work. Monitor disk capacity and check logs after failures. Partial files left by an interrupted job are ignored.

- `npm run backup` creates a manual copy. Manual copies never rotate automatically.
- `npm run backup:list` lists filenames, newest first.
- `npm run backup:status` checks scheduled copy age. It does not read the contents.
- `npm run backup:verify -- FILENAME` checks the compressed stream, SHA-256 digest and SQLite integrity, then reports table counts. Omit the filename to verify the latest.
- `npm run backup:restore -- FILENAME NEW_DIRECTORY` creates pulse.sqlite and clears the obsolete collector lease. Only use a fresh, private destination. Never restore over a running database.

Default storage is backups/ENVIRONMENT. The newest seven scheduled copies survive rotation. Set FESM_BACKUP_KEEP to 1–365. Retention runs only after a successful verified daily backup. Files contain the SQLite data including archived posts and lookups. Model downloads, code and deployment secrets are separate. Keep the original filenames. A checksum detects damage but cannot authenticate an untrusted file.

## Off-host storage

The default Docker volume survives container replacement but shares the host failure domain. Before launch provision an encrypted, access-controlled, independently backed-up volume and set FESM_ARCHIVE_VOLUME to its Docker volume name. Verify that the node user can write there. For native scheduling set FESM_BACKUP_DIR to a private mounted directory outside the checkout. Verify the mount before starting and test recovery from that location. Never place backups in public or dist. No remote provider or credentials are bundled.

## Compose restore drill and cutover

Use the original Compose project name throughout. These examples use fesm. Record the current FESM_NEWS_VOLUME (default fesm_news). Keep the original volume for rollback. If the database is healthy take a final manual backup before maintenance. Use the exact filename from the list. Select a unique unused recovery volume name each time.

```sh
docker compose -p fesm exec backup node server/backup-cli.ts save
docker compose -p fesm exec backup node server/backup-cli.ts list
docker compose -p fesm run --rm --no-deps backup node server/backup-cli.ts verify FILENAME
docker compose -p fesm run --rm --no-deps -v fesm_recovered_001:/app/.murmur-staging backup node server/backup-cli.ts restore FILENAME /app/.murmur-staging
```

The staging path above is a temporary mount inside the isolated backup container. It does not mount the actual staging volume. Compare recovered counts and the backup timestamp with the expected recovery point. If the stack is down use run --rm --no-deps instead of exec to list archives.

For a real cutover stop the stack with `docker compose -p fesm down` without removing volumes. Set FESM_NEWS_VOLUME=fesm_recovered_001 in the deployment environment, then run `docker compose -p fesm up -d`. Check service health, collector progress, the latest news and historical playback. If checks fail, stop the stack, restore the previous volume setting and start again. Writes made after either switch remain on their respective volumes. Never merge database journal files across restores.
