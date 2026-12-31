'use strict';

(() => {
  const $ = (selector) => document.querySelector(selector);
  const api = 'https://api.github.com';
  const headers = { Accept: 'application/vnd.github+json' };
  let currentRepo = '';
  let currentPath = '';

  function validRepository(value) {
    return /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value);
  }
  function validBranch(value) {
    return value.length <= 200 && !/[\u0000-\u0020~^:?*\\[]/.test(value) && !value.includes('..');
  }
  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  }
  function message(selector, value) {
    const target = $(selector);
    target.replaceChildren(node('div', 'empty', value));
  }
  async function request(path) {
    const response = await fetch(api + path, { headers });
    if (!response.ok) {
      if (response.status === 404) throw new Error('Repository, branch, atau file tidak ditemukan.');
      if (response.status === 403) throw new Error('GitHub API membatasi permintaan. Coba lagi nanti.');
      throw new Error('GitHub API error: ' + response.status);
    }
    return response.json();
  }
  function repoPath(path) {
    return '/repos/' + currentRepo + path;
  }
  async function loadBranches() {
    const branches = await request(repoPath('/branches?per_page=100'));
    const target = $('#branch-list');
    target.replaceChildren();
    branches.forEach((branch) => {
      const button = node('button', 'activity-row', branch.name);
      button.type = 'button';
      button.addEventListener('click', () => {
        $('#browser-branch').value = branch.name;
        loadFiles('');
      });
      target.append(button);
    });
    if (!branches.length) message('#branch-list', 'Tidak ada branch.');
  }
  async function loadCommits() {
    const branch = $('#browser-branch').value.trim();
    const query = branch ? '?sha=' + encodeURIComponent(branch) + '&per_page=12' : '?per_page=12';
    const commits = await request(repoPath('/commits' + query));
    const target = $('#commit-list');
    target.replaceChildren();
    commits.forEach((item) => {
      const row = node('div', 'activity-row');
      const title = node('strong', '', item.commit?.message?.split('\n')[0] || 'Commit');
      const detail = node('small', 'repo-meta', (item.sha || '').slice(0, 7) + ' · ' + (item.commit?.author?.name || 'Unknown'));
      row.append(title, detail);
      target.append(row);
    });
    if (!commits.length) message('#commit-list', 'Tidak ada commit.');
  }
  async function loadFiles(path) {
    const branch = $('#browser-branch').value.trim();
    if (branch && !validBranch(branch)) throw new Error('Nama branch tidak valid.');
    currentPath = path;
    $('#file-path').textContent = '/' + path;
    message('#file-list', 'Memuat file…');
    $('#file-preview').textContent = 'Pilih file untuk melihat isinya.';
    const suffix = path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    const query = '?ref=' + encodeURIComponent(branch || 'HEAD');
    const entries = await request(repoPath('/contents' + (suffix ? '/' + suffix : '') + query));
    const target = $('#file-list');
    target.replaceChildren();
    if (!Array.isArray(entries)) {
      message('#file-list', 'Path bukan direktori.');
      return;
    }
    if (path) {
      const parent = node('button', 'activity-row', '↑ ..');
      parent.type = 'button';
      parent.addEventListener('click', () => loadFiles(path.split('/').slice(0, -1).join('/')));
      target.append(parent);
    }
    entries.forEach((entry) => {
      const button = node('button', 'activity-row', (entry.type === 'dir' ? '▸ ' : '▤ ') + entry.name);
      button.type = 'button';
      button.addEventListener('click', async () => {
        const next = path ? path + '/' + entry.name : entry.name;
        if (entry.type === 'dir') {
          loadFiles(next).catch((error) => message('#file-list', error.message));
          return;
        }
        $('#file-preview').textContent = 'Memuat ' + next + '…';
        try {
          const file = await request(repoPath('/contents/' + next.split('/').map(encodeURIComponent).join('/') + query));
          if (file.size > 65536) throw new Error('Preview dibatasi untuk file maksimal 64 KB.');
          if (file.encoding !== 'base64' || !file.content) throw new Error('Preview file tidak tersedia.');
          const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), (char) => char.charCodeAt(0));
          $('#file-preview').textContent = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        } catch (error) {
          $('#file-preview').textContent = error.message;
        }
      });
      target.append(button);
    });
    if (!entries.length) message('#file-list', 'Folder kosong.');
  }
  async function openRepository() {
    const value = $('#browser-repo').value.trim();
    if (!validRepository(value)) {
      $('#repo-browser-status').textContent = 'Format repository harus owner/repository.';
      return;
    }
    currentRepo = value;
    $('#repo-browser-status').textContent = 'Memuat informasi repository…';
    message('#branch-list', 'Memuat branch…');
    message('#commit-list', 'Memuat commit…');
    try {
      await Promise.all([loadBranches(), loadCommits()]);
      await loadFiles('');
      $('#repo-browser-status').textContent = 'Menampilkan data publik dari ' + currentRepo + '.';
    } catch (error) {
      $('#repo-browser-status').textContent = error.message;
    }
  }
  $('#browse-repo')?.addEventListener('click', openRepository);
  $('#repo-root')?.addEventListener('click', () => {
    if (currentRepo) loadFiles('').catch((error) => message('#file-list', error.message));
  });
  $('#browser-repo')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') openRepository();
  });
})();
