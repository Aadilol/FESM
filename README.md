# FESM — Four Eyes See More (Than Two)

## Run FESM from your Windows desktop

With Node.js 24 installed, run `npm.cmd ci` once from the repository folder. Then create the shortcut in PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-desktop-shortcut.ps1
```

Double-click **FESM** on your desktop to start the app and collector and open your browser. Keep the FESM terminal open while you use it. If it is already running, open [localhost:8081](http://127.0.0.1:8081/) directly. The equivalent terminal command is `npm.cmd run start:local`.

## Geographic view

Choose Geographic, then Globe or Map in the bottom controls. The flat Equal Earth view wraps longitude and shares the globe’s country grid, camera and story selection. Drag to pan, pinch or scroll to zoom, or focus the canvas and use the arrow and plus/minus keys. Country edges strengthen at higher zoom. Small islands may only have pins at the available resolution.

Open Global headlines → Filters to choose a region and subregion. World clears the region. Click water or empty canvas to leave a country or city and return to the current overview.

At country scale, outlined squares use GeoNames city coordinates for reports with a location cue. Choose a city from country news to reach overlapping markers. Local perspective promotes domestic publishers while keeping international accounts and the original event scores. Local publishers only remains a separate filter.

## Daily briefing

Open Briefing for the latest edition. The collector saves the first eligible 24-hour regional news sample in each 06:00 and 18:00 slot in Trinidad and Tobago (UTC−4). The label follows the slot date, while timestamps use the reader’s clock. A new installation begins with its current slot. Missed slots remain empty. The archive keeps seven days of editions in SQLite. The endpoint `/api/editions` returns available timestamps and the latest selection. Pass `?at=<publication timestamp in milliseconds>` to read a specific edition.

Quick read budgets 30 seconds per story, with a lead, developing coverage, regional picks and a discovery. Extended adds more stories. Times exclude outside reading and the browser’s private catch-up section. Shared links preserve the edition and reading length. They omit personal activity. Story evolution is limited to evidence available by publication. Time Machine playback builds a separate preview from regional reports available at the cursor, subject to the seven-day news window. Conversations retains narrative comparisons, trace and community tools.

## Story evolution

Open Story evolution from a geographic news detail or a news update in Since your last visit. The timeline uses publisher headlines and linked evidence. Reports are ordered by publication time, with separate collection times for rewind. A new event country, a third publisher or a distinct headline at least two hours after the preceding milestone begins a step. This describes coverage, including syndicated reports, and cannot establish causality or verify claims.

The on-demand endpoint `/api/evolution?event=<event UUID>&at=<Unix milliseconds>` reads up to 30 days of retained evidence. Both observation and publication times must be within the selected cutoff. Current inferred event membership is applied retrospectively. Globe jumps require a matching regional report and a snapshot within 30 minutes after observation in the loaded time range. Static exports omit this live lookup.

## Since your last visit

Open the newspaper control beside the timeline range on the live Globe or Daily Briefing. A first visit records a comparison point in this browser. Reloading or returning after 15 minutes in a hidden tab begins a new visit. Mark all caught up resets the current comparison. Static exports and historical playback do not advance it.

The collector indexes located news in SQLite `event_reports`. Canonical publisher URLs retain event IDs across restarts, changing headlines and rolling windows. Cross-border matches adopt the oldest known identity. The ledger retains 30 days of observations for future story timelines. Live comparisons use up to seven days of available regional coverage, independent of filters. Identity follows observed report overlap, so disconnected follow-ups may form separate events. Conversation comparisons use matched discovery keys and two-hour counts. A missing conversation is never treated as a decline.

## Development and releases

See [Staging and automated deployment](DEPLOYMENT.md) for the compiled local preview, GitHub Actions, host setup and rollback.

Use Node 24 and run `npm ci` from the repository root. Run `npm run environment` to inspect the current storage paths without creating any files.

| Runtime | Local command | Storage relative to the checkout |
| --- | --- | --- |
| Development (default) | `npm run dev` on 5173 | `.murmur/` (existing history) |
| Local staging | `npm run dev:staging` on 5174 | `.murmur-staging/` (initially empty) |
| Production | `npm start` with FESM_ENV=production | `.murmur-production/` |

Each directory owns its SQLite database, journal files and model cache. The first semantic run in a new environment may download the model. The staging command sets FESM_ENV only for its own process and children. For separate collection commands, set the process variable explicitly in a dedicated PowerShell terminal.

```powershell
$env:FESM_ENV = 'staging'
npm run environment
npm run collect
Remove-Item Env:FESM_ENV
```

Use only `development`, `staging` or `production`. Set FESM_ENV in the shell or service configuration, independently of NODE_ENV, Vite modes and .env files. Vite and standalone exports refuse production data. Build output in dist is shared within a checkout. Use separate deployments and persistent volumes for hosted environments. Never mount production data into a development or staging process. Local staging exercises data isolation and still runs Vite.

The tag `mvp-baseline` records the original code before environment separation. Start changes on `codex/<feature>` branches from main. Run `npm test` and `npm run build`, check local staging, then merge reviewed changes to main. Tag each shipped revision and record the database version alongside it. Git tracks code only. Reverting a commit does not restore the database. Keep independent database backups and push code to a private remote once one is configured.

FESM opens on Globe. On desktop, up to six cards follow the visible regions. FESM maps recent public posts onto a rotating globe. A local Node server samples 21 feeds and saves short publisher excerpts, titles, tags, timestamps, source names and public URLs in SQLite. The browser receives topic counts, hourly activity and linked samples. The database stays on this machine. Geographic lookups send public account handles to DEV or GitHub. Opening a story visits the original site.

## Local staging with automatic collection

With Node 24 and dependencies installed, run `npm run build:staging` after frontend changes, then `npm run start:staging`. Open [local FESM](http://127.0.0.1:8081/). The server starts a supervisor once it is listening. No second terminal is needed. Stop the Vite staging server before starting this one.

The supervisor checks SQLite every five seconds. A healthy independent collector keeps its lease. If that lease expires or is released, the supervisor starts a worker. A crashed child is retried with a delay starting at five seconds and doubling to a maximum of one minute. A managed worker that has not completed a cycle in 150 seconds is replaced. Individual feed errors do not trigger restarts. After a hard stop of both processes, allow up to 150 seconds for the abandoned lease to expire.

Stopping local staging also stops its managed worker. For collection while the web server is offline, use the separate services below. Docker Compose and `npm run collector` use the same supervisor. The production web process remains independent.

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

## Continuous collection

Run one `npm run collector` process per staging or production database. It starts immediately, checks primary feeds every minute and records a nonempty Time Machine snapshot after each check. Regional feeds and semantic indexing run independently, with at most one active batch of each type. Individual publishers retain their refresh schedules and retry delays. The indexer can download the model on first use. No web process is needed for collection.

The compiled server reads SQLite with query-only mode after schema setup. You can stop or restart it while the collector runs. Without the collector the server can still serve existing data, but it will not fetch new posts or record history. Avoid running Vite staging or manual collection on the same database while the worker runs.

- Run `npm run collector:status` locally or `docker compose -p fesm exec collector node server/collector-status.ts` in the stack. Exit code 0 means a live lease and a completed cycle within 150 seconds. Check the last successful primary and regional timestamps, failure count and last recorded snapshot separately. Timestamps are Unix milliseconds. A healthy scheduler can still have unavailable feeds.
- Use `docker compose -p fesm logs --tail 100 collector` to investigate failures. The app waits for initial worker health on Compose startup. A later worker outage does not shut down a running app.
- Stop with Ctrl+C or SIGTERM. In-flight work drains and the SQLite lease is released. After a forced stop, allow up to 150 seconds for expiry before a new worker can claim the database. Compose retries exited processes. Do not delete the database to clear a lock.

## Single-host deployment configuration

The Dockerfile builds the UI and runs Node directly as a non-root user. The production Compose stack contains a collector, an app process and a Caddy reverse proxy. Configure FESM_DOMAIN as a bare hostname in the deployment environment. Point its DNS records at the host and make ports 80 and 443 available for [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https). The Node port stays inside the Compose network.

Validate with `docker compose -p fesm config --quiet` and build with `docker compose -p fesm build`. When ready to publish, run `docker compose -p fesm up -d`. Inspect `docker compose -p fesm ps`, the logs and the public /healthz route. Check the globe and history API through HTTPS. The restart policy handles process exits. An unhealthy status alone does not restart the process.

Keep the project name fixed across releases to reuse the news and certificate volumes. The first production volume starts empty. Never use down -v on that project unless intentionally deleting its data. Take a verified backup before updates. Allow 190 seconds for shutdown to drain requests and finish pending work. Use a different host or isolated stack and storage for staging.

## Monitoring

Select the header status or Settings → Source health. The collector panel shows Running, Starting, Stalled or Stopped. A lost browser connection shows cached results and leaves collector status unknown. Filter by feed group, search by name or select Failed, Overdue or Pending. Failed means the last attempt recorded an error. Overdue means a scheduled check is late without a recorded error. Pending means the feed is awaiting its first result. Counts represent stored posts over seven days before ranking. A successful fetch can return zero relevant posts. The view shows current source status even while exploring history. Offline exports show the saved state.

- Live means every configured feed has succeeded and none are overdue. Partial includes pending feeds. A failed feed keeps its previous successful timestamp. A check is overdue 150 seconds after its due time.
- Delayed means the production collector lease is missing or expired, its last cycle is at least 150 seconds old, or all successful fetches are over ten minutes old. Cached indicates connection failure or no current feed with outstanding issues. Development uses on-demand collection and omits lease checks.
- Run `npm run monitor` in the selected environment. In Compose use `docker compose -p fesm exec backup node server/backup-cli.ts monitor`. The report exits with code 1 for warnings. Check the backup service logs for reports every five minutes. Each includes database growth since the previous sample, WAL size, free space and timestamps in Unix milliseconds. Low space means less than 1 GiB or twice the database size. Other warnings cover a timeline over five minutes old, topic index over ten minutes old or scheduled backup over 25 hours old.
- The compiled app logs per-minute API totals, mean and peak response time, HTTP 5xx errors, rate limits, aborted requests, CPU time, uptime and resident memory. Inspect both streams with `docker compose -p fesm logs --tail 100 app backup`. These metrics remain local. No external alerts or uptime service are configured. The public /healthz endpoint still checks database readability only.

## Backups and recovery

See [the recovery runbook](RECOVERY.md) for scheduling, verification, retention, restoration and rollback.

## Production security

Only Caddy should publish ports. Compose configures Caddy to overwrite X-FESM-Client with the immediate peer IP and sets FESM_TRUST_CADDY=1 on the private app service. Leave this variable unset for direct Node connections. If another proxy or CDN is added, review the address configuration first. Requests from a shared IP share a budget.

- Each IP gets a burst of 120 API requests and recovers one request per second. HTTP 429 includes Retry-After. The server permits 128 simultaneous API responses per process. Request bodies and URLs longer than 4096 characters are rejected. These limits are local to each process.
- The compiled site restricts scripts and API connections to its own origin. External HTTPS images remain enabled, so image hosts can see visitor IP addresses. No referrer is sent. Caddy adds a one-day HTTPS policy. Test the real domain and browser console on staging.
- The collector allows up to three HTTPS redirects on a configured host, including its www variant. If a publisher moves domains, verify its new feed and update the configured URL. Profile responses are capped at 256 KB, regional feeds at 4 MB and primary feeds at 6 MB. URL checks do not validate DNS answers. Restrict outbound access to private infrastructure and cloud metadata at the host network layer.
- The app and collector use read-only container filesystems with writable temporary storage and the shared news volume. Protect that volume as application data. Before releases run npm audit, npm audit --omit=dev, npm test and npm run build. Check container images and run staging smoke tests separately.

## Country news

Globe → Geographic opens News. This layer samples 99 regional and specialist feeds, including WHO Disease Outbreak News. It ranks up to five stories per country by distinct publisher coverage, event keywords, official WHO reporting and freshness. Similar titles can be combined. The model uses English headlines and summaries, so coverage is uneven and a place can be misidentified.

**Local publishers only** limits results to publishers serving the event country. The publisher’s home market never supplies a missing event location. The 71 additional English-language feeds are listed in `server/editions.ts` and refreshed every 30 minutes. They use the publishers' own English coverage, with a text check for mixed-language feeds. A match indicates where the outlet is based or focused, not whether a journalist was physically present.

The server keeps a rolling seven-day cache. Replay excludes reports collected after the cursor. Run `npm run news` to check due feeds independently of the main collector. The timeline histogram continues to describe overall post activity.

The bundled city lookup adapts [GeoNames cities15000](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It keeps city and ASCII names with a single country match in the dataset and separately includes capital coordinates for 22 small island countries missing from the land polygons. Run `node scripts/geonames.mjs --update` to refresh it with Node and tar.

## Run locally

Use Node.js 24 and npm. Run `npm ci` once and `npm run dev` to start. Open the address Vite prints. No API keys are required. On a new installation the first requests populate the cache.

- `npm run collect` fetches due sources once and prints source and topic counts.
- `npm run discover` rebuilds semantic groups from the local collection. The first run downloads the model if needed.
- `npm run locate` looks up eligible unmapped conversations in the last 24 hours. The live collector already checks new groups. This optional backfill respects provider rate limits.
- `npm test` runs deterministic tests for projection, parsing, ranking, deduplication, caching, failure recovery and replay.
- `npm run build` type-checks the frontend and server, then builds the site.
- `npm run preview` serves the build with the live API on loopback.
- `npm run standalone` builds the site and exports the latest local data and timeline into `dist/FESM.html`. Run collect first on a fresh installation. The file works offline as a dated snapshot. Opening a source link requires internet access.

The live version needs the Node API. Hosting the static assets alone does not run the collector. The Vite server is intended for local development and preview.

## Navigation

Keys **1–4** open Globe, Briefing, Topics and Emerging. Use **[** and **]** to choose the timeline range. The range sets the available replay window. The displayed daily, weekly and two-hour counts retain their own labeled periods at the selected moment. Use **Space** for playback, **Esc** to close a panel and **Ctrl/⌘ K** for search. Settings contains the tour, shortcuts and optional feedback.

## Conversation Intelligence

Open **Briefing** from the main navigation, or **Read brief** in Emerging or a conversation dossier. Up to five conversations are ranked by feed and publisher breadth, activity, repeated phrases and topic variety. The daily window follows the timeline cursor. The two most recent six-hour windows compare distinct matched headlines in the displayed discovery sample. An excerpt comes directly from a publisher’s feed when available. Older snapshots may have headlines only. A new phrase must contain fresh vocabulary and appear across multiple publishers. These observations describe coverage and cannot establish causality or public opinion.

## Narrative Intelligence

Expand **Narrative intelligence** in a brief or **Trace origin**. Compare all feeds or pick a pair. Counts show the number of distinct headlines containing a cue for each angle. A square marks an angle when it first appears after the opening headline. **Play spread** reveals the comparison one post at a time. The trace can include archived matches outside the daily briefing.

Local English-language rules check actor, predicate and object for matching or opposing claims across different feeds and publishers. A shared action with overlapping details is labeled separately. Common wording alone is weak evidence. Links lead to the headlines used in each comparison. Exact repeats and tracking variants count once. These are examples from sampled coverage. The rules can miss paraphrases, irony, quotation and changing circumstances. They do not measure community sentiment or establish causation.

## Community Intelligence

Open **Topics → Compare**. Pick any two groups to compare the share of their sampled posts in each topic. Groups describe publishing venues. They are not demographic labels. Counts use the previous 24 hours and deduplicate links and titles within each group. A post can count in both groups. Groups with fewer than ten items are marked sparse. Rows are ordered by absolute percentage-point difference, with unclassified posts last. The comparison splits additional public affairs, conflict, health and sport headlines out of Around the web. Select a topic for up to three recent examples per side. Shared conversations use the smaller semantic discovery sample. Trace Origin can include earlier evidence. Older frames use saved headline samples.

Bluesky samples Discover and Mastodon samples trending public posts on mastodon.social. Both filter for English and skip labeled or sensitive posts where flagged. YouTube samples BBC News and Veritasium. Feed timestamps can represent publication, submission or upload. Source selection, volume and publication cadence affect all comparisons.

## API response caching

The Node server shares gzip-compressed responses within one process. Clients can send If-None-Match with a returned ETag for a bodyless 304. Plain JSON remains available without gzip. Live responses reuse the store snapshot (normally up to 15 seconds) and check for discovery changes at most once every two seconds.

For history, start with GET /api/history?hours=24. Keep the X-FESM-Version response header alongside the decoded frames for that range. Repeat the request with &base=VERSION on the same range.

- A 204 means the window has not changed.
- A 200 containing order is a patch. Decode its frames with its own story dictionary, replace matching timestamps, then keep only the timestamps listed in order. The first field contains the earliest available archive time.
- A 200 without order replaces the window. This also happens after server restarts, on unknown versions or when a tab has missed more than three versions. Discard the version and retry the full request if a patch cannot be applied.

Each supported range has one active response cache and up to three prior frame lists. The server checks for history changes at most once every ten seconds per range. Concurrent requests share pending work. A background thread decompresses, packs and compresses each uncached archive, with one build at a time across ranges. Online sampling uses fixed wall-clock buckets and retains both window endpoints. Standalone exports retain their separate offline sampling schedule.

## Feeds and refresh

Visible tabs check `GET /api/pulse` every minute after initialization. They retry sooner while feeds load or after errors. Hidden tabs suspend API polling and recheck when visible. Production requests only read collected data. Vite development and preview trigger due fetches on demand. Multiple tabs share a local database and refresh schedule. A failed provider retains its previous items, with an error displayed in Data sources. GitHub can throttle unauthenticated requests. The collector honors provider retry times.

| Source | Sample per refresh | Minimum interval |
| --- | --- | --- |
| [Hacker News via Algolia](https://hn.algolia.com/api) | Up to 500 recent story submissions | 2 minutes |
| [DEV](https://developers.forem.com/api/v1) | Up to 400 latest articles | 3 minutes |
| [GitHub](https://docs.github.com/en/rest/search/search#search-repositories) | 100 recent non-forks ordered by stars, created after the UTC date two days ago | 15 minutes |
| [NASA](https://www.nasa.gov/rss-feeds/) | Main RSS feed | 30 minutes |
| [arXiv](https://info.arxiv.org/help/api/user-manual.html) | Up to 80 papers across robotics, computer vision, planetary science and atmospheric physics | 6 hours |
| [BBC World](https://feeds.bbci.co.uk/news/world/rss.xml) | RSS headline feed | 15 minutes |
| [BBC Business](https://feeds.bbci.co.uk/news/business/rss.xml) | RSS headline feed | 15 minutes |
| [Guardian Culture](https://www.theguardian.com/culture/rss) | RSS headline feed | 15 minutes |
| [Guardian World](https://www.theguardian.com/world/rss) | RSS headline feed | 15 minutes |
| [Al Jazeera](https://www.aljazeera.com/xml/rss/all.xml) | RSS headline feed | 15 minutes |
| [ScienceDaily](https://www.sciencedaily.com/rss/top/science.xml) | RSS headline feed | 15 minutes |
| [NPR Music](https://feeds.npr.org/1039/rss.xml) | RSS headline feed | 15 minutes |
| [Mastodon](https://mastodon.social/api/v1/trends/statuses?limit=40) | Trending public statuses | 15 minutes |
| [Bluesky](https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=at%3A%2F%2Fdid%3Aplc%3Az72i7hdynmk6r22z27h6tvur%2Fapp.bsky.feed.generator%2Fwhats-hot&limit=100) | Discover | 15 minutes |
| [YouTube Science](https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA) | Channel uploads | 15 minutes |
| [MarketWatch](https://feeds.content.dowjones.io/public/rss/mw_topstories) | RSS headlines | 15 minutes |
| [Dezeen](https://www.dezeen.com/feed/) | RSS headlines | 15 minutes |
| [Lobsters](https://lobste.rs/rss) | RSS headlines | 15 minutes |
| [Variety](https://variety.com/feed/) | RSS headlines | 15 minutes |
| [CNA Asia](https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511) | RSS headlines | 15 minutes |
| [YouTube News](https://www.youtube.com/feeds/videos.xml?channel_id=UC16niRr50-MSBwiO3YDb3RA) | Channel uploads | 15 minutes |

The local cache is `.murmur/pulse.sqlite`. Each successful collection prunes items older than seven days by publication date. The network adapters live in `server/feeds.ts`, refresh and storage in `server/store.ts`, and grouping in `server/ranking.ts`.

## Internet Time Machine

The timeline runs across the bottom of the atlas. Tap it to expand on phones. Drag the histogram to rewind, use the left and right arrows on the focused slider to step between snapshots or choose a local date from the timestamp. At the newest snapshot, **Play** restarts from the beginning. At 1×, the full range takes one minute. Speeds run from 0.5× to 4×. **Back to live** restores the live globe. An offline export returns to its saved view.

The chart shows posts published in the preceding hour across all topics. Select a labeled region to follow its hourly activity, or open a discovery to track the matching posts in that group. When a selected conversation is absent, you can jump to its first match in the current range if one exists. Matching uses stable IDs and shared story links across the boundary between reconstructed and recorded data. Similar conversations may split or merge. A missing group can also mean it fell outside the discovery list.

- **Reconstructed** moments use publication times from up to seven days of cached posts on the first successful discovery run. FESM recomputes rankings and semantic groups at intervals of one to thirty minutes. The available feeds and titles can differ from what a visitor would have seen then.
- **Recorded** moments preserve a nonempty globe snapshot at most once per minute while the collector runs, even with no visitors. Polling continues during replay. The browser keeps the chosen timeline fixed until you reopen it or switch ranges. Stopping the worker or running out of eligible posts can leave gaps. In long gaps the chart leaves blank space and shows the last available snapshot.
- SQLite keeps compressed snapshots for up to 30 days, including the linked samples even after the raw posts expire. `GET /api/history?hours=24` supports 1, 6, 24, 168 or 720 hours on the server, with the first four in the interface, capped by available data. Longer ranges are sampled to roughly 360 moments. The offline export includes finer detail for recent hours and coarser intervals further back.

## Emerging topics

**Emerging** ranks unusual increases in the sampled conversations. Orange squares on labeled continents mark regions with emerging conversations. Use **Multiple feeds only** to restrict results to multiple sources. The scan follows the time machine and can open the matching conversation on the globe or in Trace Origin.

The detector compares the last two hours at discovery time to eleven preceding two-hour intervals. The earlier counts include unique discovery inputs outside each displayed group whose cosine similarity to its normalized MiniLM centroid is at least 0.61. Older snapshots without these counts use their saved group only. The baseline is the higher of the average over populated intervals and the prior share of sampled volume multiplied by recent sampled volume. The volume estimate uses the globe's rolling hourly counts. These can differ from the model's capped sample and scan timestamp.

- **Early** requires at least two distinct recent publishers, more posts than in the preceding two hours and at least twice the baseline when available.
- **Strong signal** additionally requires at least three recent posts from at least two publishers and two feeds, and three populated earlier intervals.
- Stronger signals rank first. Within each tier, excess posts, acceleration, publisher diversity and feed breadth influence order. Counts are descriptive and cannot verify independent authorship or predict future popularity.

**First in range** rewinds to the first qualifying saved or reconstructed frame within the loaded range. A missing interval, a change in group membership or a missed sample can affect this time. It may differ from the first publication shown in Trace Origin.

## Trace origin

Press **T** to pick a conversation or use **Trace origin** from a story, signal, community comparison or conversation dossier. The address bar includes the conversation key and snapshot time. Reopening a link requires the same local archive, and an expired match can lead back to the picker. The picker prioritizes the selected topic, then conversations appearing on multiple feeds. Choose a range on the globe before opening a trace. During replay only snapshots up to the selected moment are included.

Each square is a feed event. Orange marks the earliest timestamp on that feed. Events in the same time bucket stack vertically. Select a square, feed name or row to inspect its timestamp and original link. **Play spread** advances one event per step. Horizontal distance represents elapsed time. The globe link opens the earliest available snapshot containing the match, which can be later than the post itself.

The trace combines the selected discovery with earlier versions identified by the discovery tracker. This can include posts which have aged out of the current group. Exact URL matches on other feeds are preserved separately from globe counts in new snapshots. Prior archives may lack this evidence. A Hacker News timestamp describes the submission, even when the article predates it. Links and inferred semantic matches are distinct. FESM cannot determine the first author worldwide or prove that one publisher influenced another. Publisher identifiers use domains or the account path for DEV, GitHub and Medium.

## Topics and conversation discovery

Open **Topics** to explore three treemaps. **Topics** counts semantic posts and opens the selected topic on the semantic globe. **Countries** and **Categories** count mapped regional reports and open the geographic globe at the selected country or with the category filter applied. Each tile counts a report URL once. These counts reflect monitored coverage, so they can differ from the global timeline total.

Tile size uses a square-root scale. Colour compares activity against the preceding period. At 7D, size covers the week while growth compares the latest two 24-hour periods. Orange triangles mark increases. Hover or focus a tile to preview a headline when available. Use **Compare** for community shares over the 24 hours ending at the selected time.

Ctrl/Command K opens a searchable list of semantic discoveries, topics and posts. Select a discovery to track matching posts over time.

As the live page polls, a separate Node process checks for new conversations roughly every two minutes. It uses the quantized [MiniLM sentence encoder](https://huggingface.co/Xenova/all-MiniLM-L6-v2) through Transformers.js. The first run downloads about 24 MB under `.murmur/models`. Inference runs on the CPU. No post text is sent to an embedding service. SQLite caches 384-dimensional vectors keyed by model and headline. The worker looks at up to 3,000 recent unique titles from the past 24 hours. Missing models or temporary failures leave broad topics available and the worker retries. Failed runs can reuse recent groups for up to ten minutes. Offline exports retain the latest discovery results.

Groups start with nearby normalized vectors using cosine similarity, with additional checks against the other members to limit drift. Near-identical titles are suppressed. A group needs three posts and two distinct publisher identifiers. Each publisher contributes at most two posts. FESM approximates a publisher by domain or by account path on DEV, GitHub and Medium. This does not verify independent authorship. Labels favor repeated distinctive phrases, with a representative headline for strongly similar paraphrases. Groups with substantial URL overlap retain their identifier and position across refreshes. Results are limited to 24 groups with up to 18 posts each.

- **New** means all matching posts in this sample were published in the last two hours.
- **Rising** means at least two matches in the last two hours and more than in the preceding two hours.
- **Active** covers other coherent groups in the sample.

These are sampled publication trends. A new label does not establish when a topic first appeared on the internet. The model is optimized for English. Discovery filters out headlines with little Latin text. Short or ambiguous headlines can still be grouped or named incorrectly. The model integration test uses cached weights and skips when those files are absent.

## Understanding the globe

The checked-in coordinates in `src/map.json` come from a constrained projection of MiniLM topic vectors. Regenerate them with `node scripts/map.mjs` after the encoder has been cached. The field of square cells represents activity around these topic centers. Four tones summarize recent volume and age. Particles illustrate semantic proximity, not measured referrals. The headline filter uses publisher metadata, keyword scores, duplicate suppression, a Latin-script heuristic and a spam blocklist. Classification can still be wrong.

Drag to rotate. Scroll, pinch or use plus and minus to zoom. Click an image or map label to explore a cluster, or follow the headline to its source. Cards rotate every ten seconds. Hover for counts. Settings includes dark paper, animation controls, replay speed and feed status. Reduced motion starts the globe and tour paused. Historical labels and counts describe the sampled feeds.

Image cards use public RSS and DEV feed metadata, GitHub social previews and YouTube thumbnails. Images load from their original hosts without a referrer. They need network access even in the standalone export. Unavailable images fall back to type. The mobile carousel includes a thumbnail strip. Sparse topics or early snapshots may have fewer images.

## Keyboard and touch access

Tab reveals a navigation shortcut and a globe selector. Choose a topic or country directly, or focus the globe and use the arrow keys to rotate it. Plus and minus zoom. Keys 1–4 switch views. Ctrl+K or Command+K opens search. Escape closes the active panel. Expand the timeline and use left and right arrows on the slider to move between snapshots.

Tick sound and light vibration default to on. Change them together in Settings. The choice is stored in this browser. Audio starts after interaction and vibration depends on device support. Reduced motion pauses automatic movement and suppresses interface animations.

For release testing, check each view at 320 and 375 pixels wide, short landscape phones, tablet and desktop sizes. Test dark mode, reduced motion, forced colors, browser zoom, focus return after dialogs, touch scrolling and timeline controls. Include physical iOS and Android devices and screen-reader checks alongside automated scans.

## Public information and sharing

The public routes /about, /methodology, /sources, /privacy, /terms and /contact work without client JavaScript. Open them from Settings. The sources list uses the configured primary and regional feeds. Review the notices against the actual hosting policy, publisher permissions and operator details before launch.

Set FESM_CONTACT to a monitored public mailbox for corrections. Without it, the contact page offers a template and explains that direct contact is unavailable. Compose takes FESM_PUBLIC_ORIGIN from the HTTPS domain. For a native deployment set FESM_PUBLIC_ORIGIN to the public site origin, including the protocol. Restart after changing these variables.

Regional story details, country briefings, Daily Briefing and Trace Origin have share controls. Native sharing falls back to copying a link and then to a selectable URL. Live coverage updates over time. Country links include feed filters. Story links open the matched report in its country. Replay links include the cursor and time range. Links do not store permanent copies. A conversation that changes identity, a gap in history or an expired report can make a link unavailable.

The compiled Node server emits Open Graph and Twitter cards using a shared 1200 × 630 image. Story and conversation titles come from the current collection. Older links can have a generic preview. Vite is for testing navigation. Validate previews through the compiled server and check a deployed URL in the target social apps before release.
