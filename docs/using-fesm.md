# Using FESM

## Navigation

Keys **1–6** open Globe, Briefing, Topics, Discover, Emerging and Compare. Use **[** and **]** to choose the timeline range. The range sets the available replay window. The displayed daily, weekly and two-hour counts retain their own labeled periods at the selected moment. Use **Space** for playback, **Esc** to close a panel and **Ctrl/⌘ K** for search. Settings contains the tour, shortcuts and optional feedback.

## Geographic view

Globe → Geographic opens News. This layer samples 99 regional and specialist feeds, including WHO Disease Outbreak News. It ranks up to five stories per country by distinct publisher coverage, event keywords, official WHO reporting and freshness. Similar titles can be combined. The model uses English headlines and summaries, so coverage is uneven and a place can be misidentified. The Origins layer remains available separately.

**Local publishers only** limits results to publishers serving the event country. The publisher’s home market never supplies a missing event location. The 71 additional English-language feeds are listed in `server/editions.ts` and refreshed every 30 minutes. They use the publishers' own English coverage, with a text check for mixed-language feeds. A match indicates where the outlet is based or focused, not whether a journalist was physically present.

## Geographic origins

In Globe, choose Geographic → Origins. Each conversation uses its earliest observed post across snapshots in the selected range. A newer, better-located post cannot displace an earlier one. Open Location evidence for counts or switch on Author profiles only to hide publisher and repository estimates. These are country estimates, not verified posting locations.

## Understanding the globe

The checked-in coordinates in `src/map.json` come from a constrained projection of MiniLM topic vectors. Regenerate them with `node scripts/map.mjs` after the encoder has been cached. The field of square cells represents activity around these topic centers. Four tones summarize recent volume and age. Particles illustrate semantic proximity, not measured referrals. The headline filter uses publisher metadata, keyword scores, duplicate suppression, a Latin-script heuristic and a spam blocklist. Classification can still be wrong.

Drag to rotate. Scroll, pinch or use plus and minus to zoom. Click an image or map label to explore a cluster, or follow the headline to its source. Cards rotate every ten seconds. Hover for counts. Settings includes dark paper, animation controls, replay speed and feed status. Reduced motion starts the globe and tour paused. Historical labels and counts describe the sampled feeds.

Image cards use public RSS and DEV feed metadata, GitHub social previews and YouTube thumbnails. Images load from their original hosts without a referrer. They need network access even in the standalone export. Unavailable images fall back to type. The mobile carousel includes a thumbnail strip. Drift shows a single hero, and sparse topics or early snapshots may have fewer images.

## Daily Briefing

Open **Briefing** for the ranked list of sampled conversations. Select a conversation to read the featured headline, recent changes and linked evidence. Expand Narrative Intelligence to compare how feeds cover it.

## Topics and Compare

Open **Topics** for the topic treemap. The **Compare** view shows the share of sampled posts each selected group devotes to a topic, alongside example headlines.

## Discover

Select **Discover** to drift through active topics. The tour advances every twenty seconds. **Something else** chooses another active topic. The search button or Ctrl/Command K opens a searchable list of semantic discoveries, topics and headlines. Select a discovery to track matching posts over time. Select **Topics** for a volume treemap, with darker blue indicating stronger growth on light paper.

As the live page polls, a separate Node process checks for new conversations roughly every two minutes. It uses the quantized [MiniLM sentence encoder](https://huggingface.co/Xenova/all-MiniLM-L6-v2) through Transformers.js. The first run downloads about 24 MB under `.murmur/models`. Inference runs on the CPU. No post text is sent to an embedding service. SQLite caches 384-dimensional vectors keyed by model and headline. The worker looks at up to 3,000 recent unique titles from the past 24 hours. Missing models or temporary failures leave broad topics available and the worker retries. Failed runs can reuse recent groups for up to ten minutes. Offline exports retain the latest discovery results.

Groups start with nearby normalized vectors using cosine similarity, with additional checks against the other members to limit drift. Near-identical titles are suppressed. A group needs three posts and two distinct publisher identifiers. Each publisher contributes at most two posts. FESM approximates a publisher by domain or by account path on DEV, GitHub and Medium. This does not verify independent authorship. Labels favor repeated distinctive phrases, with a representative headline for strongly similar paraphrases. Groups with substantial URL overlap retain their identifier and position across refreshes. Results are limited to 24 groups with up to 18 posts each.

- **New** means all matching posts in this sample were published in the last two hours.
- **Rising** means at least two matches in the last two hours and more than in the preceding two hours.
- **Active** covers other coherent groups in the sample.

These are sampled publication trends. A new label does not establish when a topic first appeared on the internet. The model is optimized for English. Discovery filters out headlines with little Latin text. Short or ambiguous headlines can still be grouped or named incorrectly. The model integration test uses cached weights and skips when those files are absent.

## Trace Origin

Press **T** to pick a conversation or use **Trace origin** from a story, signal, community comparison or conversation dossier. The address bar includes the conversation key and snapshot time. Reopening a link requires the same local archive, and an expired match can lead back to the picker. The picker prioritizes the selected topic, then conversations appearing on multiple feeds. Choose a range on the globe before opening a trace. During replay only snapshots up to the selected moment are included.

Each square is a feed event. Orange marks the earliest timestamp on that feed. Events in the same time bucket stack vertically. Select a square, feed name or row to inspect its timestamp and original link. **Play spread** advances one event per step. Horizontal distance represents elapsed time. The globe link opens the earliest available snapshot containing the match, which can be later than the post itself.

The trace combines the selected discovery with earlier versions identified by the discovery tracker. This can include posts which have aged out of the current group. Exact URL matches on other feeds are preserved separately from globe counts in new snapshots. Prior archives may lack this evidence. A Hacker News timestamp describes the submission, even when the article predates it. Links and inferred semantic matches are distinct. FESM cannot determine the first author worldwide or prove that one publisher influenced another. Publisher identifiers use domains or the account path for DEV, GitHub and Medium.

## Keyboard and touch access

Tab reveals a navigation shortcut and a globe selector. Choose a topic or country directly, or focus the globe and use the arrow keys to rotate it. Plus and minus zoom. Keys 1–6 switch views. Ctrl+K or Command+K opens search. Escape closes the active panel. Expand the timeline and use left and right arrows on the slider to move between snapshots.

Tick sound and light vibration default to on. Change them together in Settings. The choice is stored in this browser. Audio starts after interaction and vibration depends on device support. Reduced motion pauses automatic movement and suppresses interface animations.

[Historical playback](history.md) · [Analysis methodology](analysis.md)
