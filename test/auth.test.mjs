import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { request } from 'node:http';
import { app } from '../server.mjs';

let server;
let port;
const originalFetch = globalThis.fetch;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  port = server.address().port;
});

after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise((resolve) => server.close(resolve));
});

function call(headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1', port, path: '/human-design', method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
    }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end('{}');
  });
}

test('rejects a request without a session', async () => {
  assert.equal(await call(), 401);
});

test('rejects an invalid session', async () => {
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  assert.equal(await call({ Authorization: 'Bearer invalid' }), 401);
});

test('enforces the account rate limit before calculating', async () => {
  globalThis.fetch = async (url) => new Response(
    url.includes('/auth/v1/user') ? '{"id":"test-user"}' : 'false',
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
  assert.equal(await call({ Authorization: 'Bearer test-token' }), 429);
});

