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

The current production Worker remains unchanged until those gates are passed.
