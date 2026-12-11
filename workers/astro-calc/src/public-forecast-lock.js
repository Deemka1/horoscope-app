/**
 * Atomic one-shot lock for public forecast generation.
 *
 * This module is intentionally NOT bound or exported from the Worker entrypoint yet.
 * It can be unit-tested without provisioning Cloudflare infrastructure.
 * The Durable Object binding and SQLite migration require a separate owner-approved step.
 */

const PERIODS = new Set(["today", "this_week", "this_month", "this_year"]);
const SIGNS = new Set([
  "aries", "taurus", "gemini", "cancer", "leo", "virgo",
  "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"
]);

export function buildPublicForecastLockKey({ period, periodRange, signs }) {
  if (!PERIODS.has(period)) throw new TypeError("Unsupported forecast period");
  if (typeof periodRange !== "string" || !periodRange.trim() || periodRange.length > 80) {
    throw new TypeError("Invalid forecast period range");
  }
  if (!Array.isArray(signs) || signs.length < 1 || signs.length > 12 ||
      signs.some((sign) => !SIGNS.has(sign)) || new Set(signs).size !== signs.length) {
    throw new TypeError("Invalid or duplicate forecast signs");
  }

  // encodeURIComponent makes the key ASCII-safe while retaining a deterministic
  // representation of the exact source period range.
  const range = encodeURIComponent(periodRange.trim());
  const orderedSigns = [...signs].sort();
  return `astro-public-forecast:v1:${period}:${range}:${orderedSigns.join(",")}`;
}

/**
 * Atomically consumes a key. The record is deliberately permanent:
 * failures after acquisition do not release it and there is no expiry/retry path.
 */
export async function consumePublicForecastLock(storage, lockKey, now = () => new Date().toISOString()) {
  if (typeof lockKey !== "string" ||
      !/^astro-public-forecast:v1:[A-Za-z0-9:._,%+!~*'()-]{1,900}$/.test(lockKey)) {
    throw new TypeError("Invalid public forecast lock key");
  }

  return storage.transaction(async (transaction) => {
    const existing = await transaction.get(lockKey);
    if (existing !== undefined) return { acquired: false, record: existing };

    const record = {
      status: "consumed",
      consumedAt: now()
    };
    await transaction.put(lockKey, record);
    return { acquired: true, record };
  });
}

/**
 * Durable Object class. It is not connected to the Worker until a separately
 * approved Wrangler binding, SQLite migration, and entrypoint export are added.
 */
export class PublicForecastLock {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async fetch(request) {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    try {
      const result = await consumePublicForecastLock(
        this.ctx.storage,
        body?.lockKey
      );
      if (!result.acquired) {
        return Response.json({ acquired: false, status: "already_consumed" }, { status: 409 });
      }
      return Response.json({ acquired: true, status: "consumed" }, { status: 201 });
    } catch (error) {
      // Fail closed: the caller must not invoke Workers AI if lock storage fails.
      return Response.json({
        error: "Lock storage unavailable; AI generation must not start"
      }, { status: 503 });
    }
  }
}
