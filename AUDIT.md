# FESM product and engineering audit

Branch `audit/phase-eight`. Compare against `956e037`, the checkpoint of the pre-existing workspace. No push, deployment or feature removal. The local build uses real staging data unless a test explicitly substitutes a response.

**Verdict** — Ready for another private evaluation. Do not expose this production configuration for a five-guest pilot. The staging password protects staging only. The most valuable product is the ability to open a story, see what changed and inspect the evidence. On first visit, you have to discover that workflow yourself.

## Inventory

This is a code inventory. The verification section distinguishes browser checks from inspection. Availability depends on the current sample.

| Surface | Controls, content and destinations |
|---|---|
| Shell and orientation | FESM home, skip links, four primary tabs, active page, Back and browser history, status opens Source health, Back to live, Search, Settings, contextual question mark, method popovers, welcome and Got it. Since your last visit opens updates on Globe and Briefing. |
| Geographic globe | Geographic/Semantic, Globe/Equal Earth map, drag, scroll, pinch, arrow pan, zoom in/out and percentage menu with World, Region and Country, country keyboard selector, pins and cities, empty-space exit. Both headline rails collapse and reopen. On phones Global and In view share one area. |
| Global headlines and In view | Top/Latest, Filters with region, subregion, category, local publishers, high confidence and cross-border toggles. Ranked rows, more headlines, ranking explanation. Visible cards depend on camera, with text fallbacks and story actions including pin/unpin and explore country. |
| Country and city | All countries, category and city selection, country overview, local perspective, publisher gap, selectable category bars, emerging and international events, local/international/unknown publisher splits, paired coverage, more reports, share country, method, show all/top five, open story and clear selection. |
| Story details | Overview with original report, image/context, share and contextual controls. Timeline with event milestones, publication history, source links, rewind, method, retry and matching trace. Coverage includes international matches, location confidence, publisher bases, impacts, ranking factors, age penalty, supporting reports and narrative when available. Close or Escape. |
| Semantic globe | Topic selector, rotation, zoom/reset, linked cards, source links, Explore, Trace, mobile carousel and previous/next. Topic dossier includes count, history, related topics and Search posts. Conversation focus adds first match, read brief and trace where supported. |
| Briefing | Morning/evening edition, date disclosure, saved editions, share, lead, developing stories, regional filters, discoveries, extra stories, expand/shorten, source links, story details, globe and Internet conversations. |
| Internet conversations | Ranked selector, lead, driving evidence, six-hour change, citations, narrative and evidence disclosures, other reading, share, globe, trace, compare communities and return to daily edition. |
| Topics | Topics, Countries, Categories and Compare lenses. Treemap/List, growth key, hover/focus preview, country search and region selection, unclassified strip, drill into geographic or semantic globe. |
| Compare | Two community selectors, feed breakdowns, sample warnings, mirrored shares or counts, select topic, show more, examples, shared conversations and trace. Counts below 10 posts on either side, limited sample at 10–29, percentage comparisons with sufficient data. |
| Emerging | All/News/Conversations, All strengths/Strong signals/Gaining traction, multiple-feed filter, more rows, details and back. News opens story details. Conversations offer brief, globe, trace, activity and first qualifying snapshot. Evidence and detection disclosures. |
| Trace and narrative | Conversation picker, share, help, feed lanes, markers, scrub, play/pause/resume, previous/next, linked rows, source/discussion, same URL, jump to globe, caveat and close. Narrative compares feed pairs, emphasis, matching/opposing wording and chronological changes. It uses text rules, not generated synthesis. |
| Visit summary | Local visit cutoff, conversation changes, grouped story updates, filters, more items, publisher links, detail or globe, caught-up and limited-history states. |
| Time Machine | Expand/collapse, contextual count, 1H/6H/24H/7D, histogram, gap key, range input, adjacent snapshots, playback, date/time, speed, retry and return live. The histogram generally measures archive posts per hour. Editions, comparison and signal windows have independent definitions. |
| Search and shortcuts | Ctrl/Command K, grouped matches for places, topics, categories, stories, publishers, conversations and posts, publisher drill-down/clear, trace picker, arrows/Enter, close. 1–4 switch screens, T picks a trace, brackets change range, Space toggles motion or replay, plus/minus zoom, Escape dismisses contextual UI. Text inputs keep their keys. |
| Settings | Light/dark paper, globe motion, feedback and particles, replay introduction, shortcuts and policies. Source health includes collector and indexing status, sample mix, counts, refresh, search, All/Failed/Overdue/Pending/Primary/Regional and individual fetch/retry information. |
| Public routes | /about, /methodology, /sources, /privacy, /terms and /contact. Cross-navigation, globe return, credits, corrections template and optional contact link. Share uses device share, clipboard or manual URL. |

