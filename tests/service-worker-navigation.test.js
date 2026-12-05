const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('sw.js', 'utf8');

async function runNavigation(pathname) {
  const handlers = {};
  const writes = [];
  const base = new URL('https://astro.example/horoscope-app/sw.js');
  const self = {
    location: base,
    addEventListener: (name, callback) => { handlers[name] = callback; },
    clients: { claim: async () => {} },
    skipWaiting: async () => {}
  };
  const cache = {
    addAll: async () => {},
    put: async (key, value) => { writes.push({ key, value }); }
  };
  const caches = {
    open: async () => cache,
    match: async () => undefined,
    keys: async () => [],
    delete: async () => true
  };
  const context = { self, caches, URL, Response, fetch: async () => new Response('network page'), console };
  vm.runInNewContext(source, context);
  let responsePromise;
  handlers.fetch({
    request: { method: 'GET', mode: 'navigate', url: new URL(pathname, base).toString() },
    respondWith: promise => { responsePromise = promise; }
  });
  const response = await responsePromise;
  return { response, writes };
}

test('topic landing pages do not overwrite the cached app entry point', async () => {
  const { response, writes } = await runNavigation('./career.html');
  assert.equal(await response.text(), 'network page');
  assert.equal(writes.length, 0);
});

test('the app home page is cached as the offline entry point', async () => {
  const { response, writes } = await runNavigation('./');
  assert.equal(await response.text(), 'network page');
  assert.equal(writes.length, 1);
  assert.match(writes[0].key, /\/index\.html$/);
});

test('explicit index.html navigation is cached as the offline entry point', async () => {
  const { writes } = await runNavigation('./index.html');
  assert.equal(writes.length, 1);
  assert.match(writes[0].key, /\/index\.html$/);
});
