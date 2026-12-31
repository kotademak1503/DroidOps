import http from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon' };
const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options':'nosniff', ...headers }); res.end(JSON.stringify(body)); };
const cookieValue = (header, name) => { const item = (header || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(name + '=')); return item ? decodeURIComponent(item.slice(name.length + 1)) : ''; };
const safeEqual = (a, b) => { const left = Buffer.from(String(a)); const right = Buffer.from(String(b)); return left.length === right.length && timingSafeEqual(left, right); };
const redirect = (res, location, headers = {}) => { res.writeHead(302, { location, 'cache-control': 'no-store', ...headers }); res.end(); };
const validRepoPart = (value) => /^[A-Za-z0-9_.-]{1,100}$/.test(value) && value !== '.' && value !== '..';
const validBranch = (value) => value.length > 0 && value.length <= 200 && !/[\u0000-\u0020~^:?*\\[]/.test(value) && !value.includes('..') && !value.startsWith('/') && !value.endsWith('/');
const staticFile = async (pathname, res) => {
  const requested = pathname === '/' ? '/index.html' : pathname;
  let decoded;
  try { decoded = decodeURIComponent(requested); } catch { return false; }
  if (decoded.includes('\\0') || decoded.split('/').some((part) => part === '..')) return false;
  if (decoded !== '/index.html' && !(decoded.startsWith('/web/') && !decoded.slice(5).includes('/') && /\.(?:js|css|svg|png|ico)$/.test(decoded))) return false;
  const file = path.resolve(ROOT, '.' + decoded);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, 'index.html')) return false;
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'x-content-type-options':'nosniff', 'cache-control': 'no-cache' });
    res.end(body);
    return true;
  } catch { return false; }
};

