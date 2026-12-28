# HTTP API

The compiled app exposes `GET /api/pulse` and `GET /api/history`. `GET /healthz` checks database readability. See [monitoring](monitoring.md) for freshness checks.

## Response caching

The Node server shares gzip-compressed responses within one process. Clients can send If-None-Match with a returned ETag for a bodyless 304. Plain JSON remains available without gzip. Live responses reuse the store snapshot (normally up to 15 seconds) and check for discovery changes at most once every two seconds.

For history, start with GET /api/history?hours=24. Keep the X-FESM-Version response header alongside the decoded frames for that range. Repeat the request with &base=VERSION on the same range.

- A 204 means the window has not changed.
- A 200 containing order is a patch. Decode its frames with its own story dictionary, replace matching timestamps, then keep only the timestamps listed in order. The first field contains the earliest available archive time.
- A 200 without order replaces the window. This also happens after server restarts, on unknown versions or when a tab has missed more than three versions. Discard the version and retry the full request if a patch cannot be applied.

Each supported range has one active response cache and up to three prior frame lists. The server checks for history changes at most once every ten seconds per range. Concurrent requests share pending work. A background thread decompresses, packs and compresses each uncached archive, with one build at a time across ranges. Online sampling uses fixed wall-clock buckets and retains both window endpoints. Standalone exports retain their separate offline sampling schedule.

See [historical playback](history.md) for how FESM constructs and retains snapshots.
