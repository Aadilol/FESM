# Using FESM

## Navigation

Keys **1–4** switch between Globe, Briefing, Topics and Emerging. **Ctrl+K** or **Command+K** opens search. **Space** controls playback or globe motion depending on context. **Esc** closes the active panel. Settings includes help, preferences and source health.

## Geographic view

Choose Geographic, then Globe or Map in the bottom controls. The flat Equal Earth view wraps longitude and shares the globe’s country grid, camera and story selection. Drag to pan, pinch or scroll to zoom, or focus the canvas and use the arrow and plus/minus keys. Country edges strengthen at higher zoom. Small islands may only have pins at the available resolution.

Open Global headlines → Filters to choose a region and subregion. World clears the region. Click water or empty canvas to leave a country or city and return to the current overview.

At country scale, outlined squares use GeoNames city coordinates for reports with a location cue. Choose a city from country news to reach overlapping markers. Local perspective promotes domestic publishers while keeping international accounts and the original event scores. Local publishers only remains a separate filter.

## Understanding the globe

The checked-in coordinates in `src/map.json` come from a constrained projection of MiniLM topic vectors. Regenerate them with `node scripts/map.mjs` after the encoder has been cached. The field of square cells represents activity around these topic centers. Four tones summarize recent volume and age. Particles illustrate semantic proximity, not measured referrals. The headline filter uses publisher metadata, keyword scores, duplicate suppression, a Latin-script heuristic and a spam blocklist. Classification can still be wrong.

Drag to rotate. Scroll, pinch or use plus and minus to zoom. Click an image or map label to explore a cluster, or follow the headline to its source. Cards rotate every ten seconds. Hover for counts. Settings includes dark paper, animation controls, replay speed and feed status. Historical labels and counts describe the sampled feeds.

Image cards use public RSS and DEV feed metadata, GitHub social previews and YouTube thumbnails. Images load from their original hosts without a referrer. They need network access even in the standalone export. Unavailable images fall back to type. Sparse topics or early snapshots may have fewer images.

## Daily Briefing

Open Briefing for the latest edition. The collector saves the first eligible 24-hour regional news sample in each 06:00 and 18:00 slot in Trinidad and Tobago (UTC−4). The label follows the slot date, while timestamps use the reader’s clock. A new installation begins with its current slot. Missed slots remain empty. The archive keeps seven days of editions in SQLite. The endpoint `/api/editions` returns available timestamps and the latest selection. Pass `?at=<publication timestamp in milliseconds>` to read a specific edition.

The edition opens with a lead story, developing coverage and regional picks. **Show more stories** expands the edition. Open a story’s details for evidence and milestones. **Internet conversations** opens the conversation reader. During replay, Briefing builds a preview from regional reports available at the cursor.

## Story Details

Open **Story details** from a geographic headline or the briefing, then select **Timeline** for available milestones. The timeline uses publisher headlines and linked evidence. Reports are ordered by publication time, with separate collection times for rewind. A new event country, a third publisher or a distinct headline at least two hours after the preceding milestone begins a step. This describes coverage, including syndicated reports, and cannot establish causality or verify claims.

## Pins

Pin a news story in **Story details**, or pin a conversation from its reading view or Trace Origin. Pins stay in this browser and show new activity since you last opened the item when fresh evidence is available. The floating tray groups the pins when there are more than three.

## Since your last visit

Open the newspaper control beside the timeline range on the live Globe. A first visit records a comparison point in this browser. Reloading or returning after 15 minutes in a hidden tab begins a new visit. Mark all caught up resets the current comparison. Static exports and historical playback do not advance it.

## Topics and Compare

Open **Topics** to explore three treemaps. **Topics** counts semantic posts and opens the selected topic on the semantic globe. **Countries** and **Categories** count mapped regional reports and open the geographic globe at the selected country or with the category filter applied. Each tile counts a report URL once. These counts reflect monitored coverage, so they can differ from the global timeline total.

Tile size uses a square-root scale. Colour compares activity against the preceding period. At 7D, size covers the week while growth compares the latest two 24-hour periods. Orange triangles mark increases. Hover or focus a tile to preview a headline when available. Switch to **List** for comparable volume bars and explicit growth labels. Use **Compare** for community shares over the 24 hours ending at the selected time.

Search can open a conversation, topic, country or story.

## Trace Origin

Press **T** to pick a conversation or use **Trace origin** from an eligible conversation, signal or community comparison. The address bar includes the conversation key and snapshot time. Reopening a link requires the same local archive, and an expired match can lead back to the picker. The picker prioritizes the selected topic, then conversations appearing on multiple feeds. Choose a range on the globe before opening a trace. During replay only snapshots up to the selected moment are included.

Each square represents a post in a feed lane. Orange marks the earliest timestamp on that feed. Events in the same time bucket stack vertically. Select a square, feed name or row to inspect its timestamp and original link. **Play spread** advances one event per step. Horizontal distance represents elapsed time. The globe link opens the earliest available snapshot containing the match, which can be later than the post itself.

The trace combines the selected discovery with earlier versions identified by the discovery tracker. This can include posts which have aged out of the current group. Exact URL matches on other feeds are preserved separately from globe counts in new snapshots. Prior archives may lack this evidence. A Hacker News timestamp describes the submission, even when the article predates it. Links and inferred semantic matches are distinct. FESM cannot determine the first author worldwide or prove that one publisher influenced another. Publisher identifiers use domains or the account path for DEV, GitHub and Medium.

## Keyboard and touch access

Tab reveals a navigation shortcut and a globe selector. Choose a topic or country directly, or focus the globe and use the arrow keys to rotate it. Plus and minus zoom. Keys 1–4 switch views. Ctrl+K or Command+K opens search. Escape closes the active panel. Expand the timeline and use left and right arrows on the slider to move between snapshots.

Tick sound and light vibration default to on. Change them together in Settings. The choice is stored in this browser. Audio starts after interaction and vibration depends on device support. The operating system’s reduced-motion preference suppresses interface animations. Globe motion has its own setting.

[Historical playback](history.md) · [Analysis methodology](analysis.md)