export function createDroidOpsServer({ env = process.env, fetchImpl = fetch, sessions = new Map(), now = () => Date.now() } = {}) {
  const required = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_CALLBACK_URL', 'SESSION_SECRET', 'APP_ORIGIN'];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) throw new Error('Missing required configuration: ' + missing.join(', '));
  if (env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters');
  const appOrigin = new URL(env.APP_ORIGIN).origin;
  const callback = new URL(env.GITHUB_CALLBACK_URL);
  if (callback.protocol !== 'https:' && env.NODE_ENV === 'production') throw new Error('OAuth callback must use HTTPS in production');
  if (env.NODE_ENV === 'production') throw new Error('Production startup blocked: configure a persistent shared session store before deployment.');

  const limits = new Map();
  const cookieSecure = env.NODE_ENV === 'production' ? '; Secure' : '';
  const sessionCookie = (sid, maxAge = 60 * 60 * 8) => 'droidops.sid=' + encodeURIComponent(sid) + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAge + cookieSecure;
  const rateLimited = (key) => { const current = limits.get(key) || { count: 0, start: now() }; if (now() - current.start > 60_000) { current.count = 0; current.start = now(); } current.count += 1; limits.set(key, current); return current.count > 60; };
  const github = async (session, endpoint) => {
    const response = await fetchImpl('https://api.github.com' + endpoint, { headers: { accept:'application/vnd.github+json', authorization:'Bearer ' + session.accessToken, 'x-github-api-version':'2022-11-28' } });
    if (!response.ok) throw new Error(response.status === 404 ? 'GitHub resource tidak ditemukan atau tidak dapat diakses.' : response.status === 403 ? 'GitHub API membatasi permintaan.' : 'GitHub API tidak dapat memuat data.');
    return response.json();
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const ip = req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) return json(res, 429, { error: 'Terlalu banyak permintaan. Coba lagi sebentar.' });
    const sid = cookieValue(req.headers.cookie, 'droidops.sid');
    const session = sessions.get(sid);
    if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok:true, service:'droidops-api' });
    if (req.method === 'GET' && url.pathname === '/api/session') return json(res, 200, { authenticated:Boolean(session?.accessToken), user:session?.user || null });
    if (req.method === 'GET' && url.pathname === '/auth/github') {
      const id = sid || randomBytes(32).toString('hex');
      const state = randomBytes(32).toString('hex');
      sessions.set(id, { ...(sessions.get(id) || {}), oauthState:state, createdAt:now() });
      const params = new URLSearchParams({ client_id:env.GITHUB_CLIENT_ID, redirect_uri:callback.href, scope:'read:user repo', state });
      return redirect(res, 'https://github.com/login/oauth/authorize?' + params.toString(), { 'set-cookie':sessionCookie(id) });
    }
    if (req.method === 'GET' && url.pathname === '/auth/github/callback') {
      const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '';
      if (!session || !session.oauthState || !safeEqual(state, session.oauthState) || !code) return json(res, 400, { error:'OAuth state tidak valid atau sesi telah berakhir.' });
      delete session.oauthState;
      try {
        const tokenResponse = await fetchImpl('https://github.com/login/oauth/access_token', { method:'POST', headers:{ accept:'application/json', 'content-type':'application/json' }, body:JSON.stringify({ client_id:env.GITHUB_CLIENT_ID, client_secret:env.GITHUB_CLIENT_SECRET, code }) });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.access_token) return json(res, 502, { error:'GitHub OAuth token exchange gagal.' });
        const userResponse = await fetchImpl('https://api.github.com/user', { headers:{ accept:'application/vnd.github+json', authorization:'Bearer ' + tokenData.access_token } });
        const user = await userResponse.json();
        if (!userResponse.ok || !user.login) return json(res, 502, { error:'Profil GitHub tidak dapat diverifikasi.' });
        session.accessToken = tokenData.access_token; session.user = { login:user.login, avatar_url:user.avatar_url || null };
        return redirect(res, appOrigin, { 'set-cookie':sessionCookie(sid) });
      } catch { return json(res, 502, { error:'Tidak dapat menghubungi GitHub. Coba lagi nanti.' }); }
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/github/repos/')) {
      const parts = url.pathname.slice('/api/github/repos/'.length).split('/').map((part) => { try { return decodeURIComponent(part); } catch { return ''; } });
      const [owner, name, area, resource, artifactId] = parts;
      if (area === 'actions' && resource === 'artifacts' && (parts.length === 4 || parts.length === 5)) {
        if (!session?.accessToken) return json(res, 401, { error:'Login GitHub diperlukan untuk mengakses artifact.' });
        if (!validRepoPart(owner || '') || !validRepoPart(name || '') || (parts.length === 5 && (!/^\\d+$/.test(artifactId || '') || !Number.isSafeInteger(Number(artifactId))))) return json(res, 400, { error:'Parameter artifact tidak valid.' });
        if (parts.length === 4) {
          const page = Number(url.searchParams.get('page') || 1);
          if (!Number.isSafeInteger(page) || page < 1 || page > 100) return json(res, 400, { error:'Nomor halaman artifact tidak valid.' });
          try {
            const response = await github(session, '/repos/' + owner + '/' + name + '/actions/artifacts?per_page=100&page=' + page);
            const artifacts = (response.artifacts || []).map((item) => ({
              id:item.id, name:item.name, size_in_bytes:item.size_in_bytes, expired:Boolean(item.expired),
              created_at:item.created_at, updated_at:item.updated_at, expires_at:item.expires_at,
              workflow_run:{ id:item.workflow_run?.id || null, head_branch:item.workflow_run?.head_branch || null, head_sha:item.workflow_run?.head_sha || null }
            }));
            return json(res, 200, { total_count:response.total_count || artifacts.length, artifacts });
          } catch (error) { return json(res, error.message.includes('tidak ditemukan') ? 404 : error.message.includes('membatasi') ? 429 : 502, { error:error.message }); }
        }
        if (req.method !== 'GET') return json(res, 405, { error:'Method tidak diizinkan.' });
        try {
          const response = await fetchImpl('https://api.github.com/repos/' + owner + '/' + name + '/actions/artifacts/' + artifactId + '/zip', {
            headers:{ accept:'application/vnd.github+json', authorization:'Bearer ' + session.accessToken, 'x-github-api-version':'2022-11-28' },
            redirect:'follow'
          });
          if (!response.ok || !response.body) return json(res, response.status === 404 ? 404 : response.status === 410 ? 410 : 502, { error:response.status === 410 ? 'Artifact sudah kedaluwarsa.' : 'Unduhan artifact gagal atau tidak tersedia.' });
          res.writeHead(200, { 'content-type':'application/zip', 'content-disposition':'attachment; filename="droidops-artifact-' + artifactId + '.zip"', 'cache-control':'no-store', 'x-content-type-options':'nosniff' });
          try { await pipeline(Readable.fromWeb(response.body), res); } catch { if (!res.headersSent) json(res, 502, { error:'Aliran unduhan terputus.' }); else res.destroy(); }
          return;
        } catch { return json(res, 502, { error:'Tidak dapat mengunduh artifact dari GitHub.' }); }
      }
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/github/repos/') && url.pathname.slice('/api/github/repos/'.length).split('/').length === 2) {
      if (!session?.accessToken) return json(res, 401, { error:'Autentikasi GitHub diperlukan.' });
      const [owner, name] = url.pathname.slice('/api/github/repos/'.length).split('/').map((part) => { try { return decodeURIComponent(part); } catch { return ''; } });
      if (!validRepoPart(owner || '') || !validRepoPart(name || '')) return json(res, 400, { error:'Repository tidak valid.' });
      try {
        const repo = await github(session, '/repos/' + owner + '/' + name);
        return json(res, 200, { id:repo.id, name:repo.name, full_name:repo.full_name, private:Boolean(repo.private), description:repo.description || '', html_url:repo.html_url, updated_at:repo.updated_at, stargazers_count:repo.stargazers_count, forks_count:repo.forks_count, open_issues_count:repo.open_issues_count, language:repo.language, default_branch:repo.default_branch });
      } catch (error) { return json(res, error.message.includes('tidak ditemukan') ? 404 : error.message.includes('membatasi') ? 429 : 502, { error:error.message }); }
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/github/repos/')) {
      if (!session?.accessToken) return json(res, 401, { error:'Autentikasi GitHub diperlukan.' });
      const parts = url.pathname.slice('/api/github/repos/'.length).split('/').map((part) => { try { return decodeURIComponent(part); } catch { return ''; } });
      const [owner, name, resource, ...rest] = parts;
      if (!validRepoPart(owner || '') || !validRepoPart(name || '') || !['branches','commits','contents'].includes(resource) || rest.length > 20 || rest.some((part) => !part || part === '.' || part === '..' || part.includes('\\'))) return json(res, 400, { error:'Path repository tidak valid.' });
      if (resource === 'contents' && rest.join('/').length > 500) return json(res, 400, { error:'Path file terlalu panjang.' });
      if (resource === 'branches' && (url.searchParams.has('sha') || url.searchParams.has('path'))) return json(res, 400, { error:'Parameter tidak valid.' });
      if (resource === 'commits' && url.searchParams.get('sha') && !validBranch(url.searchParams.get('sha'))) return json(res, 400, { error:'Nama branch tidak valid.' });
      if (resource === 'contents' && url.searchParams.get('ref') && !validBranch(url.searchParams.get('ref'))) return json(res, 400, { error:'Nama branch tidak valid.' });
      const suffix = resource === 'contents' && rest.length ? '/' + rest.map(encodeURIComponent).join('/') : '';
      const query = new URLSearchParams();
      if (resource === 'branches') query.set('per_page','100');
      if (resource === 'commits') { query.set('per_page','12'); if (url.searchParams.get('sha')) query.set('sha',url.searchParams.get('sha')); }
      if (resource === 'contents') query.set('ref',url.searchParams.get('ref') || 'HEAD');
      try {
        const data = await github(session, '/repos/' + owner + '/' + name + '/' + resource + suffix + (query.size ? '?' + query.toString() : ''));
        return json(res, 200, data);
      } catch (error) { return json(res, error.message.includes('tidak ditemukan') ? 404 : error.message.includes('membatasi') ? 429 : 502, { error:error.message }); }
    }
    if (req.method === 'GET' && url.pathname === '/api/github/repos') {
      if (!session?.accessToken) return json(res, 401, { error:'Autentikasi GitHub diperlukan.' });
      try {
        const repos = await github(session, '/user/repos?sort=updated&per_page=30');
        return json(res, 200, repos.map((repo) => ({ id:repo.id, name:repo.name, full_name:repo.full_name, private:Boolean(repo.private), description:repo.description || '', html_url:repo.html_url, updated_at:repo.updated_at, stargazers_count:repo.stargazers_count, forks_count:repo.forks_count, language:repo.language, default_branch:repo.default_branch })));
      } catch (error) { return json(res, 502, { error:error.message }); }
    }
    if (req.method === 'POST' && url.pathname === '/auth/logout') {
      const origin = req.headers.origin;
      if (!origin || new URL(origin).origin !== appOrigin) return json(res, 403, { error:'Origin tidak diizinkan.' });
      if (sid) sessions.delete(sid);
      return json(res, 200, { ok:true }, { 'set-cookie':sessionCookie('', 0) });
    }
    if (req.method === 'GET' && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/auth/')) {
      if (await staticFile(url.pathname, res)) return;
    }
    return json(res, 404, { error:'Endpoint tidak ditemukan.' });
  });
  return server;
}

if (import.meta.url === new URL(process.argv[1] || '', 'file:').href) {
  const server = createDroidOpsServer();
  const port = Number(process.env.PORT || 8787);
  server.listen(port, '127.0.0.1', () => process.stdout.write('DroidOps local web listening on http://127.0.0.1:' + port + '\n'));
}
