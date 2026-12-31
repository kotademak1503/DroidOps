# DroidOps local web server

Node.js 22+ serves the DroidOps dashboard and its same-origin local API on `127.0.0.1`.

## Quick start
1. Copy `.env.example` to `.env` and register a GitHub OAuth App.
2. Set the OAuth callback URL to `http://localhost:8787/auth/github/callback`.
3. Set `APP_ORIGIN=http://localhost:8787`, fill the OAuth client ID and secret, and generate a random `SESSION_SECRET` of at least 32 characters.
4. From this directory, run `node --env-file=.env src/server.mjs`.
5. Open `http://localhost:8787` in the same device browser.

The dashboard, OAuth callback, session cookie, and API share one localhost origin. The server binds only to `127.0.0.1`; it is not exposed to the local network. Never commit `.env`.

Run tests with `npm test`.

## Security boundary
GitHub tokens remain in the backend session and are never returned to JavaScript. Private repository endpoints are read-only. Sessions are in-memory for local development and are lost on restart. Production startup remains blocked until a persistent session store and least-privilege GitHub App authorization are implemented. The OAuth `repo` scope is broad; use this only on a device and account you control.
