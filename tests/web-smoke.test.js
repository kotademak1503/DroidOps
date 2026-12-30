const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('web/app.js', 'utf8');
const css = fs.readFileSync('web/styles.css', 'utf8');

test('HTML loads existing stylesheet and script', () => {
  assert.match(html, /href="web\\/styles\\.css"/);
  assert.match(html, /src="web\\/app\\.js"/);
});
test('all primary dashboard views exist', () => {
  for (const id of ['overview', 'repositories', 'actions', 'artifacts', 'inspector']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
});
test('GitHub public API views are wired', () => {
  assert.match(js, /users\\//);
  assert.match(js, /actions\\/runs/);
  assert.match(js, /actions\\/artifacts/);
});
test('untrusted API text is escaped before rendering', () => {
  assert.match(js, /function escapeHtml/);
  assert.match(js, /escapeHtml\\(repo\\.name\\)/);
  assert.match(js, /escapeHtml\\(run\\.name/);
  assert.match(js, /escapeHtml\\(artifact\\.name\\)/);
});
test('responsive layout is present', () => {
  assert.match(css, /@media\\(max-width:760px\\)/);
});
test('browser bundle contains no embedded GitHub token', () => {
  assert.doesNotMatch(js, /gh[pousr]_[A-Za-z0-9_]{20,}/);
});
test('navigation supports URL routing and browser history', () => {
  assert.match(js, /location\\.hash/);
  assert.match(js, /history\\.pushState/);
  assert.match(js, /hashchange/);
  assert.match(js, /popstate/);
});
test('workspace preferences are stored with a namespaced key', () => {
  assert.match(js, /localStorage\\.getItem\\('droidops\\.'/);
  assert.match(js, /localStorage\\.setItem\\('droidops\\.'/);
});
test('repository input is validated before API requests', () => {
  assert.match(js, /function validRepo/);
  assert.match(js, /if \\(!validRepo\\(repo\\)\\)/);
});
test('navigation has accessible labels and a skip link', () => {
  assert.match(html, /class="skip-link"/);
  assert.match(html, /aria-label="Navigasi utama"/);
  assert.match(html, /aria-current="page"/);
});
