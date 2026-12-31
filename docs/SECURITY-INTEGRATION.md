# Secure GitHub integration — local development

## Local architecture
- Node.js serves the static dashboard and API from one origin: `http://localhost:8787`.
- The server binds only to `127.0.0.1`; other devices on the Wi-Fi network cannot connect to it.
- GitHub OAuth authorization-code exchange happens on the backend.
- OAuth state is validated; the session cookie is HttpOnly and SameSite=Lax.
- GitHub access tokens stay in the server-side in-memory session. They are never sent to browser JavaScript or localStorage.
- Read-only private repository endpoints expose branch, commit, and file metadata/content to the authenticated local dashboard.
- Repository path, branch, and file path inputs are validated. File previews remain limited to 64 KB in the browser.
- The backend applies basic per-IP request throttling and same-origin logout validation.

## Local setup
1. Create a GitHub OAuth App in GitHub Developer Settings.
2. Set its callback URL to exactly `http://localhost:8787/auth/github/callback`.
3. Copy `server/.env.example` to `server/.env`.
4. Fill `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and a random `SESSION_SECRET` of at least 32 characters. Keep `APP_ORIGIN=http://localhost:8787`.
5. From the `server` directory, run `node --env-file=.env src/server.mjs`.
6. Open `http://localhost:8787`, select Login GitHub, approve the OAuth request, then browse a repository the account can access.
7. Run backend tests with `npm test`.

Never place OAuth client secrets or access tokens in `web/`, `index.html`, browser storage, or a public repository. Never commit `server/.env`.

## API
- `GET /api/health` — health status.
- `GET /api/session` — authenticated flag and minimal user profile.
- `GET /auth/github` and `GET /auth/github/callback` — OAuth login.
- `GET /api/github/repos` — authenticated repository metadata.
- `GET /api/github/repos/:owner/:repo/branches` — authenticated branch list.
- `GET /api/github/repos/:owner/:repo/commits?sha=:branch` — recent commits.
- `GET /api/github/repos/:owner/:repo/contents/:path?ref=:branch` — repository contents.
- `POST /auth/logout` — same-origin logout.

The proxy is read-only. It does not dispatch workflows, write repository contents, or download artifacts.

## Important limitations
This is a localhost development integration, not a production deployment. Sessions are in-memory and disappear when the server restarts. The server deliberately refuses `NODE_ENV=production` until a persistent session store is implemented. The OAuth `repo` scope is broader than the read-only operations exposed here; a production release should use a least-privilege GitHub App. Do not expose the local server to a public network or reverse proxy.