## Data paths and reachability

- Scheduled primary and regional adapters → text cleanup, timestamps, URL normalization and publisher attribution → SQLite. Geographic reports use location evidence, country and city data, event grouping, persistent identity, ranking and balancing. Semantic posts use topic classification and local embeddings for conversation grouping. These populations differ.
- Collector and worker supervision maintain cycle and per-feed health. Reader → versioned cache, compression and conditional responses → /api/pulse → React state → DOM and WebGL2 square renderer or Canvas2D fallback. Remote thumbnails load separately. Browser preferences and visit baselines stay local.
- /api/history returns snapshots or versioned patches. Replay resolves the latest earlier frame and uses report observation times to restrict geographic evidence. /api/evolution reads event history at a cutoff. /api/editions reads fixed Trinidad and Tobago morning/evening editions. The standalone export uses embedded data. There is no indication that staging substitutes a mock dataset on failure.
- Server-rendered public pages and share metadata are separate from React. Production Compose separates collector, app, scheduled backup and proxy. Monitoring and restore are operational tools. No production infrastructure was changed.
- Discover.tsx, panels.tsx and the older scene.ts/cloud.ts/effects.ts rendering path appear outside the current main.tsx → Atlas.tsx import graph. No active Drift tab or geographic Origins switch. Trace Origin remains reachable. Retained all files. Contact is intentionally conditional on configuration.

## Findings and disposition

No critical failure was observed in the tested paths. Severity reflects impact in the intended private pilot.

| Location | Problem | Severity | Proposed fix and status |
|---|---|---|---|
| Atlas, feedback | Denying storage left no main element | High | Guard preference reads and writes. Fixed and reproduced with storage denied. |
| Daily edition → Share story | Older story reopened global headlines outside 24h | High | Carry edition timestamp and feature ID. Fixed and verified identical title on reopening. Expired editions remain unavailable. |
| Production Caddy | No five-person access restriction | High | Pending decision. Use individual identity allowlisting before exposing a private pilot. No access change. |
| Pulse and app shell | First failure claimed Cached and showed contradictory empty screens and endless briefing preparation | High | Separate initial outage from cached data. Fixed and tested 503, Retry and storage denial. |
| Replay | Failed range change could retain previous frames. Space could enter unusable replay | High | Clear obsolete frames, preserve pending cursor, share playback guard. Tested failure, retry, rapid range changes and empty archive controls. |
| Geographic replay | Missing snapshots suggested changing filters | Medium | Fixed and verified with a forced 6H history failure. |
| Canvas | No active WebGL context recovery, unnecessary redraws and inactive card work | Medium | Rebuild after restoration, batch camera updates with ticks and suspend unused work. Tested simulated context loss and redraw counts. |
| Mobile Global | Single match hidden under In view while message called it visible | Medium | Added direct action. One-report fixture opened its card. |
| Emerging | Filters occupied first mobile screen. Escape left detail open | Medium | Compact filter grid, headline wrapping and keyboard return. Verified 320px and focus return. |
| Topics, Briefing, Globe, timeline | Visible names differed from accessible labels, skipped heading and invalid footer role | Medium | Native tile names, descriptions, heading levels and group semantics. Retested with axe. |
| Cards and Trace | Low contrast on blue backgrounds, including dark mode | Medium | Use ink for affected text. Checked both themes and trace. |
| Public information | About described removed Origins and privacy omitted saved preferences | Medium | Updated public copy and assertions. |
| Feed availability | Colombia Reports returned 404. YouTube Science returned 503 then recovered. YouTube News later returned 503 | Medium | Keep retry and attribution. Verify a publisher-supported endpoint before switching. No source removed or invented. |
| Search → place | France search changed 24H to 7D | Medium | Pending decision. Prefer preserving range and offering expansion when empty. |
| Topics → Countries | Japan filter showed 22 above list and 1,503 below | Medium | Pending decision. Match filtered count or explicitly label global total. |
| Semantic cards | Ranking pool can include older examples than the selected count window | Medium | Pending decision. Restrict cards or mark older context. |
| Topics | Around the web held 1,975 of 5,562 posts in one capture | Medium | Review a labeled sample for precision before changing assignment rules. No speculative reclassification. |
| Navigation | View history restores many selectors but local list state can reset. Entry map grows for long sessions | Medium | Consider storing compact per-view state and pruning abandoned forward branches. No leak established. |
| Client bundle | Vite warns about 657.84 kB JS, 212.27 kB gzip | Medium | Profile slow devices and split infrequent panels with failure handling. Deferred to preserve standalone loading. |
| Styles | Repeated overrides and unrelated capitalization | Low | Reused tabs/chips and shared press, focus, offset, type and color tokens. Scoped mobile and preview fixes. Remaining legacy CSS needs incremental migration. |
| Legacy modules | Two generations of globe code complicate maintenance | Low | Verify all standalone entry points before removal. Awaiting approval. |

