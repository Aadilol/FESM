# Public information

## Public pages and operator settings

The public routes /about, /methodology, /sources, /privacy, /terms and /contact work without client JavaScript. Open them from Settings. The sources list uses the configured primary and regional feeds. Review the notices against the actual hosting policy, publisher permissions and operator details before launch.

Set FESM_CONTACT to a monitored public mailbox for corrections. Without it, the contact page offers a template and explains that direct contact is unavailable. Compose takes FESM_PUBLIC_ORIGIN from the HTTPS domain. For a native deployment set FESM_PUBLIC_ORIGIN to the public site origin, including the protocol. Restart after changing these variables.

## Permalinks and previews

The app can resolve supported URLs for stories, countries, editions and traces when the referenced material is still available. Resolved coverage depends on the current archive. The compiled Node server emits Open Graph and Twitter metadata with a shared 1200 × 630 image. Older links may receive a generic preview. Validate previews through the compiled server on the deployed origin.
