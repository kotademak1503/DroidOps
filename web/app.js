'use strict';

const $ = (selector) => document.querySelector(selector);
const api = 'https://api.github.com';
const headers = { Accept: 'application/vnd.github+json' };
const views = ['overview', 'repositories', 'actions', 'artifacts', 'inspector'];
const titles = { overview: 'Overview', repositories: 'Repositories', actions: 'Actions & Builds', artifacts: 'Artifacts', inspector: 'Code Inspector' };
const storage = {
  get(key, fallback) { try { return localStorage.getItem('droidops.' + key) || fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('droidops.' + key, value); } catch { /* Storage optional. */ } }
};
const fmt = (date) => date ? new Date(date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
let notificationEnabled = storage.get('buildNotifications', 'false') === 'true';
let runBaselineReady = false;
let knownRunStates = new Map();

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function validRepo(value) { return /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value); }
function githubUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'github.com' ? url.href : '#'; }
  catch { return '#'; }
}
function show(view, updateHash = true) {
  const selected = views.includes(view) ? view : 'overview';
  document.querySelectorAll('.view').forEach((section) => section.classList.toggle('hidden', section.id !== selected));
  document.querySelectorAll('.nav').forEach((button) => {
    const active = button.dataset.view === selected;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  $('#page-title').textContent = titles[selected];
  if (updateHash && location.hash !== '#' + selected) history.pushState(null, '', '#' + selected);
}
async function get(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    if (response.status === 404) throw new Error('Repository atau workflow tidak ditemukan atau tidak publik.');
    if (response.status === 403) throw new Error('Batas permintaan GitHub API tercapai. Coba beberapa saat lagi.');
    throw new Error('GitHub API error: ' + response.status);
  }
  return response.json();
}
function setMessage(selector, message) { $(selector).innerHTML = '<div class="empty" role="status">' + escapeHtml(message) + '</div>'; }
async function loadRepos() {
  const owner = $('#owner').value.trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(owner)) { setMessage('#repo-list', 'Masukkan username GitHub yang valid.'); return; }
  storage.set('owner', owner); setMessage('#repo-list', 'Memuat repository…');
  try {
    const data = await get(api + '/users/' + encodeURIComponent(owner) + '/repos?sort=updated&per_page=30');
    $('#repo-count').textContent = data.length;
    $('#repo-list').innerHTML = data.map((repo) => '<article class="repo-card"><h3><a href="' + githubUrl(repo.html_url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(repo.name) + '</a></h3><p>' + escapeHtml(repo.description || 'Tidak ada deskripsi.') + '</p><div class="repo-meta">★ ' + Number(repo.stargazers_count || 0) + '　⑂ ' + Number(repo.forks_count || 0) + '　' + escapeHtml(repo.language || 'Unknown') + '</div></article>').join('') || '<div class="empty">Tidak ada repository publik.</div>';
  } catch (error) { setMessage('#repo-list', error.message); }
}
function workflowRow(run) {
  const state = run.status === 'completed' ? run.conclusion : run.status;
  const cls = state === 'success' ? '' : state === 'failure' || state === 'cancelled' ? 'fail' : 'pending';
  return '<div class="activity-row workflow-row"><a href="' + githubUrl(run.html_url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(run.name || run.display_title || 'Workflow') + '</a><span class="pill ' + cls + '">' + escapeHtml(state || 'unknown') + '</span><span class="repo-meta">' + fmt(run.updated_at) + '</span><button class="secondary run-details" type="button" data-run-id="' + Number(run.id) + '" aria-label="Detail workflow ' + Number(run.run_number) + '">Detail</button></div>';
}
function notifyCompletedRuns(runs) {
  const current = new Map(runs.map((run) => [String(run.id), run.status + ':' + (run.conclusion || '')]));
  if (runBaselineReady && notificationEnabled && 'Notification' in window && Notification.permission === 'granted') {
    for (const run of runs) {
      const previous = knownRunStates.get(String(run.id));
      const state = current.get(String(run.id));
      if (previous && previous !== state && run.status === 'completed') {
        new Notification('DroidOps: build selesai', { body: (run.name || 'Workflow') + ' — ' + (run.conclusion || 'completed') });
      }
    }
  }
  knownRunStates = current;
  runBaselineReady = true;
}
async function loadRuns(repo) {
  if (!validRepo(repo)) { setMessage('#run-list', 'Masukkan format owner/repository yang valid.'); return; }
  storage.set('actionRepo', repo); setMessage('#run-list', 'Memuat workflow…');
  try {
    const data = await get(api + '/repos/' + repo + '/actions/runs?per_page=20');
    const runs = data.workflow_runs || [];
    notifyCompletedRuns(runs);
    $('#run-count').textContent = runs.length;
    const successful = runs.filter((run) => run.conclusion === 'success').length;
    $('#success-rate').textContent = runs.length ? Math.round(successful / runs.length * 100) + '%' : '—';
    $('#activity').innerHTML = runs.slice(0, 5).map(workflowRow).join('') || '<div class="empty">Belum ada workflow run.</div>';
    $('#run-list').innerHTML = '<div class="panel-head"><span>Workflow</span><span>Status</span><span>Updated</span><span>Aksi</span></div>' + (runs.map(workflowRow).join('') || '<div class="empty">Belum ada workflow run.</div>');
  } catch (error) { setMessage('#run-list', error.message); setMessage('#activity', error.message); }
}
async function loadRunDetails(runId) {
  const repo = $('#action-repo').value.trim();
  if (!validRepo(repo) || !Number.isSafeInteger(runId) || runId <= 0) return;
  $('#run-detail').classList.remove('hidden');
  setMessage('#run-detail-content', 'Memuat detail workflow dan job…');
  try {
    const [run, jobData] = await Promise.all([
      get(api + '/repos/' + repo + '/actions/runs/' + runId),
      get(api + '/repos/' + repo + '/actions/runs/' + runId + '/jobs?per_page=100')
    ]);
    const jobs = jobData.jobs || [];
    const jobHtml = jobs.map((job) => '<article class="job-card"><div class="job-heading"><strong>' + escapeHtml(job.name || 'Job') + '</strong><span class="pill ' + (job.conclusion === 'success' ? '' : job.conclusion === 'failure' ? 'fail' : 'pending') + '">' + escapeHtml(job.conclusion || job.status || 'unknown') + '</span></div><div class="repo-meta">Mulai: ' + fmt(job.started_at) + ' · Selesai: ' + fmt(job.completed_at) + '</div><ol class="step-list">' + (job.steps || []).map((step) => '<li><span>' + escapeHtml(step.name || 'Step') + '</span><span class="repo-meta">' + escapeHtml(step.conclusion || step.status || 'unknown') + '</span></li>').join('') + '</ol></article>').join('') || '<div class="empty">Data job tidak tersedia untuk workflow ini.</div>';
    $('#run-detail-content').innerHTML = '<div class="run-summary"><div><span class="repo-meta">Workflow</span><strong>' + escapeHtml(run.name || 'Workflow') + '</strong></div><div><span class="repo-meta">Status</span><strong>' + escapeHtml(run.conclusion || run.status || 'unknown') + '</strong></div><div><span class="repo-meta">Branch</span><strong>' + escapeHtml(run.head_branch || '—') + '</strong></div><div><span class="repo-meta">Commit</span><strong>' + escapeHtml(String(run.head_sha || '').slice(0, 8) || '—') + '</strong></div></div><p class="repo-meta">Dibuat: ' + fmt(run.created_at) + ' · Diperbarui: ' + fmt(run.updated_at) + '</p><p><a class="github-link" href="' + githubUrl(run.html_url) + '" target="_blank" rel="noopener noreferrer">Buka run dan log lengkap di GitHub ↗</a></p><h4>Jobs dan steps</h4>' + jobHtml;
  } catch (error) { setMessage('#run-detail-content', error.message); }
}
async function loadArtifacts(repo) {
  if (!validRepo(repo)) { setMessage('#artifact-list', 'Masukkan format owner/repository yang valid.'); return; }
  storage.set('artifactRepo', repo);
  setMessage('#artifact-list', 'Memuat metadata artifact…');
  try {
    const sessionResponse = await fetch('/api/session', { credentials:'same-origin' }).catch(() => null);
    const session = sessionResponse?.ok ? await sessionResponse.json().catch(() => ({ authenticated:false })) : { authenticated:false };
    let data;
    if (session.authenticated) {
      const response = await fetch('/api/github/repos/' + repo.split('/').map(encodeURIComponent).join('/') + '/actions/artifacts', { credentials:'same-origin', headers });
      if (!response.ok) throw new Error(response.status === 401 ? 'Sesi GitHub berakhir. Login kembali melalui Repository Explorer.' : 'Tidak dapat memuat artifact (' + response.status + ').');
      data = await response.json();
    } else {
      data = await get(api + '/repos/' + repo + '/actions/artifacts?per_page=100');
    }
    const artifacts = data.artifacts || [];
    const target = $('#artifact-list');
    const rows = artifacts.map((artifact) => {
      const size = (Number(artifact.size_in_bytes || 0) / 1048576).toFixed(2) + ' MB';
      const expires = artifact.expires_at ? fmt(artifact.expires_at) : 'Tidak diketahui';
      const created = fmt(artifact.created_at);
      const expired = Boolean(artifact.expired) || (artifact.expires_at && new Date(artifact.expires_at).getTime() < Date.now());
      const run = artifact.workflow_run?.id ? 'Run #' + artifact.workflow_run.id : 'Workflow artifact';
      const branch = artifact.workflow_run?.head_branch || '';
      const download = session.authenticated && !expired
        ? '<button class="secondary artifact-download" type="button" data-artifact-id="' + Number(artifact.id) + '" data-artifact-name="' + escapeHtml(artifact.name) + '">Download ZIP</button>'
        : '<span class="repo-meta">' + (expired ? 'Expired' : 'Login localhost untuk unduh') + '</span>';
      return '<div class="artifact-row"><div><strong>' + escapeHtml(artifact.name || 'Artifact') + '</strong><small class="repo-meta">' + escapeHtml(run + (branch ? ' · ' + branch : '')) + '</small></div><span class="repo-meta">' + size + '</span><span class="repo-meta"><small>Dibuat: ' + created + '</small><small>Berakhir: ' + expires + '</small></span><span>' + download + '</span></div>';
    }).join('');
    target.innerHTML = '<div class="artifact-table-head"><span>Artifact</span><span>Ukuran</span><span>Retensi</span><span>Aksi</span></div>' +
      (rows || '<div class="empty">Tidak ada artifact untuk repository ini.</div>') +
      '<div class="artifact-footer">' + Number(data.total_count ?? artifacts.length) + ' artifact · ' + (session.authenticated ? 'Sesi lokal terautentikasi; unduhan tersedia untuk artifact aktif.' : 'Metadata publik. Login pada localhost untuk mengunduh secara aman.') + '</div>';
  } catch (error) { setMessage('#artifact-list', error.message); }
}
async function downloadArtifact(artifactId, name) {
  const repo = $('#artifact-repo').value.trim();
  if (!validRepo(repo) || !Number.isSafeInteger(artifactId) || artifactId <= 0) return;
  const button = document.querySelector('[data-artifact-id="' + artifactId + '"]');
  if (button) { button.disabled = true; button.textContent = 'Downloading…'; }
  try {
    const url = '/api/github/repos/' + repo.split('/').map(encodeURIComponent).join('/') + '/actions/artifacts/' + artifactId;
    const response = await fetch(url, { credentials:'same-origin' });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Unduhan gagal (' + response.status + ').');
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = (String(name || 'artifact').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0,80) || 'artifact') + '.zip';
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    if (button) button.textContent = 'Downloaded';
  } catch (error) {
    if (button) { button.disabled = false; button.textContent = 'Retry download'; }
    $('#artifact-list').insertAdjacentHTML('afterbegin', '<div class="empty" role="alert">' + escapeHtml(error.message) + '</div>');
  }
}

async function enableNotifications() {
  if (!('Notification' in window)) { $('#notification-status').textContent = 'Browser ini tidak mendukung notifikasi.'; return; }
  if (!window.isSecureContext) { $('#notification-status').textContent = 'Notifikasi perlu HTTPS atau localhost.'; return; }
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  notificationEnabled = permission === 'granted';
  storage.set('buildNotifications', String(notificationEnabled));
  $('#notifications-toggle').setAttribute('aria-pressed', String(notificationEnabled));
  $('#notifications-toggle').textContent = notificationEnabled ? 'Nonaktifkan notifikasi build' : 'Aktifkan notifikasi build';
  $('#notification-status').textContent = notificationEnabled ? 'Notifikasi aktif saat halaman dibuka dan data diperbarui.' : 'Izin notifikasi belum diberikan.';
}
document.querySelectorAll('.nav').forEach((button) => button.addEventListener('click', () => show(button.dataset.view)));
$('#load-repos').addEventListener('click', loadRepos);
$('#load-actions').addEventListener('click', () => { runBaselineReady = false; loadRuns($('#action-repo').value.trim()); });
$('#refresh').addEventListener('click', () => loadRuns('kotademak1503/DroidOps'));
$('#load-artifacts').addEventListener('click', () => loadArtifacts($('#artifact-repo').value.trim()));
$('#artifact-list').addEventListener('click', (event) => { const button = event.target.closest('[data-artifact-id]'); if (button) downloadArtifact(Number(button.dataset.artifactId), button.dataset.artifactName); });
$('#notifications-toggle').addEventListener('click', async () => {
  if (notificationEnabled) { notificationEnabled = false; storage.set('buildNotifications', 'false'); $('#notifications-toggle').setAttribute('aria-pressed', 'false'); $('#notifications-toggle').textContent = 'Aktifkan notifikasi build'; $('#notification-status').textContent = 'Notifikasi nonaktif.'; }
  else await enableNotifications();
});
$('#run-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-run-id]');
  if (button) loadRunDetails(Number(button.dataset.runId));
});
$('#close-run-detail').addEventListener('click', () => $('#run-detail').classList.add('hidden'));
$('#owner').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadRepos(); });
$('#action-repo').addEventListener('keydown', (event) => { if (event.key === 'Enter') { runBaselineReady = false; loadRuns($('#action-repo').value.trim()); } });
$('#artifact-repo').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadArtifacts($('#artifact-repo').value.trim()); });
window.addEventListener('hashchange', () => show(location.hash.slice(1), false));
window.addEventListener('popstate', () => show(location.hash.slice(1), false));
$('#owner').value = storage.get('owner', $('#owner').value);
$('#action-repo').value = storage.get('actionRepo', 'kotademak1503/DroidOps');
$('#artifact-repo').value = storage.get('artifactRepo', $('#artifact-repo').value);
if (notificationEnabled && 'Notification' in window && Notification.permission === 'granted') {
  $('#notifications-toggle').setAttribute('aria-pressed', 'true');
  $('#notifications-toggle').textContent = 'Nonaktifkan notifikasi build';
  $('#notification-status').textContent = 'Notifikasi aktif saat halaman dibuka dan data diperbarui.';
}
show(location.hash.slice(1) || 'overview', false);
loadRepos();
loadRuns('kotademak1503/DroidOps');
loadArtifacts('kotademak1503/DroidOps');
