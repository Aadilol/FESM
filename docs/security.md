# Security and privacy

## Production safeguards

Only Caddy should publish ports. Compose configures Caddy to overwrite X-FESM-Client with the immediate peer IP and sets FESM_TRUST_CADDY=1 on the private app service. Leave this variable unset for direct Node connections. If another proxy or CDN is added, review the address configuration first. Requests from a shared IP share a budget.

- Each IP gets a burst of 120 API requests and recovers one request per second. HTTP 429 includes Retry-After. The server permits 128 simultaneous API responses per process. Request bodies and URLs longer than 4096 characters are rejected. These limits are local to each process.
- The compiled site restricts scripts and API connections to its own origin. External HTTPS images remain enabled, so image hosts can see visitor IP addresses. No referrer is sent. Caddy adds a one-day HTTPS policy. Test the real domain and browser console on staging.
- The collector allows up to three HTTPS redirects on a configured host, including its www variant. If a publisher moves domains, verify its new feed and update the configured URL. Profile responses are capped at 256 KB, regional feeds at 4 MB and primary feeds at 6 MB. URL checks do not validate DNS answers. Restrict outbound access to private infrastructure and cloud metadata at the host network layer.
- The app and collector use read-only container filesystems with writable temporary storage and the shared news volume. Protect that volume as application data. Before releases run npm audit, npm audit --omit=dev, npm test and npm run build. Check container images and run staging smoke tests separately.

## Data exposure

Collection fetches public feeds and metadata. Location lookup may send public account handles to DEV or GitHub. Semantic inference runs on the host after model download. Opening a publisher link visits the original site.

Keep the runtime database, model cache, secrets and backup archives outside Git. Browser preferences and pins are stored locally. Review the [public notices](public-information.md) for the hosting setup you actually operate.
