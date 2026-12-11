import test from "node:test";
import assert from "node:assert/strict";
import {
  PublicForecastLock,
  buildPublicForecastLockKey,
  consumePublicForecastLock
} from "../src/public-forecast-lock.js";

class FakeStorage {
  constructor() {
    this.records = new Map();
    this.queue = Promise.resolve();
    this.failTransactions = false;
  }

  async transaction(callback) {
    const run = this.queue.then(async () => {
      if (this.failTransactions) throw new Error("simulated SQLite failure");
      const tx = {
        get: async (key) => this.records.get(key),
        put: async (key, value) => { this.records.set(key, structuredClone(value)); }
      };
      return callback(tx);
    });
    this.queue = run.catch(() => {});
    return run;
  }
}

function request(lockKey) {
  return new Request("https://lock.internal/consume", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lockKey })
  });
}

test("lock key is deterministic and independent of sign input order", () => {
  const first = buildPublicForecastLockKey({
    period: "this_week",
    periodRange: "07–13.12.2026",
    signs: ["aries", "taurus"]
  });
  const second = buildPublicForecastLockKey({
    period: "this_week",
    periodRange: "07–13.12.2026",
    signs: ["taurus", "aries"]
  });
  assert.equal(first, second);
  assert.match(first, /^astro-public-forecast:v1:this_week:/);
});

test("lock key rejects unknown periods, signs and duplicate signs", () => {
  assert.throws(() => buildPublicForecastLockKey({
    period: "tomorrow", periodRange: "2026-12-12", signs: ["aries"]
  }));
  assert.throws(() => buildPublicForecastLockKey({
    period: "this_week", periodRange: "2026-12-07", signs: ["aries", "aries"]
  }));
});

test("first request consumes the key and persists it before success", async () => {
  const storage = new FakeStorage();
  const result = await consumePublicForecastLock(
    storage,
    "astro-public-forecast:v1:this_week:2026-12-07:aries",
    () => "2026-12-11T00:00:00.000Z"
  );
  assert.equal(result.acquired, true);
  assert.deepEqual(storage.records.get("astro-public-forecast:v1:this_week:2026-12-07:aries"), {
    status: "consumed",
    consumedAt: "2026-12-11T00:00:00.000Z"
  });
});

test("repeated request is rejected and does not overwrite the original record", async () => {
  const storage = new FakeStorage();
  const key = "astro-public-forecast:v1:this_week:2026-12-07:aries";
  await consumePublicForecastLock(storage, key, () => "first");
  const second = await consumePublicForecastLock(storage, key, () => "second");
  assert.equal(second.acquired, false);
  assert.equal(second.record.consumedAt, "first");
});

test("concurrent requests acquire exactly one lock", async () => {
  const storage = new FakeStorage();
  const key = "astro-public-forecast:v1:this_week:2026-12-07:aries";
  const results = await Promise.all(
    Array.from({ length: 20 }, () => consumePublicForecastLock(storage, key))
  );
  assert.equal(results.filter((result) => result.acquired).length, 1);
  assert.equal(results.filter((result) => !result.acquired).length, 19);
});

test("storage failure fails closed", async () => {
  const storage = new FakeStorage();
  storage.failTransactions = true;
  await assert.rejects(() => consumePublicForecastLock(
    storage,
    "astro-public-forecast:v1:this_week:2026-12-07:aries"
  ));
});

test("Durable Object returns 201 once, then 409; no release endpoint exists", async () => {
  const storage = new FakeStorage();
  const object = new PublicForecastLock({ storage });
  const key = "astro-public-forecast:v1:this_week:2026-12-07:aries";

  const first = await object.fetch(request(key));
  const second = await object.fetch(request(key));
  assert.equal(first.status, 201);
  assert.equal((await first.json()).acquired, true);
  assert.equal(second.status, 409);
  assert.equal((await second.json()).status, "already_consumed");

  const release = await object.fetch(new Request("https://lock.internal/release", {
    method: "DELETE"
  }));
  assert.equal(release.status, 405);
});

test("Durable Object returns 503 when SQLite storage fails", async () => {
  const storage = new FakeStorage();
  storage.failTransactions = true;
  const object = new PublicForecastLock({ storage });
  const response = await object.fetch(request("astro-public-forecast:v1:this_week:2026-12-07:aries"));
  assert.equal(response.status, 503);
});


test("generated key safely accepts encoded punctuation in the period range", async () => {
  const storage = new FakeStorage();
  const key = buildPublicForecastLockKey({
    period: "this_week",
    periodRange: "week's ~ range (07–13.12.2026)",
    signs: ["aries"]
  });
  const result = await consumePublicForecastLock(storage, key);
  assert.equal(result.acquired, true);
});

test("any existing stored value blocks acquisition, including a malformed null record", async () => {
  const storage = new FakeStorage();
  const key = "astro-public-forecast:v1:this_week:2026-12-07:aries";
  storage.records.set(key, null);
  const result = await consumePublicForecastLock(storage, key);
  assert.equal(result.acquired, false);
});
