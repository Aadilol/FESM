# Historical playback

## Internet Time Machine

The timeline runs across the bottom of the atlas. Tap it to expand on phones. Drag the histogram to rewind, use the left and right arrows on the focused slider to step between snapshots or choose a local date from the timestamp. At the newest snapshot, **Play** restarts from the beginning. At 1×, the full range takes one minute. Speeds run from 0.5× to 4×. **Back to live** restores the live globe. An offline export returns to its saved view.

The chart shows posts published in the preceding hour across all topics. Select a labeled region to follow its hourly activity, or open a discovery to track the matching posts in that group. When a selected conversation is absent, you can jump to its first match in the current range if one exists. Matching uses stable IDs and shared story links across the boundary between reconstructed and recorded data. Similar conversations may split or merge. A missing group can also mean it fell outside the discovery list.

- **Reconstructed** moments use publication times from up to seven days of cached posts on the first successful discovery run. FESM recomputes rankings and semantic groups at intervals of one to thirty minutes. The available feeds and titles can differ from what a visitor would have seen then.
- **Recorded** moments preserve a nonempty globe snapshot at most once per minute while the collector runs, even with no visitors. Polling continues during replay. The browser keeps the chosen timeline fixed until you reopen it or switch ranges. Stopping the worker or running out of eligible posts can leave gaps. In long gaps the chart leaves blank space and shows the last available snapshot.
- SQLite keeps compressed snapshots for up to 30 days, including the linked samples even after the raw posts expire. `GET /api/history?hours=24` supports 1, 6, 24, 168 or 720 hours on the server, with the first four in the interface, capped by available data. Longer ranges are sampled to roughly 360 moments. The offline export includes finer detail for recent hours and coarser intervals further back.
