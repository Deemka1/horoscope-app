# ASTRO natal chart worker

This worker is a replacement candidate for the current `astro-calc` Cloudflare Worker. It is intentionally isolated from the deployed Worker: merging this directory into `main` does not deploy or switch the production endpoint.

## Stack and licenses

- `astronomy-engine@2.1.19`: MIT. Geocentric planetary vectors and ecliptic coordinates.
- `tz-lookup@6.1.25`: CC0-1.0. Geographic coordinate to IANA time-zone lookup. Its bundled boundary dataset is old (2019), so timezone-border locations need explicit validation before production.
- `@js-temporal/polyfill@0.5.1`: ISC. Converts a local civil birth time to an instant using IANA timezone rules and rejects ambiguous/nonexistent DST wall times.
- `wrangler`: invoked through `npx` for local development/deployment; not part of the worker runtime dependencies.

No Swiss Ephemeris, Kerykeion, AGPL dependency, or paid ephemeris license is introduced in this worker.

## API

- `GET /geocode?q=...` — returns up to five Nominatim place candidates. The UI must let the user choose the intended city; do not silently assume that the first same-named city is correct.
- `POST /calculate` — accepts JSON with a selected place (`name`, `lat`, `lon`) and local birth date/time. The request body is not logged or persisted.

Example request:

```json
{
  "place": { "name": "Helsinki, Finland", "lat": 60.1699, "lon": 24.9384 },
  "birth": { "year": 1990, "month": 5, "day": 15, "hour": 14, "minute": 30 }
}
```

The response contains the timezone resolved from the selected coordinates, UTC instant, Ascendant, ten planetary positions, Whole Sign houses, and major aspects.

## Calculation conventions

- Tropical zodiac.
- Geocentric planetary positions.
- Whole Sign houses. The Ascendant degree is retained separately; the first house begins at 0° of the Ascendant's sign.
- Major aspects: conjunction, sextile, square, trine, opposition.
- Retrograde status is estimated from a symmetric 24-hour longitude difference.
- The Ascendant is found as the eastern ecliptic/horizon intersection using local sidereal time, geographic latitude, and date-specific mean obliquity. It is not the previous Worker formula.

## Validation and release gates

Before production use:
1. Run `npm install && npm test` (generate and commit a lockfile before production deployment).
2. Compare sample charts against an independent ephemeris/reference calculator, documenting date, coordinates, timezone, house system, and tolerances.
3. Validate historical DST cases and ambiguous/nonexistent local times.
4. Validate city candidates and timezone-border locations.
5. Connect the new API to the UI and update the privacy notice (POST body, no persistence).
6. Deploy the Worker manually in Cloudflare only after explicit approval and a successful staging test.

## Safe staging deployment from the browser

The Wrangler name is deliberately `astro-calc-staging`, not `astro-calc`. The current production Worker will not be overwritten.

Use Cloudflare Workers Builds to connect this staging Worker to the GitHub branch:
1. In Cloudflare → Workers & Pages, create a Worker named `astro-calc-staging` and deploy the starter once. Confirm its `workers.dev` subdomain is enabled.
2. Open that Worker → Settings → Builds → Connect. Connect the GitHub repository `Deemka1/horoscope-app`.
3. Configure the repository branch as `feat/independent-natal-engine`, root directory as `workers/astro-calc`, build command as `npm install`, and deploy command as `npx wrangler deploy`. Restrict watched paths to `workers/astro-calc/**` if the dashboard offers path filters.
4. Save the build configuration. A new commit that changes a file under `workers/astro-calc/` should trigger the first build.
5. Copy the exact staging `workers.dev` URL shown in Cloudflare. Test `/geocode?q=Helsinki` and `POST /calculate` before connecting the frontend.

This uses Cloudflare's own Git integration/build token rather than asking you to paste an API token into chat or GitHub. Do not change the frontend API URL yet. Production remains on the existing `astro-calc` Worker until staging is verified and you explicitly approve the switch.

Build trigger check: a documentation-only commit in this directory can be used to confirm that the connected Cloudflare Workers Builds integration detects commits on the configured production branch.
