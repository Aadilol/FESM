# Public information

## Public pages and operator settings

The public routes /about, /methodology, /sources, /privacy, /terms and /contact work without client JavaScript. Open them from Settings. The sources list uses the configured primary and regional feeds. Review the notices against the actual hosting policy, publisher permissions and operator details before launch.

Set FESM_CONTACT to a monitored public mailbox for corrections. Without it, the contact page offers a template and explains that direct contact is unavailable. Compose takes FESM_PUBLIC_ORIGIN from the HTTPS domain. For a native deployment set FESM_PUBLIC_ORIGIN to the public site origin, including the protocol. Restart after changing these variables.

## Permalinks and previews

Regional story details, country briefings, Daily Briefing and Trace Origin have share controls. Native sharing falls back to copying a link and then to a selectable URL. Live coverage updates over time. Country links include feed filters. Story links open the matched report in its country. Replay links include the cursor and time range. Links do not store permanent copies. A conversation that changes identity, a gap in history or an expired report can make a link unavailable.

The compiled Node server emits Open Graph and Twitter cards using a shared 1200 × 630 image. Story and conversation titles come from the current collection. Older links can have a generic preview. Vite is for testing navigation. Validate previews through the compiled server and check a deployed URL in the target social apps before release.
