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

test('local server serves the dashboard from the same origin', async () => {
  await withServer(async (base) => {
    const response = await fetch(base + '/');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(await response.text(), /DroidOps — Developer Workspace/);
    const secret = await fetch(base + '/server/.env.example');
    assert.equal(secret.status, 404);
  });
});
test('authenticated repository proxy keeps token server-side and forwards branch data', async () => {
  const sessions = new Map([['local-session', { accessToken:'server-only-token', user:{ login:'tester' } }]]);
  let requested = '';
  const fetchImpl = async (url, options) => {
    requested = url;
    assert.equal(options.headers.authorization, 'Bearer server-only-token');
    return new Response(JSON.stringify([{ name:'main', commit:{ sha:'abc' } }]), { status:200, headers:{ 'content-type':'application/json' } });
  };
  await withServer(async (base) => {
    const response = await fetch(base + '/api/github/repos/acme/private-repo/branches', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{ name:'main', commit:{ sha:'abc' } }]);
    assert.match(requested, /\/repos\/acme\/private-repo\/branches\?/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }, { sessions, fetchImpl });
});
test('private repository proxy rejects path traversal and invalid branch names', async () => {
  const sessions = new Map([['local-session', { accessToken:'server-only-token' }]]);
  await withServer(async (base) => {
    const traversal = await fetch(base + '/api/github/repos/acme/private-repo/contents/%2E%2E/secret', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(traversal.status, 400);
    const invalidBranch = await fetch(base + '/api/github/repos/acme/private-repo/commits?sha=bad%20branch', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(invalidBranch.status, 400);
  }, { sessions, fetchImpl: async () => { throw new Error('Must not call GitHub'); } });
});
test('private repository proxy rejects anonymous requests', async () => {
  await withServer(async (base) => {
    const response = await fetch(base + '/api/github/repos/acme/private-repo/branches');
    assert.equal(response.status, 401);
  });
});

test('authenticated repository summary returns only dashboard metadata', async () => {
  const sessions = new Map([['local-session', { accessToken:'server-only-token' }]]);
  const fetchImpl = async (url, options) => {
    assert.equal(options.headers.authorization, 'Bearer server-only-token');
    assert.match(url, /\/repos\/acme\/private-repo$/);
    return new Response(JSON.stringify({ id:7, name:'private-repo', full_name:'acme/private-repo', private:true, stargazers_count:4, forks_count:2, open_issues_count:1, default_branch:'main', secret_field:'not-forwarded' }), { status:200 });
  };
  await withServer(async (base) => {
    const response = await fetch(base + '/api/github/repos/acme/private-repo', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.private, true);
    assert.equal(data.stargazers_count, 4);
    assert.equal('secret_field' in data, false);
  }, { sessions, fetchImpl });
});

test('artifact listing requires authentication and returns safe metadata only', async () => {
  const sessions = new Map([['local-session', { accessToken:'server-only-token' }]]);
  let requested = '';
  const fetchImpl = async (url, options) => {
    requested = url;
    assert.equal(options.headers.authorization, 'Bearer server-only-token');
    return new Response(JSON.stringify({ total_count:1, artifacts:[{
      id:123, name:'debug-build', size_in_bytes:2048, expired:false,
      created_at:'2026-12-30T10:00:00Z', expires_at:'2027-01-29T10:00:00Z',
      workflow_run:{ id:77, head_branch:'main', head_sha:'abc123' }, archive_download_url:'https://secret.invalid/archive'
    }] }), { status:200, headers:{ 'content-type':'application/json' } });
  };
  await withServer(async (base) => {
    const anonymous = await fetch(base + '/api/github/repos/acme/private-repo/actions/artifacts');
    assert.equal(anonymous.status, 401);
    const response = await fetch(base + '/api/github/repos/acme/private-repo/actions/artifacts', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const data = await response.json();
    assert.equal(data.artifacts[0].id, 123);
    assert.equal(data.artifacts[0].expires_at, '2027-01-29T10:00:00Z');
    assert.equal('archive_download_url' in data.artifacts[0], false);
    assert.match(requested, /actions\/artifacts\?per_page=100&page=1$/);
  }, { sessions, fetchImpl });
});
test('artifact download streams ZIP bytes through the authenticated backend only', async () => {
  const sessions = new Map([['local-session', { accessToken:'server-only-token' }]]);
  let requested = '';
  const fetchImpl = async (url, options) => {
    requested = url;
    assert.equal(options.headers.authorization, 'Bearer server-only-token');
    return new Response(new Uint8Array([80,75,3,4,1,2,3]), { status:200, headers:{ 'content-type':'application/zip' } });
  };
  await withServer(async (base) => {
    const anonymous = await fetch(base + '/api/github/repos/acme/private-repo/actions/artifacts/123');
    assert.equal(anonymous.status, 401);
    const response = await fetch(base + '/api/github/repos/acme/private-repo/actions/artifacts/123', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-disposition'), /droidops-artifact-123\.zip/);
    assert.deepEqual(Array.from(new Uint8Array(await response.arrayBuffer())), [80,75,3,4,1,2,3]);
    assert.match(requested, /actions\/artifacts\/123\/zip$/);
  }, { sessions, fetchImpl });
});
test('artifact download validates artifact ID before calling GitHub', async () => {
  const sessions = new Map([['local-session', { accessToken:'server-only-token' }]]);
  await withServer(async (base) => {
    const response = await fetch(base + '/api/github/repos/acme/private-repo/actions/artifacts/not-a-number', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(response.status, 400);
    const unsafe = await fetch(base + '/api/github/repos/acme/private-repo/actions/artifacts/999999999999999999999999', { headers:{ cookie:'droidops.sid=local-session' } });
    assert.equal(unsafe.status, 400);
  }, { sessions, fetchImpl: async () => { throw new Error('Must not call GitHub'); } });
});
