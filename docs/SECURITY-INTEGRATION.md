# Secure GitHub integration — Phase 3

## What this phase adds
- A Node.js backend starter under `server/`.
- Server-side GitHub OAuth authorization-code exchange.
- Random OAuth state validation to protect the callback against login CSRF.
- HttpOnly, SameSite=Lax session cookie; GitHub access tokens remain server-side.
- Authenticated, read-only private/public repository proxy at `GET /api/github/repos`.
- Basic per-IP request throttling and same-origin logout validation.
- No workflow dispatch, repository writes, artifact downloads, or AI calls in this phase.

## Local setup
1. Create a GitHub OAuth App in GitHub Developer Settings.
2. Set its callback URL to the exact value in `GITHUB_CALLBACK_URL`.
3. Copy `server/.env.example` to `server/.env` and fill in the OAuth client ID, client secret, a random session secret of at least 32 characters, and the frontend origin.
4. Run `cd server && npm start` with the environment variables loaded.
5. Run tests with `cd server && npm test`.

Never put the OAuth client secret or GitHub access token in `web/`, `index.html`, browser local storage, or a public repository.

## Important deployment boundary
The current starter intentionally uses in-memory sessions for local development. It refuses to start in production until a persistent, shared session store is implemented and configured. Do not remove this guard to make deployment appear successful: memory sessions are lost on restart and are not safe for multi-instance production.

GitHub Pages only hosts static files; it cannot host this Node backend. A separate HTTPS backend host and persistent session store are required. The frontend is not yet connected to the OAuth API. These are explicit remaining Phase 3 tasks.

## OAuth permissions
The starter requests `read:user repo` so it can list private repositories. GitHub OAuth App's `repo` scope is broader than read-only repository access. The API proxy exposed here only performs GET requests, but the token itself has broader scope. For production, prefer a GitHub App configured with least-privilege read-only repository permissions before enabling private-repository access.

## API
- `GET /api/health` — health status.
- `GET /api/session` — authenticated flag and minimal user profile.
- `GET /auth/github` — begin OAuth.
- `GET /auth/github/callback` — validate state, exchange code, create server session.
- `GET /api/github/repos` — authenticated repository metadata.
- `POST /auth/logout` — same-origin logout.

All responses containing session state use `Cache-Control: no-store`. Error responses do not return upstream tokens or raw provider errors.
