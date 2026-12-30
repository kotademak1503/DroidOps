'use strict';

const $ = (selector) => document.querySelector(selector);
const api = 'https://api.github.com';
const headers = { Accept: 'application/vnd.github+json' };
const views = ['overview', 'repositories', 'actions', 'artifacts', 'inspector'];
const titles = {
  overview: 'Overview',
  repositories: 'Repositories',
  actions: 'Actions & Builds',
  artifacts: 'Artifacts',
  inspector: 'Code Inspector'
};
const storage = {
  get(key, fallback) {
    try { return localStorage.getItem('droidops.' + key) || fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('droidops.' + key, value); }
    catch { /* Storage can be disabled; the workspace remains usable. */ }
  }
};
const fmt = (date) => date
  ? new Date(date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
  : '—';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function validRepo(value) {
  return /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value);
}

function githubUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'github.com' ? url.href : '#';
  } catch {
    return '#';
  }
}

function show(view, updateHash = true) {
  const selected = views.includes(view) ? view : 'overview';
  document.querySelectorAll('.view').forEach((section) => {
    section.classList.toggle('hidden', section.id !== selected);
  });
  document.querySelectorAll('.nav').forEach((button) => {
    const active = button.dataset.view === selected;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('#page-title').textContent = titles[selected];
  if (updateHash && location.hash !== '#' + selected) {
    history.pushState(null, '', '#' + selected);
  }
}

async function get(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    if (response.status === 404) throw new Error('Repository tidak ditemukan atau tidak publik.');
    if (response.status === 403) throw new Error('Batas permintaan GitHub API tercapai. Coba beberapa saat lagi.');
    throw new Error('GitHub API error: ' + response.status);
  }
  return response.json();
}

function setMessage(selector, message) {
  $(selector).innerHTML = '<div class="empty" role="status">' + escapeHtml(message) + '</div>';
}

async function loadRepos() {
  const owner = $('#owner').value.trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(owner)) {
    setMessage('#repo-list', 'Masukkan username GitHub yang valid.');
    return;
  }
  storage.set('owner', owner);
  setMessage('#repo-list', 'Memuat repository…');
  try {
    const data = await get(api + '/users/' + encodeURIComponent(owner) + '/repos?sort=updated&per_page=30');
    $('#repo-count').textContent = data.length;
    $('#repo-list').innerHTML = data.map((repo) =>
      '<article class="repo-card"><h3><a href="' + githubUrl(repo.html_url) + '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(repo.name) + '</a></h3><p>' + escapeHtml(repo.description || 'Tidak ada deskripsi.') +
      '</p><div class="repo-meta">★ ' + Number(repo.stargazers_count || 0) + '　⑂ ' +
      Number(repo.forks_count || 0) + '　' + escapeHtml(repo.language || 'Unknown') +
      '</div></article>'
    ).join('') || '<div class="empty">Tidak ada repository publik.</div>';
  } catch (error) {
    setMessage('#repo-list', error.message);
  }
}

function workflowRow(run) {
  const state = run.status === 'completed' ? run.conclusion : run.status;
  const cls = state === 'success' ? '' : state === 'failure' ? 'fail' : 'pending';
  return '<div class="activity-row"><a href="' + githubUrl(run.html_url) +
    '" target="_blank" rel="noopener noreferrer">' + escapeHtml(run.name || run.display_title || 'Workflow') +
    '</a><span class="pill ' + cls + '">' + escapeHtml(state || 'unknown') +
    '</span><span class="repo-meta">' + fmt(run.updated_at) + '</span></div>';
}

async function loadRuns(repo) {
  if (!validRepo(repo)) {
    setMessage('#run-list', 'Masukkan format owner/repository yang valid.');
    return;
  }
  storage.set('actionRepo', repo);
  setMessage('#run-list', 'Memuat workflow…');
  try {
    const data = await get(api + '/repos/' + repo + '/actions/runs?per_page=12');
    const runs = data.workflow_runs || [];
    $('#run-count').textContent = runs.length;
    const successful = runs.filter((run) => run.conclusion === 'success').length;
    $('#success-rate').textContent = runs.length ? Math.round(successful / runs.length * 100) + '%' : '—';
    $('#activity').innerHTML = runs.slice(0, 5).map(workflowRow).join('') ||
      '<div class="empty">Belum ada workflow run.</div>';
    $('#run-list').innerHTML = '<div class="panel-head"><span>Workflow</span><span>Status</span><span>Updated</span></div>' +
      (runs.map(workflowRow).join('') || '<div class="empty">Belum ada workflow run.</div>');
  } catch (error) {
    setMessage('#run-list', error.message);
    setMessage('#activity', error.message);
  }
}

async function loadArtifacts(repo) {
  if (!validRepo(repo)) {
    setMessage('#artifact-list', 'Masukkan format owner/repository yang valid.');
    return;
  }
  storage.set('artifactRepo', repo);
  setMessage('#artifact-list', 'Memuat artifact…');
  try {
    const data = await get(api + '/repos/' + repo + '/actions/artifacts?per_page=30');
    const artifacts = data.artifacts || [];
    $('#artifact-list').innerHTML = '<div class="panel-head"><span>Artifact</span><span>Ukuran</span><span>Expires</span></div>' +
      (artifacts.map((artifact) => '<div class="activity-row"><span>' + escapeHtml(artifact.name) +
        '<br><small class="repo-meta">' + (artifact.expired ? 'Expired' :
          artifact.workflow_run?.head_branch ? escapeHtml(artifact.workflow_run.head_branch) : 'Workflow artifact') +
        '</small></span><span class="repo-meta">' +
        (Number(artifact.size_in_bytes || 0) / 1048576).toFixed(2) + ' MB</span><span class="repo-meta">' +
        fmt(artifact.expires_at) + '</span></div>').join('') ||
        '<div class="empty">Tidak ada artifact untuk repository ini.</div>');
  } catch (error) {
    setMessage('#artifact-list', error.message);
  }
}

document.querySelectorAll('.nav').forEach((button) => {
  button.addEventListener('click', () => show(button.dataset.view));
});
$('#load-repos').addEventListener('click', loadRepos);
$('#load-actions').addEventListener('click', () => loadRuns($('#action-repo').value.trim()));
$('#refresh').addEventListener('click', () => loadRuns('kotademak1503/DroidOps'));
$('#load-artifacts').addEventListener('click', () => loadArtifacts($('#artifact-repo').value.trim()));
$('#owner').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadRepos(); });
$('#action-repo').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadRuns($('#action-repo').value.trim()); });
$('#artifact-repo').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadArtifacts($('#artifact-repo').value.trim()); });
window.addEventListener('hashchange', () => show(location.hash.slice(1), false));
window.addEventListener('popstate', () => show(location.hash.slice(1), false));

$('#owner').value = storage.get('owner', $('#owner').value);
$('#action-repo').value = storage.get('actionRepo', 'kotademak1503/DroidOps');
$('#artifact-repo').value = storage.get('artifactRepo', $('#artifact-repo').value);
show(location.hash.slice(1) || 'overview', false);
loadRepos();
loadRuns('kotademak1503/DroidOps');
loadArtifacts('kotademak1503/DroidOps');
