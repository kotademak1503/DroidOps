# DroidOps Web Architecture

## Platform
DroidOps is a responsive browser application. Android/Kotlin/Gradle and APK packaging are not part of the product.

## Current frontend
- `index.html`: application shell and view containers.
- `web/styles.css`: responsive dark design system.
- `web/app.js`: navigation and public GitHub REST API client.

## Planned architecture
- **Web client:** responsive UI, accessible components, route/view state.
- **Backend API:** authenticated GitHub operations, authorization checks, rate limiting, audit records.
- **Integration layer:** GitHub REST API and Actions.
- **Persistence:** user preferences and project metadata; server database only when multi-user features require it.
- **AI gateway:** opt-in context selection, redaction, provider routing, and server-side key storage.

## Security boundaries
- Never embed GitHub tokens or AI keys in static assets.
- Browser-only public endpoints are read-only and subject to GitHub API rate limits.
- Private repository access and state-changing operations must go through a backend.
- Confirm consequential actions such as workflow dispatch before execution.
- Treat repository contents and API responses as untrusted input; escape displayed text.
