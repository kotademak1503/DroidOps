# DroidOps

**DroidOps** is an Android-first workspace for managing development projects, GitHub repositories, CI builds, APK artifacts, code quality checks, and AI-assisted troubleshooting from one place.

> Status: Phase 1 — repository foundation. Features are delivered incrementally; this repository does not yet claim the planned integrations are implemented.

## Product goals

- Connect and inspect GitHub repositories securely.
- Monitor GitHub Actions workflows and build results.
- Browse and retrieve APK artifacts produced by authorized workflows.
- Run project checks and surface actionable diagnostics.
- Provide an AI-assisted workspace with explicit user control.
- Automate repeatable development tasks with transparent execution history.

## Planned technology

- Kotlin, Jetpack Compose, Material 3
- MVVM with Clean Architecture boundaries
- Room, DataStore, WorkManager
- GitHub REST API and GitHub Actions
- Coroutines and StateFlow
- Minimum Android version: API 26 (Android 8.0)

## Repository structure

```text
app/                 Android application entry point
core/common/         Shared primitives and utilities
core/design/         Design system
core/network/        Network infrastructure
core/database/       Local persistence
feature/dashboard/   Project overview
feature/github/      Repository integration
feature/builder/     Workflow and artifact management
feature/inspector/   Code and quality inspection
docs/                Architecture and project documentation
.github/             CI and contribution templates
```

## Build

The project is built in GitHub Actions. Open **Actions → Android CI** to see build and test results. A debug APK is uploaded when the workflow succeeds.

For local builds, use a compatible JDK 17 and Android SDK, then run:

```bash
gradle assembleDebug
gradle testDebugUnitTest
```

## Security

- Never commit GitHub tokens, API keys, signing keys, or personal credentials.
- Use the minimum GitHub permissions needed for each operation.
- Do not send repository contents or secrets to AI services without explicit user consent.
- See [SECURITY.md](SECURITY.md) for reporting guidance.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for the staged delivery plan.

## License

Distributed under the MIT License. See [LICENSE](LICENSE).
