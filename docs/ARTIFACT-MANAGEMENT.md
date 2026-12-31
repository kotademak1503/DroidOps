# Artifact management

DroidOps Phase 6 adds an artifact inventory and authenticated ZIP download path.

## Inventory
The Artifacts view shows:
- artifact name and associated workflow run/branch;
- size in MB;
- creation timestamp;
- GitHub-provided expiration timestamp and expired state;
- total artifact count returned by GitHub.

Public repository metadata can be listed from GitHub without a local login. Private repository metadata is requested through the local backend after GitHub OAuth.

## Secure downloads
Downloads are available only when the dashboard is served by the local Node.js backend and the user has an active GitHub OAuth session. The browser requests:

- `GET /api/github/repos/:owner/:repo/actions/artifacts?page=1`
- `GET /api/github/repos/:owner/:repo/actions/artifacts/:artifactId`

The backend calls GitHub's authenticated artifact ZIP endpoint and streams the response to the browser with an attachment content-disposition. GitHub tokens are never returned to the frontend, stored in localStorage, or embedded in download URLs. The browser handles the ZIP stream directly rather than buffering it in JavaScript memory.

Expired artifacts are marked and do not show a download link. If an artifact expires between listing and download, the backend returns a clear expired/unavailable response.

## Local use
1. Configure the GitHub OAuth App as described in `server/README.md`.
2. Start the local server and open `http://localhost:8787`.
3. Login from Repository Explorer.
4. Open Artifacts, enter `owner/repository`, and select Load artifacts.
5. Select Download ZIP for an active artifact.

The local server binds to `127.0.0.1`. In-memory sessions are development-only and are not suitable for production. The backend intentionally blocks production startup until persistent sessions and least-privilege GitHub authorization are implemented.

## Limits
- Inventory pagination is supported by the backend through the `page` query parameter; the current dashboard requests the first 100 artifacts.
- GitHub controls artifact retention and expiration. DroidOps displays the dates returned by GitHub and does not change repository retention settings.
- The download endpoint is read-only. It does not rerun workflows, delete artifacts, or change retention.
