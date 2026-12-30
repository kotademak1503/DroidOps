# Architecture

DroidOps uses a modular Android architecture with clear boundaries:

- **app**: application startup and top-level navigation.
- **feature/**: user-facing feature modules; UI and presentation state.
- **core/common**: shared types and small cross-cutting utilities.
- **core/design**: theme, typography, reusable Compose components.
- **core/network**: HTTP client and API transport.
- **core/database**: Room database and local data sources.

Feature modules should depend on core abstractions rather than each other. Domain logic should remain independent of Android UI. Data access should be exposed through repository interfaces where this reduces coupling.

## Security principles

- Keep credentials out of source control.
- Request only the scopes needed for an operation.
- Treat repository content and remote API responses as untrusted input.
- Require user confirmation for actions that change remote repositories or trigger workflows.
- Redact tokens and sensitive values from diagnostics.
