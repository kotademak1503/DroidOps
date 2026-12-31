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
