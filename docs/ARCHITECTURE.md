# DroidOps Web Architecture

## Platform
DroidOps is a responsive browser application. Android/Kotlin/Gradle and APK packaging are not part of the product.

## Current frontend
- `index.html`: application shell and view containers.
- `web/styles.css`: responsive dark design system.
- `web/app.js`: navigation and public GitHub REST API client.

## Backend foundation (Phase 3)
- `server/src/server.mjs`: Node.js HTTP API, GitHub OAuth callback, server-side token handling, session endpoints, and a read-only repository proxy.
- `server/test/server.test.mjs`: authentication-boundary and route tests.
- The backend is currently a local-development starter. Production startup is blocked until a persistent shared session store is configured.
- GitHub Pages hosts only the static frontend; the API requires a separate HTTPS backend host.

## Target architecture
- **Web client:** responsive UI, accessible components, route/view state.
- **Backend API:** authenticated GitHub operations, authorization checks, rate limiting, audit records.
- **Integration layer:** GitHub REST API and Actions.
- **Persistence:** persistent server-side sessions and user/project metadata; no token storage in browser storage.
- **AI gateway:** opt-in context selection, redaction, provider routing, and server-side key storage.

## Security boundaries
- Never embed GitHub tokens or AI keys in static assets.
- Public browser endpoints are read-only and subject to GitHub API rate limits.
- Private repository access and state-changing operations must go through a backend.
- Confirm consequential actions such as workflow dispatch before execution.
- Treat repository contents and API responses as untrusted input; escape displayed text.
- OAuth access tokens remain server-side; session cookies are HttpOnly and SameSite=Lax.
- The current OAuth App `repo` scope is broader than read-only. Production should use a least-privilege GitHub App before private-repository access is enabled.
