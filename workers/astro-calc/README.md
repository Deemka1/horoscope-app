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
- `POST /transits` — accepts a previously calculated natal chart's ten planetary longitudes and Ascendant longitude, then returns current (or requested ISO moment) planetary positions, Whole Sign natal houses, and major transit-to-natal aspects with orb and applying/separating phase. It does not need the person's birth date, time, or birthplace.

Example request:

```json
{
  "place": { "name": "Helsinki, Finland", "lat": 60.1699, "lon": 24.9384 },
  "birth": { "year": 1990, "month": 5, "day": 15, "hour": 14, "minute": 30 }
}
```

The response contains the timezone resolved from the selected coordinates, UTC instant, Ascendant, ten planetary positions, Whole Sign houses, and major aspects.

Transit request example:

```json
{
  "natal": {
    "ascendant": { "longitude": 167.8339 },
    "planets": [
      { "key": "sun", "longitude": 54.37603 },
      { "key": "moon", "longitude": 296.904539 },
      { "key": "mercury", "longitude": 38.014987 },
      { "key": "venus", "longitude": 12.794554 },
      { "key": "mars", "longitude": 348.318381 },
      { "key": "jupiter", "longitude": 99.537751 },
      { "key": "saturn", "longitude": 295.249796 },
      { "key": "uranus", "longitude": 279.184427 },
      { "key": "neptune", "longitude": 284.353213 },
      { "key": "pluto", "longitude": 226.16802 }
    ]
  },
  "moment": "2026-11-30T09:00:00.000Z"
}
```

If `moment` is omitted, the Worker uses the current UTC instant. Transit aspects use conservative 2–3° orbs and report whether the aspect is exact, applying, separating, or nearly stationary based on a six-hour local motion sample.

## Calculation conventions

- Tropical zodiac.
- Geocentric planetary positions.
- Whole Sign houses. The Ascendant degree is retained separately; the first house begins at 0° of the Ascendant's sign.
- Major aspects: conjunction, sextile, square, trine, opposition.
- Retrograde status is estimated from a symmetric one-hour longitude difference (30 minutes before and after the birth instant).
- The Ascendant is found as the eastern ecliptic/horizon intersection using local sidereal time, geographic latitude, and date-specific coordinate rotation. Tests include locations above 78° north and near 89° latitude at both solstices.

## Validation and release gates

- Unit tests, runtime dependency audit, Wrangler dry-run, and live staging smoke tests are run in GitHub Actions.
- Sample charts are checked against independently generated Swiss Ephemeris 2.10.03 fixtures for Helsinki, New York, Sydney, Quito, Moscow, Tromsø, Singapore, Reykjavík, Buenos Aires, and Tokyo. Each fixture checks all ten geocentric tropical planetary longitudes, the Ascendant, and local-to-UTC conversion. The set covers both hemispheres, the equator, high northern latitudes, and a range of historical timezone rules. This is a regression suite for the checked cases, not a full ephemeris accuracy certification.
- Historical timezone boundaries and city matches near timezone borders still need broader validation.
- Generate and commit a lockfile before production release.

## Cloudflare deployment: staging and production are separate

The top-level Wrangler target is deliberately `astro-calc-staging`. It is safe to use with the existing staging Worker. A separate named Wrangler environment targets production.

### Staging Worker

- Cloudflare Worker name: `astro-calc-staging`
- GitHub branch: `feat/independent-natal-engine`
- Root directory: `workers/astro-calc`
- Build command: `npm install`
- Deploy command: `npx wrangler deploy`
- Watched paths, if available: `workers/astro-calc/**`

### Production Worker (existing service)

Connect the existing Cloudflare Worker named exactly `astro-calc` to the repository; do not create a duplicate and do not repurpose or rename the staging Worker.

Use:
- GitHub branch: `feat/independent-natal-engine`
- Root directory: `workers/astro-calc`
- Build command: `npm install`
- Deploy command: `npx wrangler deploy --env production`
- Watched paths, if available: `workers/astro-calc/**`

The production Wrangler environment explicitly names the Worker `astro-calc` and restricts CORS to `https://deemka1.github.io`. The staging default remains `astro-calc-staging`. These targets must never share the same Cloudflare Worker service/build configuration.

After Cloudflare reports the production Worker deployed, test its exact `workers.dev` URL:
1. `GET /geocode?q=Helsinki`
2. `POST /calculate` with a synthetic test birth date/time.
3. Confirm timezone, UTC conversion, Ascendant, ten planets, twelve houses, aspects, and CORS.

Do not switch the frontend API URL or publish GitHub Pages until the production endpoint has passed these checks and the change has been explicitly approved. Do not paste Cloudflare API tokens or secrets into chat or GitHub.