## Verification and limits

- Staging build and 154 Node tests passed. Chrome checked the four main views at 320×568, 390×844, 667×375, 768×1024 and 1366×768. One current nav item per screen. Also exercised both map projections, zoom, collapsible rails, filters, Canada via search, country details, carousel, Back, edition picker, archived share round trip, narrative, trace, playback, comparison, settings, source search, introduction and signal detail.
- Axe found no violations in the final scan of the four primary views in both themes, additional dark-mode lenses, semantic globe, health panel and six public routes. Separate checks included Settings, Search, Story details and Trace. Browser CSP bypass was used only in diagnostic sessions to inject axe. The committed smoke check runs under normal CSP. These are sampled states, not accessibility certification.
- Forced pulse/history/evolution errors and retries, blocked storage, empty results, a single 650-character title and 7,520 synthetic report rows were tested in isolated browser sessions. No test records were written into the collector database. Some checks deliberately blocked remote imagery. A separate pass allowed live thumbnails. No unexpected uncaught exceptions appeared in the final smoke test.
- One live sample had 1,503 news URLs and 1,491 distinct titles, plus 1,067 distinct semantic example URLs. No future publication dates or non-HTTP(S) links in those samples. Repeated titles checked across publishers shared event IDs. This does not establish overall cluster accuracy. Last feed check had 118 of 120 current. Availability changes over time.
- Local request samples in milliseconds including body read and decoding were 541 then 16 for pulse, 297/663/342 for 1H/24H/7D history and 3 for editions. Invalid 2H history returned 400. These are single observations, not SQL timings or load benchmarks. Canvas submissions dropped from 30 to 25 over two seconds, near the intended 12 ticks/s, and zero idle with reduced motion. This measures draw calls, not displayed FPS. Rounded JS heap after forced GC stayed near 15 MB over two batches of five Settings/Search cycles. Long-session retention remains unproven.
- Inspected environment separation, API parameter checks, escaped metadata, static asset allowlist, security headers and rate limits. Limited tracked-file scans found no matching common private key or token signatures. No production deployment, host inspection, penetration test, dependency certification, real backup restore or five-user access test.
- Reproduce with populated local staging, installed Chrome, at least two saved editions and a current signal. Run npm.cmd test and npm.cmd run build:staging, then npm.cmd run start:staging. In another PowerShell session run the following.

