# Compatibility

Full evidence and matrices: [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

## Tested

| OpenCode | OS | Config | Runtime |
|---|---|---|---|
| 2.5.1 | macOS | ✅ | ✅ sessions, hierarchy, SSE events, interrupt, usage |

Linux and Windows are implemented but not yet verified end-to-end.

## Verified integration points (2.5.1)

CLI: `--version`, `debug paths`, `debug config`, `debug agents`, `models`, `mcp list`,
`plugin list`, `plugin add|remove|check|update`, `auth list`, `stats --json`, `session list`.

HTTP API (through `opencode api`): `GET /openapi.json`, `/api/session`,
`/api/session/active`, `/api/session/{id}/message`, `POST /api/session/{id}/interrupt`,
`POST /api/session/{id}/model`, `POST /api/session/{id}/agent`, `GET /api/event` (SSE).

Schemas: `config.json` and `v2/cli.json`.

## Explicitly not supported

- Retry: no verified endpoint.
- Per-agent interrupt: the API is session-scoped.
- Smart Interrupt inside OpenCode's TUI: `input.intercept` unverified.
- Plugin load errors: not exposed by `plugin list`.

These are disabled or labelled in the UI; they are not simulated.

## Policy

- A feature is never assumed to work across versions.
- Untested versions get config editing with a warning; runtime stays `unknown`.
- Every release records its tested versions.
