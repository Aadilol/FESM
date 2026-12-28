# Analysis and methodology

## Semantic grouping

The collector schedules semantic indexing in the background. It uses the quantized [MiniLM sentence encoder](https://huggingface.co/Xenova/all-MiniLM-L6-v2) through Transformers.js. The first run downloads about 24 MB into the selected environment’s model cache. Inference runs on the CPU. No post text is sent to an embedding service. SQLite caches 384-dimensional vectors keyed by model and headline. The worker looks at up to 3,000 recent unique titles from the past 24 hours. Missing models or temporary failures leave broad topics available and the worker retries. Failed runs can reuse recent groups for up to ten minutes. Offline exports retain the latest discovery results.

Groups start with nearby normalized vectors using cosine similarity, with additional checks against the other members to limit drift. Near-identical titles are suppressed. A group needs three posts and two distinct publisher identifiers. Each publisher contributes at most two posts. FESM approximates a publisher by domain or by account path on DEV, GitHub and Medium. This does not verify independent authorship. Labels favor repeated distinctive phrases, with a representative headline for strongly similar paraphrases. Groups with substantial URL overlap retain their identifier and position across refreshes. Results are limited to 24 groups with up to 18 posts each.

- **New** means all matching posts in this sample were published in the last two hours.
- **Rising** means at least two matches in the last two hours and more than in the preceding two hours.
- **Active** covers other coherent groups in the sample.

These are sampled publication trends. A new label does not establish when a topic first appeared on the internet. The model is optimized for English. Discovery filters out headlines with little Latin text. Short or ambiguous headlines can still be grouped or named incorrectly. The model integration test uses cached weights and skips when those files are absent.

## Conversation Intelligence

Open **Briefing → Internet conversations** or select **Explore conversations** on the semantic globe. Up to ten conversations are ranked by feed and publisher breadth, activity, repeated phrases and topic variety. The daily window follows the timeline cursor. The two most recent six-hour windows compare distinct matched headlines in the displayed discovery sample. An excerpt comes directly from a publisher’s feed when available. Older snapshots may have headlines only. A new phrase must contain fresh vocabulary and appear across multiple publishers. These observations describe coverage and cannot establish causality or public opinion.

## Narrative Intelligence

Expand **Narrative intelligence** in a brief or **Trace origin**. Compare all feeds or pick a pair. Counts show the number of distinct headlines containing a cue for each angle. A square marks an angle when it first appears after the opening headline. **Play spread** reveals the comparison one post at a time. The trace can include archived matches outside the daily briefing.

Local English-language rules check actor, predicate and object for matching or opposing claims across different feeds and publishers. A shared action with overlapping details is labeled separately. Common wording alone is weak evidence. Links lead to the headlines used in each comparison. Exact repeats and tracking variants count once. These are examples from sampled coverage. The rules can miss paraphrases, irony, quotation and changing circumstances. They do not measure community sentiment or establish causation.

## Community Intelligence

Open **Topics → Compare**. Pick any two groups to compare the share of their sampled posts in each topic. Groups describe publishing venues. They are not demographic labels. Counts use the previous 24 hours and deduplicate links and titles within each group. A post can count in both groups. Compare shows counts when either group has fewer than ten posts and marks samples of 10–29 as limited. Rows rank by total counts in counts-only mode and by absolute percentage-point difference when percentages are available. Unclassified posts appear last. The comparison splits additional public affairs, conflict, health and sport headlines out of Around the web. Select a topic for up to three recent examples per side. Shared conversations use the smaller semantic discovery sample. Trace Origin can include earlier evidence. Older frames use saved headline samples.

Bluesky samples Discover and Mastodon samples trending public posts on mastodon.social. Both filter for English and skip labeled or sensitive posts where flagged. YouTube samples BBC News and Veritasium. Feed timestamps can represent publication, submission or upload. Source selection, volume and publication cadence affect all comparisons.

## Emerging signals

Emerging shows two levels, **Strong signals** and **Gaining traction**, for news and online conversations. The two detectors use separate windows. The **Multiple feeds only** filter narrows the list.

News compares first reports from distinct publishers in the last three hours with the preceding three. A signal needs at least two new publishers, more than in the earlier window and at least 1.5 times the previous count. Strong signals need at least three new publishers and at least two more than in the previous window.

Conversations compare the latest two hours against earlier two-hour intervals. A signal needs at least two posts from two publishers, more posts than in the preceding interval, and twice the baseline when available. Strong signals also need at least three publishers, two feeds, three populated earlier intervals and at least two more posts than in the preceding interval.

The conversation baseline is the higher of the average over populated intervals and the prior share of sampled volume scaled to the latest volume. Background matches come from nearby discovery inputs, with older frames falling back to saved group counts. See [`emerging.ts`](../src/emerging.ts) for the thresholds and deduplication rules.

**First in range** describes the first qualifying saved or reconstructed frame in the loaded range. Trace Origin describes the earliest observed evidence. Neither measure establishes first publication across the entire internet.