~~~powershell
npm.cmd install --prefix .murmur-staging/qa --no-save --ignore-scripts playwright-core@1.66.1
$env:NODE_PATH=(Resolve-Path .murmur-staging/qa/node_modules).Path
node scripts/audit.cjs
~~~

### Screenshots

| Screen | Desktop | Phone | Narrow |
|---|---|---|---|
| Globe | [1366](docs/audit/globe-1366.jpg) | [390](docs/audit/globe-390.jpg) | [320](docs/audit/globe-320.jpg) |
| Briefing | [1366](docs/audit/briefing-1366.jpg) | [390](docs/audit/briefing-390.jpg) | [320](docs/audit/briefing-320.jpg) |
| Topics | [1366](docs/audit/topics-1366.jpg) | [390](docs/audit/topics-390.jpg) | [320](docs/audit/topics-320.jpg) |
| Emerging | [1366](docs/audit/emerging-1366.jpg) | [390](docs/audit/emerging-390.jpg) | [320 before](docs/audit/320-4.jpg) · [320 after](docs/audit/emerging-320.jpg) |

[Archived share](docs/audit/shared.jpg) · [Trace](docs/audit/trace.jpg) · [Compare](docs/audit/compare.jpg) · [Health](docs/audit/health.jpg) · [Single synthetic match before](docs/audit/long.jpg) · [After](docs/audit/single.jpg) · [Opened card](docs/audit/singleCard.jpg)

### Hand checks still needed

1. On iOS Safari and Android Chrome, pinch and pan, rotate to landscape, swipe cards, use the virtual keyboard, verify sound/haptics and share an older edition to another device.
2. With VoiceOver or NVDA, navigate the alternate country selector, treemap/list, search, story panels, Trace and time slider. Check announcements and focus after closing. Repeat at 200% zoom.
3. Return the next morning and compare Since your last visit against known events. Verify a local-language place name, a syndicated report and a disputed cross-border event with the publishers.
4. On the intended host, check guest isolation and revocation before public exposure, collector recovery after sleep, backup restore in isolation and memory after an extended session. The standalone export, every disclosure combination, physical GPU behavior and native share sheet were not independently verified.

## Product recommendations only

The globe earns the first click. A returning reader still has to hunt for the second development in a story. The timeline looks universal even though the sample, time window and count change meaning. A fifth primary destination would make this harder.

| Direction | Change | Problem solved | Expected impact | Effort | Risk |
|---|---|---|---|---|---|
| Add | Resume a recently opened story with the latest new publisher or milestone, stored locally | Returning readers lose the thread | High repeat utility | M | Medium, private browsing and stale identity |
| Reimagine | Show separately what period is counted and how far replay can travel | Range looks like a universal filter | High trust | M | Medium, historical edge cases |
| Merge | Put one ranked Since your last visit section directly in Briefing with the globe shortcut to it | A small icon hides the reason to return | High discovery | S | Low, keep the lead visible |
| Reimagine | Keep a stable global list while rotating, explicitly mark already visible stories | Headlines move as the camera changes | High scanability | M | Medium, repeated headlines |
| Merge | Rename Compare to Compare communities and link it from topic details with the topic preselected | Compare starts without a clear question | Medium discovery | S | Low, preserve direct access |
| Add | Show monitored publisher coverage alongside quiet regions | Silence reads as absence of news | Medium trust | M | Medium, labels can imply completeness |
| Remove | Retire unused Discover and old renderer modules after standalone dependency verification | Duplicate code makes future fixes risky | Medium maintenance benefit | S | Medium, export regressions |
| Reimagine | Split rarely used analysis code after measuring first interaction on a low-end phone | Initial JS and history compete for startup time | Potentially high on mobile | L | Medium, offline loading |

### Top five in order

1. Separate the counted window from replay depth.
2. Surface the existing return-visit summary in Briefing.
3. Resume a recently opened story at its latest development.
4. Keep global rankings stable during rotation.
5. Open Compare communities with the selected topic.

These proposals are pending approval. No new destination, tracking service or feature removal was implemented.

