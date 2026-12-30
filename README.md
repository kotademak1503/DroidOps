# DroidOps

**DroidOps** is a web-first developer workspace for managing GitHub repositories, monitoring Actions workflows, reviewing build artifacts, and organizing code-quality work from a browser.

> **Platform decision:** Web application only. DroidOps does not produce or distribute an Android APK.

## Web experience
- Responsive dashboard for mobile and desktop browsers.
- Browse public repositories by GitHub username.
- View recent GitHub Actions runs and statuses for public repositories.
- Planned modules for artifact management, code inspection, test diagnostics, AI assistance, and automation.

## Technology
- Semantic HTML, CSS, and vanilla JavaScript for the lightweight web client.
- GitHub REST API for public, read-only repository and workflow data.
- GitHub Actions + GitHub Pages for continuous deployment.
- Future private-repository access and write operations must use a secure backend; never put a GitHub personal access token in browser code.

## Run locally
Open `index.html` in a browser, or serve the repository root with any static web server.

## Deploy
1. Open **Settings → Pages** in the GitHub repository.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Push to `main` or run **Deploy DroidOps Web** from the Actions tab.
4. After deployment, open the Pages URL shown in the workflow.

## Security
- The current browser client uses unauthenticated public GitHub API endpoints only.
- Do not paste tokens into the page or commit credentials.
- Private repository access, workflow dispatch, artifact download requiring authorization, and AI provider calls require a backend with server-side secret storage and explicit user authorization.
- See [SECURITY.md](SECURITY.md).

## Deployment
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the one-time GitHub Pages setup.

## Roadmap
See [docs/ROADMAP.md](docs/ROADMAP.md).
