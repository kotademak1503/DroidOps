import test from 'node:test';
import assert from 'node:assert/strict';
import { createDroidOpsServer } from '../src/server.mjs';

const env = {
  GITHUB_CLIENT_ID: 'test-client',
  GITHUB_CLIENT_SECRET: 'test-secret',
  GITHUB_CALLBACK_URL: 'https://api.example.test/auth/github/callback',
  SESSION_SECRET: 'a'.repeat(40),
  APP_ORIGIN: 'https://app.example.test',
  NODE_ENV: 'test'
};
async function withServer(fn, options = {}) {
  const server = createDroidOpsServer({ env, ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try { await fn('http://127.0.0.1:' + server.address().port); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

test('requires OAuth and session configuration', () => {
  assert.throws(() => createDroidOpsServer({ env: {} }), /Missing required configuration/);
  assert.throws(() => createDroidOpsServer({ env: { ...env, SESSION_SECRET: 'short' } }), /at least 32/);
});
test('blocks production until persistent sessions are configured', () => {
  assert.throws(() => createDroidOpsServer({ env: { ...env, NODE_ENV: 'production' } }), /persistent shared session store/);
});
test('health and anonymous session endpoints do not expose secrets', async () => {
  await withServer(async (base) => {
    const health = await fetch(base + '/api/health');
    assert.equal(health.status, 200);
    const session = await fetch(base + '/api/session');
    assert.deepEqual(await session.json(), { authenticated: false, user: null });
  });
});
test('private repository proxy rejects anonymous requests', async () => {
  await withServer(async (base) => {
    const response = await fetch(base + '/api/github/repos');
    assert.equal(response.status, 401);
  });
});
test('OAuth start creates state and redirects to GitHub', async () => {
  await withServer(async (base) => {
    const response = await fetch(base + '/auth/github', { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.match(response.headers.get('location'), /^https:\/\/github\.com\/login\/oauth\/authorize\?/);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/);
    assert.match(response.headers.get('set-cookie'), /SameSite=Lax/);
  });
});
test('OAuth callback rejects missing or invalid state', async () => {
  await withServer(async (base) => {
    const response = await fetch(base + '/auth/github/callback?code=abc&state=wrong');
    assert.equal(response.status, 400);
  });
});
test('logout rejects cross-origin requests', async () => {
  await withServer(async (base) => {
    const response = await fetch(base + '/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example' } });
    assert.equal(response.status, 403);
  });
});
