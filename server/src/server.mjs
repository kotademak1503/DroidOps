import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};
const cookieValue = (header, name) => {
  const item = (header || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : '';
};
const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
};
const redirect = (res, location, headers = {}) => {
  res.writeHead(302, { location, 'cache-control': 'no-store', ...headers });
  res.end();
};

export function createDroidOpsServer({ env = process.env, fetchImpl = fetch, sessions = new Map(), now = () => Date.now() } = {}) {
  const required = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_CALLBACK_URL', 'SESSION_SECRET', 'APP_ORIGIN'];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) throw new Error('Missing required configuration: ' + missing.join(', '));
  if (env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters');
  const appOrigin = new URL(env.APP_ORIGIN).origin;
  const callback = new URL(env.GITHUB_CALLBACK_URL);
  if (callback.protocol !== 'https:' && env.NODE_ENV === 'production') throw new Error('OAuth callback must use HTTPS in production');
  if (env.NODE_ENV === 'production') {
    throw new Error('Production startup blocked: configure a persistent shared session store before deployment.');
  }

  const limits = new Map();
  const cookieSecure = env.NODE_ENV === 'production' ? '; Secure' : '';
  const sessionCookie = (sid, maxAge = 60 * 60 * 8) =>
    'droidops.sid=' + encodeURIComponent(sid) + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAge + cookieSecure;
  const rateLimited = (key) => {
    const current = limits.get(key) || { count: 0, start: now() };
    if (now() - current.start > 60_000) { current.count = 0; current.start = now(); }
    current.count += 1;
    limits.set(key, current);
    return current.count > 30;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const ip = req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) return json(res, 429, { error: 'Terlalu banyak permintaan. Coba lagi sebentar.' });

    const sid = cookieValue(req.headers.cookie, 'droidops.sid');
    let session = sessions.get(sid);
    if (!session && sid) sessions.delete(sid);

    if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true, service: 'droidops-api' });
    if (req.method === 'GET' && url.pathname === '/api/session') {
      return json(res, 200, { authenticated: Boolean(session?.accessToken), user: session?.user || null });
    }
    if (req.method === 'GET' && url.pathname === '/auth/github') {
      const id = sid || randomBytes(32).toString('hex');
      const state = randomBytes(32).toString('hex');
      sessions.set(id, { ...(sessions.get(id) || {}), oauthState: state, createdAt: now() });
      const params = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: callback.href, scope: 'read:user repo', state });
      return redirect(res, 'https://github.com/login/oauth/authorize?' + params.toString(), { 'set-cookie': sessionCookie(id) });
    }
    if (req.method === 'GET' && url.pathname === '/auth/github/callback') {
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code') || '';
      if (!session || !session.oauthState || !safeEqual(state, session.oauthState) || !code) {
        return json(res, 400, { error: 'OAuth state tidak valid atau sesi telah berakhir.' });
      }
      delete session.oauthState;
      try {
        const tokenResponse = await fetchImpl('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code })
        });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.access_token) return json(res, 502, { error: 'GitHub OAuth token exchange gagal.' });
        const userResponse = await fetchImpl('https://api.github.com/user', {
          headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + tokenData.access_token }
        });
        const user = await userResponse.json();
        if (!userResponse.ok || !user.login) return json(res, 502, { error: 'Profil GitHub tidak dapat diverifikasi.' });
        session.accessToken = tokenData.access_token;
        session.user = { login: user.login, avatar_url: user.avatar_url || null };
        return redirect(res, appOrigin, { 'set-cookie': sessionCookie(sid) });
      } catch {
        return json(res, 502, { error: 'Tidak dapat menghubungi GitHub. Coba lagi nanti.' });
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/github/repos') {
      if (!session?.accessToken) return json(res, 401, { error: 'Autentikasi GitHub diperlukan.' });
      try {
        const upstream = await fetchImpl('https://api.github.com/user/repos?sort=updated&per_page=30', {
          headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + session.accessToken }
        });
        if (!upstream.ok) return json(res, upstream.status === 403 ? 429 : 502, { error: 'GitHub API tidak dapat memuat repository.' });
        const repos = await upstream.json();
        return json(res, 200, repos.map((repo) => ({
          id: repo.id, name: repo.name, full_name: repo.full_name,
          private: Boolean(repo.private), description: repo.description || '',
          html_url: repo.html_url, updated_at: repo.updated_at
        })));
      } catch {
        return json(res, 502, { error: 'GitHub API tidak tersedia.' });
      }
    }
    if (req.method === 'POST' && url.pathname === '/auth/logout') {
      const origin = req.headers.origin;
      if (!origin || new URL(origin).origin !== appOrigin) return json(res, 403, { error: 'Origin tidak diizinkan.' });
      if (sid) sessions.delete(sid);
      return json(res, 200, { ok: true }, { 'set-cookie': sessionCookie('', 0) });
    }
    return json(res, 404, { error: 'Endpoint tidak ditemukan.' });
  });
  return server;
}

if (import.meta.url === new URL(process.argv[1] || '', 'file:').href) {
  const server = createDroidOpsServer();
  server.listen(Number(process.env.PORT || 8787), '127.0.0.1', () => {
    process.stdout.write('DroidOps API listening on 127.0.0.1:' + (process.env.PORT || 8787) + '\n');
  });
}
