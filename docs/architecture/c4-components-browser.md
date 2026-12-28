# Browser components

```mermaid
C4Component
  title FESM browser application components
  Container(web, "Web server", "Node.js HTTP", "Provides JSON and compiled assets")
  Container_Boundary(browser, "Browser application") {
    Component(shell, "Atlas shell", "React and TypeScript", "Coordinates views, state and navigation")
    Component(scene, "Globe and map renderer", "WebGL2 with Canvas 2D fallback", "Projects geography or topics into cells")
    Component(pulse, "Live pulse and Time Machine", "React hooks and fetch", "Loads snapshots and drives replay")
    Component(views, "Briefing, Topics, Discover, Emerging and Compare", "React views and TypeScript selectors", "Presents conversation summaries and signals")
    Component(details, "Conversation evidence", "React and TypeScript", "Shows linked reports, narrative cues and trace lanes")
    Component(pins, "Preferences", "Browser local storage", "Remembers theme and interaction settings")
  }
  Rel(shell, scene, "Passes camera, geography and selection")
  Rel(shell, pulse, "Controls live mode and replay position")
  Rel(shell, views, "Passes snapshots and navigation actions")
  Rel(shell, details, "Opens the selected conversation trace")
  Rel(shell, pins, "Loads and updates personal state")
  Rel(pulse, web, "Reads pulse and history", "HTTP JSON")
```

| Area | Start here |
| --- | --- |
| Application entry and navigation | [`main.tsx`](../../src/main.tsx), [`Atlas.tsx`](../../src/Atlas.tsx) |
| Rendering and camera | [`scene.ts`](../../src/scene.ts), [`raster.ts`](../../src/raster.ts), [`squares.ts`](../../src/squares.ts) |
| Live data and playback | [`pulse.ts`](../../src/pulse.ts), [`TimeMachine.tsx`](../../src/TimeMachine.tsx), [`Timeline.tsx`](../../src/Timeline.tsx) |
| Editorial and analytical views | [`Briefing.tsx`](../../src/Briefing.tsx), [`Communities.tsx`](../../src/Communities.tsx), [`Discover.tsx`](../../src/Discover.tsx), [`Emerging.tsx`](../../src/Emerging.tsx) |
| Evidence and local state | [`TraceOrigin.tsx`](../../src/TraceOrigin.tsx), [`Narrative.tsx`](../../src/Narrative.tsx), [`feedback.ts`](../../src/feedback.ts) |
