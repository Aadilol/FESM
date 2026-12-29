# Public snapshot demo on Vercel

[Open the public FESM snapshot](https://fesm-tt-demo.vercel.app/).

The public demo is a static export from this repository. The full Node app and collector remain available on `main` for self-hosting. The demo has its own Vercel project and is published manually from the checkout that has the local cache.

## Prepare and review

1. Start FESM with the Windows shortcut or `npm run start:local`. Give the collector time to finish a cycle.
2. Run `npm run demo:prepare` from the repository root.
3. Open `.murmur-public-demo/index.html` in a browser. Check the date in the header and review the coverage you plan to publish.

The export uses the latest recorded snapshot from `.murmur-staging/` and up to seven days of sampled replay history. The date is shown in UTC and stays tied to the recorded snapshot. Public exports include coverage and source links. The deployment uploads the generated static folder, which excludes the SQLite database, credentials, model files and browser reading data.

## Publish or refresh

Sign in once with `npm exec --yes --package=vercel@69.10.0 -- vercel login`. Then run:

```sh
npm run demo:publish
```

On the first run from a checkout, link the folder to your dedicated FESM snapshot project. Select `fesm.tt-demo` in the original Vercel account to refresh the existing public URL. If you are publishing your own copy, create a separate project. The project connection is saved under the ignored export folder.

Run the same command after a later collection cycle to refresh the demo. It rebuilds from the local cache and publishes a production update. Pushing application code to GitHub does not refresh this CLI-managed demo.

Visitors can explore the snapshot while your PC is off. Coverage stays frozen between publishes, some features that need the server are limited, and external thumbnails still depend on their source hosts.

The Time Machine replays the snapshots included in the export. **Story Details → Timeline** shows the bundled report history for tracked stories. It uses the same milestone rules as the full app and only shows reports published and observed by the selected time. Stories without saved evidence have no Timeline tab.

**Story Details → Perspectives** uses the same bundled reports to compare how sources frame a story. FESM analyzes the saved headlines in the browser. A comparison requires reports from at least two sources, and rewinding excludes evidence first observed after the selected time.
