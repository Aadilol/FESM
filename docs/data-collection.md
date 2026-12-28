# Data collection

## Continuous collection

Run one `npm run collector` process per staging or production database. It starts immediately, checks primary feeds every minute and records a nonempty Time Machine snapshot after each check. Regional feeds and semantic indexing run independently, with at most one active batch of each type. Individual publishers retain their refresh schedules and retry delays. The indexer can download the model on first use. No web process is needed for collection.

The compiled server reads SQLite with query-only mode after schema setup. You can stop or restart it while the collector runs. Without the collector the server can still serve existing data, but it will not fetch new posts or record history. Avoid running Vite staging or manual collection on the same database while the worker runs.

- Run `npm run collector:status` locally or `docker compose -p fesm exec collector node server/collector-status.ts` in the stack. Exit code 0 means a live lease and a completed cycle within 150 seconds. Check the last successful primary and regional timestamps, failure count and last recorded snapshot separately. Timestamps are Unix milliseconds. A healthy scheduler can still have unavailable feeds.
- Use `docker compose -p fesm logs --tail 100 collector` to investigate failures. The app waits for initial worker health on Compose startup. A later worker outage does not shut down a running app.
- Stop with Ctrl+C or SIGTERM. In-flight work drains and the SQLite lease is released. After a forced stop, allow up to 150 seconds for expiry before a new worker can claim the database. Compose retries exited processes. Do not delete the database to clear a lock.

## Feeds and refresh

Visible tabs check `GET /api/pulse` every minute after initialization. They retry sooner while feeds load or after errors. Hidden tabs suspend API polling and recheck when visible. Production requests only read collected data. Vite development and preview trigger due fetches on demand. Multiple tabs share a local database and refresh schedule. A failed provider retains its previous items, with an error displayed in Source health. GitHub can throttle unauthenticated requests. The collector honors provider retry times.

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

The development cache is `.murmur/pulse.sqlite`. The compiled local app uses `.murmur-staging/pulse.sqlite`. Each successful collection prunes items older than seven days by publication date. The network adapters live in `server/feeds.ts`, refresh and storage in `server/store.ts`, and grouping in `server/ranking.ts`.

## Regional sources and location data

This layer samples 99 regional and specialist feeds, including WHO Disease Outbreak News. It ranks up to five stories per country by distinct publisher coverage, event keywords, official WHO reporting and freshness. Similar titles can be combined. The model uses English headlines and summaries, so coverage is uneven and a place can be misidentified.

**Local publishers only** limits results to publishers serving the event country. The publisher’s home market never supplies a missing event location. The 71 additional English-language feeds are listed in `server/editions.ts` and refreshed every 30 minutes. They use the publishers' own English coverage, with a text check for mixed-language feeds. A match indicates where the outlet is based or focused, not whether a journalist was physically present.

The server keeps a rolling seven-day cache. Replay excludes reports collected after the cursor. Run `npm run news` to check due feeds independently of the main collector. The timeline histogram describes overall post activity.

The bundled city lookup adapts [GeoNames cities15000](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It keeps city and ASCII names with a single country match in the dataset and separately includes capital coordinates for 22 small island countries missing from the land polygons. Run `node scripts/geonames.mjs --update` to refresh it with Node and tar.

## Geographic origin estimates

The collector reads explicit Mastodon account fields, DEV profile locations, GitHub profiles linked by the DEV author, and GitHub repository owner locations. It uses the DEV byline when an organization publishes an article. Publisher estimates use known feeds and a curated domain list. No IP, profile bio, headline, posting hour, language or platform headquarters is used to guess a country. Only country codes and evidence types are cached against public account or post identifiers. Raw profile location strings are discarded. Lookup results expire after seven days, misses after a day. Saved replay snapshots preserve estimates available at capture time.

## Collection commands

- `npm run collect` fetches due sources once and prints source and topic counts.
- `npm run discover` rebuilds semantic groups from the local collection. The first run downloads the model if needed.
- `npm run locate` looks up eligible unmapped conversations in the last 24 hours. The live collector already checks new groups. This optional backfill respects provider rate limits.
