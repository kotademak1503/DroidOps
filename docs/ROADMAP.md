# DroidOps Web Roadmap

## Phase 1 — Web foundation
- [x] Convert product direction from Android app to browser-based web app
- [x] Responsive dashboard shell and navigation
- [x] Public GitHub repository listing
- [x] Public GitHub Actions run status view
- [x] GitHub Pages deployment workflow
- [x] Verify Web CI baseline
- [x] Add public workflow artifact metadata view
- [x] Verify successful deployment on GitHub Pages

## Phase 2 — UI and application structure
- [x] Accessible navigation, skip link, and keyboard-friendly controls
- [x] URL hash navigation with browser back/forward support
- [x] Persistent non-sensitive workspace preferences (username and repository fields)
- [x] Consistent loading, error, and empty states
- [x] Responsive mobile bottom navigation and desktop sidebar
- [ ] Manual browser verification on mobile and desktop

## Phase 3 — Secure GitHub integration
- [x] Backend service starter and server-side OAuth code exchange
- [x] OAuth state validation and secure session-cookie flags
- [x] Authenticated read-only repository proxy
- [x] Basic request throttling and same-origin logout validation
- [x] Backend authentication-boundary tests
- [ ] Persistent shared session store for production
- [ ] Least-privilege GitHub App authorization
- [ ] Deploy backend to a separate HTTPS host
- [x] Connect frontend login/session UI to backend (localhost)
- [ ] Verify private repository access end to end

## Phase 4 — Repository management
- [x] Public repository branch browser
- [x] Recent commit list with commit summary and author
- [x] File and directory browser with safe text preview
- [x] Input validation, DOM text rendering, and preview size limit
- [x] Authenticated private-repository browser via local backend (localhost OAuth; read-only)
- [x] Repository activity and project dashboard (stats, branches, recent commits)

- [ ] Manual end-to-end OAuth verification with the user's GitHub OAuth App\n\n## Phase 5 — Actions & build engine
- [x] Workflow history with recent run status
- [x] Workflow run details, job summaries, and step status
- [x] Link to complete workflow logs in GitHub
- [x] Opt-in browser notifications for completed builds after refresh
- [ ] User-confirmed workflow dispatch through authenticated local backend (deferred; public API cannot securely dispatch)

## Phase 6 — Artifact management
- [x] Artifact listing and metadata (name, workflow run, size, creation date)
- [x] Authorized artifact downloads streamed through authenticated localhost backend
- [x] Expiration and storage information (GitHub expiry timestamp and size)
- [ ] Manual end-to-end artifact download verification with the user's GitHub OAuth App

## Phase 7 — Code Inspector
- [ ] Repository file inspection
- [ ] Dependency and configuration checks
- [ ] Static issue presentation

## Phase 8 — Automated testing
- [ ] Test result summaries
- [ ] Failure grouping and diagnostics
- [ ] Quality history

## Phase 9 — AI Assistant
- [ ] Opt-in provider configuration
- [ ] Context selection and redaction
- [ ] Explain failures and propose patches

## Phase 10 — Automation Engine
- [ ] User-defined task workflows
- [ ] Scheduling and execution history
- [ ] Approval gates for consequential actions

## Phase 11 — Security audit
- [ ] Threat model and secret-handling review
- [ ] Dependency and permission review
- [ ] Remediation and security tests

## Phase 12 — Web release
- [ ] Cross-browser and responsive testing
- [ ] Accessibility and performance review
- [ ] Production deployment and operational documentation

A phase is complete only after implementation and relevant checks pass.
