const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('web/app.js', 'utf8');
const css = fs.readFileSync('web/styles.css', 'utf8');

test('HTML loads existing stylesheet and script', () => {
  assert.ok(html.includes('href="web/styles.css"'));
  assert.ok(html.includes('src="web/app.js"'));
});
test('all primary dashboard views exist', () => {
  for (const id of ['overview', 'repositories', 'actions', 'artifacts', 'inspector']) {
    assert.ok(html.includes('id="' + id + '"'));
  }
});
test('GitHub public API views are wired', () => {
  assert.ok(js.includes('users/'));
  assert.ok(js.includes('actions/runs'));
  assert.ok(js.includes('actions/artifacts'));
});
test('untrusted API text is escaped before rendering', () => {
  assert.ok(js.includes('function escapeHtml'));
  assert.ok(js.includes('escapeHtml(repo.name)'));
  assert.ok(js.includes('escapeHtml(run.name'));
  assert.ok(js.includes('escapeHtml(artifact.name)'));
});
test('responsive layout is present', () => {
  assert.ok(css.includes('@media(max-width:760px)'));
});
test('browser bundle contains no embedded GitHub token', () => {
  assert.equal(/gh[pousr]_[A-Za-z0-9_]{20,}/.test(js), false);
});
test('navigation supports URL routing and browser history', () => {
  for (const value of ['location.hash', 'history.pushState', 'hashchange', 'popstate']) {
    assert.ok(js.includes(value));
  }
});
test('workspace preferences are stored with a namespaced key', () => {
  assert.ok(js.includes("localStorage.getItem('droidops."));
  assert.ok(js.includes("localStorage.setItem('droidops."));
});
test('repository input is validated before API requests', () => {
  assert.ok(js.includes('function validRepo'));
  assert.ok(js.includes('if (!validRepo(repo))'));
});
test('navigation has accessible labels and a skip link', () => {
  assert.ok(html.includes('class="skip-link"'));
  assert.ok(html.includes('aria-label="Navigasi utama"'));
  assert.ok(html.includes('aria-current="page"'));
});

test('repository explorer UI and script are included', () => {
  assert.ok(html.includes('id="browser-repo"'));
  assert.ok(html.includes('id="branch-list"'));
  assert.ok(html.includes('id="commit-list"'));
  assert.ok(html.includes('id="file-preview"'));
  assert.ok(html.includes('src="web/repo-browser.js"'));
});
test('repository browser validates inputs and escapes content through DOM text APIs', () => {
  const browser = fs.readFileSync('web/repo-browser.js', 'utf8');
  assert.ok(browser.includes('function validRepository'));
  assert.ok(browser.includes('function validBranch'));
  assert.ok(browser.includes('textContent'));
  assert.ok(browser.includes("repoPath('/branches')"));
  assert.ok(browser.includes("request('/commits'"));
  assert.ok(browser.includes('/contents'));
  assert.ok(browser.includes('file.size > 65536'));
});

test('Phase 5 workflow details and notification controls are present', () => {
  assert.ok(html.includes('id="run-detail"'));
  assert.ok(html.includes('id="notifications-toggle"'));
  assert.ok(js.includes('function loadRunDetails'));
  assert.ok(js.includes('/actions/runs/'));
  assert.ok(js.includes('/jobs?per_page=100'));
  assert.ok(js.includes('function notifyCompletedRuns'));
  assert.ok(js.includes('Notification.requestPermission'));
  assert.ok(js.includes('Buka run dan log lengkap di GitHub'));
});
test('workflow details safely escape GitHub-provided job and step text', () => {
  assert.ok(js.includes('escapeHtml(job.name'));
  assert.ok(js.includes('escapeHtml(step.name'));
  assert.ok(js.includes('data-run-id'));
});

test('Phase 4 private repository and activity dashboard are wired', () => {
  const browser = fs.readFileSync('web/repo-browser.js', 'utf8');
  const activity = fs.readFileSync('web/repo-activity.js', 'utf8');
  assert.ok(html.includes('id="github-auth-toggle"'));
  assert.ok(html.includes('id="repo-activity-stats"'));
  assert.ok(html.includes('src="web/repo-activity.js"'));
  assert.ok(browser.includes('/api/github/repos/'));
  assert.ok(browser.includes('/api/session'));
  assert.ok(browser.includes('/auth/logout'));
  assert.ok(activity.includes('/api/github/repos'));
  assert.ok(activity.includes('stargazers_count'));
  assert.ok(activity.includes('default_branch'));
});
test('private repository integration never stores GitHub tokens in browser storage', () => {
  const browser = fs.readFileSync('web/repo-browser.js', 'utf8');
  assert.equal(/localStorage\.(?:getItem|setItem).*token/i.test(browser), false);
  assert.ok(browser.includes("credentials:'same-origin'"));
});

test('Phase 6 artifact UI exposes retention metadata and authenticated download flow', () => {
  const app = fs.readFileSync('web/app.js', 'utf8');
  assert.ok(html.includes('artifact-security-note'));
  assert.ok(app.includes('/actions/artifacts'));
  assert.ok(app.includes('created_at'));
  assert.ok(app.includes('expires_at'));
  assert.ok(app.includes('size_in_bytes'));
  assert.ok(app.includes('data-artifact-id'));
  assert.ok(app.includes('downloadArtifact'));
  assert.ok(app.includes('credentials:\'same-origin\''));
  assert.ok(app.includes('URL.createObjectURL'));
});
test('artifact downloads are routed through localhost and never expose GitHub tokens', () => {
  const app = fs.readFileSync('web/app.js', 'utf8');
  const server = fs.readFileSync('server/src/server.mjs', 'utf8');
  assert.ok(app.includes("'/api/github/repos/' + repo.split('/').map(encodeURIComponent).join('/') + '/actions/artifacts/'"));
  assert.ok(server.includes("authorization:'Bearer ' + session.accessToken"));
  assert.ok(server.includes("content-disposition"));
  assert.equal(/localStorage\.(?:getItem|setItem).*accessToken|localStorage\.(?:getItem|setItem).*github.*token/i.test(app), false);
});
