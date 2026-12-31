'use strict';

(() => {
  const $ = (selector) => document.querySelector(selector);
  const publicApi = 'https://api.github.com';
  const validRepo = (value) => /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value);
  const el = (tag, cls, value) => { const item = document.createElement(tag); if (cls) item.className = cls; if (value !== undefined) item.textContent = value; return item; };
  const fmt = (value) => value ? new Date(value).toLocaleString('id-ID', { dateStyle:'medium', timeStyle:'short' }) : '—';
  async function get(url) {
    const response = await fetch(url, { credentials:'same-origin', headers:{ Accept:'application/vnd.github+json' } });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || (response.status === 404 ? 'Repository tidak ditemukan atau tidak dapat diakses.' : 'Gagal memuat data (' + response.status + ').'));
    }
    return response.json();
  }
  function showStats(repo, branchCount) {
    const values = [
      ['STARS', Number(repo.stargazers_count || 0).toLocaleString('id-ID')],
      ['FORKS', Number(repo.forks_count || 0).toLocaleString('id-ID')],
      ['BRANCHES', String(branchCount)],
      ['OPEN ISSUES', String(repo.open_issues_count || 0)]
    ];
    const target = $('#repo-activity-stats'); target.replaceChildren();
    values.forEach(([label, value]) => { const card = el('article','stat'); card.append(el('span','',label),el('strong','',value)); target.append(card); });
    const meta = el('p','repo-meta','Language: ' + (repo.language || 'Tidak ditentukan') + ' · Default branch: ' + (repo.default_branch || '—') + ' · Updated: ' + fmt(repo.updated_at));
    target.append(meta);
  }
  async function analyze() {
    const fullName = $('#activity-repo').value.trim();
    if (!validRepo(fullName)) { $('#repo-activity-status').textContent = 'Format repository harus owner/repository.'; return; }
    const [owner, name] = fullName.split('/');
    $('#repo-activity-status').textContent = 'Menganalisis repository…';
    $('#activity-branches').replaceChildren(el('div','empty','Memuat branch…'));
    $('#activity-commits').replaceChildren(el('div','empty','Memuat commit…'));
    try {
      const sessionResponse = await fetch('/api/session', { credentials:'same-origin' }).catch(() => null);
      const session = sessionResponse?.ok ? await sessionResponse.json().catch(() => ({ authenticated:false })) : { authenticated:false };
      let metadata, branches, commits;
      if (session.authenticated) {
        const repos = await get('/api/github/repos');
        metadata = repos.find((item) => item.full_name.toLowerCase() === fullName.toLowerCase());
        if (!metadata) throw new Error('Repository tidak ada dalam daftar akun GitHub yang terhubung.');
        const base = '/api/github/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name);
        [branches, commits] = await Promise.all([get(base + '/branches'), get(base + '/commits')]);
      } else {
        metadata = await get(publicApi + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name));
        [branches, commits] = await Promise.all([
          get(publicApi + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/branches?per_page=100'),
          get(publicApi + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/commits?per_page=12')
        ]);
      }
      showStats(metadata, branches.length);
      const branchTarget = $('#activity-branches'); branchTarget.replaceChildren();
      branches.slice(0,12).forEach((branch) => {
        const row = el('div','activity-row');
        row.append(el('strong','',branch.name),el('small','repo-meta',branch.name === metadata.default_branch ? 'Default branch' : 'Branch'));
        branchTarget.append(row);
      });
      if (!branches.length) branchTarget.append(el('div','empty','Tidak ada branch.'));
      const commitTarget = $('#activity-commits'); commitTarget.replaceChildren();
      commits.slice(0,12).forEach((commit) => {
        const row = el('div','activity-row');
        row.append(el('strong','',commit.commit?.message?.split('\n')[0] || 'Commit'),el('small','repo-meta',(commit.sha || '').slice(0,7) + ' · ' + (commit.commit?.author?.name || 'Unknown') + ' · ' + fmt(commit.commit?.author?.date)));
        commitTarget.append(row);
      });
      if (!commits.length) commitTarget.append(el('div','empty','Belum ada commit.'));
      $('#repo-activity-status').textContent = fullName + ' · ' + (metadata.private ? 'Private repository' : 'Public repository') + ' · ' + branches.length + ' branch · ' + commits.length + ' commit terbaru ditampilkan.';
    } catch (error) {
      $('#repo-activity-status').textContent = error.message;
      $('#activity-branches').replaceChildren(el('div','empty','Data branch tidak tersedia.'));
      $('#activity-commits').replaceChildren(el('div','empty','Data commit tidak tersedia.'));
    }
  }
  $('#open-repo-activity')?.addEventListener('click', analyze);
  $('#load-repo-activity')?.addEventListener('click', analyze);
  $('#activity-repo')?.addEventListener('keydown', (event) => { if (event.key === 'Enter') analyze(); });
  analyze();
})();
