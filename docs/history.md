# Historical playback and story tracking

## Time Machine

Expand the timeline to rewind through available snapshots. Click or drag the histogram, or use the arrow keys on the focused slider. **Replay options** controls the historical depth separately from the reporting timeframe. **Back to live** returns to current coverage.

The compact count reflects the current view, such as regional reports, sampled conversation posts, edition stories, or emerging signals. Historical gaps are labeled. A missing conversation may have fallen outside the discovery sample.

- **Reconstructed** moments use publication times from up to seven days of cached posts on the first successful discovery run. FESM recomputes rankings and semantic groups at intervals of one to thirty minutes. The available feeds and titles can differ from what a visitor would have seen then.
- **Recorded** moments preserve a nonempty globe snapshot at most once per minute while the collector runs, even with no visitors. Polling continues during replay. The browser keeps the chosen timeline fixed until you reopen it or switch ranges. Stopping the worker or running out of eligible posts can leave gaps. In long gaps the chart leaves blank space and shows the last available snapshot.
- SQLite keeps compressed snapshots for up to 30 days, including the linked samples even after the raw posts expire. `GET /api/history?hours=24` supports 1, 6, 24, 168 or 720 hours on the server, with the first four available as replay depths in the interface, capped by available data. Longer ranges are sampled to roughly 360 moments. The offline export includes finer detail for recent hours and coarser intervals further back.

## Event identity and milestones

The collector indexes located news in SQLite `event_reports`. Canonical publisher URLs retain event IDs across restarts, changing headlines and rolling windows. Cross-border matches adopt the oldest known identity. The ledger retains 30 days of observations for future story timelines. Live comparisons use up to seven days of available regional coverage, independent of filters. Identity follows observed report overlap, so disconnected follow-ups may form separate events. Conversation comparisons use matched discovery keys and two-hour counts. A missing conversation is never treated as a decline.

The on-demand endpoint `/api/evolution?event=<event UUID>&at=<Unix milliseconds>` reads up to 30 days of retained evidence. Both observation and publication times must be within the selected cutoff. Current inferred event membership is applied retrospectively. Globe jumps require a matching regional report and a snapshot within 30 minutes after observation in the loaded time range. Static exports omit this live lookup.
