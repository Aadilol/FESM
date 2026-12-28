# Browser components

```mermaid
C4Component
  title FESM browser application components
  Container(web, "Web server", "Node.js HTTP", "Provides JSON and compiled assets")
  Container_Boundary(browser, "Browser application") {
    Component(shell, "Atlas shell", "React and TypeScript", "Coordinates views, state and navigation")
    Component(scene, "Globe and map renderer", "WebGL2 with Canvas 2D fallback", "Projects geography or topics into cells")
    Component(pulse, "Live pulse and Time Machine", "React hooks and fetch", "Loads snapshots and drives replay")
    Component(views, "Briefing, Topics and Emerging", "React views and TypeScript selectors", "Presents editions, comparisons and signals")
    Component(details, "Story and conversation details", "React and TypeScript", "Shows milestones, coverage and trace evidence")
    Component(pins, "Preferences and pins", "Browser local storage", "Remembers theme, saved items and progress")
  }
  Rel(shell, scene, "Passes camera, geography and selection")
  Rel(shell, pulse, "Controls live mode and replay position")
  Rel(shell, views, "Passes snapshots and navigation actions")
  Rel(shell, details, "Opens the selected story or trace")
  Rel(shell, pins, "Loads and updates personal state")
  Rel(pulse, web, "Reads pulse and history", "HTTP JSON")
  Rel(views, web, "Loads archived editions", "HTTP JSON")
  Rel(details, web, "Loads tracked story milestones", "HTTP JSON")
```

| Area | Start here |
| --- | --- |
| Application entry and navigation | [`main.tsx`](../../src/main.tsx), [`Atlas.tsx`](../../src/Atlas.tsx), [`navigation.ts`](../../src/navigation.ts) |
| Rendering and camera | [`scene.ts`](../../src/scene.ts), [`raster.ts`](../../src/raster.ts), [`squares.ts`](../../src/squares.ts), [`useCamera.ts`](../../src/useCamera.ts) |
| Live data and playback | [`pulse.ts`](../../src/pulse.ts), [`TimeMachine.tsx`](../../src/TimeMachine.tsx), [`Timeline.tsx`](../../src/Timeline.tsx) |
| Editorial and analytical views | [`Briefing.tsx`](../../src/Briefing.tsx), [`DailyEdition.tsx`](../../src/DailyEdition.tsx), [`TopicExplorer.tsx`](../../src/TopicExplorer.tsx), [`Emerging.tsx`](../../src/Emerging.tsx) |
| Evidence and local state | [`EvolutionPanel.tsx`](../../src/EvolutionPanel.tsx), [`TraceOrigin.tsx`](../../src/TraceOrigin.tsx), [`Pinned.tsx`](../../src/Pinned.tsx), [`preferences.ts`](../../src/preferences.ts) |
